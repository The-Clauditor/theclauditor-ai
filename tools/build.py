#!/usr/bin/env python3
"""build.py - assemble theclauditor.ai from src/ into a fresh folder.

  python3 -B tools/build.py --src src --dest dist --build-date YYYY-MM-DD [--securityplus-url URL] [--copy FILE]
                            [--scan-date YYYY-MM-DD] [--staging]

Each src/pages/*.html starts with a <!--PAGE ... --> header (title, description, path,
body_class; og_title and og_description optional). The page body is wrapped in
src/partials/{head,nav,footer,tail}.html, src/static/ is copied verbatim, and sitemap.xml
is written from the page list. Every replacement is asserted by exact count; any failure
exits non-zero and leaves no claim of success. --copy names the copy of record: if it is
given, the build stops while it carries an open marker or lacks RESOLVED.
The Security+ switch (SP:WITH/WITHOUT) also runs on the footer partial; /404.html's canonical
and og:url point at /; a data-proposal mark (a prototype's word-desk mark) stops the build.
{{SCAN_DATE}}, where a page carries it, is the UTC date of the newest run of the public workflow
whose live job succeeded, read from GitHub's runs and jobs APIs, or --scan-date. The build fails
closed: if a page needs the date and the APIs cannot be read, and no --scan-date is given, no page
is built. A run whose live job was skipped or failed never counts. The pages carry no other
build-stamped "checked" or "updated" date.
Run 2 (2026-11-20, "The Map"): head.html carries {{REFERRER_META}}, {{ROBOTS_META}}, {{JSONLD}} and
{{SCRIPT}}, filled from four optional page-header fields: script (/assets/score.js or /assets/trust.js, which becomes
that address with ?v=<first 12 hex of its sha256>; else /assets/theme.js), referrer (only no-referrer),
robots (only noindex) and jsonld (only yes: the content of partials/jsonld.html). The two contact result
pages are built outside the sitemap, as the 404 is. Header values are written with every non-ASCII
character as an entity, and a built page that still holds a non-ASCII character stops the build.
Open words: --staging builds pages that carry a data-proposal mark (data-proposal="proof", "b-slot" or
"r18") and prints OPEN WORDS: <n>; without it, data-proposal, PROOF NEEDED or B-SLOT stops the build.
Versioned addresses (run 2 fix 6, V3): every link a built page makes to the stylesheet, a script, a font, an image,
the favicon or the share card (<link href>, <script src>, <img>/<source> src and srcset, the og:image content), and
every url() in the built site.css, carries ?v=<the first 12 hex of that file's sha256>, read from the built file, so a
browser's cached copy is never shown after a change. File names do not change. A reference to such a file that is
left without its ?v=, or with one that does not match the file, stops the build.
Run 2 fix 10 (2026-12-17, run 2.4): /privacy/ joins the sitemap as its last page, the eleventh.
2026-12-22: /someone-you-trust/ joins as the twelfth; its one script is /assets/trust.js, versioned as score.js is.
Python 3.9+ standard library only.
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import shutil
import sys
import urllib.request

ORIGIN = "https://theclauditor.ai"
API = "https://api.github.com/repos/The-Clauditor/theclauditor-ai/actions"
NAV = [("/services/", "Services"), ("/how-we-work/", "How we work"),
       ("/sample-report/", "Sample report"), ("/proof/", "Proof"), ("/about/", "About")]
SITEMAP = ["/", "/services/", "/how-we-work/", "/sample-report/", "/about/", "/proof/",
           "/security-policy/", "/contact/", "/ai-use/", "/score/", "/privacy/", "/someone-you-trust/"]
NOT_IN_SITEMAP = ["/404.html", "/contact/sent/", "/contact/not-sent/"]   # built, never listed
PARTIAL_TOKENS = {
    "head.html": {"{{TITLE}}": 1, "{{DESCRIPTION}}": 1, "{{PATH}}": 2, "{{OG_TITLE}}": 1,
                  "{{OG_DESCRIPTION}}": 1, "{{BODY_CLASS}}": 1, "{{REFERRER_META}}": 1,
                  "{{ROBOTS_META}}": 1, "{{JSONLD}}": 1, "{{SCRIPT}}": 1},
    "nav.html": {"{{NAV_LINKS}}": 2},
    "footer.html": {},
    "tail.html": {},
}
MARKER_RE = re.compile(r"\[(CONFIRM|B-SLOT|B-RULES|B-SUPPLIES)-[0-9]")
HEADER_RE = re.compile(r"\A<!--PAGE\n(.*?)\n-->\n", re.S)
OPTIONAL = {"script": ("/assets/score.js", "/assets/trust.js"), "referrer": ("no-referrer",), "robots": ("noindex",),
            "jsonld": ("yes",)}
OPEN_RE = re.compile(r'data-proposal="(proof|b-slot|r18)"')
SP_RE = re.compile(r"<!--SP:WITH-->(.*?)<!--/SP:WITH--><!--SP:WITHOUT-->(.*?)<!--/SP:WITHOUT-->", re.S)
LITTER = (".DS_Store", "__MACOSX")
# The files a page loads by address and that the build versions (V3): the stylesheet, the scripts, the images, the fonts.
ASSET_RE = re.compile(r"/(?:assets/[A-Za-z0-9._-]+\.(?:css|js|jpg|webp|png|svg)|fonts/[A-Za-z0-9._-]+\.woff2|favicon\.svg)")
LOAD_TAG_RE = re.compile(r"<(?:link|script|img|source|meta)\b[^>]*>", re.I)
ATTR_RE = re.compile(r'(\s(?:href|src|srcset|content)=")([^"]*)(")')


def die(msg):
    sys.stderr.write("build: FAIL - " + msg + "\n")
    sys.exit(1)


def ent(s):
    return "".join(c if ord(c) < 128 else "&#%d;" % ord(c) for c in s)


def esc(s):
    return ent(s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;"))


def litter(name):
    return name in LITTER or name.startswith("._") or name.startswith(".smbdelete")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def vhash(dest, rel):
    with open(os.path.join(dest, rel.lstrip("/")), "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()[:12]


def version_css(dest):
    """Give every url() in the built site.css its ?v=; return the count."""
    css_path = os.path.join(dest, "assets", "site.css")
    css = read(css_path)
    urls = re.findall(r"url\(([^)]*)\)", css)
    n = [0]

    def sub(m):
        u = m.group(1)
        if not ASSET_RE.fullmatch(u) or not os.path.isfile(os.path.join(dest, u.lstrip("/"))):
            die("assets/site.css: url(%s) is not a file the build versions" % u)
        n[0] += 1
        return "url(%s?v=%s)" % (u, vhash(dest, u))
    css = re.sub(r"url\(([^)]*)\)", sub, css)
    if n[0] != len(urls) or n[0] == 0:
        die("assets/site.css: %d url() found, %d versioned" % (len(urls), n[0]))
    write(css_path, css)
    return n[0]


def version_page(html, dest, name):
    """Give every load of a versioned file in a built page its ?v= (V3); then prove none is left without it."""
    def one(u):
        if "?" in u:
            return u
        local = u[len(ORIGIN):] if u.startswith(ORIGIN + "/") else u
        if not ASSET_RE.fullmatch(local):
            return u
        if not os.path.isfile(os.path.join(dest, local.lstrip("/"))):
            die("%s: %s names no built file" % (name, u))
        return u + "?v=" + vhash(dest, local)

    def attr(m):
        val = m.group(2)
        if m.group(1).strip().startswith("srcset"):
            val = ", ".join(" ".join([one(p.strip().split(" ")[0])] + p.strip().split(" ")[1:])
                            for p in val.split(",") if p.strip())
        else:
            val = one(val)
        return m.group(1) + val + m.group(3)
    html = LOAD_TAG_RE.sub(lambda m: ATTR_RE.sub(attr, m.group(0)), html)
    for tag in LOAD_TAG_RE.findall(html):
        for _, val, _ in ATTR_RE.findall(tag):
            for u in [p.strip().split(" ")[0] for p in val.split(",")] if "srcset" in tag else [val]:
                local = u[len(ORIGIN):] if u.startswith(ORIGIN + "/") else u
                path, _, q = local.partition("?")
                if ASSET_RE.fullmatch(path) and q != "v=" + vhash(dest, path):
                    die("%s: %s is not versioned to its file" % (name, u))
    return html


def nav_links(current):
    rows = []
    for href, label in NAV:
        cur = ' aria-current="page"' if href == current else ""
        rows.append('      <li><a href="%s"%s>%s</a></li>' % (href, cur, label))
    return "\n".join(rows)


def parse_page(path):
    text = read(path)
    m = HEADER_RE.match(text)
    if not m:
        die("%s: no <!--PAGE ... --> header on its first lines" % path)
    meta = {}
    for line in m.group(1).splitlines():
        key, sep, value = line.partition(":")
        if not sep or not value.strip():
            die("%s: bad header line %r" % (path, line))
        meta[key.strip()] = value.strip()
    for key in ("title", "description", "path", "body_class"):
        if key not in meta:
            die("%s: header lacks %s" % (path, key))
    for key, allowed in OPTIONAL.items():
        if key in meta and meta[key] not in allowed:
            die("%s: header %s: %r is not allowed (only %s)" % (path, key, meta[key], ", ".join(allowed)))
    meta.setdefault("og_title", meta["title"])
    meta.setdefault("og_description", meta["description"])
    return meta, text[m.end():]


def resolve_sp(body, url, name):
    pairs = len(SP_RE.findall(body))
    if body.count("<!--SP:") != 2 * pairs or body.count("<!--/SP:") != 2 * pairs:
        die("%s: unbalanced SP:WITH / SP:WITHOUT markers" % name)
    body = SP_RE.sub(lambda m: m.group(1) if url else m.group(2), body)
    if url:
        body = body.replace("{{SECURITYPLUS_URL}}", esc(url))
    return body


def api_get(url):
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json",
                                               "User-Agent": "theclauditor-ai-build"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


def scan_date(override):
    """(date, source): --scan-date, or the newest run whose live job succeeded. Fails closed."""
    if override:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", override):
            die("--scan-date must be YYYY-MM-DD")
        datetime.date.fromisoformat(override)
        return override, "--scan-date"
    try:
        runs = api_get(API + "/runs?status=completed&per_page=30").get("workflow_runs") or []
        for run in runs:  # newest first
            jobs = api_get(API + "/runs/%d/jobs" % int(run["id"])).get("jobs") or []
            live = [j for j in jobs if j.get("name") == "live"]
            if live and all(j.get("conclusion") == "success" for j in live):
                day = (live[0].get("completed_at") or "")[:10]
                datetime.date.fromisoformat(day)
                return day, "run %d, live job succeeded" % int(run["id"])
    except Exception as e:  # any failure: no date is invented
        die("a page needs {{SCAN_DATE}} and GitHub's runs API could not be read (%s); "
            "pass --scan-date YYYY-MM-DD read by hand from the public log" % e.__class__.__name__)
    die("a page needs {{SCAN_DATE}} and no run in the public log has a successful live job; "
        "pass --scan-date or drop the stamp")


def main():
    ap = argparse.ArgumentParser(description="Assemble theclauditor.ai from src/.")
    ap.add_argument("--src", required=True)
    ap.add_argument("--dest", required=True)
    ap.add_argument("--build-date", required=True, dest="build_date")
    ap.add_argument("--securityplus-url", dest="sp_url", default="")
    ap.add_argument("--copy", dest="copy", default="")
    ap.add_argument("--scan-date", dest="scan_date", default="")
    ap.add_argument("--staging", action="store_true",
                    help="build open words (data-proposal marks) for a staging preview; never for release")
    args = ap.parse_args()

    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.build_date):
        die("--build-date must be YYYY-MM-DD")
    datetime.date.fromisoformat(args.build_date)
    url = args.sp_url.strip()
    if url and not re.fullmatch(r"https://[A-Za-z0-9.-]+/[^\s\"<>]*", url):
        die("--securityplus-url must be a plain https:// URL")
    if args.copy:
        copy = read(args.copy)
        if MARKER_RE.search(copy):
            die("the copy of record carries an open marker; no page is built")
        if "RESOLVED" not in "".join(copy.splitlines(True)[:12]):
            die("the copy of record's status line does not say RESOLVED")

    src, dest = os.path.abspath(args.src), os.path.abspath(args.dest)
    if os.path.exists(dest) and os.listdir(dest):
        die("--dest exists and is not empty: " + dest)
    partials = {}
    for name, tokens in PARTIAL_TOKENS.items():
        text = read(os.path.join(src, "partials", name))
        if any(ord(c) > 127 for c in text):
            die("partials/%s: a non-ASCII character (write it as an entity)" % name)
        for tok, want in tokens.items():
            if text.count(tok) != want:
                die("partials/%s: %s found %d times, want %d" % (name, tok, text.count(tok), want))
        partials[name] = text
    partials["footer.html"] = resolve_sp(partials["footer.html"], url, "partials/footer.html")
    sources = [read(os.path.join(src, "pages", n)) for n in sorted(os.listdir(os.path.join(src, "pages")))
               if n.endswith(".html") and not litter(n)]
    if any("{{SCAN_DATE}}" in s for s in sources):
        scan_day, scan_from = scan_date(args.scan_date.strip())
    elif args.scan_date.strip():
        scan_day, scan_from = scan_date(args.scan_date.strip())
        scan_from += ", printed on no page"
    else:
        scan_day, scan_from = "", "not used by any page"

    # Static files, verbatim.
    static = os.path.join(src, "static")
    for root, dirs, files in os.walk(static):
        dirs[:] = sorted(d for d in dirs if not litter(d))
        for f in sorted(files):
            if litter(f):
                continue
            rel = os.path.relpath(os.path.join(root, f), static)
            os.makedirs(os.path.dirname(os.path.join(dest, rel)), exist_ok=True)
            shutil.copyfile(os.path.join(root, f), os.path.join(dest, rel))

    css_urls = version_css(dest)
    built, open_words = [], 0
    pages_dir = os.path.join(src, "pages")
    for name in sorted(os.listdir(pages_dir)):
        if not name.endswith(".html") or litter(name):
            continue
        meta, body = parse_page(os.path.join(pages_dir, name))
        path = meta["path"]
        if path in [b for b in built]:
            die("%s: path %s is used twice" % (name, path))
        if MARKER_RE.search(body):
            die("%s: open marker in the page source" % name)
        marks = len(OPEN_RE.findall(body))
        if body.count("data-proposal") != marks:
            die("%s: a data-proposal mark that is not proof, b-slot or r18" % name)
        if not args.staging:
            for bad in ("data-proposal", "PROOF NEEDED", "B-SLOT"):
                if bad in body:
                    die("%s: open words (%s) in a release build; build with --staging for a preview" % (name, bad))
        open_words += marks
        body = resolve_sp(body, url, name).replace("{{BUILD_DATE}}", args.build_date)
        if scan_day:
            body = body.replace("{{SCAN_DATE}}", scan_day)
        head = partials["head.html"]
        for tok, key in (("{{TITLE}}", "title"), ("{{DESCRIPTION}}", "description"),
                         ("{{OG_TITLE}}", "og_title"), ("{{OG_DESCRIPTION}}", "og_description"),
                         ("{{BODY_CLASS}}", "body_class")):
            head = head.replace(tok, esc(meta[key]))
        head = head.replace("{{PATH}}", esc("/" if path == "/404.html" else path))
        if meta.get("script"):
            sjs = os.path.join(src, "static", meta["script"].lstrip("/"))
            if not os.path.isfile(sjs):
                die("%s: header script: %s, but src/static%s is missing" % (name, meta["script"], meta["script"]))
            with open(sjs, "rb") as fh:
                script = meta["script"] + "?v=" + hashlib.sha256(fh.read()).hexdigest()[:12]
        else:
            script = "/assets/theme.js"
        head = head.replace("{{SCRIPT}}", script)
        head = head.replace("{{REFERRER_META}}", '<meta name="referrer" content="no-referrer">\n'
                            if meta.get("referrer") == "no-referrer" else "")
        head = head.replace("{{ROBOTS_META}}", '<meta name="robots" content="noindex">\n'
                            if meta.get("robots") == "noindex" else "")
        head = head.replace("{{JSONLD}}", read(os.path.join(src, "partials", "jsonld.html"))
                            if meta.get("jsonld") == "yes" else "")
        nav = partials["nav.html"].replace("{{NAV_LINKS}}", nav_links(path))
        html = version_page(head + nav + body + partials["footer.html"] + partials["tail.html"], dest, name)
        if "data-proposal" in html and not args.staging:
            die("%s: a data-proposal mark survived into the built page" % name)
        if any(ord(c) > 127 for c in html):
            die("%s: a non-ASCII character in the built page (write it as an entity)" % name)
        for bad in ("{{", "}}", "<!--SP:", "<!--/SP:", "<!--PAGE"):
            if bad in html:
                die("%s: %s left in the built page" % (name, bad))
        if html.count('<main id="main">') != 1:
            die("%s: want exactly one <main id=\"main\">" % name)
        if path in built:
            die("%s: path %s is used twice" % (name, path))
        if path == "/404.html":
            out = os.path.join(dest, "404.html")
        elif path.startswith("/") and path.endswith("/"):
            out = os.path.join(dest, path.strip("/"), "index.html")
        else:
            die("%s: path must be /404.html or end with /" % name)
        write(out, html)
        built.append(path)

    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for p in SITEMAP:
        if p in built:
            lines.append("  <url><loc>%s%s</loc><lastmod>%s</lastmod></url>" % (ORIGIN, p, args.build_date))
        else:
            sys.stderr.write("build: note - no page for %s yet; left out of sitemap.xml\n" % p)
    lines.append("</urlset>")
    write(os.path.join(dest, "sitemap.xml"), "\n".join(lines) + "\n")
    extra = [p for p in built if p not in SITEMAP and p not in NOT_IN_SITEMAP]
    if extra:
        die("pages outside the sitemap list: " + ", ".join(extra))
    print("build: OK - %d pages%s, Security+ link %s, build date %s, scan date %s (%s) -> %s"
          % (len(built), " (STAGING)" if args.staging else "", "set" if url else "not set", args.build_date,
             scan_day or "-", scan_from, dest))
    print("build: pages built: " + " ".join(sorted(built)))
    print("build: versioned addresses: %d url() in assets/site.css; every page's stylesheet, scripts, fonts and images" % css_urls)
    if args.staging:
        print("OPEN WORDS: %d" % open_words)


if __name__ == "__main__":
    main()
