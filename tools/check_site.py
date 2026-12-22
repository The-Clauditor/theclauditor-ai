#!/usr/bin/env python3
"""check_site.py - the static gates for a built theclauditor.ai (G03-G16, G18-G22, G24, G26-G36).

  python3 -B tools/check_site.py --dist dist [--securityplus-url URL]
  python3 -B tools/check_site.py --dist <stage> --src src --ref <10-26 src> --copy <COPY.md> [--zip <zip>] [--report <file>]
  python3 -B tools/check_site.py --zip <zip> --src src --ref <10-26 src> --copy <COPY.md> --report <file>

One line per gate: "Gnn PASS|FAIL|SKIP|INFO - <what>". Exits 1 on any FAIL.
Without --ref, G03's byte check is SKIP; without --copy, the G10 anchors are SKIP; never PASS.
With --zip and no --dist, the zip is unpacked to a temp folder and checked as the build;
G16 then compares it with a fresh build of --src (build date read from its sitemap.xml).
G19-G21 run only with --src, and only once the repository tools exist beside this file.
--securityplus-url names the Security+ link the build was given (G07 then allows its host on
every page, from the footer); beside the source it is read from SECURITYPLUS-URL.txt, and the two must agree.
Redesign (2026-11-09): nine pages and the 404 (/ai-use/ added); G07 allows the hosts the pages link
(github.com and bryankemler.com everywhere, the Security+ host everywhere, the scanners on /proof/,
php.net and wiz.io on /, Anthropic's two hosts on /ai-use/); G11 accepts either approved trustline;
G13 takes / as the 404's canonical; G14 reads the build date from --build-date only; G15 adds
/ai-use/ and the two portraits; G22 reads the sample report's <main> only.
Run 2 (2026-11-20, "The Map"): ten pages in the sitemap (/score/ among them), the two contact result
pages and the 404 outside it. G04 takes the run 2 CSP (form-action 'self' mailto:). G05 takes the four
woff2 of tools/tokens.json and their two OFL texts, the two Atkinson files preloaded on every page.
G06 allows <form> on / and /contact/ (posting to /contact/send) and once on /score/ (autocomplete off).
G08: one executable script ending <head> (theme.js, at most 9,216 bytes; or score.js?v= on /score/),
and one JSON-LD data block on / only. G24 reads its 14 color roles from tools/tokens.json.
G29 the form, G30 the data block, G31 the endpoint (--functions), G32 open words (--staging).
Run 2 fix 6 (2026-11-28): G33 versioned addresses: every load of the stylesheet, a script, a font, an image, the
favicon or the share card from a page, and every url() in site.css, carries ?v=<the first 12 hex of that file's
sha256>, and no built page or site.css names one of those files without it (G05 and G08 read the versioned tags).
G24 allows one animation, Home's byline (B, 2026-11-27): the keyframes rail, orbit and dot-in on transform and opacity
only, each run once on the byline's own selectors and ended within five seconds, and stopped under reduced motion.
Run 2 fix 7 (2026-11-28, run 2.2): G24 also allows Home's map (B, 2026-11-28), and only it: the keyframes map-out and
map-in on transform only, repeating on the map's own selectors, while Home's figure holds the pause control first (a
checkbox, class mapsw, named "Pause motion") and site.css holds both its paused rule and its reduced-motion rule.
Its stem is the one gradient allowed: a dash pattern of the accent and transparent, on .stem only.
FORBIDDEN_CI no longer refuses the old coin word (B removed that clause from GUARDRAILS.md, 2026-11-28).
Home's portrait is the line drawing, portrait-home-line-96/192/288 (jpg and webp); the old photo crops are gone.
Run 2 fix 9 (2026-12-16, run 2.3): Home's portrait is the painted one, portrait-home-paint-96/192/288 (jpg and webp);
the line drawing's six files are gone.
Run 2 fix 10 (2026-12-17, run 2.4; rider clauditor-site-privacy v1.1, C7): eleven pages in the sitemap, /privacy/ the
last (G12-G16 follow; the allowlist is 41 files). G34 the Privacy page, six parts: (a) every built page's footer holds one
/privacy/ link, in nav.foot-links directly after Contact, saying Privacy; (b) /privacy/: one h1, a top block of the h1 and
p.lede only, one p.small.muted (the date line) as the last element of the last section before section.next, no form, img
or table, every href in <main> root-relative, a fragment or mailto:hello@theclauditor.ai (the head's canonical and the
footer's links are the template's), the words "Do Not Track", no square bracket; (c) the in-page list's labels are the
section headings, in order, each pointing at its section; (d) one /privacy/ link after the submit button of the form on /
and on /contact/, the same paragraph on both; (e) on /proof/, the item after "The site is static files on a
content-delivery network:" holds one /privacy/ link; (f) with --privacy-words <file>: its first line is a RULED line and
each of its lines equals the built text that carries it, both sides folded (entities, typographic quotes, dashes, no-break
spaces, white space), the first differing pair named; SKIP without it, never PASS.
Someone You Trust (2026-12-22): twelve pages in the sitemap, /someone-you-trust/ the last (the allowlist is 43 files).
G06 allows that page two <form>s (autocomplete off, no action, no method) and G08 its one script, trust.js?v=. G35
assets/trust.js (at most 32,768 bytes, ASCII, theme.js byte for byte first, then none of the Score's forbidden strings;
with --src: = theme.js and trust-page.js concatenated). G36 the page: no text input has a name, each has autocomplete
off and a length limit, the line saying that nothing typed is saved or sent is there, the seven accounts are in the
HTML, and every step (data-from names its Score question) is word for word on /score/.

The Score (its convoy's Leg 3): G26 assets/score.js (at most 34,048 bytes, ASCII, theme.js byte for byte
first, then none of SCORE_FORBIDDEN; with --src, the four sources concatenated); G27 /score/'s structure
(one form, 55 fieldsets each with a legend, radios only, one polite live region, six meters, two maps
of six lines, no style=); G28 /score/'s words (--sheet <copy sheet or its section 16>: every text segment
of <main>, templates included, is a section 16 string, a pattern line, a number, a bracket token or
punctuation, and every line of its anchors /score/ fence is on the page; SKIP without --sheet).
--ledger names the words ledger (G10's anchors, from its ```anchors <path>``` fences; SKIP without it).
--staging: the build is a staging preview: open words are counted (G32 INFO) and the "[B-SLOT]" inside its
data-proposal="b-slot" element is not a G10 hit. --pending /a/,/b/ (also --pages-pending): while a later leg
has not built those pages yet, a gate whose only findings name them prints "REPORTED (N14)" (not judged);
never passed in a release or by the workflow.
Python 3.9+ standard library only.
"""
import argparse
import datetime
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from html.parser import HTMLParser

TOOLS = os.path.dirname(os.path.realpath(__file__))
BASE = os.path.dirname(TOOLS)

CSP_TARGET = ("default-src 'none'; script-src 'self'; img-src 'self'; style-src 'self'; "
              "font-src 'self'; base-uri 'none'; form-action 'self' mailto:; frame-ancestors 'none'; "
              "upgrade-insecure-requests")
HEADERS_EXPECTED = (
    "/*\n"
    "  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload\n"
    "  Content-Security-Policy: " + CSP_TARGET + "\n"
    "  X-Content-Type-Options: nosniff\n"
    "  X-Frame-Options: DENY\n"
    "  Referrer-Policy: strict-origin-when-cross-origin\n"
    "  Permissions-Policy: camera=(), microphone=(), geolocation=()\n"
    "  Cross-Origin-Opener-Policy: same-origin\n"
    "  Cross-Origin-Resource-Policy: same-origin\n"
    "  ! Access-Control-Allow-Origin\n")
ROBOTS_EXPECTED = "User-agent: *\nAllow: /\nSitemap: https://theclauditor.ai/sitemap.xml\n"
ORIGIN = "https://theclauditor.ai"
REPO_URL = "https://github.com/The-Clauditor/theclauditor-ai"
NAV = [("/services/", "Services"), ("/how-we-work/", "How we work"),
       ("/sample-report/", "Sample report"), ("/proof/", "Proof"), ("/about/", "About")]
PAGES = ["/", "/services/", "/how-we-work/", "/sample-report/", "/about/", "/proof/",
         "/security-policy/", "/contact/", "/ai-use/", "/score/", "/privacy/", "/someone-you-trust/"]      # the sitemap's twelve
RESULT_PAGES = ["/contact/sent/", "/contact/not-sent/"]                 # built, noindex, not in the sitemap
FORM_PAGES = ["/", "/contact/"]                                          # the contact form (R2)
UNCHANGED = [".well-known/security.txt", ".well-known/pgp-key.txt", ".well-known/mta-sts.txt"]
FONTS = ["literata-400.woff2", "literata-600.woff2", "atkinson-400.woff2", "atkinson-700.woff2"]
PRELOAD = ["atkinson-400.woff2", "atkinson-700.woff2"]
OFL = ["OFL-Literata.txt", "OFL-AtkinsonHyperlegibleNext.txt"]
FACES = ["Literata", "Atkinson Hyperlegible Next"]
FAMILY_OK = {"Literata", "Georgia", "serif", "Atkinson Hyperlegible Next", "system-ui", "sans-serif", "inherit"}
RETIRED_FACES = ["Instrument Serif", "Space Grotesk", "Space Mono"]
HOME_IMAGES = ["assets/portrait-home-paint-%s.%s" % (n, x) for n in ("96", "192", "288") for x in ("jpg", "webp")]
PAGE_FILES = {"/": ["index.html"] + HOME_IMAGES, "/404.html": ["404.html"],
              "/about/": ["about/index.html", "assets/portrait-about-420.jpg", "assets/portrait-about-420.webp",
                          "assets/portrait-about-840.jpg", "assets/portrait-about-840.webp"],
              "/score/": ["score/index.html", "assets/score.js"],
              "/someone-you-trust/": ["someone-you-trust/index.html", "assets/trust.js"]}
for _p in PAGES + RESULT_PAGES:
    PAGE_FILES.setdefault(_p, [_p.strip("/") + "/index.html"])
ALLOWLIST = sorted(set(UNCHANGED + [
    "assets/og.jpg", "assets/theme.js", "assets/site.css", "_headers", "robots.txt", "favicon.svg",
    "sitemap.xml"]
    + [f for fs in PAGE_FILES.values() for f in fs] + ["fonts/" + f for f in FONTS + OFL]))
SCANNER_HOSTS = {"securityheaders.com", "developer.mozilla.org", "www.ssllabs.com", "mxtoolbox.com"}
SITE_HOSTS = {"github.com", "bryankemler.com"}          # allowed on every page (none is required)
PAGE_HOSTS = {"/": {"www.php.net", "www.wiz.io", "securityheaders.com"},   # the AI band's sources; the ledger
              "/ai-use/": {"www.anthropic.com", "support.claude.com"}}   # Anthropic's own pages
CREDENTIAL = "CompTIA Security+ \u00b7 former civil trial lawyer"
LEGAL = "Not a law practice. Nothing on this site is legal advice."
OPEN_MARKS = ("data-proposal", "PROOF NEEDED", "B-SLOT")
TRUSTLINES = ("No cookies. No trackers. No third-party requests.",
              "No cookies. No trackers. Nothing here is loaded from anyone else.")
THEME_MAX = 9216              # check-back 3 item 2 (B, 2026-11-20 14:27): was 8192
THEME_FORBIDDEN = ["style", "cookie", "innerHTML", "outerHTML", "insertAdjacentHTML", "document.write",
                   "eval", "Function(", "fetch", "XMLHttpRequest", "sendBeacon", "WebSocket", "import",
                   "http", "setTimeout", "setInterval"]
SCORE_MAX = 34048             # run 2 fix 6, V2 (B's allowance of check-back 18 W15, used for the dark-first theme.js); was 33792, and 32768 before that
SCORE_FORBIDDEN = ["style", "cookie", "innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval",
                   "Function(", "fetch", "XMLHttpRequest", "sendBeacon", "WebSocket", "EventSource", "import",
                   "export", "http", "Storage", "indexedDB", "postMessage", "window.open", "setInterval"]
TRUST = "/someone-you-trust/"
TRUST_MAX = 32768
TRUST_SOURCES = ["static/assets/theme.js", "js/trust-page.js"]
TRUST_SAID = "Nothing you type here is saved or sent; close the page and it\u2019s gone."
SCORE_SOURCES = ["static/assets/theme.js", "js/questions.js", "js/score.module.js", "js/score-page.js"]
FORBIDDEN = ["Enterprise-grade", "gold standard", "etired", "federal trial", "most capable",
             "air-gapped", "HIPAA", "reseller", "our clients", "paying client", "[CONFIRM-", "[B-",
             "{{", "<!--SP:", "fonts.googleapis"]
FORBIDDEN_CI = ["Hardened by hand", "steel", "tempered", "Element 6", "periodic table", "armor"]
# Internal names are never written into this public file. They are read, one literal per line
# (case-insensitive), from these private lists when present; neither is in the repository.
PRIVATE_LISTS = [os.path.join(BASE, "PRIVATE-DENYLIST.txt"),
                 os.path.join(os.path.expanduser("~"), ".config", "clauditor", "denylist.txt")]
# One line the private lists excuse, on one page, named by the sha256 of its text with the white space
# at its ends stripped, so this file holds none of its words: /score/'s partner line, as counsel asked
# for it (orders check-back 32 of 2026-12-16, K6; B's ruling by jury box, fix 8). Any change to the
# line changes its hash and G10 and G19 refuse it again. tools/export_repo.sh holds the same value.
EXCUSED_LINES = {"90edb039b7640a9cc01c70f878544e9dc3843c08ff93dcbab3cfc6e82748cc15": ("/score/", "src/pages/score.html")}


def private_literals():
    found, lits = [], []
    for f in PRIVATE_LISTS:
        if os.path.isfile(f):
            found.append(f)
            with open(f, encoding="utf-8") as fh:
                lits += [l.rstrip("\n") for l in fh if l.strip() and not l.startswith("#")]
    return found, lits
def load_tokens():
    """The 14 color roles, light and dark, from tools/tokens.json (a byte copy of the design's)."""
    with open(os.path.join(TOOLS, "tokens.json"), encoding="utf-8") as fh:
        t = json.load(fh)
    names = ["--" + x["name"] for x in t["color"]["tokens"]]
    return (names, dict(("--" + x["name"], x["value"]["light"]) for x in t["color"]["tokens"]),
            dict(("--" + x["name"], x["value"]["dark"]) for x in t["color"]["tokens"]))


TOKENS, LIGHT, DARK = load_tokens()
TEXT_ON = [("--ink", "--muted", "--accent", "--danger", "--ok"), ("--ground", "--surface", "--raise")]
DROPPED = ["body::before", ".coin3d", ".billet", "gradient(", ".giant", ".nav-pill", ".stamp"] + RETIRED_FACES
SAMPLE_BANNER = ("SAMPLE — Alder & Finch Bookkeeping is a fictional firm. Every finding, name and number "
                 "on this page is illustrative. Real reports are confidential and prepared for one client.")

RESULTS = []
PENDING = set()


def gate(gid, status, what):
    RESULTS.append((gid, status, what))
    print("%s %s — %s" % (gid, status, what), flush=True)


def judge(gid, problems, pending, ok_text):
    """FAIL on any problem; else 'N14' (reported, not judged) when only pending-page findings remain."""
    if problems:
        gate(gid, "FAIL", "; ".join(problems[:8]) + (("; also N14: " + "; ".join(pending[:4])) if pending else ""))
    elif pending:
        gate(gid, "REPORTED", "(N14) not judged: pages a later leg builds: " + "; ".join(pending[:8]))
    else:
        gate(gid, "PASS", ok_text)


def pend(path):
    """True when a finding about this site path (or file) belongs to a page a later leg builds."""
    for p in PENDING:
        if path == p or path in PAGE_FILES.get(p, []):
            return True
    return False


def norm(s):
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def strip_tags(s):
    s = re.sub(r"<head\b.*?</head>", " ", s, flags=re.S | re.I)
    s = re.sub(r"<script\b.*?</script>", " ", s, flags=re.S | re.I)
    s = re.sub(r"<!--.*?-->", " ", s, flags=re.S)
    return norm(re.sub(r"<[^>]+>", "", s))


def sha(b):
    return hashlib.sha256(b).hexdigest()


def rb(path):
    with open(path, "rb") as fh:
        return fh.read()


def rt(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def file_for(dist, path):
    if path == "/404.html":
        return os.path.join(dist, "404.html")
    return os.path.join(dist, path.strip("/"), "index.html") if path != "/" else os.path.join(dist, "index.html")


def path_for(rel):
    if rel == "index.html":
        return "/"
    if rel == "404.html":
        return "/404.html"
    return "/" + rel[:-len("index.html")]


def list_files(root):
    out = []
    for r, dirs, files in os.walk(root):
        dirs.sort()
        for f in sorted(files):
            out.append(os.path.relpath(os.path.join(r, f), root).replace(os.sep, "/"))
    return out


def ids_in(text):
    return set(re.findall(r'\sid="([^"]+)"', text))


def luminance(hx):
    def chan(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = int(hx[1:3], 16), int(hx[3:5], 16), int(hx[5:7], 16)
    return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b)


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


class TagCounter(HTMLParser):
    def __init__(self):
        HTMLParser.__init__(self, convert_charrefs=True)
        self.opens, self.closes = {}, {}

    def handle_starttag(self, tag, attrs):
        self.opens[tag] = self.opens.get(tag, 0) + 1

    def handle_endtag(self, tag):
        self.closes[tag] = self.closes.get(tag, 0) + 1


def parse_copy(copy_text):
    """Titles, descriptions and anchors per path, from the copy of record."""
    meta, path = {}, None
    for line in copy_text.splitlines():
        m = re.match(r"^## §\d+ — .*?`(/[^`]*)`", line)
        if m:
            path = m.group(1)
            meta.setdefault(path, {})
            continue
        if line.startswith("## "):
            path = None
        m = re.match(r"^### 9\.1 `(/404\.html)`", line)
        if m:
            path = "/404.html"
            meta.setdefault(path, {})
            continue
        if path is None:
            continue
        m = re.match(r"^\*\*Title:\*\* `([^`]+)`", line) or re.match(r"^Title `([^`]+)`", line)
        if m:
            meta[path]["title"] = m.group(1)
        m = re.match(r"^\*\*Meta description:\*\* `([^`]+)`", line)
        if m:
            meta[path]["description"] = m.group(1)
    anchors = {}
    for m in re.finditer(r"```anchors (\S+)\n(.*?)\n```", copy_text, re.S):
        anchors[m.group(1)] = [l.strip() for l in m.group(2).splitlines() if l.strip()]
    return meta, anchors


def resource_refs(text, is_css):
    """Every URL that would load a resource: src, srcset, <link href>, url(), @import, poster, data."""
    refs = []
    if is_css:
        refs += re.findall(r"url\(\s*['\"]?([^'\")\s]*)", text)
        refs += re.findall(r"@import\s+(?:url\()?\s*['\"]?([^'\")\s;]+)", text)
        return refs
    refs += re.findall(r"\ssrc\s*=\s*[\"']?([^\"'\s>]*)", text, re.I)
    for v in re.findall(r"\ssrcset\s*=\s*[\"']([^\"']*)", text, re.I):
        refs += [p.strip().split(" ")[0] for p in v.split(",") if p.strip()]
    for tag in re.findall(r"<link\b[^>]*>", text, re.I):
        m = re.search(r"\shref\s*=\s*[\"']?([^\"'\s>]*)", tag, re.I)
        if m:
            refs.append(m.group(1))
    refs += re.findall(r"\sposter\s*=\s*[\"']?([^\"'\s>]*)", text, re.I)
    refs += re.findall(r"\sdata\s*=\s*[\"']?([^\"'\s>]*)", text, re.I)
    for v in re.findall(r"<style\b[^>]*>(.*?)</style>", text, re.S | re.I):
        refs += resource_refs(v, True)
    return refs


# The files a page loads by address, which the build versions (run 2 fix 6, V3).
ASSET_RE = re.compile(r"/(?:assets/[A-Za-z0-9._-]+\.(?:css|js|jpg|webp|png|svg)|fonts/[A-Za-z0-9._-]+\.woff2|favicon\.svg)")


def vtag(dist, path):
    """The ?v= value the build writes for a built file: v=<the first 12 hex of its sha256>."""
    fp = os.path.join(dist, path.lstrip("/"))
    return "v=" + sha(rb(fp))[:12] if os.path.isfile(fp) else "v=(no file)"


def local_ref(u):
    return (u.startswith("/") and not u.startswith("//")) or u.startswith(ORIGIN + "/")


def sp_file_url(args):
    if not args.src:
        return ""
    spf = os.path.join(os.path.dirname(os.path.realpath(args.src)), "SECURITYPLUS-URL.txt")
    return rt(spf).strip() if os.path.isfile(spf) else ""


def main():
    ap = argparse.ArgumentParser(description="Static gates for a built theclauditor.ai.")
    ap.add_argument("--dist")
    ap.add_argument("--src")
    ap.add_argument("--ref")
    ap.add_argument("--copy")
    ap.add_argument("--zip", dest="zip")
    ap.add_argument("--report")
    ap.add_argument("--build-date", dest="build_date")
    ap.add_argument("--securityplus-url", dest="sp_url", default="")
    ap.add_argument("--ledger", help="the words ledger (G10's anchors)")
    ap.add_argument("--staging", action="store_true", help="a staging build: open words are counted, not failed")
    ap.add_argument("--functions", help="the functions/ folder beside the site (G31)")
    ap.add_argument("--sheet", help="the copy sheet, or its section 16 alone (G28, the Score's words)")
    ap.add_argument("--privacy-words", dest="privacy_words", help="the ruled Privacy words, copy/privacy-words.md (G34 (f))")
    ap.add_argument("--pending", "--pages-pending", dest="pending", default="",
                    help="comma list of pages a later leg builds; findings naming only them print N14")
    args = ap.parse_args()
    if not args.dist and not args.zip:
        ap.error("give --dist, --zip, or both")
    PENDING.update(x.strip() for x in args.pending.split(",") if x.strip())

    header = "check_site.py — %s — dist=%s zip=%s src=%s ref=%s ledger=%s staging=%s functions=%s sheet=%s pending=%s" % (
        datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), args.dist or "(from zip)", args.zip or "-",
        args.src or "-", args.ref or "-", args.ledger or "-", "yes" if args.staging else "no",
        args.functions or "-", args.sheet or "-", ",".join(sorted(PENDING)) or "-")
    print(header)
    tmp = tempfile.mkdtemp(prefix="check-site.")
    try:
        dist = args.dist
        if not dist:
            dist = os.path.join(tmp, "unzipped")
            with zipfile.ZipFile(args.zip) as z:
                z.extractall(dist)
        dist = os.path.realpath(dist)
        run_gates(args, dist, tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    fails = sorted({g for g, s, _ in RESULTS if s == "FAIL"})
    n14 = sorted({g for g, s, _ in RESULTS if s == "REPORTED"})
    last = ("ALL GATES PASS" + (" (reported under N14: %s)" % " ".join(n14) if n14 else "")) if not fails \
        else "FAILED: " + " ".join(fails)
    print(last)
    if args.report:
        with open(args.report, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(header + "\n")
            for g, s, w in RESULTS:
                fh.write("%s %s — %s\n" % (g, s, w))
            fh.write(last + "\n")
        print("report: " + args.report)
    sys.exit(1 if fails else 0)


def run_gates(args, dist, tmp):
    files = list_files(dist)
    html_files = [f for f in files if f.endswith(".html")]
    pages = {path_for(f): rt(os.path.join(dist, f)) for f in html_files}
    texts = {p: strip_tags(t) for p, t in pages.items()}
    norms = {p: norm(t) for p, t in pages.items()}
    css_path = os.path.join(dist, "assets", "site.css")
    css = rt(css_path) if os.path.isfile(css_path) else ""
    copy_text = rt(args.copy) if args.copy else ""
    copy_meta, _ = parse_copy(copy_text) if copy_text else ({}, {})
    ledger_text = rt(args.ledger) if args.ledger else ""
    _, anchors = parse_copy(ledger_text) if ledger_text else ({}, {})
    sp_url, sp_clash = args.sp_url.strip(), ""
    file_url = sp_file_url(args)
    if sp_url and file_url and sp_url != file_url:
        sp_clash = "--securityplus-url differs from SECURITYPLUS-URL.txt"
    sp_url = sp_url or file_url
    missing_pages = [p for p in PAGES + RESULT_PAGES + ["/404.html"] if p not in pages]

    # G03 - the unchanged files; no retired art.
    retired = [f for f in files if os.path.basename(f).startswith("coin") or f.endswith("ptable-fragment.webp")]
    if retired:
        gate("G03", "FAIL", "retired files in the build: " + ", ".join(retired))
    elif not args.ref:
        gate("G03", "SKIP", "no --ref: byte check of the 3 unchanged files not run (no coin*/ptable file present)")
    else:
        bad = [f for f in UNCHANGED if not os.path.isfile(os.path.join(dist, f))
               or rb(os.path.join(dist, f)) != rb(os.path.join(args.ref, f))]
        gate("G03", "FAIL" if bad else "PASS",
             ("differ from --ref: " + ", ".join(bad)) if bad else
             "3 unchanged files sha256-equal to --ref; no coin*/ptable file")

    # G04 - _headers.
    hp = os.path.join(dist, "_headers")
    hb = rb(hp) if os.path.isfile(hp) else b""
    problems = []
    if hb.decode("utf-8", "replace") != HEADERS_EXPECTED:
        problems.append("_headers differs from the expected file")
    if b"\r" in hb:
        problems.append("CRLF line endings")
    if hb.count(b"\n") != 10:
        problems.append("%d lines, want 10" % hb.count(b"\n"))
    scan = os.path.join(TOOLS, "scan_live.sh")
    m = re.search(r'^CSP_TARGET="([^"]*)"', rt(scan), re.M) if os.path.isfile(scan) else None
    if not m or m.group(1) != CSP_TARGET:
        problems.append("scan_live.sh CSP_TARGET missing or different")
    if args.ref:
        old = rt(os.path.join(args.ref, "_headers")).splitlines()
        new = hb.decode("utf-8", "replace").splitlines()
        diff = [i for i in range(max(len(old), len(new)))
                if i >= len(old) or i >= len(new) or old[i] != new[i]]
        if len(diff) != 1 or not new[diff[0]].strip().startswith("Content-Security-Policy:"):
            problems.append("diff vs --ref is not the CSP line alone (lines %s)" % diff)
    gate("G04", "FAIL" if problems else "PASS", "; ".join(problems) if problems else
         "_headers = the expected 10 LF lines; CSP = target (form-action 'self' mailto:) = scan_live.sh constant%s"
         % ("; diff vs --ref = the CSP line only" if args.ref else ""))

    # G05 - fonts: exactly the four woff2 and their OFL texts; named, preloaded; no other face.
    problems, pending = [], []
    tok_fonts = []
    with open(os.path.join(TOOLS, "tokens.json"), encoding="utf-8") as fh:
        tok_fonts = sorted(os.path.basename(f["file"]) for f in json.load(fh)["type"]["fonts"])
    if tok_fonts != sorted(FONTS):
        problems.append("FONTS differs from tokens.json: %s" % tok_fonts)
    urls = [u.split("?")[0] for u in re.findall(r"url\(\s*['\"]?([^'\")\s]*)", css)]   # V3: each carries ?v= (G33)
    for u in urls:
        if not u.startswith("/fonts/") or not os.path.isfile(os.path.join(dist, u.lstrip("/"))):
            problems.append("unresolved " + u)
    woff = sorted(f for f in files if f.endswith(".woff2"))
    if woff != sorted("fonts/" + f for f in FONTS):
        problems.append("woff2 files %s, want the four of tokens.json" % woff)
    total = 0
    for f in woff:
        b = rb(os.path.join(dist, f))
        total += len(b)
        if b[:4] != b"wOF2":
            problems.append(f + " is not woff2")
    if total > 204800:
        problems.append("fonts %d bytes, over 204,800" % total)
    for f in FONTS:
        if "/fonts/" + f not in urls:
            problems.append(f + " not named in site.css")
    ofl = sorted(f for f in files if re.match(r"fonts/OFL.*\.txt$", f))
    if ofl != sorted("fonts/" + f for f in OFL):
        problems.append("OFL files %s, want %s" % (ofl, OFL))
    for f in ofl:
        if "SIL OPEN FONT LICENSE Version 1.1" not in rt(os.path.join(dist, f)):
            problems.append(f + " is not the OFL 1.1 text")
    for p, t in pages.items():
        for f in PRELOAD:
            if '<link rel="preload" href="/fonts/%s?%s" as="font" type="font/woff2" crossorigin>' % (f, vtag(dist, "fonts/" + f)) not in t:
                problems.append("%s: %s not preloaded" % (p, f))
    faces = set(re.findall(r"@font-face\s*\{[^}]*font-family:\s*\"?([^\";]+)\"?", css))
    if faces != set(FACES):
        problems.append("@font-face families %s" % sorted(faces))
    for v in re.findall(r"font-family\s*:\s*([^;}]+)", css):
        for fam in v.split(","):
            fam = fam.strip().strip("\"'")
            if fam not in FAMILY_OK:
                problems.append("font family %r" % fam)
    for f in files:
        if f.endswith((".html", ".css", ".js")):
            t = rt(os.path.join(dist, f))
            for face in RETIRED_FACES:
                if face in t:
                    problems.append("%s names %s" % (f, face))
        b = rb(os.path.join(dist, f))
        if b"googleapis" in b or b"gstatic" in b:
            problems.append("googleapis/gstatic in " + f)
    gate("G05", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "4 woff2 (%d bytes) = tokens.json, each named in site.css; atkinson-400/700 preloaded on %d pages; "
         "2 OFL 1.1 texts; faces %s; families only the two and their fallbacks; no retired face; no googleapis/gstatic"
         % (total, len(pages), " + ".join(FACES)))

    # G06 - zero external resource loads; the forms.
    problems = []
    for f in files:
        if f.endswith(".html") or f.endswith(".css"):
            t = rt(os.path.join(dist, f))
            for u in resource_refs(t, f.endswith(".css")):
                if not local_ref(u):
                    problems.append("%s: %s" % (f, u or "(empty)"))
            for tag in ("<iframe", "<object", "<embed"):
                if tag in t.lower():
                    problems.append("%s: %s" % (f, tag))
    for p, t in pages.items():
        forms = re.findall(r"<form\b[^>]*>", t, re.I)
        if p in FORM_PAGES:
            if len(forms) != 1 or 'action="/contact/send"' not in forms[0] or 'method="post"' not in forms[0]:
                problems.append("%s: want one <form action=\"/contact/send\" method=\"post\">, found %s" % (p, forms))
        elif p == "/score/":
            if len(forms) != 1 or 'autocomplete="off"' not in forms[0] or "action=" in forms[0] or "method=" in forms[0]:
                problems.append("/score/: want one <form autocomplete=\"off\"> with no action and no method, found %s" % forms)
        elif p == TRUST:
            if len(forms) != 2 or any('autocomplete="off"' not in f or "action=" in f or "method=" in f for f in forms):
                problems.append("%s: want two <form autocomplete=\"off\"> with no action and no method, found %s" % (p, forms))
        elif forms:
            problems.append("%s: <form" % p)
    gate("G06", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "every src/srcset/link href/url()/@import/poster/data is root-relative or theclauditor.ai; no iframe/object/embed; "
         "<form> only on %s (post to /contact/send)%s" % (" and ".join(p for p in FORM_PAGES if p in pages),
                                                         (" and once on /score/ (autocomplete off)" if "/score/" in pages else "")
                                                         + (" and twice on %s (autocomplete off)" % TRUST if TRUST in pages else "")))

    # G07 - external anchors.
    problems = [sp_clash] if sp_clash else []
    sp_host = re.sub(r"^https://([^/]+).*$", r"\1", sp_url) if sp_url else ""
    seen = {}
    for p, t in pages.items():
        allowed = set(SITE_HOSTS) | PAGE_HOSTS.get(p, set())
        if p == "/proof/":
            allowed |= SCANNER_HOSTS
        if sp_host:
            allowed.add(sp_host)
        for u in re.findall(r"<a\b[^>]*\shref=\"([^\"]+)\"", t):
            if u.startswith("mailto:"):
                if u != "mailto:hello@theclauditor.ai":
                    problems.append("%s: %s" % (p, u))
            elif re.match(r"https?://", u):
                host = re.sub(r"^https?://([^/?#]+).*$", r"\1", u)
                seen.setdefault(p, set()).add(host)
                if host not in allowed or not u.startswith("https://"):
                    problems.append("%s: %s" % (p, u))
    if "/proof/" in pages:
        for h in SCANNER_HOSTS:
            if "https://" + h not in pages["/proof/"]:
                problems.append("/proof/ lacks a %s link" % h)
    listing = "; ".join("%s: %s" % (p, " ".join(sorted(h))) for p, h in sorted(seen.items())) or "none"
    gate("G07", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "external anchors allowed per page; every mail link is mailto:hello@theclauditor.ai; hosts linked: " + listing)

    # G08 - scripts and styles.
    problems = []
    own_js = {"/score/": "assets/score.js", TRUST: "assets/trust.js"}
    for p, t in pages.items():
        if re.search(r"\sstyle\s*=", t, re.I):
            problems.append(p + " style=")
        if re.search(r"<style", t, re.I):
            problems.append(p + " <style")
        tags = re.findall(r"<script\b[^>]*>", t, re.I)
        lds = [x for x in tags if x == '<script type="application/ld+json">']
        execs = [x for x in tags if x not in lds]
        js_file = own_js.get(p, "assets/theme.js")
        tag = '<script src="/%s?%s"></script>' % (js_file, vtag(dist, js_file))
        if len(execs) != 1 or not re.search(re.escape(tag) + r"\n</head>", t):
            problems.append(p + " script is not the single %s tag on the last line of <head>" % tag)
        if len(lds) != (1 if p == "/" else 0):
            problems.append("%s: %d JSON-LD blocks" % (p, len(lds)))
        if re.search(r"<[^>]*\son[a-z]+\s*=", t, re.I):
            problems.append(p + " inline handler")
        if "javascript:" in t.lower():
            problems.append(p + " javascript:")
    for f in files:
        if (f.endswith(".html") or f.endswith(".css")) and "coin" in rt(os.path.join(dist, f)).lower():
            problems.append(f + " mentions coin")
    tj = os.path.join(dist, "assets", "theme.js")
    if os.path.isfile(tj):
        js = rt(tj)
        if len(rb(tj)) > THEME_MAX:
            problems.append("theme.js is %d bytes, over %d" % (len(rb(tj)), THEME_MAX))
        if any(ord(c) > 127 for c in js):
            problems.append("theme.js is not ASCII")
        problems += ["theme.js has " + s for s in THEME_FORBIDDEN if s in js]
    else:
        problems.append("theme.js missing")
    gate("G08", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "%d pages: style= 0, <style 0, one executable script on the last line of <head>, JSON-LD on / only, "
         "no handlers, no javascript:; theme.js %d bytes (cap %d), ASCII, 0 forbidden strings; coin 0"
         % (len(pages), len(rb(tj)), THEME_MAX))

    # G09 - no relative asset paths.
    problems = []
    for p, t in pages.items():
        for u in re.findall(r"\s(?:src|href)=\"([^\"]*)\"", t):
            if not re.match(r"(/|#|https://|mailto:)", u):
                problems.append("%s: %s" % (p, u))
    gate("G09", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "every src/href is root-absolute, #fragment, https:// or mailto:")

    # G10 - forbidden strings, then the anchors from the ledger.
    problems = []
    for p, t in norms.items():
        # check-back 1, item 1: with --staging, only the [B-SLOT] inside its data-proposal="b-slot" element
        tt = re.sub(r'(<[^>]*\sdata-proposal="b-slot"[^>]*>)\s*\[B-SLOT\]', r"\1", t) if args.staging else t
        for s in FORBIDDEN:
            if s in tt:
                problems.append("%s: %s" % (p, s))
        for s in FORBIDDEN_CI:
            if s.lower() in tt.lower():
                problems.append("%s: %s" % (p, s))
        if p != "/proof/" and "Run your own scan" in t:
            problems.append(p + ": Run your own scan")
        if "former litigator" in t.lower():
            problems.append(p + ": the credential phrase that is not for this site")
    plists, plits = private_literals()
    excused = []
    for p, t in norms.items():
        for line in pages[p].split("\n"):
            if EXCUSED_LINES.get(sha(line.strip().encode("utf-8")), ("",))[0] == p:
                t = t.replace(norm(line), " ", 1)
                excused.append(p)
        for i, s in enumerate(plits):
            if s.lower() in t.lower():
                problems.append("%s: private denylist entry %d" % (p, i + 1))
    gate("G10", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "0 forbidden strings across %d pages (%d public, %d case-insensitive, %d private)%s%s; 'Run your own scan' only on /proof/"
         % (len(pages), len(FORBIDDEN), len(FORBIDDEN_CI), len(plits),
            " ([B-SLOT] left to G32: staging)" if args.staging else "",
            "; %d line excused from the private lists by its sha256 (%s)" % (len(excused), ", ".join(excused)) if excused else ""))
    if not plists:
        gate("G10", "INFO", "no private denylist here (as in CI): internal names not checked by this run")
    if not ledger_text:
        gate("G10-anchors", "SKIP", "no --ledger")
    else:
        problems, pending, n = [], [], 0
        for p, lines in sorted(anchors.items()):
            if p not in texts:
                (pending if p in PENDING else problems).append("%s: page not built (%d anchors)" % (p, len(lines)))
                continue
            for line in lines:
                n += 1
                if norm(line) not in texts[p]:
                    problems.append("%s: missing %r" % (p, line))
        judge("G10-anchors", problems, pending, "%d anchor lines from the ledger present on %d pages" % (n, len(anchors)))

    # G11 - required strings.
    req = [("/about/", "nothing on this site is legal advice", False),
           ("/about/", "It is not affiliated with, endorsed by or in partnership with Anthropic.", False),
           ("/how-we-work/", "It is not affiliated with, endorsed by or in partnership with Anthropic.", False),
           ("/proof/", "No affiliation with Anthropic", False),
           ("/", "We assess only systems the client owns or is authorized to control", False),
           ("/", CREDENTIAL, False),
           ("/how-we-work/", "We assess only systems the client owns or is authorized to control", False),
           ("/about/", "former civil trial lawyer", True),
           ("/about/", "valid through June 2029", False),
           ("/proof/", "earned June 2026, valid through June 2029", False),
           # check-back 3 item 4: the repository link left the footer (R22); it lives on / (the ledger) and /proof/
           ("/", 'href="%s"' % REPO_URL, False),
           ("/proof/", 'href="%s"' % REPO_URL, False)]
    problems, pending = [], []
    for p, s, ci in req:
        if p not in pages:
            (pending if p in PENDING else problems).append("%s not built (%s)" % (p, s[:40]))
        elif s.startswith("href="):
            if s not in pages[p]:
                problems.append("%s lacks %s" % (p, s))
        elif (s.lower() not in texts[p].lower()) if ci else (s not in texts[p]):
            problems.append("%s lacks %r" % (p, s))
    if "/sample-report/" in texts and texts["/sample-report/"].count(SAMPLE_BANNER) != 2:
        problems.append("/sample-report/ SAMPLE banner x%d" % texts["/sample-report/"].count(SAMPLE_BANNER))
    for p, t in pages.items():
        foot = re.search(r"<footer\b.*?</footer>", t, re.S)
        ft = foot.group(0) if foot else ""
        if LEGAL not in strip_tags(ft) or 'href="/security-policy/"' not in ft:
            problems.append("%s footer lacks the legal line or the security policy link" % p)
        if sum(1 for s in TRUSTLINES if s in ft) != 1:
            problems.append("%s footer lacks one of the two trustlines" % p)
        for m in re.finditer(r"CompTIA Security\+ · ", texts[p]):
            if not texts[p][m.start():].startswith(CREDENTIAL):
                problems.append("%s: credential line not exact" % p)
    judge("G11", problems, pending,
          "required statements present; every footer carries the legal line and one approved trustline; "
          "the credential line is exact wherever it appears")

    # G12 - links, nav, header and footer.
    problems, pending = [], []
    heads, foots = {}, {}
    for p, t in pages.items():
        for u in re.findall(r"\shref=\"(/[^\"]*)\"", t):
            if u.startswith("//"):
                continue
            target, _, frag = u.partition("#")
            target = target.split("?")[0]
            fp = os.path.join(dist, target.lstrip("/"))
            if target.endswith("/") or os.path.isdir(fp):
                fp = os.path.join(fp, "index.html")
            if not os.path.isfile(fp):
                (pending if pend(target) else problems).append("%s -> %s missing" % (p, u))
            elif frag and frag not in ids_in(rt(fp)):
                problems.append("%s -> %s: no id %s" % (p, u, frag))
        for frag in re.findall(r"\shref=\"#([^\"]*)\"", t):
            if frag not in ids_in(t):
                problems.append("%s -> #%s: no such id" % (p, frag))
        n1 = re.search(r'<ul class="nav-links">(.*?)</ul>', t, re.S)
        n2 = re.search(r'<ul class="menu-links">(.*?)</ul>', t, re.S)
        if not n1 or not n2:
            problems.append(p + ": nav lists missing")
        else:
            if n1.group(1).strip() != n2.group(1).strip():
                problems.append(p + ": the two nav lists differ")
            hrefs = re.findall(r'href="([^"]+)"', n1.group(1))
            if hrefs != [h for h, _ in NAV]:
                problems.append(p + ": nav order " + " ".join(hrefs))
        want = 2 if p in [h for h, _ in NAV] else 0
        got = t.count('aria-current="page"')
        if got != want:
            problems.append("%s: aria-current x%d, want %d" % (p, got, want))
        hd = re.search(r'<a class="skip".*?</header>', t, re.S)
        ft = re.search(r"<footer\b.*?</footer>", t, re.S)
        heads[p] = hd.group(0).replace(' aria-current="page"', "") if hd else ""
        foots[p] = ft.group(0) if ft else ""
        if args.src:
            nav_src = rt(os.path.join(args.src, "partials", "nav.html"))
            if any(seg.strip() and seg not in t for seg in nav_src.split("{{NAV_LINKS}}")):
                problems.append(p + ": header is not partials/nav.html")
            if rt(os.path.join(args.src, "partials", "footer.html")) not in t:
                problems.append(p + ": footer is not partials/footer.html")
    if len(set(heads.values())) > 1:
        problems.append("header markup differs between pages")
    if len(set(foots.values())) > 1:
        problems.append("footer markup differs between pages")
    judge("G12", problems, pending,
          "every internal href resolves (fragments included); nav lists identical and in order; aria-current right; "
          "header and footer identical on %d pages%s" % (len(pages), " and equal to the partials" if args.src else ""))

    # G13 - page basics.
    problems = []
    for p, t in pages.items():
        checks = [('<html lang="en"', 1), ('<meta charset="utf-8">', 1),
                  ('<meta name="viewport" content="width=device-width, initial-scale=1">', 1),
                  ('<main id="main">', 1)]
        for s, want in checks:
            if t.count(s) != want:
                problems.append("%s: %s x%d" % (p, s, t.count(s)))
        if not re.search(r"<head>\n<meta charset=\"utf-8\">\n", t):
            problems.append(p + ": charset is not the first line of <head>")
        ref = '<meta charset="utf-8">\n<meta name="referrer" content="no-referrer">\n'
        if (p == "/score/") != (ref in t) or t.count('name="referrer"') != (1 if p == "/score/" else 0):
            problems.append(p + ": referrer meta (on /score/ only, right after charset)")
        if t.count('<meta name="robots" content="noindex">') != (1 if p in RESULT_PAGES else 0) \
                or t.count('name="robots"') != (1 if p in RESULT_PAGES else 0):
            problems.append(p + ": robots noindex (on the two result pages only)")
        if len(re.findall(r"<h1[\s>]", t)) != 1:
            problems.append(p + ": h1 count")
        title = re.search(r"<title>(.*?)</title>", t, re.S)
        desc = re.search(r'<meta name="description" content="([^"]*)">', t)
        title = html.unescape(title.group(1)) if title else ""
        desc = html.unescape(desc.group(1)) if desc else ""
        cm = copy_meta.get(p, {})
        if cm.get("title") and title != cm["title"]:
            problems.append("%s: title %r != COPY" % (p, title))
        if cm.get("description") and desc != cm["description"]:
            problems.append("%s: description != COPY" % p)
        if not title or not desc:
            problems.append(p + ": title or description empty")
        if '<link rel="canonical" href="%s%s">' % (ORIGIN, "/" if p == "/404.html" else p) not in t:
            problems.append(p + ": canonical")
        for prop in ("og:title", "og:description", "og:url", "og:image"):
            if '<meta property="%s" content="' % prop not in t:
                problems.append("%s: %s" % (p, prop))
        body = re.search(r"<body[^>]*>\s*(<[^>]+>)", t)
        if not body or body.group(1) != '<a class="skip" href="#main">':
            problems.append(p + ": skip link not first in <body>")
        for img in re.findall(r"<img\b[^>]*>", t):
            if not re.search(r"\salt=", img):
                problems.append(p + ": img without alt")
        if t.count("<details") != len(re.findall(r"<details[^>]*>\s*<summary", t)):
            problems.append(p + ": details without summary")
    gate("G13", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "%d pages: lang, charset first, viewport, one h1, one main, title + description%s, canonical, og:*, "
         "skip link first, img alt, details summary; referrer meta on /score/ only; noindex on the two result pages only"
         % (len(pages), " = COPY" if copy_text else ""))

    # G14 - sitemap, robots, 404.
    problems, pending = [], []
    sm = rt(os.path.join(dist, "sitemap.xml")) if os.path.isfile(os.path.join(dist, "sitemap.xml")) else ""
    locs = re.findall(r"<loc>([^<]*)</loc>", sm)
    mods = set(re.findall(r"<lastmod>([^<]*)</lastmod>", sm))
    want = [ORIGIN + p for p in PAGES]
    extra = sorted(set(locs) - set(want))
    lacking = sorted(set(want) - set(locs))
    if extra:
        problems.append("sitemap lists %s" % extra)
    for l in lacking:
        (pending if l[len(ORIGIN):] in PENDING else problems).append("sitemap lacks " + l[len(ORIGIN):])
    bd = args.build_date
    if len(mods) != 1 or (bd and mods != {bd}) or not all(re.fullmatch(r"\d{4}-\d{2}-\d{2}", x) for x in mods):
        problems.append("lastmod %s, build date %s" % (sorted(mods), bd))
    bd = bd or (sorted(mods)[0] if len(mods) == 1 else None)
    rob = rb(os.path.join(dist, "robots.txt")) if os.path.isfile(os.path.join(dist, "robots.txt")) else b""
    if rob.decode("utf-8", "replace") != ROBOTS_EXPECTED:
        problems.append("robots.txt differs from the expected file")
    if "/404.html" not in pages:
        (pending if "/404.html" in PENDING else problems).append("404.html missing")
    judge("G14", problems, pending, "sitemap.xml: the %d pages, lastmod %s; robots.txt as expected; 404.html present"
          % (len(PAGES), bd))

    # G15 - the file allowlist.
    litter = [f for f in files if re.search(r"(^|/)(\.DS_Store|__MACOSX|\._|\.smbdelete)", f)]
    extra = sorted(set(files) - set(ALLOWLIST))
    lacking = sorted(set(ALLOWLIST) - set(files))
    problems = (["extra: %s" % extra] if extra else []) + (["litter: %s" % litter] if litter else [])
    problems += ["missing: " + f for f in lacking if not pend(f)]
    judge("G15", problems, ["missing (pending): " + " ".join(f for f in lacking if pend(f))] if any(pend(f) for f in lacking) else [],
          "%d files = the %d-file allowlist exactly" % (len(files), len(ALLOWLIST)))

    # G16 - the zip.
    if not args.zip:
        gate("G16", "SKIP", "no --zip")
    else:
        g16(args, dist, tmp, sp_url)

    # G18 - HTML parses; containers balance.
    problems = []
    for p, t in pages.items():
        tc = TagCounter()
        try:
            tc.feed(t)
            tc.close()
        except Exception as e:  # html.parser rarely raises; any raise is a FAIL
            problems.append("%s: %s" % (p, e))
            continue
        for tg in ("section", "div", "table", "details", "ul", "ol", "main", "nav", "footer", "header", "form",
                   "fieldset", "figure", "svg"):
            if tc.opens.get(tg, 0) != tc.closes.get(tg, 0):
                problems.append("%s: <%s> %d open, %d closed" % (p, tg, tc.opens.get(tg, 0), tc.closes.get(tg, 0)))
    gate("G18", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "%d pages parse; section/div/table/details/ul/ol/main/nav/footer/header/form/fieldset/figure/svg balanced"
         % len(pages))
    tidy = shutil.which("tidy")
    if tidy:
        noisy = []
        for f in html_files:
            r = subprocess.run([tidy, "-q", "-e", "-utf8", os.path.join(dist, f)], capture_output=True, text=True)
            errs = [l for l in r.stderr.splitlines() if "Error:" in l]
            if errs:
                noisy.append("%s (%d)" % (f, len(errs)))
        ver = subprocess.run([tidy, "-v"], capture_output=True, text=True).stdout.strip().splitlines()
        ver = ver[0] if ver else tidy
        gate("G18", "INFO", "%s reports errors in: %s (a pre-HTML5 tidy flags nav/main/details itself)"
             % (ver, ", ".join(noisy)) if noisy else "%s: warnings only" % ver)

    g19_g21(args, tmp)

    # G22 - the sample report.
    if "/sample-report/" not in texts:
        judge("G22", [] if "/sample-report/" in PENDING else ["/sample-report/ not built"],
              ["/sample-report/ not built yet"] if "/sample-report/" in PENDING else [], "")
    else:
        mn = re.search(r'<main id="main">.*?</main>', pages["/sample-report/"], re.S)
        t = strip_tags(mn.group(0)) if mn else ""
        doms = set(re.findall(r"(?<![\w.@-])((?:[a-z0-9-]+\.)+[a-z]{2,})(?![\w-])", t))
        problems = sorted(doms - {"alderfinch.example", "theclauditor.ai"})
        n_fic, n_sam, n_par = t.lower().count("fictional"), t.count("SAMPLE"), t.count("(sample)")
        ok = not problems and n_fic >= 2 and n_sam >= 2 and n_par >= 4
        gate("G22", "PASS" if ok else "FAIL", "<main> only: domains %s; fictional x%d; SAMPLE x%d; (sample) x%d%s"
             % (sorted(doms), n_fic, n_sam, n_par, (" — other domains: %s" % problems) if problems else ""))

    g24(css, pages)
    g26(args, dist)
    g27(pages)
    g28(args, pages)
    g29(pages)
    g30(pages, texts, dist)
    g31(args, dist)
    g32(args, pages)
    g33(pages, css, dist, files)
    g34(args, pages)
    g35(args, dist)
    g36(pages)
    if missing_pages:
        gate("INFO", "INFO", "pages not in this build: " + ", ".join(missing_pages))


def g26(args, dist):
    """The Score's script: the cap, ASCII, theme.js first byte for byte, then no forbidden string."""
    sj, tj = os.path.join(dist, "assets", "score.js"), os.path.join(dist, "assets", "theme.js")
    if not os.path.isfile(sj):
        judge("G26", [] if pend("/score/") else ["assets/score.js missing"],
              ["assets/score.js not built yet"] if pend("/score/") else [], "")
        return
    b, theme = rb(sj), rb(tj) if os.path.isfile(tj) else b""
    problems = []
    if len(b) > SCORE_MAX:
        problems.append("score.js is %d bytes, over %d" % (len(b), SCORE_MAX))
    if any(c > 127 for c in b):
        problems.append("score.js is not ASCII")
    if not theme or not b.startswith(theme):
        problems.append("score.js does not begin with assets/theme.js byte for byte")
    rest = b[len(theme):].decode("ascii", "replace")
    hits = [s for s in SCORE_FORBIDDEN if s in rest]
    if hits:
        problems.append("after the theme.js prefix: " + ", ".join(hits))
    src_note = ""
    if args.src:
        parts = [os.path.join(args.src, f) for f in SCORE_SOURCES]
        if all(os.path.isfile(f) for f in parts):
            if b"\n".join(rb(f) for f in parts) != b:
                problems.append("score.js is not the four sources concatenated (theme.js, questions.js, score.module.js, score-page.js)")
            src_note = "; = the four sources concatenated"
        else:
            problems.append("a source of score.js is missing under --src")
    gate("G26", "FAIL" if problems else "PASS", "; ".join(problems) if problems else
         "assets/score.js %d bytes (cap %d), ASCII, begins with theme.js (%d bytes) byte for byte, then 0 of %d forbidden strings%s; sha256 %s"
         % (len(b), SCORE_MAX, len(theme), len(SCORE_FORBIDDEN), src_note, sha(b)))


def g35(args, dist):
    """Someone You Trust's script: the cap, ASCII, theme.js first byte for byte, then no forbidden string."""
    pj, tj = os.path.join(dist, "assets", "trust.js"), os.path.join(dist, "assets", "theme.js")
    if not os.path.isfile(pj):
        judge("G35", [] if pend(TRUST) else ["assets/trust.js missing"],
              ["assets/trust.js not built yet"] if pend(TRUST) else [], "")
        return
    b, theme = rb(pj), rb(tj) if os.path.isfile(tj) else b""
    problems = []
    if len(b) > TRUST_MAX:
        problems.append("trust.js is %d bytes, over %d" % (len(b), TRUST_MAX))
    if any(c > 127 for c in b):
        problems.append("trust.js is not ASCII")
    if not theme or not b.startswith(theme):
        problems.append("trust.js does not begin with assets/theme.js byte for byte")
    rest = b[len(theme):].decode("ascii", "replace")
    hits = [s for s in SCORE_FORBIDDEN if s in rest]
    if hits:
        problems.append("after the theme.js prefix: " + ", ".join(hits))
    src_note = ""
    if args.src:
        parts = [os.path.join(args.src, f) for f in TRUST_SOURCES]
        if not all(os.path.isfile(f) for f in parts):
            problems.append("a source of trust.js is missing under --src")
        elif b"\n".join(rb(f) for f in parts) != b:
            problems.append("trust.js is not theme.js and trust-page.js concatenated (run tools/build-trust.sh)")
        src_note = "; = the two sources concatenated"
    judge("G35", problems, [], "assets/trust.js %d bytes (cap %d), ASCII, begins with theme.js (%d bytes) byte for byte, "
          "then 0 of %d forbidden strings%s; sha256 %s" % (len(b), TRUST_MAX, len(theme), len(SCORE_FORBIDDEN), src_note, sha(b)))


def g36(pages):
    """Someone You Trust: what is typed there has nowhere to go, the page says so, and its steps are the Score's own words."""
    t = pages.get(TRUST)
    if t is None:
        judge("G36", [] if pend(TRUST) else ["%s not built" % TRUST], ["%s not built yet" % TRUST] if pend(TRUST) else [], "")
        return
    problems, pending = [], []
    inputs = re.findall(r"<input\b[^>]*>", t)
    typed = [i for i in inputs if 'type="radio"' not in i]
    for i in typed:
        if 'type="text"' not in i or 'autocomplete="off"' not in i or not re.search(r'\smaxlength="\d+"', i) or re.search(r"\sname=", i):
            problems.append("want type=text, autocomplete off, a maxlength and no name: " + i)
    if len(typed) != 2 or re.search(r"<(textarea|select)\b", t):
        problems.append("%d typed inputs, want 2, and no textarea or select" % len(typed))
    if TRUST_SAID not in html.unescape(re.sub(r"\s+", " ", t)):
        problems.append("the page does not say: " + TRUST_SAID)
    accounts = re.findall(r'<section data-account="([a-z]+)">', t)
    if len(accounts) != 7 or len(set(accounts)) != 7:
        problems.append("%d accounts in the page's list, want 7" % len(set(accounts)))
    said = lambda x: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", x))).strip()
    steps = re.findall(r'<(li|p)\b[^>]*\sdata-from="([^"]+)"[^>]*>(.*?)</\1>', t, re.S)
    score = pages.get("/score/")
    if not steps:
        problems.append("no step names the Score question it comes from (data-from)")
    if score is None:
        pending.append("/score/ not in this build, so the steps are not compared")
    else:
        there = said(score)
        problems += ["%s: not the Score's words" % q for _, q, words in steps if said(words) not in there]
    if t.count('href="/score/"') < 1:
        problems.append("no link to /score/")
    judge("G36", problems, pending, "%s: 2 typed inputs (no name, autocomplete off, a length limit), %d radios, no textarea; it says "
          "that nothing typed is saved or sent; 7 accounts in the HTML; %d steps, each word for word on /score/; links to /score/"
          % (TRUST, len(inputs) - len(typed), len(steps)))


def g27(pages):
    """/score/'s structure."""
    t = pages.get("/score/")
    if t is None:
        judge("G27", [] if pend("/score/") else ["/score/ not built"], ["/score/ not built yet"] if pend("/score/") else [], "")
        return
    problems = []
    forms = re.findall(r"<form\b[^>]*>", t)
    if len(forms) != 1 or 'autocomplete="off"' not in forms[0] or "action=" in forms[0] or "method=" in forms[0]:
        problems.append("forms %s" % forms)
    fs = re.findall(r"<fieldset\b[^>]*>", t)
    dq = [f for f in fs if "data-q=" in f]
    with_legend = len(re.findall(r"<fieldset\b[^>]*>\s*<legend>", t))
    if len(fs) != 55 or len(dq) != 54 or with_legend != 55:
        problems.append("fieldsets %d (data-q %d, with a legend first %d), want 55 (54, 55)" % (len(fs), len(dq), with_legend))
    inputs = re.findall(r"<input\b[^>]*>", t)
    if not inputs or any('type="radio"' not in i for i in inputs):
        problems.append("an <input> that is not type=\"radio\"")
    if t.count('aria-live="polite"') != 1 or t.count("aria-live") != 1:
        problems.append("aria-live x%d (polite x%d), want one polite" % (t.count("aria-live"), t.count('aria-live="polite"')))
    if t.count("<meter") != 6:
        problems.append("<meter x%d, want 6" % t.count("<meter"))
    maps = re.findall(r'<svg class="map"[^>]*>.*?</svg>', t, re.S)
    if len(maps) != 2 or any('role="img"' not in m.split(">", 1)[0] or m.count("<line") != 6 for m in maps):
        problems.append("maps %d, lines %s" % (len(maps), [m.count("<line") for m in maps]))
    if re.search(r"\sstyle\s*=", t):
        problems.append("style=")
    judge("G27", problems, [], "/score/: one <form autocomplete=\"off\"> (no action, no method); 55 fieldsets (54 questions + the "
          "track picker), each opening with its legend; %d inputs, all radios; one aria-live=\"polite\"; 6 meters; 2 maps "
          "(role=\"img\"), 6 lines each; no style=" % len(inputs))


class Segments(HTMLParser):
    """Text segments: a block element (every tag but the inline ones) starts and ends a segment."""
    INLINE = {"a", "strong", "em", "b", "i", "abbr", "q"}

    def __init__(self):
        HTMLParser.__init__(self, convert_charrefs=True)
        self.out, self.buf = [], []

    def flush(self):
        s = re.sub(r"\s+", " ", "".join(self.buf)).strip()
        if s:
            self.out.append(s)
        self.buf = []

    def handle_starttag(self, tag, attrs):
        if tag not in self.INLINE:
            self.flush()

    def handle_endtag(self, tag):
        if tag not in self.INLINE:
            self.flush()

    def handle_data(self, data):
        self.buf.append(data)


def fold(s):
    return re.sub(r"\s+", " ", s.replace("‘", "'").replace("’", "'")
                  .replace("“", '"').replace("”", '"')).strip()


def g28(args, pages):
    """/score/'s words: every segment of <main> traced to section 16 of the signed sheet (N13 folding)."""
    if not args.sheet:
        gate("G28", "SKIP", "no --sheet (the Score's words are checked beside the sheet only)")
        return
    t = pages.get("/score/")
    if t is None:
        judge("G28", [] if pend("/score/") else ["/score/ not built"], ["/score/ not built yet"] if pend("/score/") else [], "")
        return
    sys.path.insert(0, TOOLS)
    import gen_score
    try:
        model = gen_score.parse(args.sheet)
    except (gen_score.SheetError, OSError) as e:
        gate("G28", "FAIL", "the sheet does not parse: %s" % str(e)[:160])
        return
    S = model["strings"]
    never = set(model["retired"]) | set(model["klines"]) | {"CORE-H", "CORE-S", "NODES-H", "NODES-S", "RETIRED", "TJ1", "TJ2"}
    known = set(fold(v["text"]) for k, v in S.items() if k not in never)
    for tr in model["tracks"].values():
        for sec in tr["sections"]:
            known |= {fold(sec["label"]), fold(sec["question"])}
        for q in tr["questions"]:
            known |= {fold(q["text"]), fold(q["why"])} | set(fold(o[2]) for o in q["options"])
            if q["na"]:
                known.add(fold(q["na_label"]))
    pats = []
    for k in ("P05", "P07", "P13b", "P15", "P25", "P26", "HS2", "HS3", "DL2", "GD1", "B16", "X20", "MA2", "MA3", "MA4"):
        if k in S and k not in never:
            x = fold(S[k]["text"])
            if k in ("MA2", "MA3", "MA4"):
                x = re.escape(x[:x.index(": ") + 2]) + ".+"
            else:
                x = re.escape(x)
                x = re.sub(r"[0-9]+", r"[0-9]+", x)
                for a, b in (("<code>", "[a-z0-9-]{1,32}"), ("<Section>", ".+"), ("\\{total\\}", "[0-9]+"),
                             ("\\{band\\}", ".+"), ("\\{total}", "[0-9]+"), ("\\{band}", ".+")):
                    x = x.replace(re.escape(a) if a.startswith("<") else a, b)
            pats.append(re.compile("^" + x + "$"))
    main = re.search(r'<main id="main">(.*?)</main>', t, re.S)
    seg = Segments()
    seg.feed(main.group(1) if main else "")
    seg.close()
    punct = re.compile(r"^[\s\"':;,.()\[\]·—–→-]+$")
    bracket = re.compile(r"^\[([0-9]+|%s)\]$" % "|".join(re.escape(k) for k in sorted(known, key=len, reverse=True)))
    unmatched = []
    for s in seg.out:
        f = fold(s)
        if f in known or re.fullmatch(r"[0-9]+", f) or punct.match(f) or bracket.match(f) or any(p.match(f) for p in pats):
            continue
        unmatched.append(f)
    m = re.search(r"```anchors /score/\n(.*?)\n```", rt(args.sheet), re.S)
    anchors = [l.strip() for l in m.group(1).splitlines() if l.strip()] if m else []
    text = fold(strip_tags(t))
    missing = [a for a in anchors if fold(a) not in text]
    problems = (["unmatched %r" % u[:90] for u in unmatched[:6]] + ["anchor missing %r" % a[:60] for a in missing]
                + ([] if anchors else ["no anchors /score/ fence in the sheet"]))
    gate("G28", "FAIL" if problems else "PASS",
         "; ".join(problems) + "; %d unmatched" % len(unmatched) if problems else
         "/score/ <main>, templates included: %d text segments, each a section 16 string (sha256 %s), a pattern line, a number, "
         "a bracket token or punctuation; %d of %d anchors present; 0 unmatched" % (len(seg.out), model["sha256"], len(anchors) - len(missing), len(anchors)))


ATTR_RE = re.compile(r'([a-zA-Z0-9-]+)(?:="([^"]*)")?')


def attrs(tag):
    inner = re.sub(r"^<\w+|/?>$", "", tag)
    return dict((k, v if v is not None else "") for k, v in ATTR_RE.findall(inner))


def g29(pages):
    """The contact form: the same fields on / and /contact/, each labelled; the hidden helpers."""
    problems, pending, sigs = [], [], {}
    want = {"name": ("text", True), "email": ("email", True), "for": ("radio", True), "message": ("textarea", False),
            "urgent": ("checkbox", False), "website": ("text", False), "t": ("hidden", False),
            "score": ("hidden", False)}
    for p in FORM_PAGES:
        if p not in pages:
            (pending if p in PENDING else problems).append(p + " not built")
            continue
        m = re.search(r'<form class="form" action="/contact/send" method="post">(.*?)</form>', pages[p], re.S)
        if not m:
            problems.append(p + ": the form is missing")
            continue
        body = m.group(1)
        labels_for = set(re.findall(r'<label for="([^"]+)"', body))
        wrapped = re.findall(r'<label class="ch[^"]*"><input\b[^>]*>', body)
        fields = []
        for tag in re.findall(r"<(?:input|textarea)\b[^>]*>", body):
            a = attrs(tag)
            kind = "textarea" if tag.startswith("<textarea") else a.get("type", "text")
            fields.append((a.get("name", ""), kind, "required" in a, a))
            labelled = a.get("id") in labels_for or any(tag in w for w in wrapped) or kind == "hidden"
            if not labelled:
                problems.append("%s: %s has no label" % (p, a.get("name")))
        names = {}
        for n, kind, req, a in fields:
            names.setdefault(n, set()).add((kind, req))
        for n, (kind, req) in want.items():
            if names.get(n) != {(kind, req)}:
                problems.append("%s: field %s is %s, want %s%s" % (p, n, sorted(names.get(n, [])), kind,
                                                                   " required" if req else ""))
        extra = sorted(set(names) - set(want))
        if extra:
            problems.append("%s: other fields %s" % (p, extra))
        radios = sorted(a.get("value") for n, k, r, a in fields if n == "for")
        if radios != ["business", "family", "other"]:
            problems.append("%s: for = %s" % (p, radios))
        urg = [a for n, k, r, a in fields if n == "urgent"]
        if not urg or urg[0].get("value") != "yes":
            problems.append(p + ": urgent value")
        hp = [a for n, k, r, a in fields if n == "website"]
        if not hp or hp[0].get("data-1p-ignore") is None or hp[0].get("data-lpignore") != "true" \
                or hp[0].get("autocomplete") != "off" or hp[0].get("tabindex") != "-1" \
                or '<label for="%s">Leave this empty</label>' % hp[0].get("id") not in body \
                or not re.search(r'<div class="hp">\s*<label for="%s">' % re.escape(hp[0].get("id", "")), body):
            problems.append(p + ": the honeypot (label, data-1p-ignore, data-lpignore, autocomplete off, tabindex -1, class hp)")
        for n, k, r, a in fields:
            if n == "name" and a.get("autocomplete") != "name":
                problems.append(p + ": name autocomplete")
            if n == "email" and (a.get("autocomplete") != "email" or not a.get("aria-describedby")):
                problems.append(p + ": email autocomplete or help")
        sigs[p] = sorted((n, k, r, a.get("value", "")) for n, k, r, a in fields)
    if len(set(map(str, sigs.values()))) > 1:
        problems.append("the forms on / and /contact/ differ")
    judge("G29", problems, pending, "the form on %s: name, email, for (3 tiles), message, urgent; required on 3; "
          "every field labelled; honeypot 'website' with its label and attributes; hidden t and score; the forms are identical"
          % " and ".join(sigs))


def g30(pages, texts, dist):
    """The one JSON-LD block: on / only; a ProfessionalService with a Person; nothing the pages don't say."""
    problems, pending = [], []
    if "/" not in pages:
        judge("G30", ["/ not built"], [], "")
        return
    blocks = re.findall(r'<script type="application/ld\+json">\n(.*?)\n</script>', pages["/"], re.S)
    if len(blocks) != 1:
        judge("G30", ["/ has %d JSON-LD blocks" % len(blocks)], [], "")
        return
    try:
        data = json.loads(blocks[0])
    except ValueError as e:
        judge("G30", ["JSON-LD does not parse: %s" % e], [], "")
        return
    alltext = " ".join(texts.values())
    hrefs = set()
    for t in pages.values():
        hrefs |= set(re.findall(r'\shref="([^"]+)"', t))
    found = {"ProfessionalService": data.get("@type") == "ProfessionalService", "Person": False}
    n = [0]

    def walk(o):
        if isinstance(o, dict):
            if o.get("@type") == "Person":
                found["Person"] = True
            for k, v in o.items():
                if k.startswith("@"):
                    continue
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
        elif isinstance(o, str):
            n[0] += 1
            if re.match(r"https?://", o):
                path = o[len(ORIGIN):] if o.startswith(ORIGIN + "/") else None
                if not (o in hrefs or (path is not None and path in hrefs)):
                    problems.append("address not linked by the pages: " + o)
            elif "@" in o and " " not in o:
                if "mailto:" + o not in hrefs:
                    problems.append("mail address not linked: " + o)
                if o not in alltext:
                    problems.append("mail address not on the pages: %r" % o)
            elif o not in alltext:
                problems.append("text not on the pages: %r" % o)
    walk(data)
    for k, v in found.items():
        if not v:
            problems.append("no " + k)
    judge("G30", problems, pending, "one JSON-LD block on /: a ProfessionalService with a Person; %d values, each on the "
          "pages; every address one the pages link" % n[0])


def g31(args, dist):
    """The endpoint's source (Leg 3 writes it): the header constant equals _headers; one outside host."""
    if not args.functions:
        gate("G31", "SKIP", "no --functions")
        return
    f = os.path.join(args.functions, "contact", "send.js")
    if not os.path.isfile(f):
        gate("G31", "FAIL", "functions/contact/send.js missing")
        return
    js, problems = rt(f), []
    m = re.search(r"// HEADERS START\n(.*?)\n\s*// HEADERS END", js, re.S)
    pairs = re.findall(r'\[\s*"([^"]+)",\s*"([^"]*)"\s*\]', m.group(1)) if m else []
    # Check-back 1 item 14: only the indented "Name: value" lines of the built _headers; a "!" line
    # is a header the Function never sets.
    hfile = os.path.join(dist, "_headers")
    htext = rt(hfile) if os.path.isfile(hfile) else HEADERS_EXPECTED
    want, removed = [], []
    for line in htext.splitlines():
        if not line[:1].isspace() or not line.strip():
            continue
        line = line.strip()
        if line.startswith("!"):
            removed.append(line[1:].strip())
            continue
        k, _, v = line.partition(":")
        want.append((k.strip(), v.strip()))
    if not m:
        problems.append("no // HEADERS START ... // HEADERS END block")
    elif pairs != want:
        problems.append("the header constant (between // HEADERS START and // HEADERS END) differs from _headers")
    for k in removed:
        if re.search(r'"%s"' % re.escape(k), js, re.I):
            problems.append("sets %s, which _headers removes" % k)
    if not re.search(r"^export async function onRequest\(", js, re.M):
        problems.append("no onRequest handler")
    hosts = set(re.findall(r"https?://([A-Za-z0-9.-]+)", js)) - {"api.resend.com"}
    if hosts:
        problems.append("names hosts %s" % sorted(hosts))
    for bad in ("Set-Cookie", "eval", "http://"):
        if bad in js:
            problems.append("holds %s" % bad)
    gate("G31", "FAIL" if problems else "PASS", "; ".join(problems) if problems else
         "send.js: the header constant = _headers (%d lines, %d removed and never set); no host but api.resend.com; "
         "no Set-Cookie, eval or http://" % (len(want), len(removed)))


def g32(args, pages):
    """Open words: counted on a staging build; none in a release."""
    marks = {}
    for p, t in pages.items():
        for kind in re.findall(r'data-proposal="([^"]+)"', t):
            marks.setdefault(kind, []).append(p)
    proof = sum(t.count("PROOF NEEDED") for t in pages.values())
    bslot = sum(t.count("B-SLOT") for t in pages.values())
    n = sum(len(v) for v in marks.values())
    detail = "; ".join("%s x%d (%s)" % (k, len(v), " ".join(sorted(set(v)))) for k, v in sorted(marks.items()))
    what = "OPEN WORDS %d — %s; PROOF NEEDED x%d; B-SLOT x%d" % (n, detail or "none", proof, bslot)
    if args.staging:
        gate("G32", "INFO", what)
    else:
        gate("G32", "FAIL" if (n or proof or bslot) else "PASS", what if (n or proof or bslot) else "0 open words")


def g33(pages, css, dist, files):
    """Versioned addresses (run 2 fix 6, V3): every <link href>, <script src>, <img>/<source> src and srcset and
    og:image content on a page, and every url() in site.css, that names the stylesheet, a script, a font, an image, the
    favicon or the share card carries ?v=<the first 12 hex of that file's sha256>; and no built page or site.css names
    one of those files anywhere without its ?v= (a grep of the whole text)."""
    problems, n = [], 0

    def check(where, u):
        local = u[len(ORIGIN):] if u.startswith(ORIGIN + "/") else u
        path, _, q = local.partition("?")
        if not ASSET_RE.fullmatch(path):
            return 0
        want = vtag(dist, path)
        if q != want:
            problems.append("%s: %s (want ?%s)" % (where, u, want))
        return 1
    for p, t in sorted(pages.items()):
        for tag in re.findall(r"<(?:link|script|img|source|meta)\b[^>]*>", t, re.I):
            for attr, val in re.findall(r'\s(href|src|srcset|content)="([^"]*)"', tag):
                for u in ([x.strip().split(" ")[0] for x in val.split(",") if x.strip()] if attr == "srcset" else [val]):
                    n += check(p, u)
    for u in re.findall(r"url\(\s*['\"]?([^'\")\s]*)", css):
        n += check("assets/site.css", u)
    bare = re.compile(r"(?:%s)?(%s)(?![A-Za-z0-9._?-])" % (re.escape(ORIGIN), ASSET_RE.pattern))
    for f in files:
        if f.endswith(".html") or f == "assets/site.css":
            for m in bare.finditer(rt(os.path.join(dist, f))):
                problems.append("%s: %s without its ?v=" % (f, m.group(1)))
    gate("G33", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "%d loads of the stylesheet, scripts, fonts, images, favicon and share card (pages and site.css), each "
         "?v=<its file's first 12 hex>; no unversioned address in any built page or site.css" % n)


PRIVACY = "/privacy/"
PV_A = re.compile(r'<a\b[^>]*\shref="/privacy/"[^>]*>')
PROOF_SITE = "The site is static files on a content-delivery network:"
RULED_RE = re.compile(r"^PRIVACY PAGE: RULED [0-9]{4}-[0-9]{2}-[0-9]{2} by B$")


def fold34(s):
    """G34 (f)'s fold, applied to both sides: entities unescaped; typographic apostrophes and quotes to straight ones;
    en and em dashes to a hyphen; a no-break space to a space; runs of white space to one space; ends trimmed."""
    s = html.unescape(s)
    for a, b in (("\u2018", "'"), ("\u2019", "'"), ("\u201c", '"'), ("\u201d", '"'), ("\u2013", "-"), ("\u2014", "-"),
                 ("\u00a0", " ")):
        s = s.replace(a, b)
    return re.sub(r"\s+", " ", s).strip()


def text34(frag):
    """An element's words: its tags removed to nothing (so "Privacy</a>." stays "Privacy."), then folded."""
    return fold34(re.sub(r"<[^>]+>", "", frag))


def longest(xs, ys):
    """Pairs to the longer list's end (None past the shorter's), so an extra or a missing element is a difference."""
    return [(xs[i] if i < len(xs) else None, ys[i] if i < len(ys) else None) for i in range(max(len(xs), len(ys)))]


def classes(tag):
    return set(attrs(tag).get("class", "").split())


def privacy_words(path):
    """The ruled file's blocks: {name: [its non-empty lines]}, and its first line."""
    lines = rt(path).split("\n")
    blocks, cur = {}, None
    for line in lines[1:]:
        m = re.fullmatch(r"=== ([A-Z ]+) ===", line)
        if m:
            cur = m.group(1)
            blocks.setdefault(cur, [])
        elif cur and line.strip():
            blocks[cur].append(line)
    return lines[0], blocks


def g34(args, pages):
    """The Privacy page (run 2 fix 10; rider clauditor-site-privacy v1.1, C7). Six parts, each reported in the line."""
    parts, said = [], {}

    def part(k, problems, ok_text):
        parts.append((k, "FAIL" if problems else "PASS", "; ".join(problems[:4]) if problems else ok_text))

    # (a) the link on every page: the footer holds exactly one, in nav.foot-links, directly after Contact, saying Privacy.
    bad, foot_texts = [], {}
    for p, t in sorted(pages.items()):
        fm = re.search(r"<footer\b.*?</footer>", t, re.S)
        foot = fm.group(0) if fm else ""
        nm = re.search(r'<nav class="foot-links"[^>]*>(.*?)</nav>', foot, re.S)
        nav = nm.group(1) if nm else ""
        am = re.search(r'<a href="/contact/">[^<]*</a>\s*(<a\b[^>]*\shref="/privacy/"[^>]*>)(.*?)</a>', nav, re.S)
        n = len(PV_A.findall(foot))
        if n != 1 or not am or "Privacy" not in text34(am.group(2)):
            bad.append("%s (%d in the footer%s)" % (p, n, "" if am else ", not directly after Contact in nav.foot-links"))
        else:
            foot_texts[p] = am.group(2)
    part("a", bad, "%d pages, the footer's one /privacy/ link directly after Contact, saying Privacy" % len(pages))

    # (b) the page.
    t = pages.get(PRIVACY, "")
    mm = re.search(r'<main id="main">.*?</main>', t, re.S)
    main = mm.group(0) if mm else ""
    bad = []
    if not t:
        bad.append("/privacy/ not built")
    if main.count("<h1") != 1 or t.count("<h1") != 1:
        bad.append("%d h1 in <main>" % main.count("<h1"))
    top = re.search(r'<div class="wrap svc-top">(.*?)</div>', main, re.S)
    kids = re.findall(r"<([a-zA-Z0-9]+)\b[^>]*>", top.group(1)) if top else []
    ptag = re.search(r"<p\b[^>]*>", top.group(1)) if top else None
    if kids != ["h1", "p"] or not ptag or "lede" not in classes(ptag.group(0)):
        bad.append("the top block holds %s, want h1 and p.lede only" % (kids or "nothing"))
    sm = [m for m in re.finditer(r"<p\b[^>]*>", t) if {"small", "muted"} <= classes(m.group(0))]
    secs = list(re.finditer(r"<section\b[^>]*>(.*?)</section>", main, re.S))
    nxt = [i for i, s in enumerate(secs) if "next" in classes(re.match(r"<section\b[^>]*>", s.group(0)).group(0))]
    last = secs[nxt[0] - 1] if nxt and nxt[0] > 0 else None
    tail = re.search(r"(<p\b[^>]*>)((?:(?!<p\b).)*?)</p>\s*$", last.group(1), re.S) if last else None
    if len(sm) != 1:
        bad.append("%d p.small.muted on the page, want 1" % len(sm))
    elif not tail or not {"small", "muted"} <= classes(tail.group(1)) or not (last.start(1) <= sm[0].start() - mm.start() < last.end(1)):
        bad.append("the date line is not the last element of the last section before section.next")
    for tag in ("<form", "<img", "<table"):
        if tag in t:
            bad.append("%s on the page" % tag)
    hrefs = [h for h in re.findall(r'\shref="([^"]*)"', main)
             if not ((h.startswith("/") and not h.startswith("//")) or h.startswith("#") or h == "mailto:hello@theclauditor.ai")]
    if hrefs:
        bad.append("an href in <main> that is not root-relative, a fragment or mailto:hello@: " + " ".join(hrefs[:3]))
    words = strip_tags(t)
    if "Do Not Track" not in fold34(words):
        bad.append('the words "Do Not Track" are not on the page')
    if "[" in words or "]" in words:
        bad.append("a square bracket in the page's text")
    part("b", bad, "/privacy/ built; one h1; the top block h1 + p.lede only; one p.small.muted, the last element of "
         "the last section before section.next; no form, img or table; every href in <main> root-relative, a fragment or "
         "mailto:hello@theclauditor.ai; holds \"Do Not Track\"; no square bracket")

    # (c) the in-page list.
    bad = []
    navm = re.search(r'<nav aria-label="On this page">(.*?)</nav>', main, re.S)
    labels = re.findall(r'<a href="([^"]*)">(.*?)</a>', navm.group(1), re.S) if navm else []
    heads = [(re.match(r'<section\b[^>]*\sid="([^"]*)"', s.group(0)), re.search(r"<h2\b[^>]*>(.*?)</h2>", s.group(1), re.S))
             for s in secs if "next" not in classes(re.match(r"<section\b[^>]*>", s.group(0)).group(0))]
    heads = [("#" + i.group(1) if i else "?", text34(h.group(1)) if h else "?") for i, h in heads]
    got = [(h, text34(x)) for h, x in labels]
    if not labels or got != heads:
        diff = [(a, b) for a, b in longest(got, heads) if a != b][:1]
        bad.append("the in-page list %s the sections%s" % ("is missing from" if not labels else "differs from",
                                                           (": %s vs %s" % diff[0]) if diff else ""))
    part("c", bad, "%d labels = the section headings, in order, each pointing at its section" % len(got))

    # (d) the form line, on / and /contact/.
    bad, form_ps = [], {}
    for p in FORM_PAGES:
        forms = re.findall(r'<form class="form" action="/contact/send" method="post">(.*?)</form>', pages.get(p, ""), re.S)
        if len(forms) != 1:
            bad.append("%s: %d contact forms" % (p, len(forms)))
            continue
        sub = re.search(r'<button\b[^>]*\stype="submit"[^>]*>.*?</button>', forms[0], re.S)
        after = forms[0][sub.end():] if sub else ""
        para = re.findall(r"<p\b[^>]*>(?:(?!</p>).)*?/privacy/(?:(?!</p>).)*?</p>", after, re.S)
        if not sub or len(PV_A.findall(forms[0])) != 1 or len(PV_A.findall(after)) != 1 or len(para) != 1:
            bad.append("%s: %d /privacy/ links in the form, %d after the submit button" % (
                p, len(PV_A.findall(forms[0])), len(PV_A.findall(after))))
        else:
            form_ps[p] = para[0]
    if not bad and len(set(form_ps.values())) != 1:
        bad.append("the paragraph differs between / and /contact/")
    part("d", bad, "one /privacy/ link after the submit button in each form; the same paragraph on / and /contact/")

    # (e) the Proof line.
    bad, proof_li = [], ""
    pm = re.search(r'<main id="main">.*?</main>', pages.get("/proof/", ""), re.S)
    lis = list(re.finditer(r"<li\b[^>]*>(.*?)</li>", pm.group(0) if pm else "", re.S))
    at = [i for i, m in enumerate(lis) if text34(m.group(1)).startswith(PROOF_SITE)]
    if len(at) != 1:
        bad.append("%d items begin %r" % (len(at), PROOF_SITE))
    else:
        i = at[0]
        nx = lis[i + 1] if i + 1 < len(lis) else None
        gap = (pm.group(0)[lis[i].end():nx.start()] if nx else "x").strip()
        if not nx or gap or len(PV_A.findall(nx.group(1))) != 1:
            bad.append("the item after it %s" % ("is missing" if not nx else
                                                  "is not the next element" if gap else "does not hold one /privacy/ link"))
        else:
            proof_li = nx.group(1)
    part("e", bad, "the item after \"%s\" holds one /privacy/ link" % PROOF_SITE[:-1])

    # (f) the words.
    if not args.privacy_words:
        parts.append(("f", "SKIP", "no --privacy-words: the ruled words not compared"))
    else:
        first, b = privacy_words(args.privacy_words)
        bad = []
        if not RULED_RE.match(first):
            bad.append("the file's first line is not a RULED line")
        tm = re.search(r"<title>(.*?)</title>", t, re.S)
        dm = re.search(r'<meta name="description" content="([^"]*)"', t)
        body = re.sub(r'<nav aria-label="On this page">.*?</nav>', "", main, flags=re.S)
        body = re.sub(r'<section class="next">.*?</section>', "", body, flags=re.S)
        els = [m for m in re.finditer(r"<(h1|h2|p)\b([^>]*)>(.*?)</\1>", body, re.S)]
        built = [text34(m.group(3)) for m in els if m.group(1) != "p" or not {"small", "muted"} <= classes("<p" + m.group(2) + ">")]
        ruled = [re.sub(r"^#{1,2} ", "", x) for x in b.get("PAGE", [])]
        pairs = [("TITLE", b.get("TITLE", [""])[0], tm.group(1) if tm else ""),
                 ("DESCRIPTION", b.get("DESCRIPTION", [""])[0], dm.group(1) if dm else "")]
        pairs += [("PAGE line %d" % (n + 1), r or "", w or "") for n, (r, w) in enumerate(longest(ruled, built))]
        pairs.append(("DATE LINE", b.get("DATE LINE", [""])[0], tail.group(2) if tail else ""))
        for p in sorted(pages):
            pairs.append(("FOOTER LINK on %s" % p, b.get("FOOTER LINK", [""])[0], foot_texts.get(p, "")))
        for p in FORM_PAGES:
            pairs.append(("FORM LINE on %s" % p, b.get("FORM LINE", [""])[0], form_ps.get(p, "")))
        pairs.append(("PROOF LINE", b.get("PROOF LINE", [""])[0], proof_li))
        for k in ("TITLE", "DESCRIPTION", "DATE LINE", "FOOTER LINK", "FORM LINE", "PROOF LINE"):
            if len(b.get(k, [])) != 1:
                bad.append("the %s block holds %d lines, want 1" % (k, len(b.get(k, []))))
        for name, r, w in pairs:
            if fold34(r) != text34(w):
                bad.append("first difference, %s: ruled %r / built %r" % (name, fold34(r)[:120], text34(w)[:120]))
                break
        part("f", bad, "%d pairs equal, folded (title, description, %d page lines, date line, %d footer links, 2 form "
             "lines, the Proof line); %s" % (len(pairs), len(ruled), len(pages), first))
    status = "FAIL" if any(s == "FAIL" for _, s, _ in parts) else "PASS"
    gate("G34", status, " · ".join("(%s) %s: %s" % (k, s, w) for k, s, w in parts))


def g16(args, dist, tmp, sp_url):
    problems = []
    r = subprocess.run(["unzip", "-tq", args.zip], capture_output=True, text=True)
    if r.returncode != 0:
        problems.append("unzip -t: " + (r.stdout + r.stderr).strip()[:120])
    with zipfile.ZipFile(args.zip) as z:
        names = z.namelist()
        entries = sorted(n for n in names if not n.endswith("/"))
        dirs = sorted(n for n in names if n.endswith("/"))
        if any(n.startswith("/") or ".." in n.split("/") for n in names):
            problems.append("entries are not root-relative")
        if ".well-known/security.txt" not in entries:
            problems.append(".well-known/ missing from the zip")
        extra = sorted(set(entries) - set(ALLOWLIST))
        lacking = [f for f in sorted(set(ALLOWLIST) - set(entries)) if not pend(f)]
        if extra or lacking:
            problems.append("entries != allowlist (extra %s, missing %s)" % (extra, lacking))
        compare_to, what = dist, "the checked build"
        if args.src:
            sm = z.read("sitemap.xml").decode("utf-8") if "sitemap.xml" in entries else ""
            m = re.search(r"<lastmod>(\d{4}-\d{2}-\d{2})</lastmod>", sm)
            fresh = os.path.join(tmp, "fresh")
            cmd = [sys.executable, "-B", os.path.join(TOOLS, "build.py"), "--src", args.src, "--dest", fresh,
                   "--build-date", m.group(1) if m else "0000-00-00"]
            if sp_url:
                cmd += ["--securityplus-url", sp_url]
            if args.staging:
                cmd += ["--staging"]
            b = subprocess.run(cmd, capture_output=True, text=True)
            if b.returncode != 0:
                problems.append("fresh build failed: " + b.stderr.strip()[-160:])
            compare_to, what = fresh, "a fresh build of --src"
        for n in entries:
            fp = os.path.join(compare_to, n)
            if not os.path.isfile(fp) or rb(fp) != z.read(n):
                problems.append("%s differs from %s" % (n, what))
    missing = sorted(f for f in set(ALLOWLIST) - set(entries) if pend(f))
    judge("G16", problems, ["zip lacks %d files of pending pages: %s" % (len(missing), " ".join(missing))] if missing else [],
          "unzip -t OK; %d files (byte-equal to %s) + %d directory entries, root-relative; .well-known/ inside"
          % (len(entries), what, len(dirs)))


def g19_g21(args, tmp):
    secret = os.path.join(TOOLS, "secret_scan.py")
    export = os.path.join(TOOLS, "export_repo.sh")
    listing = os.path.join(TOOLS, "REPO-FILES.txt")
    wf = os.path.join(BASE, "repo", ".github", "workflows", "site-check.yml")
    if not os.path.isfile(wf):
        wf = os.path.join(BASE, ".github", "workflows", "site-check.yml")
    if not args.src:
        for g in ("G19", "G20", "G21"):
            gate(g, "SKIP", "no --src (repository checks run beside the source only)")
        return
    tree = os.path.join(tmp, "export")
    if os.path.isfile(export) and os.path.isfile(listing):
        r = subprocess.run(["bash", export, "--dry-run", "--dest", tree], capture_output=True, text=True)
        want = set()
        for line in rt(listing).splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                want.add(line[len("repo/"):] if line.startswith("repo/") else line)
        got = set(list_files(tree)) if os.path.isdir(tree) else set()
        bad = [f for f in got if re.search(r"(^|/)(out/|COPY-|SECURITYPLUS-URL|PRIVATE-DENYLIST|GITHUB-AND-DEPLOY|summary-)", f)]
        ok = r.returncode == 0 and got == want and not bad
        gate("G20", "PASS" if ok else "FAIL", "export --dry-run: %d files == REPO-FILES.txt" % len(got) if ok else
             "export rc=%d; extra %s; missing %s; forbidden %s" % (r.returncode, sorted(got - want)[:5],
                                                                  sorted(want - got)[:5], bad))
    else:
        gate("G20", "SKIP", "tools/export_repo.sh or tools/REPO-FILES.txt not written yet (Leg 2)")
    if os.path.isfile(secret) and os.path.isdir(tree):
        scratch = os.path.join(tmp, "scratch")
        os.makedirs(scratch)
        with open(os.path.join(scratch, "trip.txt"), "w") as fh:
            fh.write("gh" + "p_" + "A" * 24 + "\nAK" + "IA" + "B" * 16 + "\npass" + "word = x\n")
        deny = [a for f in PRIVATE_LISTS[:1] if os.path.isfile(f) for a in ("--deny-file", f, "--require-private")]
        trip = subprocess.run([sys.executable, "-B", secret, scratch], capture_output=True, text=True)
        allow = [a for h in sorted(EXCUSED_LINES) for a in ("--allow-line-sha256", "%s:%s" % (EXCUSED_LINES[h][1], h))]
        clean = subprocess.run([sys.executable, "-B", secret, tree] + deny + allow, capture_output=True, text=True)
        ok = trip.returncode != 0 and clean.returncode == 0
        gate("G19", "PASS" if ok else "FAIL", "secret_scan trips on the scratch file (rc=%d) and finds 0 hits in the export (rc=%d, private list %s)%s"
             % (trip.returncode, clean.returncode, "loaded" if deny else "absent",
                "" if ok else ": " + clean.stdout.strip()[:160]))
    else:
        gate("G19", "SKIP", "tools/secret_scan.py or the export tree not present yet (Leg 2)")
    if not os.path.isfile(wf):
        gate("G21", "SKIP", "workflow file not written yet (Leg 2)")
        return
    y = rt(wf)
    problems = []
    uses = re.findall(r"uses:\s*([\w.-]+/[\w.-]+)@(\S+)", y)
    if not uses:
        problems.append("no uses: lines")
    for repo, ref in uses:
        if not re.fullmatch(r"[0-9a-f]{40}", ref):
            problems.append("%s not pinned to a SHA" % repo)
            continue
        try:
            req = urllib.request.Request("https://api.github.com/repos/%s/commits/%s" % (repo, ref),
                                         headers={"User-Agent": "check_site"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                json.load(resp)
        except Exception as e:
            problems.append("%s@%s does not resolve (%s)" % (repo, ref[:7], e))
    perms = re.findall(r"^\s*permissions:\s*(.*)$", y, re.M)
    if not perms or not re.search(r"permissions:\s*\n\s+contents:\s*read\s*\n(?!\s+\w+:\s*(read|write))", y):
        problems.append("permissions is not contents: read alone")
    if "secrets." in y:
        problems.append("uses secrets.")
    if "0 15 * * 1" not in y:
        problems.append("schedule line missing")
    if "60 days" not in y:
        problems.append("60-day comment missing")
    # the public build must carry the same Security+ link as the deployed build
    wf_sp = set(u.strip("'\"") for u in re.findall(r"--securityplus-url\s+(\S+)", y))
    file_url = sp_file_url(args)
    if len(wf_sp) > 1:
        problems.append("the workflow's --securityplus-url values differ")
    elif file_url and wf_sp != {file_url}:
        problems.append("the workflow's Security+ link is not SECURITYPLUS-URL.txt's")
    gate("G21", "FAIL" if problems else "PASS", "; ".join(problems) if problems else
         "%d uses: pinned to resolving SHAs; contents: read only; no secrets.; schedule + 60-day comment; "
         "Security+ link %s" % (len(uses), "= SECURITYPLUS-URL.txt" if file_url else
                                ("set" if wf_sp else "not set")))


def g24(css, pages):
    """The look's tokens, dark by default (B, 2026-11-24): two blocks in order, the dark :root first and light only under
    the stored choice, the 14 roles of tools/tokens.json in each; the device's setting chooses nothing; nothing else colored."""
    problems = []
    body = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    pats = [("dark (the default)", r":root\s*\{([^}]*)\}", DARK, "dark"),
            ("light (chosen)", r":root\[data-theme=\"light\"\]\s*\{([^}]*)\}", LIGHT, "light")]
    if re.search(r"prefers-color-scheme", body):
        problems.append("prefers-color-scheme in the stylesheet: the device's setting must not choose the theme")
    if re.search(r"\[data-theme=\"dark\"\]", body):
        problems.append("a [data-theme=\"dark\"] rule: dark is the default and needs none")
    last, spans, parsed = -1, [], {}
    for name, pat, want, scheme in pats:
        m = re.search(pat, body)
        if not m:
            problems.append("token block missing: " + name)
            continue
        if m.start() < last:
            problems.append("token block out of order: " + name)
        last = m.start()
        spans.append((m.start(), m.end()))
        decl = dict((k.strip(), v.strip()) for k, _, v in
                    (d.partition(":") for d in m.group(1).split(";") if d.strip()))
        parsed[name] = decl
        for tok in TOKENS:
            if decl.get(tok, "").lower() != want[tok].lower():
                problems.append("%s: %s = %s, want %s" % (name, tok, decl.get(tok), want[tok]))
        colors = [k for k, v in decl.items() if re.match(r"#[0-9A-Fa-f]{3,8}$", v)]
        if sorted(colors) != sorted(TOKENS):
            problems.append("%s: color declarations %s are not the 14 roles" % (name, sorted(set(colors) ^ set(TOKENS))))
        if decl.get("color-scheme") != scheme:
            problems.append("%s: color-scheme %r" % (name, decl.get("color-scheme")))
    worst = []
    for theme, ref in (("light", LIGHT), ("dark", DARK)):
        fgs, bgs = TEXT_ON
        for fg in fgs:
            for bg in bgs:
                c = contrast(ref[fg], ref[bg])
                worst.append((c, theme, fg, bg))
                if c < 4.5:
                    problems.append("%s %s on %s = %.2f" % (theme, fg, bg, c))
        for fg, bg, floor in (("--on-action", "--action", 4.5), ("--on-action", "--muted", 4.5),
                              ("--field-line", "--surface", 3.0), ("--field-line", "--ground", 3.0),
                              ("--focus", "--ground", 3.0), ("--focus", "--surface", 3.0)):
            c = contrast(ref[fg], ref[bg])
            if floor == 4.5:
                worst.append((c, theme, fg, bg))
            if c < floor:
                problems.append("%s %s on %s = %.2f (want %.1f)" % (theme, fg, bg, c, floor))
    # Home's map (run 2 fix 7): its stem is a dashed line, painted as a repeating gradient of the accent and transparent,
    # on .stem only; it is the one gradient allowed, and the 11-11 look's gradients stay dropped.
    css_d, n_dash = STEM_DASH.subn(r"\1<the stem's dashes>", css)
    if n_dash not in (0, 2):
        problems.append("the map's stem dashes x%d (want 2: the wide and the phone dash)" % n_dash)
    for s in DROPPED:
        if s in css_d:
            problems.append("dropped item present: " + s)
    if css.count("!important") != 1 or not re.search(r"\[hidden\]\s*\{\s*display:\s*none\s*!important;?\s*\}", css):
        problems.append("!important x%d (want once, on [hidden])" % css.count("!important"))
    outside = body
    for a, b in reversed(spans):
        outside = outside[:a] + outside[b:]
    hexes = sorted(set(h.lower() for h in re.findall(r"#[0-9A-Fa-f]{3,8}\b", outside)))
    if hexes or re.search(r"\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(", outside) \
            or re.search(r":\s*(white|black|red|gray|grey)\b", outside):
        problems.append("raw colors outside the token blocks: %s" % hexes)
    for v in re.findall(r"font-family\s*:\s*([^;}]+)", body):
        for fam in v.split(","):
            if fam.strip().strip("\"'") not in FAMILY_OK:
                problems.append("font family %r" % fam.strip())
    if "box-shadow" in body:
        problems.append("box-shadow present")
    problems += byline_motion(body)
    problems += map_motion(body, pages)
    for v in re.findall(r"transition:\s*([^;}]*)", body):
        for part in v.split(","):
            bits = part.split()
            if len(bits) < 2 or bits[0] not in ("color", "background-color", "border-color", "transform", "opacity") \
                    or not re.fullmatch(r"var\(--dur-(fast|base|slow|entrance)\)", bits[1]):
                problems.append("transition %r" % part.strip())
    if not re.search(r"@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*:root\s*\{[^}]*--dur-fast:\s*0ms", body):
        problems.append("no reduced-motion block setting the durations to 0ms")
    w = min(worst) if worst else (0, "-", "-", "-")
    gate("G24", "FAIL" if problems else "PASS", "; ".join(problems[:8]) if problems else
         "dark by default: 2 token blocks in order (:root dark, [data-theme=\"light\"] light), the 14 roles of tools/tokens.json "
         "in each, color-scheme right, no prefers-color-scheme; lowest text contrast "
         "%.2f (%s %s on %s); field edges and focus 3:1 or more; one !important (on [hidden]); no raw color outside "
         "the tokens; families the two faces and their fallbacks; transitions from the duration tokens, zero under "
         "reduced motion; one animation, Home's byline: keyframes rail, orbit and dot-in on transform and opacity, each "
         "run once on its own selectors, all ended by %.1fs, at rest under reduced motion; and Home's map: keyframes "
         "map-out and map-in on transform only, repeating on its own selectors, with its pause control first in the figure "
         "(\"Pause motion\"), its paused rule and its reduced-motion rule; the one gradient the map's stem dashes" % (w + (BYLINE_END[0] / 1000.0,)))


BYLINE_KEYFRAMES = {"rail", "orbit", "dot-in"}
BYLINE_ANIMATED = {".medal .orbit": "orbit", ".medal .orbit i": "dot-in", ".who .car": "rail"}
BYLINE_END = [0]


def ms(v):
    return float(v[:-2]) if v.endswith("ms") else float(v[:-1]) * 1000.0


def byline_motion(body):
    """Home's byline (B, 2026-11-27; run 2 fix 6, V1): the stylesheet's one animation. Its three keyframes move only
    transform and opacity; each animation runs once, on the byline's own selector, and ends within five seconds; the
    reduced-motion block hides the rail and stops the orbit, so the dot is at rest from the start."""
    problems = []
    kfs = re.findall(r"@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}", body)
    allowed = BYLINE_KEYFRAMES | MAP_KEYFRAMES
    if sorted(n for n, _ in kfs) != sorted(allowed) or body.count("@keyframes") != len(allowed):
        problems.append("@keyframes %s, want only %s" % (sorted(n for n, _ in kfs), sorted(allowed)))
    for name, inner in kfs:
        if name in MAP_KEYFRAMES:
            continue
        for decls in re.findall(r"\{([^{}]*)\}", inner):
            props = {d.partition(":")[0].strip() for d in decls.split(";") if d.strip()}
            if props - {"transform", "opacity"}:
                problems.append("@keyframes %s moves %s" % (name, sorted(props - {"transform", "opacity"})))
    rest = re.sub(r"@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}", "", body)
    end = 0.0
    for sel, decls in re.findall(r"([^{}]+)\{([^{}]*)\}", rest):
        for prop, val in re.findall(r"(animation[\w-]*)\s*:\s*([^;]+)", decls):
            sel_n, val = " ".join(sel.split()), val.strip()
            if sel_n in MAP_SELECTORS:
                continue
            if prop != "animation":
                problems.append("%s: %s (only the shorthand)" % (sel_n, prop))
            elif val == "none":
                if sel_n not in (".medal .orbit, .medal .orbit i",):
                    problems.append("%s: animation none outside the byline's reduced-motion rule" % sel_n)
            elif BYLINE_ANIMATED.get(sel_n) != val.split()[0] or "infinite" in val or " 1 " not in " %s " % val:
                problems.append("%s: animation %r (only the byline's three, each once)" % (sel_n, val))
            else:
                times = [ms(x) for x in val.split() if re.fullmatch(r"[\d.]+m?s", x)]
                end = max(end, times[0] + (times[1] if len(times) > 1 else 0.0))
    BYLINE_END[0] = end
    if end > 5000:
        problems.append("the byline's motion ends at %.0fms, over five seconds (WCAG 2.2.2)" % end)
    if not re.search(r"@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.who \.rail\s*\{\s*display:\s*none;?\s*\}\s*"
                     r"\.medal \.orbit,\s*\.medal \.orbit i\s*\{\s*animation:\s*none;?\s*\}\s*\}", body):
        problems.append("no reduced-motion block that hides the byline's rail and stops its orbit")
    return problems


MAP_KEYFRAMES = {"map-out", "map-in"}
STEM_DASH = re.compile(r"(\.stem \{[^{}]*?background: )repeating-linear-gradient\(to bottom, var\(--accent\) 0 (\d+)px, "
                       r"transparent \2px (\d+)px\)")
MAP_ANIMATED = {".map .dot": "map-out", ".beadtrack": "map-in"}
MAP_DELAYED = {".map .dot.s%d" % i for i in range(2, 7)}
MAP_PAUSED = ".mapsw:checked ~ .map .dot, .mapsw:checked ~ .beadtrack"
MAP_STOPPED = ".map .dot, .beadtrack"
MAP_SELECTORS = set(MAP_ANIMATED) | MAP_DELAYED | {MAP_PAUSED, MAP_STOPPED}


def map_motion(body, pages):
    """Home's map (B, 2026-11-28; run 2 fix 7, M2): the stylesheet's second animation, and the only one that repeats.
    Its two keyframes move transform alone (each step may set its own easing); each runs on the map's own selector and
    repeats; the dots after the first only start later. It is allowed only while Home's figure holds the pause control
    first (WCAG 2.2.2: a checkbox, class mapsw, named "Pause motion", with its visible label), the stylesheet pauses
    every one of them when it is ticked, and the reduced-motion rule stops them and hides the control."""
    problems = []
    for name, inner in re.findall(r"@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}", body):
        if name not in MAP_KEYFRAMES:
            continue
        for decls in re.findall(r"\{([^{}]*)\}", inner):
            props = {d.partition(":")[0].strip() for d in decls.split(";") if d.strip()}
            if props - {"transform", "animation-timing-function"} or "transform" not in props:
                problems.append("@keyframes %s moves %s (transform only)" % (name, sorted(props - {"animation-timing-function"})))
    rest = re.sub(r"@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}", "", body)
    seen = set()
    for sel, decls in re.findall(r"([^{}]+)\{([^{}]*)\}", rest):
        sel_n = " ".join(sel.split())
        for prop, val in re.findall(r"(animation[\w-]*)\s*:\s*([^;]+)", decls):
            val = val.strip()
            if sel_n not in MAP_SELECTORS:
                if MAP_KEYFRAMES & set(val.replace(",", " ").split()):
                    problems.append("%s: %s %r (the map's motion on another selector)" % (sel_n, prop, val))
                continue
            if prop == "animation" and val == "none":
                ok = sel_n == MAP_STOPPED
            elif prop == "animation":
                ok = MAP_ANIMATED.get(sel_n) == val.split()[0] and "infinite" in val.split() and "," not in val
                if ok:
                    seen.add(sel_n)
            elif prop == "animation-delay":
                ok = sel_n in MAP_DELAYED and re.fullmatch(r"[\d.]+m?s", val) is not None
            elif prop == "animation-play-state":
                ok = sel_n == MAP_PAUSED and val == "paused"
            else:
                ok = False
            if not ok:
                problems.append("%s: %s %r (only the map's two, repeating, paused by its control)" % (sel_n, prop, val))
    if seen != set(MAP_ANIMATED):
        problems.append("the map's animations %s, want %s" % (sorted(seen), sorted(MAP_ANIMATED)))
    if not re.search(r"\.mapsw:checked ~ \.map \.dot,\s*\.mapsw:checked ~ \.beadtrack\s*\{\s*animation-play-state:\s*paused;?\s*\}", rest):
        problems.append("no rule that pauses the map's motion when its control is ticked")
    if not re.search(r"@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.map \.dot,\s*\.beadtrack\s*\{\s*animation:\s*none;?\s*\}"
                     r"\s*\.mapsw,\s*\.mapbtn\s*\{\s*display:\s*none;?\s*\}\s*\}", body):
        problems.append("no reduced-motion block that stops the map's motion and hides its control")
    # The pages: the control is first in Home's figure, and nothing the map's rules animate sits anywhere else.
    home = pages.get("/", "")
    figs = re.findall(r'<figure class="mapfig">(.*?)</figure>', home, re.S)
    if len(figs) != 1:
        problems.append("Home has %d map figures with the pause control's place (want 1)" % len(figs))
    else:
        fig = figs[0]
        tags = re.findall(r"<(?!/)[a-zA-Z][^>]*>", fig)
        first = [g for g in tags if not g.startswith('<div class="mapbox"')][:1]
        a = attrs(first[0]) if first else {}
        if not first or not first[0].startswith("<input") or a.get("type") != "checkbox" or a.get("class") != "mapsw" \
                or a.get("aria-label") != "Pause motion" or not a.get("id"):
            problems.append("Home's map figure does not begin with its pause control (a checkbox, class mapsw, named \"Pause motion\")")
        elif not re.search(r'<label class="mapbtn" for="%s"' % re.escape(a["id"]), fig):
            problems.append("the map's pause control has no visible face (label.mapbtn for #%s)" % a["id"])
        i_sw = fig.find('class="mapsw"')
        dots = [m.start() for m in re.finditer(r'class="dot s[1-6]"', fig)]
        bead = fig.find('class="beadtrack"')
        if len(dots) != 6 or bead < 0 or min(dots + [bead]) < i_sw:
            problems.append("Home's map: %d dots and %s bead, not all after the control" % (len(dots), "a" if bead >= 0 else "no"))
    for p, t in pages.items():
        n_dot = sum(len(re.findall(r'class="dot\b', s)) for s in re.findall(r'<svg class="map\b.*?</svg>', t, re.S))
        n_bead = len(re.findall(r'class="(?:[^"]* )?beadtrack\b', t))
        if p != "/" and (n_dot or n_bead or 'class="mapsw"' in t):
            problems.append("%s: the map's moving parts or its control outside Home" % p)
        if p == "/" and (n_dot != 6 or n_bead != 1):
            problems.append("/: %d map dots and %d bead tracks (want 6 and 1, in the one figure)" % (n_dot, n_bead))
    return problems


if __name__ == "__main__":
    main()
