/* theme.js - the light/dark switch, the phone action bar and the contact form's checks. Every page loads this one script; /score/ loads it inside score.js.
   It keeps one value ("theme-v2") in localStorage and sends nothing anywhere. Every word it
   shows is in the page. Without it, every page still works. */
(function () {
  var root = document.documentElement;
  try {
    localStorage.removeItem("theme");
    var saved = localStorage.getItem("theme-v2");
    if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);
  } catch (e) {}
  function all(s, el) { return (el || document).querySelectorAll(s); }
  function one(s, el) { return (el || document).querySelector(s); }
  function each(list, fn) { for (var i = 0; i < list.length; i++) fn(list[i], i); }
  function show(el, on) { if (on) el.removeAttribute("hidden"); else el.setAttribute("hidden", ""); }
  /* Dark by default, whatever the device's setting; light only when it is the stored choice. */
  function current() { return root.getAttribute("data-theme") === "light" ? "light" : "dark"; }

  /* 1. The footer's theme button; its label names the theme in use. */
  function theme() {
    var bs = all("[data-theme-toggle]");
    function label() { each(bs, function (b) { b.textContent = b.getAttribute(current() === "dark" ? "data-dark" : "data-light"); }); }
    each(bs, function (b) {
      show(b, true);
      b.addEventListener("click", function () {
        var next = current() === "dark" ? "light" : "dark";
        root.setAttribute("data-theme", next);
        try { localStorage.setItem("theme-v2", next); } catch (e) {}
        label();
      });
    });
    label();
  }

  /* 2. The phone menu: a popover (it opens without this script); its state and label. */
  function menu() {
    var sheet = one("#menu-sheet"), b = one("[popovertarget=menu-sheet]");
    if (!sheet || !b) return;
    b.setAttribute("aria-expanded", "false");
    sheet.addEventListener("toggle", function (e) {
      var open = e.newState === "open";
      b.setAttribute("aria-expanded", String(open));
      b.textContent = b.getAttribute(open ? "data-close" : "data-open");
    });
    each(all("a", sheet), function (a) { a.addEventListener("click", function () { if (sheet.hidePopover) sheet.hidePopover(); }); });
  }

  /* 3. Home's phone action bar: shown once the hero's buttons are gone, until the form. */
  function actbar() {
    var bar = one("[data-actbar]"), hero = one("[data-actbar-hero]"), form = one("[data-actbar-form]");
    if (!bar || !hero || !form || !window.IntersectionObserver) return;
    var phone = matchMedia("(max-width: 600px)");
    function update() {
      show(bar, phone.matches && hero.getBoundingClientRect().bottom < 0 && form.getBoundingClientRect().top > innerHeight);
    }
    var io = new IntersectionObserver(update, { threshold: [0, 1] });
    io.observe(hero);
    io.observe(form);
    phone.addEventListener("change", update);
  }

  /* 4. The contact form: a field is checked when it is left, never per keystroke. */
  function mark(el, err, bad) {
    show(err, bad);
    var ids = (el.getAttribute("aria-describedby") || "").split(" ").filter(function (x) { return x && x !== err.id; });
    if (bad) ids.push(err.id);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" ")); else el.removeAttribute("aria-describedby");
    if (el.tagName === "FIELDSET") return;
    el.classList.toggle("bad", bad);
    if (bad) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
  }
  function wire(form) {
    form.setAttribute("novalidate", "");
    var name = form.elements.name, email = form.elements.email, group = one("fieldset", form);
    var radios = all("input[name=for]", form), btn = one("button[type=submit]", form), label = btn.textContent;
    var shape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, sending = false;
    function err(id) { return one("#" + id, form); }
    function okName() { return name.value.trim() !== ""; }
    function okEmail() { return shape.test(email.value.trim()); }
    function okFor() { var c = false; each(radios, function (r) { c = c || r.checked; }); return c; }
    function onBlur(el, id, ok) {
      el.addEventListener("blur", function () { if (el.value !== "" || el.getAttribute("aria-invalid")) mark(el, err(id), !ok()); });
    }
    onBlur(name, "f-name-err", okName);
    onBlur(email, "f-email-err", okEmail);
    each(radios, function (r) { r.addEventListener("change", function () { mark(group, err("f-for-err"), false); }); });
    function fields(off) { each(all("input, textarea", form), function (f) { if (f.type !== "hidden") f.disabled = off; }); }

    form.addEventListener("submit", function (e) {
      if (sending) { e.preventDefault(); return; }
      var a = okName(), b = okEmail(), c = okFor();
      mark(name, err("f-name-err"), !a);
      mark(email, err("f-email-err"), !b);
      mark(group, err("f-for-err"), !c);
      if (!(a && b && c)) { e.preventDefault(); (!a ? name : !b ? email : radios[0]).focus(); return; }
      if (form.elements.t) form.elements.t.value = String(Math.round(performance.now()));
      sending = true;
      btn.textContent = btn.getAttribute("data-busy");
      btn.setAttribute("aria-busy", "true");
      btn.classList.add("busy");
      /* The fields are collected before this first frame runs, so none is dropped. */
      var start = 0;
      requestAnimationFrame(function tick(now) {
        if (!start) { start = now; fields(true); }
        if (now - start >= 1000) { btn.textContent = btn.getAttribute("data-still"); return; }
        requestAnimationFrame(tick);
      });
    });
    addEventListener("pageshow", function (e) {
      if (!e.persisted) return;
      sending = false;
      btn.textContent = label;
      btn.removeAttribute("aria-busy");
      btn.classList.remove("busy");
      fields(false);
    });
  }

  /* 5. The hand-off line on /contact/: read once from the fragment, taken only whole, and
     built from the parsed numbers and the page's own strings, by textContent. Codes only from
     the page's lists; maxima, total and band must agree. Then the fragment leaves the URL. */
  function carry() {
    var box = one("[data-carry]");
    if (!box) return;
    function at(n) { return box.getAttribute("data-" + n) || ""; }
    function fill(s, k, v) { return s.split(k).join(v); }
    function listed(n, c) { var l = at(n).split(" "); for (var i = 0; i < l.length; i++) if (l[i] && l[i] === c) return l[i]; return ""; }
    var lead = "", text = "", code = "", h = location.hash;
    if (h) try { history.replaceState(null, "", location.pathname); } catch (e) {}
    var m = /^#score=1;([hs]);([cf]);(100|[1-9]?[0-9]);([rps]);([0-9x,-]{1,40})(;r=([a-z0-9-]{1,32}))?$/.exec(h);
    var f = /^#ref=([a-z0-9-]{1,32})$/.exec(h);
    if (m) {
      var pairs = m[5].split(","), core = m[2] === "c", maxes = at(core ? "max-c" : "max-" + m[1] + "f").split(" ");
      var names = at("sections").split("|"), order = core ? [0, 1, 3] : [0, 1, 2, 3, 4, 5], parts = [], P = 0, M = 0, low = false;
      if (pairs.length !== order.length || maxes.length !== order.length) return;
      if (m[7] && !(code = listed("adviser-codes", m[7]))) return;
      for (var i = 0; i < order.length; i++) {
        var ok = maxes[i].split("/");
        if (pairs[i] === "x") { if (ok.indexOf("x") < 0) return; parts.push(at("left-out")); continue; }
        var p = /^(0|[1-9][0-9]?)-([1-9][0-9]?)$/.exec(pairs[i]);
        if (!p || ok.indexOf(p[2]) < 0 || +p[1] > +p[2]) return;
        P += +p[1]; M += +p[2];
        if (2 * p[1] < +p[2]) low = true;
        parts.push(fill(fill(fill(at("pair"), "%s", names[order[i]]), "%p", p[1]), "%m", p[2]));
      }
      var r = 100 * P % M, total = (100 * P - r) / M + (2 * r >= M ? 1 : 0);
      if (+m[3] !== total || m[4] !== (total >= 80 && !low ? "r" : total >= 50 ? "p" : "s")) return;
      lead = at("lead");
      text = fill(fill(at("total"), "%t", m[3]), "%b", at("bands").split("|")["rps".indexOf(m[4])].toLowerCase()) +
        " " + parts.join(at("sep")) + ".";
      if (code) text += " " + fill(at("code"), "%c", code);
    } else if (f && (code = listed("codes", f[1]))) {
      text = fill(at("firm"), "%c", code);
    } else return;
    var h1 = one("main h1"), was = h1.textContent, kept = all("input[name=score]");
    function put(l, t, v) {
      one("[data-carry-lead]", box).textContent = l;
      one("[data-carry-text]", box).textContent = t;
      each(kept, function (k) { k.value = v; });
    }
    put(lead, text, (lead ? lead + " " : "") + text);
    h1.textContent = at("head");
    show(box, true);
    one("[data-carry-drop]", box).addEventListener("click", function () {
      put("", "", "");
      h1.textContent = was;
      show(box, false);
      var first = one("form input[name=name]");
      if (first) first.focus();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    theme();
    menu();
    actbar();
    each(all("form[action=\"/contact/send\"]"), wire);
    carry();
  });
})();

/* questions.js - the Succession Readiness Score's question table, version 1.3.
   Generated by tools/gen_score.py from section 16 of the signed copy sheet. Do not edit it by hand.
   It carries ids, points and flags, and the six section names; every other word a visitor
   reads is in the page's HTML. */
(function (root) {
  "use strict";
  var SS = root.SuccessionScore = root.SuccessionScore || {};

  // A question row is [question id, section id, options, flags].
  // Options are "<option id><points>": a, b, c and d in the order the sheet lists them, ns for Not sure.
  // "na" is Doesn't apply and has no points. Flags: "c" marks a core question, "g" the gate of its section.
  function questions(track, rows) {
    return rows.map(function (r) {
      var options = {}, na = false;
      r[2].split(" ").forEach(function (t) {
        if (t === "na") { na = true; } else { options[t.slice(0, -1)] = +t.slice(-1); }
      });
      return { id: r[0], track: track, section: r[1], options: options, na: na,
        gate: r[3].indexOf("g") !== -1, core: r[3].indexOf("c") !== -1 };
    });
  }

  // A section is [id, label]. A map node is [node id, the sheet id of its label, its question ids].
  function track(id, sections, core, nodes, rows) {
    return {
      id: id,
      sections: sections.map(function (s) { return { id: s[0], label: s[1] }; }),
      core: core.split(" "),
      nodes: nodes.map(function (n) { return { id: n[0], labelId: n[1], questions: n[2].split(" ") }; }),
      questions: questions(id, rows)
    };
  }

  SS.bank = {
    version: "1.3",
    tracks: {
      household: track("household",
        [["access", "Access"], ["inventory", "Inventory"], ["hardening", "Hardening"], ["instructions", "Instructions"], ["continuity", "Continuity"], ["ai", "AI & agents"]],
        "H-A1 H-A2 H-A3 H-I1 H-I2 H-I3 H-N1 H-N2 H-N3",
        [["email", "MP2", "H-A1"], ["phone", "MP3", "H-A2"], ["bank", "MP4", "H-I2"], ["photos", "MP5", "H-I3 H-H7"], ["passwords", "MP6", "H-A3"], ["home-network", "MP7", "H-C1"]],
        [
          ["H-A1", "access", "a4 b2 c0 ns0", "c"],
          ["H-A2", "access", "a4 b2 c0 ns0", "c"],
          ["H-A3", "access", "a4 b3 c1 d0 ns0", "c"],
          ["H-A4", "access", "a4 b2 c0 ns0", ""],
          ["H-A5", "access", "a4 b2 c0 ns0", ""],
          ["H-I1", "inventory", "a4 b2 c0 ns0", "c"],
          ["H-I2", "inventory", "a4 b2 c0 ns0", "c"],
          ["H-I3", "inventory", "a4 b2 c0 ns0", "c"],
          ["H-I4", "inventory", "a4 b2 c0 ns0", ""],
          ["H-I5", "inventory", "a4 b1 c0 ns0", ""],
          ["H-H1", "hardening", "a4 b0 ns0", ""],
          ["H-H2", "hardening", "a4 b3 c1 d0 ns0", ""],
          ["H-H3", "hardening", "a4 b2 c0 ns0", ""],
          ["H-H4", "hardening", "a4 b1 c0 ns0", ""],
          ["H-H5", "hardening", "a4 b2 c0 ns0", ""],
          ["H-H6", "hardening", "a4 b0 ns0", ""],
          ["H-H7", "hardening", "a4 b3 c0 ns0", ""],
          ["H-N1", "instructions", "a4 b2 c0 ns0", "c"],
          ["H-N2", "instructions", "a4 b2 c0 ns0", "c"],
          ["H-N3", "instructions", "a4 b2 c0 ns0", "c"],
          ["H-C1", "continuity", "a4 b2 c0 ns0", ""],
          ["H-C2", "continuity", "a4 b2 c0 ns0 na", ""],
          ["H-X1", "ai", "a4 b2 c0 ns0 na", "g"],
          ["H-X2", "ai", "a4 b2 c0 ns0", ""],
          ["H-X3", "ai", "a4 b2 c0 ns0", ""]
        ]),
      business: track("business",
        [["access", "Access"], ["inventory", "Inventory"], ["hardening", "Hardening"], ["instructions", "Instructions"], ["continuity", "Continuity"], ["ai", "AI & agents"]],
        "S-A1 S-A2 S-A3 S-I1 S-I2 S-I3 S-N1 S-N2 S-N4",
        [["email", "MP2", "S-A1"], ["domain", "MP8", "S-A2"], ["bank-payroll", "MP9", "S-A3"], ["files", "MP10", "S-H6"], ["passwords", "MP6", "S-A4"], ["systems-list", "MP11", "S-I1"]],
        [
          ["S-A1", "access", "a4 b2 c0 ns0", "c"],
          ["S-A2", "access", "a4 b2 c0 ns0", "c"],
          ["S-A3", "access", "a4 b2 c0 ns0", "c"],
          ["S-A4", "access", "a4 b3 c1 d0 ns0", ""],
          ["S-A5", "access", "a4 b2 c0 ns0", ""],
          ["S-I1", "inventory", "a4 b2 c0 ns0", "c"],
          ["S-I2", "inventory", "a4 b2 c0 ns0", "c"],
          ["S-I3", "inventory", "a4 b2 c0 ns0", "c"],
          ["S-I4", "inventory", "a4 b2 c0 ns0", ""],
          ["S-I5", "inventory", "a4 b1 c0 ns0", ""],
          ["S-H1", "hardening", "a4 b2 c0 ns0", ""],
          ["S-H2", "hardening", "a4 b0 ns0", ""],
          ["S-H3", "hardening", "a4 b1 c0 ns0", ""],
          ["S-H4", "hardening", "a4 b2 c0 ns0", ""],
          ["S-H5", "hardening", "a4 b2 c0 ns0", ""],
          ["S-H6", "hardening", "a4 b3 c1 d0 ns0", ""],
          ["S-H7", "hardening", "a4 b2 c0 ns0", ""],
          ["S-N1", "instructions", "a4 b2 c0 ns0", "c"],
          ["S-N2", "instructions", "a4 b2 c0 ns0", "c"],
          ["S-N3", "instructions", "a4 b2 c0 ns0", ""],
          ["S-N4", "instructions", "a4 b2 c0 ns0", "c"],
          ["S-C1", "continuity", "a4 b2 c0 ns0", ""],
          ["S-C2", "continuity", "a4 b2 c0 ns0", ""],
          ["S-C3", "continuity", "a4 b2 c0 ns0", ""],
          ["S-C4", "continuity", "a4 b2 c0 ns0", ""],
          ["S-X1", "ai", "a4 b2 c0 ns0 na", "g"],
          ["S-X2", "ai", "a4 b2 c0 ns0", ""],
          ["S-X3", "ai", "a4 b2 c0 ns0", ""],
          ["S-X4", "ai", "a4 b2 c0 ns0", ""]
        ])
    }
  };
})(this);

/* score.module.js - the Succession Readiness Score's scorer, version 1.3 (spec v1.2 as amended by
   orders v1.1, Amendment 2, A3). Pure: it reads only its arguments and the question table in
   questions.js, keeps nothing, and touches nothing outside itself. Two functions on the one
   global, SuccessionScore:
     scoreAnswers(track, answers, depth)  the score, the band, the sections, the flags and the first three
     mapStates(track, answers, depth)     the map: each node "ok", "gap" or "unasked"
   track is "household" or "business"; depth is "core" (the nine core questions) or "full";
   answers maps question ids to option ids ("a" to "d", "ns" for Not sure, "na" for Doesn't apply). */
(function (root) {
  "use strict";
  var SS = root.SuccessionScore = root.SuccessionScore || {};
  var own = Object.prototype.hasOwnProperty;

  function answerOf(answers, id) {
    return own.call(answers, id) ? answers[id] : undefined;
  }

  // The questions in scope, checked. Returns { error } or what both functions share.
  function prepare(track, answers, depth) {
    var tracks = SS.bank.tracks;
    if (typeof track !== "string" || !own.call(tracks, track)) { return { error: "unknown track: " + track }; }
    if (depth !== "core" && depth !== "full") { return { error: "unknown depth: " + depth }; }
    var a = (answers !== null && typeof answers === "object") ? answers : {};
    var t = tracks[track];
    var scope = t.questions.filter(function (q) { return depth === "full" || q.core; });

    // The gate first: Doesn't apply on a gate question leaves its whole section out, unchecked.
    var gated = {};
    scope.forEach(function (q) { if (q.gate && answerOf(a, q.id) === "na") { gated[q.section] = true; } });

    var unanswered = [], unknown = [], naNotAllowed = [];
    scope.forEach(function (q) {
      if (gated[q.section]) { return; }
      var v = answerOf(a, q.id);
      if (v === undefined || v === null) { unanswered.push(q.id); }
      else if (v === "na") { if (!q.na) { naNotAllowed.push(q.id); } }
      else if (typeof v !== "string" || !own.call(q.options, v)) { unknown.push(q.id); }
    });
    if (unanswered.length) { return { error: "unanswered: " + unanswered.join(", ") }; }
    if (unknown.length) { return { error: "unknown option: " + unknown.join(", ") }; }
    if (naNotAllowed.length) { return { error: "na not allowed: " + naNotAllowed.join(", ") }; }

    var leftOut = {};
    scope.forEach(function (q) { if (gated[q.section] || answerOf(a, q.id) === "na") { leftOut[q.id] = true; } });
    return { t: t, a: a, scope: scope, leftOut: leftOut };
  }

  // Round half up on 100 * points / max, in integers.
  function percent(points, max) {
    if (max === 0) { return 0; }
    var q = Math.floor(100 * points / max);
    var r = 100 * points - q * max;
    return 2 * r >= max ? q + 1 : q;
  }

  SS.scoreAnswers = function (track, answers, depth) {
    var e = prepare(track, answers, depth);
    if (e.error) { return e; }
    var sections = e.t.sections.map(function (s) {
      return { id: s.id, label: s.label, points: 0, max: 0, state: "not-asked" };
    });
    var byId = {};
    sections.forEach(function (s) { byId[s.id] = s; });
    var points = 0, max = 0, flags = [], excluded = [], losses = [];

    e.scope.forEach(function (q, order) {
      var s = byId[q.section];
      if (s.state === "not-asked") { s.state = "left-out"; }
      if (e.leftOut[q.id]) { excluded.push(q.id); return; }
      var v = e.a[q.id], p = q.options[v];
      s.state = "scored";
      s.points += p; s.max += 4;
      points += p; max += 4;
      if (v === "ns") { flags.push(q.id); }
      if (p < 4) { losses.push({ id: q.id, option: v, loss: 4 - p, order: order }); }
    });

    var total = percent(points, max);
    var under = sections.filter(function (s) { return s.max > 0 && s.points * 2 < s.max; })
      .map(function (s) { return s.id; });
    var band = (total >= 80 && under.length === 0) ? "ready" : total >= 50 ? "partway" : "starting";
    losses.sort(function (x, y) { return y.loss - x.loss || x.order - y.order; });

    return {
      version: "1.3", track: track, depth: depth, total: total, band: band,
      points: points, max: max, floorHeld: total >= 80 ? under : [],
      sections: sections, flags: flags,
      firstThree: losses.slice(0, 3).map(function (l) { return { id: l.id, option: l.option, loss: l.loss }; }),
      excluded: excluded
    };
  };

  // A node is "ok" when every question behind it that is in scope carries 3 or 4 points, "gap"
  // when one carries 0, 1 or 2 (a Not sure is 0), and "unasked" when none of them is in scope.
  SS.mapStates = function (track, answers, depth) {
    var e = prepare(track, answers, depth);
    if (e.error) { return e; }
    var live = {};
    e.scope.forEach(function (q) { if (!e.leftOut[q.id]) { live[q.id] = q; } });
    return e.t.nodes.map(function (n) {
      var asked = n.questions.filter(function (id) { return own.call(live, id); });
      var state = "unasked";
      if (asked.length) {
        state = asked.some(function (id) { return live[id].options[e.a[id]] <= 2; }) ? "gap" : "ok";
      }
      return { id: n.id, state: state };
    });
  };
})(this);

/* score-page.js - the Score's page (orders v1.1, A2 to A5): reads the answers, asks SuccessionScore
   for the result and the map, and shows them. Every word shown is in the page's HTML. It keeps and
   sends nothing; its two links (report mail, call) hold no answer and go nowhere until followed. */
(function (root) {
  "use strict";
  var SS = root.SuccessionScore, doc = root.document;
  if (!SS || !SS.bank || !doc) { return; }
  var html = doc.documentElement;
  html.classList.add("score-js");   // first: hides the hand-score parts (spec v1.2 section 8)

  // A link code names the firm that shared the page: read from the address, never kept (spec section 7).
  var REFS = { ctl: { kind: "law-firm" } };
  var own = Object.prototype.hasOwnProperty;
  var L = { household: "h", business: "s", core: "c", full: "f", ready: "r", partway: "p", starting: "s" };
  var BAND = { ready: "P10", partway: "P11", starting: "P12" };
  var S = {}, form, banks = {}, res, live, ref = null, code = "", track = "household", depth = "core";
  var last = null, callBase, mailBase;

  function one(s, el) { return (el || doc).querySelector(s); }
  function all(s, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(s)); }
  function R(name) { return one("[data-" + name + "]", res); }
  function show(el, on) { if (el) { if (on) { el.removeAttribute("hidden"); } else { el.setAttribute("hidden", ""); } } }
  function words(el) { return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; }
  function str(id) { return own.call(S, id) ? S[id] : ""; }
  // A pattern line: the sheet's example (data-example), its numbers replaced in order; null keeps one.
  function nums(el, v) {
    var i = 0, ex = el.getAttribute ? el.getAttribute("data-example") : el;
    return ex.replace(/[0-9]+/g, function (d) { var x = v[i++]; return x === null || x === undefined ? d : String(x); });
  }
  function fill(el, v) { el.textContent = nums(el, v); }
  // Mail carries the sheet's characters as typed (N13): straight quotes.
  function typed(s) { return s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, "\""); }
  function param(n) { var m = new RegExp("[?&]" + n + "=([^&#]*)").exec(root.location.search); return m ? m[1] : null; }
  function say(msg) { live.textContent = ""; root.requestAnimationFrame(function () { live.textContent = msg; }); }

  // Names joined as the sheet's MA2 and MA3 examples join them.
  function joiner(ex, list) {
    var body = ex.slice(ex.indexOf(": ") + 2).replace(/\.$/, ""), at = -1, first = list.filter(function (n) { return body.indexOf(n) === 0; })[0] || "";
    var rest = body.slice(first.length);
    list.forEach(function (n) { var k = n === first ? -1 : rest.indexOf(n); if (k > 0 && (at < 0 || k < at)) { at = k; } });
    return rest.slice(0, at);
  }
  function joinNames(list) {
    var mn = str("MN-H").split(" \u00b7 ");
    return list.join(joiner(str(list.length === 2 ? "MA2" : "MA3"), mn));
  }
  function headLine(id, list) { var ex = str(id); return ex.slice(0, ex.indexOf(": ") + 2) + joinNames(list) + "."; }

  function bank() { return banks[track]; }
  function qs(t) { return all("fieldset[data-q]", banks[t || track]); }
  function scoped() { return qs().filter(function (f) { return (depth === "full" || f.classList.contains("core")) && !f.disabled; }); }
  function answer(f) { var c = one("input:checked", f); return c ? c.value : null; }
  function gaps() { return scoped().filter(function (f) { return answer(f) === null; }); }
  function sec(f) { return f.closest("section").getAttribute("data-sec"); }
  function trackLabel() { return words(one("input[name=track]:checked", form).parentNode); }

  function layout() {
    show(banks.household, track === "household");
    show(banks.business, track === "business");
    all(".qsec.deep, fieldset.deep", bank()).forEach(function (el) { show(el, depth === "full"); });
  }
  // The gate (H-X1, S-X1): Doesn't apply leaves its section out; any other answer brings it back.
  function gate(g) {
    var out = answer(g) === "na";
    all("fieldset[data-q]", g.closest("section")).forEach(function (f) {
      if (f === g) { return; }
      if (out) { clear(f); }
      f.disabled = out;
    });
    return out;
  }
  function clear(f) { all("input", f).forEach(function (i) { i.checked = false; }); f.classList.remove("answered"); }
  function clearAll() {
    qs("household").concat(qs("business")).forEach(function (f) { clear(f); f.disabled = false; });
    depth = "core";
    last = null;
    show(res, false);
    show(R("stale"), false);
    show(one("[data-gd3]"), false);
    html.classList.remove("scored");
    calls(callBase);
  }

  function progress() {
    var p = one("[data-prog]"), list = scoped(), g = gaps(), on = g.length ? sec(g[0]) : "";
    fill(one("[data-prog-count]", p), [list.length - g.length, list.length]);
    all("li[data-sec]", p).forEach(function (li) {
      var id = li.getAttribute("data-sec"), mine = list.filter(function (f) { return sec(f) === id; });
      show(li, mine.length > 0);
      li.classList.toggle("on", id === on);
      li.classList.toggle("done", mine.length > 0 && mine.every(function (f) { return answer(f) !== null; }));
    });
  }

  function press() {
    var g = gaps(), a = {};
    if (g.length) {
      one("input:not(:disabled)", g[0]).focus();
      say(g.length === 1 ? str("X5") : nums(str("P07"), [g.length]));
      return;
    }
    scoped().forEach(function (f) { a[f.getAttribute("data-q")] = answer(f); });
    var r = SS.scoreAnswers(track, a, depth), m = SS.mapStates(track, a, depth);
    if (!r.error && !m.error) { draw(r, m); }
  }

  function moveFor(e) {
    var b = bank(), q = "[data-move=\"" + e.id;
    return words(one(".mv-t", one(q + ":" + e.option + "\"]", b) || one(q + "\"]", b)));
  }
  function x20(r) { return str("X20").replace("{total}", String(r.total)).replace("{band}", str(BAND[r.band])); }
  function depthLine(r) { return depth === "core" ? words(R("dl1")) : nums(R("dl2"), [r.max / 4]); }

  function drawMap(m) {
    var svg = one("svg[data-map=\"" + track + "\"]", res), lists = { ok: [], gap: [], unasked: [] };
    var mn = str(track === "household" ? "MN-H" : "MN-S").split(" \u00b7 "), label = [str("MA1")];
    all("svg[data-map]", res).forEach(function (s) { show(s, s === svg); });
    m.forEach(function (n, i) {
      one("line[data-node=\"" + n.id + "\"]", svg).setAttribute("class", n.state === "unasked" ? "ln" : n.state);
      lists[n.state].push(mn[i]);
    });
    [["ok", "MA2"], ["gap", "MA3"], ["unasked", "MA4"]].forEach(function (k) {
      if (lists[k[0]].length) { label.push(headLine(k[1], lists[k[0]])); }
    });
    svg.setAttribute("aria-label", label.join(" "));
    show(R("ml3"), lists.unasked.length > 0);
  }

  // The call links (A5): the result rides the fragment, which never leaves the browser.
  function calls(h) { all("[data-call]").forEach(function (a) { a.setAttribute("href", h); }); }
  function handoff(r) {
    if (ref && ref.kind === "law-firm") { return callBase + "#ref=" + code; }
    var pairs = r.sections.filter(function (s) { return depth === "full" || s.state === "scored"; })
      .map(function (s) { return s.state === "scored" ? s.points + "-" + s.max : "x"; });
    return callBase + "#score=1;" + L[track] + ";" + L[depth] + ";" + r.total + ";" + L[r.band] + ";" +
      pairs.join(",") + (ref && ref.kind === "adviser" ? ";r=" + code : "");
  }
  // The report mail (C4): never an answer.
  function mailLink(r, moves) {
    var p25 = str("P25"), first = SS.bank.tracks[track].sections[0].label;
    var lines = [trackLabel(), x20(r), depthLine(r)];
    r.sections.forEach(function (s) {
      if (s.state === "scored") { lines.push(s.label + nums(p25.slice(first.length), [s.points, s.max])); }
      else if (s.id === "ai" && s.state === "left-out") { lines.push(str("P24")); }
    });
    if (moves.length) {
      lines.push(words(one("#r-moves", res)));
      moves.forEach(function (t, i) { lines.push((i + 1) + ". " + t); });
    }
    lines.push(str("P23"));
    var subject = str("P22") + (ref && ref.kind === "adviser" ? str("P26").replace("<code>", code) : "");
    return mailBase + "?subject=" + encodeURIComponent(typed(subject)) + "&body=" + encodeURIComponent(typed(lines.join("\r\n")));
  }

  function draw(r, m) {
    var law = !!(ref && ref.kind === "law-firm"), full = depth === "full", floor = R("floor"), p15 = R("p15");
    var labels = SS.bank.tracks[track].sections.filter(function (s) { return r.floorHeld.indexOf(s.id) >= 0; })
      .map(function (s) { return s.label; });
    last = r;
    show(R("stale"), false);
    show(R("partner"), !!ref);
    R("total").textContent = String(r.total);
    show(R("dl1"), !full);
    R("dl2").textContent = depthLine(r);
    show(R("dl2"), full);
    all("[data-band]", res).forEach(function (b) { show(b, b.getAttribute("data-band") === r.band); });
    if (labels.length) { floor.textContent = floor.getAttribute("data-example").replace("<Section>", joinNames(labels)); }
    show(floor, labels.length > 0);
    r.sections.forEach(function (s) {
      var li = one("li[data-meter=\"" + s.id + "\"]", res), mt = one("meter", li);
      show(li, s.state === "scored");
      if (s.state === "scored") {
        mt.setAttribute("max", String(s.max));
        mt.setAttribute("value", String(s.points));
        fill(one("[data-pts]", li), [s.points, s.max]);
      }
    });
    show(R("g2b"), r.sections.some(function (s) { return s.id === "ai" && s.state === "left-out"; }));
    fill(R(full ? "hs3" : "hs2"), [null, r.max, null, r.points, r.max, r.total]);
    show(R("hs2"), !full);
    show(R("hs3"), full);
    show(R("hs4"), r.excluded.length > 0);
    drawMap(m);

    show(R("flags"), r.flags.length > 0);
    if (r.flags.length > 1) { fill(p15, [r.flags.length]); }
    show(p15, r.flags.length > 1);
    show(R("p16"), r.flags.length === 1);
    var moves = r.firstThree.map(moveFor), ol = R("moves");
    while (ol.firstChild) { ol.removeChild(ol.firstChild); }
    moves.forEach(function (t) { var li = doc.createElement("li"); li.textContent = t; ol.appendChild(li); });
    show(R("moves-block"), moves.length > 0);
    show(R("b9"), r.band === "partway");

    calls(handoff(r));
    show(R("f5"), !law);
    show(R("f6"), law);
    fill(R("go-deeper"), [all("fieldset.deep", bank()).length]);
    show(R("deeper"), !full);
    all("[data-close]", res).forEach(function (c) { show(c, c.getAttribute("data-close") === r.band); });
    R("mail").setAttribute("href", mailLink(r, moves));
    show(R("mail"), !law);
    show(R("p28"), law);

    var d = new Date(), two = function (n) { return (n < 10 ? "0" : "") + n; };
    one("[data-print-date]").textContent = d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " \u00b7 " + trackLabel();
    form.parentNode.insertBefore(res, form);   // the result takes the form's place at the top (A2)
    show(res, true);
    html.classList.add("scored");
    say(x20(r));
    res.focus({ preventScroll: true });
    res.scrollIntoView();
  }

  function deeper() {
    depth = "full";
    layout();
    show(R("deeper"), false);
    show(one("[data-gd3]"), true);
    progress();
    var g = gaps();
    if (g.length) { one("input:not(:disabled)", g[0]).focus(); }
    say(str("GD3"));
  }

  function change(e) {
    var t = e.target, f = t.closest("fieldset[data-q]");
    if (t.name === "track") {
      if (t.value === track) { return; }
      var any = qs("household").concat(qs("business")).some(function (q) { return answer(q) !== null; });
      if (any && !root.confirm(str("X4"))) { one("input[name=track][value=\"" + track + "\"]", form).checked = true; return; }
      clearAll();
      track = t.value;
    } else if (f) {
      f.classList.add("answered");
      if (f.hasAttribute("data-gate") && gate(f)) { say(str("P08")); }
      if (last && !res.hidden) { show(R("stale"), true); }
    }
    layout();
    progress();
  }

  // Nothing is kept between visits: every control starts empty, on load and on Back (spec section 1).
  function fresh() {
    form.reset();
    clearAll();
    var t = param("track");
    track = t === "business" ? t : "household";
    one("input[name=track][value=\"" + track + "\"]", form).checked = true;
    layout();
    progress();
  }

  function start() {
    form = one("[data-score-form]");
    res = one("[data-result]");
    live = one("[data-live]");
    if (!form || !res || !live) { return; }
    banks.household = one(".bank[data-track=household]", form);
    banks.business = one(".bank[data-track=business]", form);
    all("[data-strings] [data-s]").forEach(function (el) { S[el.getAttribute("data-s")] = el.textContent; });
    var c = param("ref");
    if (c && /^[a-z0-9-]{1,32}$/.test(c) && own.call(REFS, c)) { code = c; ref = REFS[c]; }
    [["progress", doc], ["score-me", doc], ["report", res]].forEach(function (k) {
      one("[data-slot=" + k[0] + "]", k[1]).appendChild(one("template[data-tpl=" + k[0] + "]").content.cloneNode(true));
    });
    callBase = R("call").getAttribute("href");
    mailBase = R("mail").getAttribute("href");
    all("[data-prog-count], [data-dl2], [data-floor], [data-hs2], [data-hs3], [data-p15], [data-go-deeper], [data-pts]")
      .forEach(function (el) { el.setAttribute("data-example", el.textContent); });

    form.addEventListener("change", change);
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    one("[data-score-me]").addEventListener("click", press);
    R("go-deeper").addEventListener("click", deeper);
    R("start-over").addEventListener("click", function () {
      if (!root.confirm(str("SO2"))) { return; }
      clearAll();
      layout();
      progress();
      one("input", qs()[0]).focus();
    });
    R("print").addEventListener("click", function () { root.print(); });
    root.addEventListener("pageshow", function (e) { if (e.persisted) { fresh(); } });
    fresh();
  }

  if (doc.readyState === "loading") { doc.addEventListener("DOMContentLoaded", start); } else { start(); }
})(this);
