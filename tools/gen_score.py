#!/usr/bin/env python3
"""gen_score.py - the Succession Readiness Score's question table, built from the signed sheet.

Reads section 16 of the copy sheet (COPY-services-site-v1.md, or a file that holds section 16
alone) and writes questions.js: per question the id, track, section, option ids with points,
the na and gate flags and a core flag; per track the six sections, the core set and the map's
node table; version "1.3". It writes no word a visitor reads but the six section names; every
other visible word stays in the page's HTML (orders v1.1, N3 and N18).

  python3 -B tools/gen_score.py --sheet <file> [--out <dir>]   write <dir>/questions.js (default: src/js)
  python3 -B tools/gen_score.py --sheet <file> --check         parse, check and print the summary only
  python3 -B tools/gen_score.py --sheet <file> --html src/pages/score.html [--html-out <file>]
                                    also write the page's bank: both tracks' questions, options,
                                    points, why lines and moves, between <!--GEN:bank START--> and
                                    <!--GEN:bank END--> (orders v1.1, Leg 3; N3), and the lines the
                                    page's script says by id (GD3) between <!--GEN:strings START-->
                                    and <!--GEN:strings END--> (run 2 fix 1, X1)

Standard library only. Deterministic: the same section 16 gives the same bytes. It refuses a
section 16 that still carries a sign-off marker. Exit 0 on success, 1 on any failure; each
failure is printed with its line number in the file given.
"""

import argparse
import hashlib
import os
import re
import sys

SECTION_HEAD = "## §16 — Succession Readiness Score"
MARKER = re.compile(r"\[(CONFIRM|B-SLOT|B-RULES|B-SUPPLIES)-[0-9]")

TRACKS = {"H": "household", "S": "business"}
# Section ids are fixed by spec v1.2 section 9; the letter is the one in every question id.
SECTION_IDS = {"A": "access", "I": "inventory", "H": "hardening",
               "N": "instructions", "C": "continuity", "X": "ai"}
SECTION_ORDER = ["access", "inventory", "hardening", "instructions", "continuity", "ai"]
# The build's own names for the map's nodes, keyed by the sheet id of each node's label.
# The sheet's NODES-H and NODES-S lines bind each label to its questions; an id not named
# here stops the build, so a new node is added here and in the sheet together.
NODE_IDS = {"MP2": "email", "MP3": "phone", "MP4": "bank", "MP5": "photos",
            "MP6": "passwords", "MP7": "home-network", "MP8": "domain",
            "MP9": "bank-payroll", "MP10": "files", "MP11": "systems-list"}

STR_LINE = re.compile(r"^- \*\*([A-Za-z0-9][A-Za-z0-9-]*)\*\* (?:([^`]*?) )?`([^`]*)`(.*)$")
HEADING = re.compile(r"^#### ([HS]) · (.+?) — \*(.+)\*$")
ROW = re.compile(r"^\| ([HS])-([AIHNCX])([0-9]+) \|")
QID = re.compile(r"^([HS])-([AIHNCX])([0-9]+)$")
MOVE_KEY = re.compile(r"^([HS]-[AIHNCX][0-9]+)(?::([a-d]|ns))?$")
POINTS = re.compile(r"^([0-4])( ⚑)?$")


class SheetError(Exception):
    pass


def extract16(text):
    """Section 16 as gate c's awk extracts it: its heading line up to the next '## §' line."""
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    lines = [l[:-1] if l.endswith("\r") else l for l in lines]
    start = next((i for i, l in enumerate(lines) if l.startswith(SECTION_HEAD)), None)
    if start is None:
        raise SheetError("no line starts '%s'" % SECTION_HEAD)
    end = next((j for j in range(start + 1, len(lines)) if lines[j].startswith("## §")), len(lines))
    return lines[start:end], start


def parse_options(cell, where):
    regular, ns, na, gate, na_label = [], None, False, False, None
    for part in cell.split(" · "):
        if " → " not in part:
            raise SheetError("%s: option without ' → ': %r" % (where, part))
        label, rhs = part.rsplit(" → ", 1)
        rhs = rhs.strip()
        if rhs in ("excluded", "section excluded"):
            if na:
                raise SheetError("%s: two Doesn't apply options" % where)
            na, gate, na_label = True, rhs == "section excluded", label.strip().strip("*")
            continue
        m = POINTS.match(rhs)
        if not m:
            raise SheetError("%s: points not 0 to 4: %r" % (where, part))
        points = int(m.group(1))
        if m.group(2):
            if ns is not None or points != 0:
                raise SheetError("%s: the Not sure option must be one, at 0 points" % where)
            ns = label
            continue
        if ns is not None or na:
            raise SheetError("%s: an option after Not sure or Doesn't apply" % where)
        regular.append((label, points))
    if ns is None:
        raise SheetError("%s: no Not sure option" % where)
    if not 2 <= len(regular) <= 4:
        raise SheetError("%s: %d options besides Not sure; want 2 to 4" % (where, len(regular)))
    if max(p for _, p in regular) != 4:
        raise SheetError("%s: no option is worth 4 points" % where)
    options = [("abcd"[i], p, label) for i, (label, p) in enumerate(regular)]
    options.append(("ns", 0, ns))
    return options, na, gate, na_label


def parse(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    lines, offset = extract16(text)
    body = "\n".join(lines) + "\n"
    model = {"sha256": hashlib.sha256(body.encode("utf-8")).hexdigest(), "bytes": len(body.encode("utf-8"))}
    errors = []

    def err(lineno, msg):
        errors.append("line %d: %s" % (lineno, msg))

    for i, l in enumerate(lines):
        if MARKER.search(l):
            err(offset + i + 1, "sign-off marker still present; the score build refuses an unsigned section 16")

    strings, moves, questions = {}, [], {}
    sections = {"household": [], "business": []}
    current = None  # (track, heading label, section id or None, line)
    for i, l in enumerate(lines):
        n = offset + i + 1
        h = HEADING.match(l)
        if h:
            current = {"track": TRACKS[h.group(1)], "letter": h.group(1), "label": h.group(2),
                       "question": h.group(3), "id": None, "line": n, "qs": []}
            sections[current["track"]].append(current)
            continue
        if l.startswith("#"):
            current = None
            continue
        r = ROW.match(l)
        if r:
            if current is None:
                err(n, "question row outside a track section heading")
                continue
            cells = [c.strip() for c in l.strip()[1:-1].split(" | ")]
            if len(cells) != 4 or not l.rstrip().endswith("|"):
                err(n, "question row does not have four cells")
                continue
            qid = cells[0]
            letter, sec_letter = r.group(1), r.group(2)
            if letter != current["letter"]:
                err(n, "%s under a %s heading" % (qid, current["letter"]))
                continue
            sid = SECTION_IDS[sec_letter]
            if current["id"] is None:
                current["id"] = sid
            elif current["id"] != sid:
                err(n, "%s is not in section %s" % (qid, current["id"]))
                continue
            if qid in questions:
                err(n, "%s appears twice" % qid)
                continue
            try:
                options, na, gate, na_label = parse_options(cells[2], "%s (line %d)" % (qid, n))
            except SheetError as e:
                err(n, str(e))
                continue
            q = {"id": qid, "track": current["track"], "section": sid, "options": options,
                 "na": na, "na_label": na_label, "gate": gate, "core": False, "text": cells[1], "why": cells[3],
                 "line": n}
            questions[qid] = q
            current["qs"].append(q)
            continue
        s = STR_LINE.match(l)
        if s:
            sid_, middle, txt, note = s.group(1), s.group(2), s.group(3), s.group(4)
            if sid_ in strings:
                err(n, "id %s appears twice" % sid_)
                continue
            strings[sid_] = {"text": txt, "note": note, "line": n, "keys": middle}
            if middle is not None:
                if not re.match(r"^M[0-9]+$", sid_):
                    err(n, "%s carries keys but is not a move" % sid_)
                    continue
                moves.append({"id": sid_, "keys": re.split(r" · | / ", middle), "text": txt, "line": n})

    # Tracks and sections.
    tracks = {}
    for tname in ("household", "business"):
        secs = sections[tname]
        ids = [s["id"] for s in secs]
        if ids != SECTION_ORDER:
            err(secs[0]["line"] if secs else offset + 1,
                "%s sections are %s; want %s" % (tname, ids, SECTION_ORDER))
        for s in secs:
            if not s["qs"]:
                err(s["line"], "section heading with no questions")
            for k, q in enumerate(s["qs"]):
                if q["gate"] and k != 0:
                    err(q["line"], "%s is a gate but not the first question of its section" % q["id"])
        tracks[tname] = {"id": tname, "sections": secs,
                         "questions": [q for s in secs for q in s["qs"]]}

    # Core sets, map nodes, retired ids.
    for tname, letter in (("household", "H"), ("business", "S")):
        t = tracks[tname]
        core_line = strings.get("CORE-" + letter)
        if core_line is None:
            err(offset + 1, "no CORE-%s line" % letter)
            t["core"] = []
        else:
            core = core_line["text"].split()
            if len(set(core)) != len(core):
                err(core_line["line"], "CORE-%s names a question twice" % letter)
            for c in core:
                q = questions.get(c)
                if q is None or q["track"] != tname:
                    err(core_line["line"], "CORE-%s names %s, not a %s question" % (letter, c, tname))
                else:
                    q["core"] = True
            order = [q["id"] for q in t["questions"] if q["core"]]
            if order != core:
                err(core_line["line"], "CORE-%s is not in question order" % letter)
            t["core"] = core
        nodes_line = strings.get("NODES-" + letter)
        t["nodes"] = []
        if nodes_line is None:
            err(offset + 1, "no NODES-%s line" % letter)
        else:
            for part in nodes_line["text"].split(" · "):
                if "=" not in part:
                    err(nodes_line["line"], "NODES-%s part without '=': %r" % (letter, part))
                    continue
                label_id, qs = part.split("=", 1)
                qlist = qs.split("+")
                if label_id not in strings:
                    err(nodes_line["line"], "NODES-%s names %s, which is not a line of section 16" % (letter, label_id))
                if label_id not in NODE_IDS:
                    err(nodes_line["line"], "NODES-%s names %s, which has no node id in gen_score.py" % (letter, label_id))
                for qid in qlist:
                    q = questions.get(qid)
                    if q is None or q["track"] != tname:
                        err(nodes_line["line"], "NODES-%s names %s, not a %s question" % (letter, qid, tname))
                t["nodes"].append({"id": NODE_IDS.get(label_id, "?"), "labelId": label_id, "questions": qlist})
            nids = [nd["id"] for nd in t["nodes"]]
            if len(set(nids)) != len(nids):
                err(nodes_line["line"], "NODES-%s names a node twice" % letter)
    retired_line = strings.get("RETIRED")
    retired = retired_line["text"].split() if retired_line else []
    if retired_line is None:
        err(offset + 1, "no RETIRED line")
    for rid in retired:
        if rid not in strings:
            err(retired_line["line"], "RETIRED names %s, which is not a line of section 16" % rid)
    klines = sorted(k for k in strings if k.startswith("K-"))

    # Moves: every key resolves; no key twice; every question has a base move.
    seen = {}
    for m in moves:
        for key in m["keys"]:
            km = MOVE_KEY.match(key)
            if not km:
                err(m["line"], "%s key %r is not <id> or <id>:<option>" % (m["id"], key))
                continue
            q = questions.get(km.group(1))
            if q is None:
                err(m["line"], "%s key %s names no question" % (m["id"], key))
                continue
            if km.group(2) and km.group(2) not in [o[0] for o in q["options"]]:
                err(m["line"], "%s key %s names an option %s does not have" % (m["id"], key, q["id"]))
                continue
            if key in seen:
                err(m["line"], "key %s is on %s and %s" % (key, seen[key], m["id"]))
                continue
            seen[key] = m["id"]
    for q in questions.values():
        if q["id"] not in seen:
            err(q["line"], "%s has no move keyed by its id" % q["id"])

    if errors:
        raise SheetError("\n".join(errors))
    model.update({"tracks": tracks, "strings": strings, "moves": moves, "move_keys": seen,
                  "retired": retired, "klines": klines, "questions": questions})
    return model


def js_str(s):
    out = ['"']
    for ch in s:
        o = ord(ch)
        if ch == '"':
            out.append('\\"')
        elif ch == "\\":
            out.append("\\\\")
        elif 0x20 <= o < 0x7F:
            out.append(ch)
        elif o <= 0xFFFF:
            out.append("\\u%04x" % o)
        else:
            o -= 0x10000
            out.append("\\u%04x\\u%04x" % (0xD800 + (o >> 10), 0xDC00 + (o & 0x3FF)))
    out.append('"')
    return "".join(out)


def emit(model):
    out = []
    w = out.append
    w("/* questions.js - the Succession Readiness Score's question table, version 1.3.")
    w("   Generated by tools/gen_score.py from section 16 of the signed copy sheet. Do not edit it by hand.")
    w("   It carries ids, points and flags, and the six section names; every other word a visitor")
    w("   reads is in the page's HTML. */")
    w("(function (root) {")
    w('  "use strict";')
    w("  var SS = root.SuccessionScore = root.SuccessionScore || {};")
    w("")
    w("  // A question row is [question id, section id, options, flags].")
    w('  // Options are "<option id><points>": a, b, c and d in the order the sheet lists them, ns for Not sure.')
    w('  // "na" is Doesn\'t apply and has no points. Flags: "c" marks a core question, "g" the gate of its section.')
    w("  function questions(track, rows) {")
    w("    return rows.map(function (r) {")
    w("      var options = {}, na = false;")
    w('      r[2].split(" ").forEach(function (t) {')
    w('        if (t === "na") { na = true; } else { options[t.slice(0, -1)] = +t.slice(-1); }')
    w("      });")
    w("      return { id: r[0], track: track, section: r[1], options: options, na: na,")
    w('        gate: r[3].indexOf("g") !== -1, core: r[3].indexOf("c") !== -1 };')
    w("    });")
    w("  }")
    w("")
    w("  // A section is [id, label]. A map node is [node id, the sheet id of its label, its question ids].")
    w("  function track(id, sections, core, nodes, rows) {")
    w("    return {")
    w("      id: id,")
    w("      sections: sections.map(function (s) { return { id: s[0], label: s[1] }; }),")
    w('      core: core.split(" "),')
    w('      nodes: nodes.map(function (n) { return { id: n[0], labelId: n[1], questions: n[2].split(" ") }; }),')
    w("      questions: questions(id, rows)")
    w("    };")
    w("  }")
    w("")
    w("  SS.bank = {")
    w('    version: "1.3",')
    w("    tracks: {")
    names = ["household", "business"]
    for ti, tname in enumerate(names):
        t = model["tracks"][tname]
        w("      %s: track(%s," % (tname, js_str(tname)))
        w("        [%s]," % ", ".join("[%s, %s]" % (js_str(s["id"]), js_str(s["label"])) for s in t["sections"]))
        w("        %s," % js_str(" ".join(t["core"])))
        w("        [%s]," % ", ".join("[%s, %s, %s]" % (js_str(nd["id"]), js_str(nd["labelId"]), js_str(" ".join(nd["questions"])))
                                     for nd in t["nodes"]))
        w("        [")
        qs = t["questions"]
        for qi, q in enumerate(qs):
            opts = " ".join("%s%d" % (o[0], o[1]) for o in q["options"]) + (" na" if q["na"] else "")
            flags = ("c" if q["core"] else "") + ("g" if q["gate"] else "")
            w("          [%s, %s, %s, %s]%s" % (js_str(q["id"]), js_str(q["section"]), js_str(opts), js_str(flags),
                                               "," if qi < len(qs) - 1 else ""))
        w("        ])%s" % ("," if ti < len(names) - 1 else ""))
    w("    }")
    w("  };")
    w("})(this);")
    return "\n".join(out) + "\n"


# ---- The page's bank (orders v1.1, Leg 3): both tracks' questions as static HTML, between
# <!--GEN:bank START--> and <!--GEN:bank END--> of src/pages/score.html. Every word is a line of
# section 16, printed with typographic quotes (N13) and every non-ASCII character as an entity.
BANK_START = "<!--GEN:bank START-->"
BANK_END = "<!--GEN:bank END-->"
ENTITIES = {"—": "&mdash;", "–": "&ndash;", "·": "&middot;", "’": "&rsquo;",
            "‘": "&lsquo;", "“": "&ldquo;", "”": "&rdquo;", "→": "&rarr;"}


def html_text(s):
    """Sheet text as page text: & < > escaped, ' as a right quote, "..." as curly quotes (N13)."""
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    out, opened = [], False
    for i, ch in enumerate(s):
        if ch == "'":
            out.append("&rsquo;")
        elif ch == '"':
            out.append("&rdquo;" if opened else "&ldquo;")
            opened = not opened
        elif ord(ch) > 127:
            out.append(ENTITIES.get(ch, "&#%d;" % ord(ch)))
        else:
            out.append(ch)
    if opened:
        raise SheetError("an unpaired double quote in %r" % s)
    return "".join(out)


def emit_bank(model):
    S = model["strings"]
    keys = model["move_keys"]
    moves = dict((m["id"], m) for m in model["moves"])
    out = []
    w = out.append
    w(BANK_START)
    for tname in ("household", "business"):
        t = model["tracks"][tname]
        letter = "h" if tname == "household" else "s"
        label = S["P02" if tname == "household" else "P03"]["text"]
        w('<div class="bank" data-track="%s">' % tname)
        w('  <p class="k bank-h nojs">%s</p>' % html_text(label))
        for sec in t["sections"]:
            sid = sec["id"]
            core = any(q["core"] for q in sec["qs"])
            hid = "%sq-%s" % (letter, sid)
            w('  <section class="qsec%s" data-sec="%s" aria-labelledby="%s">' % ("" if core else " deep", sid, hid))
            w('    <p class="k">%s</p>' % html_text(sec["label"]))
            w('    <h2 id="%s">%s</h2>' % (hid, html_text(sec["question"])))
            if sid == "ai":
                w('    <p class="gate-note">%s</p>' % html_text(S["G1-" + ("H" if tname == "household" else "S")]["text"]))
            if sid == "instructions":
                w('    <p class="small muted">%s</p>' % html_text(S["P29"]["text"]))
            for q in sec["qs"]:
                cls = "q" + (" core" if q["core"] else " deep")
                extra = ' data-gate=""' if q["gate"] else ""
                w('    <fieldset class="%s" data-q="%s"%s>' % (cls, q["id"], extra))
                w('      <legend>%s</legend>' % html_text(q["text"]))
                if q["core"]:
                    w('      <p class="cm nojs">%s</p>' % html_text(S["CM1"]["text"]))
                labels = {}
                for oid, pts, olabel in q["options"]:
                    labels[oid] = olabel
                    w('      <label class="ch"><input type="radio" name="%s" value="%s"> <span>%s</span> '
                      '<span class="pts">[%d]</span></label>' % (q["id"], oid, html_text(olabel), pts))
                if q["na"]:
                    labels["na"] = q["na_label"]
                    w('      <label class="ch"><input type="radio" name="%s" value="na"> <span>%s</span> '
                      '<span class="pts">[%s]</span></label>' % (q["id"], html_text(q["na_label"]), html_text(S["X19"]["text"])))
                # The why line follows the options, so showing it moves nothing above a tapped option (run 2 fix 3, Z1).
                w('      <p class="why">%s</p>' % html_text(q["why"]))
                w('      <div class="q-moves">')
                base = keys.get(q["id"])
                if base:
                    w('        <p class="mv" data-move="%s"><span class="mv-k">%s</span> <span class="mv-t">%s</span></p>'
                      % (q["id"], html_text(S["X17"]["text"]), html_text(moves[base]["text"])))
                for oid in [o[0] for o in q["options"]]:
                    key = "%s:%s" % (q["id"], oid)
                    if key in keys:
                        w('        <p class="mv" data-move="%s"><span class="mv-k">%s</span> &ldquo;<span>%s</span>&rdquo;: '
                          '<span class="mv-t">%s</span></p>' % (key, html_text(S["X18"]["text"]), html_text(labels[oid]),
                                                             html_text(moves[keys[key]]["text"])))
                w('      </div>')
                w('    </fieldset>')
            w('  </section>')
        w('</div>')
    w(BANK_END)
    return "\n".join(out)


# ---- The page's script strings (run 2 fix 1, X1): lines score-page.js reads by id with str() and that no
# visible element carries, between <!--GEN:strings START--> and <!--GEN:strings END--> inside the page's
# hidden [data-strings] block. GD3 is said in the live region after Go deeper; without it the region was
# set to an empty string (sea trial 1, A10 check 6).
STRINGS_START = "<!--GEN:strings START-->"
STRINGS_END = "<!--GEN:strings END-->"
SCRIPT_STRINGS = ("GD3",)


def emit_strings(model):
    S = model["strings"]
    out = [STRINGS_START]
    for sid in SCRIPT_STRINGS:
        if sid not in S:
            raise SheetError("section 16 has no %s, which the page's script says" % sid)
        out.append('      <span data-s="%s">%s</span>' % (sid, html_text(S[sid]["text"])))
    out.append("      " + STRINGS_END)
    return "\n".join(out)


def put_region(text, page, start, end, body):
    if text.count(start) != 1 or text.count(end) != 1 or text.index(start) > text.index(end):
        raise SheetError("%s: want one %s before one %s" % (page, start, end))
    a = text.index(start)
    b = text.index(end) + len(end)
    if any(ord(c) > 127 for c in body):
        raise SheetError("the page would carry a non-ASCII character between %s and %s" % (start, end))
    return text[:a] + body + text[b:]


def write_bank(model, page):
    """Put the bank and the script strings between their markers in page (the markers stay). Returns the new bytes."""
    with open(page, encoding="utf-8") as f:
        text = f.read()
    text = put_region(text, page, BANK_START, BANK_END, emit_bank(model))
    text = put_region(text, page, STRINGS_START, STRINGS_END, emit_strings(model))
    return text.encode("utf-8")


def summary(model):
    t = model["tracks"]
    lines = []
    p = lines.append
    p("section 16: %d bytes, sha256 %s, sign-off markers 0" % (model["bytes"], model["sha256"]))
    p("questions: household %d, business %d" % (len(t["household"]["questions"]), len(t["business"]["questions"])))
    for tname in ("household", "business"):
        p("  %s sections: %s" % (tname, " · ".join("%s %d" % (s["id"], len(s["qs"])) for s in t[tname]["sections"])))
    allq = t["household"]["questions"] + t["business"]["questions"]
    p("gates: %s" % " ".join(q["id"] for q in allq if q["gate"]))
    p("na: %s" % " ".join(q["id"] for q in allq if q["na"]))
    for tname in ("household", "business"):
        p("section maxima %s: %s" % (tname, " ".join(str(4 * len(s["qs"])) for s in t[tname]["sections"])))
    for tname in ("household", "business"):
        p("core %s (%d): %s" % (tname, len(t[tname]["core"]), " ".join(t[tname]["core"])))
    for tname in ("household", "business"):
        nd = t[tname]["nodes"]
        p("nodes %s (%d): %s" % (tname, len(nd), " · ".join("%s(%s)=%s" % (n["id"], n["labelId"], "+".join(n["questions"])) for n in nd)))
    keys = model["move_keys"]
    p("moves: %d (%s to %s), %d keys, every key resolves to its question and option; every question has a move keyed by its id"
      % (len(model["moves"]), model["moves"][0]["id"], model["moves"][-1]["id"], len(keys)))
    p("retired (%d, each a line of section 16): %s · K-lines: %d, retired" % (len(model["retired"]), " ".join(model["retired"]), len(model["klines"])))
    return "\n".join(lines)


def main(argv):
    ap = argparse.ArgumentParser(description="Build questions.js from section 16 of the signed sheet.")
    ap.add_argument("--sheet", required=True, help="the copy sheet, or a file holding section 16 alone")
    ap.add_argument("--out", help="the folder to write questions.js into (default: src/js beside tools/)")
    ap.add_argument("--check", action="store_true", help="parse, check and print the summary; write nothing")
    ap.add_argument("--html", help="also write the bank and script-strings regions of this page (src/pages/score.html), in place")
    ap.add_argument("--html-out", dest="html_out", help="with --html: write the page here instead of in place")
    args = ap.parse_args(argv)
    try:
        model = parse(args.sheet)
    except (SheetError, OSError) as e:
        print("gen_score: FAIL\n%s" % e, file=sys.stderr)
        return 1
    if args.check:
        print(summary(model))
        print("PARSE: OK")
        return 0
    out_dir = args.out or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "js")
    path = os.path.join(out_dir, "questions.js")
    data = emit(model).encode("ascii")
    page = None
    if args.html:
        try:
            page = write_bank(model, args.html)
        except (SheetError, OSError) as e:
            print("gen_score: FAIL\n%s" % e, file=sys.stderr)
            return 1
    with open(path, "wb") as f:
        f.write(data)
    print("gen_score: wrote %s (%d bytes) from section 16 sha256 %s" % (path, len(data), model["sha256"]))
    if page is not None:
        target = args.html_out or args.html
        with open(target, "wb") as f:
            f.write(page)
        print("gen_score: wrote the bank and the script strings of %s (%d bytes)" % (target, len(page)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
