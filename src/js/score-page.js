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
