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

/* trust-page.js - Someone You Trust (/someone-you-trust/): the map, the panel beside it and the short tour.
   Every word it shows is in the page's HTML. What a visitor marks or types stays in this page's memory: it is not
   kept, not put in the address and not sent. The one way out is the visitor's own Copy button. Typed words only ever
   become text, never markup. Without this script the page shows its list of accounts and steps instead. */
(function () {
  "use strict";
  const doc = document, html = doc.documentElement;
  html.classList.add("trust-js"); // first: shows the map's parts and puts the plain list away
  const $ = (id) => doc.getElementById("tr-" + id);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const S = {};
  const say = (key, v = {}) => S[key].replace(/\{([nmx])\}/g, (all, k) => (k in v ? String(v[k]) : all));

  /* ---- The tour ---- */

  /* stops: [{ text, ... }]; light(stop or null, moved) marks the part a stop names. spot(stop) gives { part, pins }: the
     elements the stop names, and anything of the page's own that is pinned to the top of the window. */
  function runTour(stops, light, spot) {
    const box = $("tour"), back = $("back"), next = $("next");
    let at = 0, wide = innerWidth, soon = 0, opening = true; // opening: stop 1 as the page opened, until the visitor moves the tour
    try { history.scrollRestoration = "manual"; } catch (e) { /* the browser keeps its own */ }
    const place = (scroll) => { if (!box.hidden) (opening ? openCard : placeCard)(box, spot(stops[at]), scroll); };
    const draw = (moved) => {
      if (moved) opening = false;
      $("tour-count").textContent = say("step", { n: at + 1, m: stops.length });
      $("tour-text").textContent = stops[at].text;
      back.setAttribute("aria-disabled", String(at === 0));
      next.textContent = say(at === stops.length - 1 ? "done" : "next");
      light(stops[at], moved);
      place(moved);
    };
    const close = () => { opening = false; box.hidden = true; box.classList.remove("at-top", "flip"); unpin(); light(null, false); $("title").focus(); };
    next.addEventListener("click", () => { if (at === stops.length - 1) close(); else { at++; draw(true); } });
    back.addEventListener("click", () => { if (at > 0) { at--; draw(true); } });
    $("skip").addEventListener("click", close);
    $("replay").addEventListener("click", () => { at = 0; box.hidden = false; draw(true); next.focus({ preventScroll: true }); });
    doc.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden && !doc.querySelector(".menu[aria-expanded=true]")) close(); });
    addEventListener("resize", () => { clearTimeout(soon); soon = setTimeout(() => {
      const moved = innerWidth !== wide; wide = innerWidth;
      if (!(opening && !moved && scrollY > 0)) place(moved); // a phone's address bar moving under a scrolled page leaves the card be
    }, 150); });
    draw(false);
    doc.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => place(true))));
  }

  /* Put the card where it covers none of the part. It tries the bottom edge (its own side, then the other side where the
     card is narrower than the window), then the top edge, and takes the first that shows the whole part clear of the card,
     of the site's header where that stays, and of anything pinned over it, at the scroll nearest the visitor's. Each try
     is measured at its own scroll: an instant scroll and back inside one task, so nothing is painted between, because a
     pinned picture moves unlike the page. The chosen scroll is then taken, smoothly unless motion is reduced. */
  const head = doc.getElementsByClassName("site-head");
  let freed = []; // pins let go for one stop, put back on the next stop or when the tour ends
  function unpin() { for (const p of freed) p.classList.remove("tr-free"); freed = []; }
  function placeCard(box, { part, pins = [] }, scroll) {
    if (scroll) unpin(); // a resize that keeps the width lets no pin go and puts none back, and measures the stop where the page stands
    const V = innerHeight, y0 = scrollY, most = Math.max(0, html.scrollHeight - V), gap = 14, bars = [...head, ...pins];
    // A pinned element covers what follows it once it reaches its place at the top: held there, or pushed off by the end of its box.
    const stuck = (p) => { const s = getComputedStyle(p); return s.position === "sticky" && p.getBoundingClientRect().top <= (parseFloat(s.top) || 0) + 1; };
    const look = (els, c, high) => {
      const o = { y: scrollY, ok: true, lo: -Infinity, hi: Infinity, top: Infinity, bottom: -Infinity, left: Infinity, right: -Infinity };
      for (const e of els) {
        const r = e.getBoundingClientRect(), held = pins.some((p) => p.contains(e) && stuck(p)); let top = 0, bottom = V;
        if (r.right > c.left && r.left < c.right) { if (high) top = c.bottom + gap; else bottom = c.top - gap; }
        for (const p of bars) {
          if (p.contains(e) || (held && !pins.includes(p))) continue; // a pinned part already sits just under the header
          const q = p.getBoundingClientRect();
          if (stuck(p) && q.right > r.left && q.left < r.right && p.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) top = Math.max(top, q.bottom + gap);
        }
        if (r.top < top - 0.5 || r.bottom > bottom + 0.5) o.ok = false;
        if (!held) { o.lo = Math.max(o.lo, r.bottom - bottom); o.hi = Math.min(o.hi, r.top - top); }
        o.top = Math.min(o.top, r.top); o.bottom = Math.max(o.bottom, r.bottom); o.left = Math.min(o.left, r.left); o.right = Math.max(o.right, r.right);
      }
      return o;
    };
    const plan = (els, [high, flip]) => {
      box.classList.toggle("at-top", high); box.classList.toggle("flip", flip);
      const c = box.getBoundingClientRect(), seen = new Map(), todo = [y0];
      while (todo.length && seen.size < 12) {
        const want = Math.round(Math.min(most, Math.max(0, todo.shift())));
        if (seen.has(want)) continue;
        scrollTo(0, want); const o = look(els, c, high); seen.set(want, o);
        if (!o.ok && scroll) for (const d of [o.lo, o.hi]) if (isFinite(d)) todo.push(o.y + d);
      }
      let best = null;
      for (const o of seen.values()) if (o.ok && (!best || Math.abs(o.y - y0) < Math.abs(best.y - y0))) best = o;
      return best;
    };
    box.classList.remove("at-top", "flip");
    const slots = sides(box), main = part.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const loose = pins.filter((p) => !main.some((e) => p.contains(e)));
    const letGo = () => { if (freed.length || !loose.length) return false; for (const p of loose) p.classList.add("tr-free"); freed = loose; return true; };
    let pick = null;
    // First with the pinned picture where it is, then with it let go for this stop.
    for (const release of [false, true]) {
      if (release && (!scroll || !letGo())) continue;
      for (const slot of slots) { const b = plan(main, slot); if (b) { pick = { slot, y: b.y }; break; } }
      if (pick) break;
    }
    if (!pick) { // Too short for both: in each slot the part's top goes just clear of the card, and the slot taken is the one
      // that leaves the part's center clear and covers the least of it.
      if (scroll) letGo();
      const far = { left: 0, right: 0, top: -1e6, bottom: -1e6 };
      let best = null;
      for (const slot of slots) {
        box.classList.toggle("at-top", slot[0]); box.classList.toggle("flip", slot[1]);
        const c = box.getBoundingClientRect(); scrollTo(0, y0); const o = look(main, c, slot[0]);
        const y = scroll && isFinite(o.hi) ? Math.min(most, Math.max(0, y0 + o.hi)) : y0;
        scrollTo(0, y); const n = look(main, far, false), cx = (n.left + n.right) / 2, cy = (n.top + n.bottom) / 2;
        const hides = cx > c.left && cx < c.right && cy > c.top && cy < c.bottom ? Infinity
          : Math.max(0, Math.min(n.right, c.right) - Math.max(n.left, c.left)) * Math.max(0, Math.min(n.bottom, c.bottom) - Math.max(n.top, c.top));
        if (!best || hides < best.hides) best = { slot, y, hides };
      }
      pick = { slot: best.slot, y: best.y, short: true };
    }
    scrollTo(0, y0);
    box.classList.toggle("at-top", pick.slot[0]); box.classList.toggle("flip", pick.slot[1]); box.dataset.fit = pick.short ? "short" : "clear";
    if (scroll && Math.abs(pick.y - y0) > 0.5) scrollTo({ top: pick.y, behavior: still.matches ? "auto" : "smooth" });
  }
  // The card's places, [top edge, left side]: on a phone it is as wide as the window, so only the edge changes.
  const sides = (box) => (box.getBoundingClientRect().width > innerWidth - 60 ? [[false, false], [true, false]] : [[false, false], [false, true], [true, false], [true, true]]);

  /* Stop 1 as the page opens: nothing scrolls, not even to measure, so the title and the line under it stay in view. The card
     takes the slot that keeps off the h1, then off that line, and then covers the least of the part (ties: bottom, own side
     first, then top). */
  function openCard(box, { part }) {
    const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const u = part[0].getBoundingClientRect(), h1 = $("title").getBoundingClientRect(), deck = doc.querySelector(".tr-top .lede").getBoundingClientRect();
    box.classList.remove("at-top", "flip");
    let best = null;
    for (const slot of sides(box)) {
      box.classList.toggle("at-top", slot[0]); box.classList.toggle("flip", slot[1]);
      const c = box.getBoundingClientRect(), d = area(deck, c), k = [area(h1, c) > 0 ? 1 : 0, d > 0 ? 1 : 0, area(u, c), d];
      const i = best ? k.findIndex((v, j) => v !== best.k[j]) : -1;
      if (!best || (i >= 0 && k[i] < best.k[i])) best = { slot, k };
    }
    box.classList.toggle("at-top", best.slot[0]); box.classList.toggle("flip", best.slot[1]); box.dataset.fit = "opening";
  }

  /* ---- The map ---- */

  /* Where each of the seven sits, and how its line bends round the others. Names and steps come from the page's list. */
  const PLACES = {
    email: { spot: [190, 46], bend: [250, 230] }, phone: { spot: [450, 46], bend: [390, 230] },
    bank: { spot: [100, 226], bend: [240, 232] }, photos: { spot: [540, 226], bend: [400, 232] },
    network: { spot: [118, 316] }, passwords: { spot: [530, 316] }, ai: { spot: [320, 504], round: true },
  };
  /* Five free places for added accounts: where each sits and how its two lines bend round the others. */
  const SLOTS = [
    { spot: [110, 406], bendToday: [245, 330] }, { spot: [530, 406], bendToday: [395, 330] },
    { spot: [110, 496], bend: [225, 455], low: 1 }, { spot: [530, 496], bend: [415, 455], low: -1 },
    { spot: [110, 136], bend: [240, 215] },
  ];
  const LINES = { could: "ok", notyet: "gap", unsure: "dots" };
  const PILLS = { could: "nd", notyet: "nd gapn", unsure: "nd dotn" };
  const YOU = [320, 196], TRUST = [320, 360], FACE = "\"Atkinson Hyperlegible Next\", system-ui, sans-serif";

  function start() {
    const words = (el) => el.textContent.replace(/\s+/g, " ").trim();
    doc.querySelectorAll("[data-strings] [data-s]").forEach((el) => { S[el.dataset.s] = words(el); });
    const svg = $("map"), panel = $("panel"), nodes = $("nodes"), states = [...panel.querySelectorAll("input[name=tr-state]")];
    const STATES = {};
    states.forEach((i) => { STATES[i.value] = words(i.parentNode); });
    const all = [...doc.querySelectorAll("#tr-list [data-account]")].map((el) => ({
      ...PLACES[el.dataset.account], id: el.dataset.account, name: words(el.querySelector("h3")), moves: [...el.querySelectorAll("li")].map(words), state: "unsure",
    }));
    let person = say("person"), view = "today", chosen = null, fs = 25, k = 1, serial = 0;

    function mk(tag, at, text) {
      const e = doc.createElementNS(svg.namespaceURI, tag);
      for (const n in at) e.setAttribute(n, at[n]);
      if (text !== undefined) e.textContent = text;
      return e;
    }
    const pen = doc.createElement("canvas").getContext("2d");
    const wide = (t, w = 700) => { pen.font = `${w} ${fs}px ${FACE}`; return pen.measureText(t).width; };
    function fit(t, max) { if (wide(t) <= max) return t; let s = t; while (s.length > 1 && wide(s + "\u2026") > max) s = s.slice(0, -1).trimEnd(); return s + "\u2026"; }
    /* One line if it is short, else two, broken at the space nearest the middle. */
    function twoLines(t) {
      if (t.length < 10) return [t];
      const gaps = [...t].map((c, i) => (c === " " ? i : -1)).filter((i) => i > 0).sort((a, b) => Math.abs(a - t.length / 2) - Math.abs(b - t.length / 2));
      return gaps.length ? [t.slice(0, gaps[0]), t.slice(gaps[0] + 1)] : t.length > 13 ? [t.slice(0, 12), t.slice(12)] : [t];
    }
    function label(x, y, lines, cls = "") {
      const lead = fs * 1.14, top = y - ((lines.length - 1) * lead) / 2 + fs * 0.34;
      return lines.map((l, i) => mk("text", { x, y: top + i * lead, class: cls + (typeof l === "string" ? "" : " thin") }, typeof l === "string" ? l : l[0]));
    }
    const pill = (x, y, w, h, cls) => mk("rect", { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: Math.min(h / 2, 30), class: cls });
    const path = (d, cls) => mk("path", { d, class: cls });
    const nodeOf = (a) => nodes.querySelector(`[data-node="${a.id}"]`);

    /* ---- Draw ---- */
    const toYou = (a) => {
      const [x, y] = a.spot, [u, v] = YOU;
      if (a.round) return `M${u} ${v}C450 270 450 440 ${x} ${y}`;
      if (a.low) return `M${u} ${v}C${a.low > 0 ? 225 : 415} 260 ${a.low > 0 ? 225 : 415} 440 ${x} ${y}`;
      return a.bendToday ? `M${u} ${v}Q${a.bendToday} ${x} ${y}` : `M${u} ${v}L${x} ${y}`;
    };
    const toTrust = (a) => (a.bend ? `M${a.spot}Q${a.bend} ${TRUST}` : `M${a.spot}L${TRUST}`);
    function drawNode(a) {
      const g = nodeOf(a), [x, y] = a.spot, on = view === "without", side = a.extra ? 206 : 234;
      const pad = k > 1.8 ? 14 : k > 1.3 ? 22 : 36, name = fit(a.name, side - pad), lines = on ? [name, [STATES[a.state]]] : [name];
      const w = Math.max(wide(name), on ? wide(STATES[a.state], 400) : 0) + pad, h = Math.max(on ? fs * 2.28 + 12 : 52, on ? 0 : Math.min(44 * k, 62));
      const hw = Math.max(w, 44 * k), hh = Math.max(h, Math.min(44.2 * k, 89));
      g.setAttribute("aria-label", on ? `${a.name}: ${STATES[a.state]}` : a.name);
      g.replaceChildren(pill(x, y, hw, hh, "hit"), pill(x, y, w, h, on ? PILLS[a.state] : "nd"), ...label(x, y, lines), pill(x, y, w + 10, Math.min(h + 10, 89), "ring"));
    }
    function drawLines() {
      $("lines-today").replaceChildren(path(`M${YOU}L${TRUST}`, "gap"), ...all.map((a) => path(toYou(a), "ln")));
      $("lines-without").replaceChildren(...all.map((a) => path(toTrust(a), LINES[a.state])));
    }
    function drawCenter() {
      const [x, y] = YOU, [tx, ty] = TRUST, r = Math.max(54, fs * 1.75), t = twoLines(person);
      const here = mk("g", { class: "fade when-today" }), gone = mk("g", { class: "fade when-without" }), trust = mk("g", {});
      here.append(mk("circle", { cx: x, cy: y, r, class: "you" }), ...label(x, y, [say("you")], "you-tx"));
      gone.append(mk("circle", { cx: x, cy: y, r, class: "ghost" }), ...label(x, y, say("away").split(" ")));
      trust.append(pill(tx, ty, Math.max(...t.map((l) => wide(l))) + (k > 1.5 ? 20 : 36), t.length > 1 ? fs * 2.28 + 14 : 56, "nd gapn"), ...label(tx, ty, t));
      $("center").replaceChildren(here, gone, trust);
    }
    const tally = () => ({ n: all.filter((a) => a.state === "could").length, m: all.length });
    function count() { $("count").textContent = say("count", tally()); }
    function drawAll() {
      k = 640 / (svg.getBoundingClientRect().width || 640); fs = Math.max(25, 16.05 * k);
      svg.setAttribute("font-size", fs); svg.classList.toggle("tiny", k > 1.8);
      drawLines(); drawCenter(); all.forEach(drawNode); count();
    }

    /* ---- The panel ---- */
    const open = (id) => nodes.querySelectorAll("[data-node]").forEach((g) => g.setAttribute("aria-expanded", String(g.dataset.node === id)));
    function openNode(a) {
      chosen = a; $("pick").hidden = true; panel.hidden = false;
      open(a.id);
      $("name").textContent = a.name;
      states.forEach((i) => { i.checked = i.value === a.state; });
      $("moves").replaceChildren(...a.moves.map((m) => { const li = doc.createElement("li"); li.textContent = m; return li; }));
      $("remove").hidden = !a.extra;
      states.find((i) => i.checked).focus({ preventScroll: true });
      const r = panel.getBoundingClientRect(), pad = parseFloat(getComputedStyle(html).scrollPaddingTop) || 0, room = innerHeight - pad;
      if (r.bottom > innerHeight || r.top < pad) panel.scrollIntoView({ block: r.height > room ? "start" : "nearest", behavior: still.matches ? "auto" : "smooth" });
    }
    function closeNode() { chosen = null; panel.hidden = true; $("pick").hidden = false; open(""); }
    function setView(v) { view = v; svg.dataset.view = v; $("view").querySelector(`input[value="${v}"]`).checked = true; all.forEach(drawNode); }
    $("view").addEventListener("change", (e) => setView(e.target.value));
    panel.addEventListener("change", (e) => {
      if (!chosen || !states.includes(e.target)) return;
      chosen.state = e.target.value; drawLines(); count();
      if (view === "today") setView("without"); else drawNode(chosen);
    });
    panel.addEventListener("keydown", (e) => { if (e.key === "Escape" && chosen) { e.stopPropagation(); nodeOf(chosen).focus(); } });
    function addNode(a) {
      const g = mk("g", { role: "button", tabindex: "0", "aria-expanded": "false", "data-node": a.id });
      g.addEventListener("click", () => openNode(a));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openNode(a); } });
      nodes.append(g);
    }
    all.forEach(addNode);

    /* ---- Your own person and accounts ---- */
    const clean = (t) => t.replace(/\s+/g, " ").trim().slice(0, 24), told = (t) => { $("own-said").textContent = t; };
    $("who-form").addEventListener("submit", (e) => {
      e.preventDefault(); person = clean($("who").value) || say("person"); drawCenter();
      told(say("who-set", { x: person }));
    });
    $("add-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = clean($("account").value), slot = SLOTS.find((s) => !all.some((a) => a.slot === s));
      if (!name) { told(say("need-name")); return; }
      if (!slot) { told(say("full")); return; }
      const a = { ...slot, slot, id: "own" + ++serial, name, extra: true, state: "unsure", moves: [say("any")] };
      all.push(a); addNode(a); $("account").value = ""; told(say("added", { x: name }));
      drawAll(); listOwn();
    });
    function removeOwn(a) {
      all.splice(all.indexOf(a), 1); nodeOf(a).remove();
      if (chosen === a) closeNode();
      drawAll(); listOwn(); told(say("removed", { x: a.name })); $("account").focus({ preventScroll: true });
    }
    function listOwn() {
      $("added").replaceChildren(...all.filter((a) => a.extra).map((a) => {
        const li = doc.createElement("li"), s = doc.createElement("span"), b = doc.createElement("button");
        s.textContent = a.name; b.type = "button"; b.className = "btn sec sm"; b.textContent = say("remove"); b.setAttribute("aria-label", say("remove-one", { x: a.name }));
        b.addEventListener("click", () => removeOwn(a)); li.append(s, b); return li;
      }));
    }
    $("remove").addEventListener("click", () => { if (chosen && chosen.extra) removeOwn(chosen); });

    /* Copy on a click. If the browser refuses, show the text, select it and say so. */
    const asText = () => [say("text-head", { x: person }), say("text-count", tally()),
      ...all.flatMap((a) => [`${a.name}: ${STATES[a.state].toLowerCase()}`, ...(a.state === "could" ? [] : a.moves.map((m) => `- ${m}`))])].join("\n");
    $("copy").addEventListener("click", async () => {
      const said = $("copy-said"), out = $("text");
      try { await navigator.clipboard.writeText(asText()); said.textContent = say("copied"); }
      catch (e) { out.hidden = false; out.textContent = asText(); getSelection().selectAllChildren(out); said.textContent = say("selected"); }
    });

    /* On paper the map takes the light colors, whichever theme is in use; the choice itself is not touched. */
    let was = null;
    addEventListener("beforeprint", () => { was = html.getAttribute("data-theme"); html.setAttribute("data-theme", "light"); });
    addEventListener("afterprint", () => { if (was === null) html.removeAttribute("data-theme"); else html.setAttribute("data-theme", was); });

    /* ---- Start ---- */
    drawAll();
    doc.fonts.ready.then(drawAll);
    let width = 0;
    new ResizeObserver(() => { const w = svg.getBoundingClientRect().width; if (w && Math.abs(w - width) > 0.5) { width = w; drawAll(); } }).observe(svg);
    let found = null; // the view the tour found, put back when it ends
    runTour([
      { text: say("tour1"), mark: "pin", view: "today" },
      { text: say("tour2"), mark: "view", view: "without" },
      { text: say("tour3"), mark: "own" },
    ], (stop, moved) => {
      if (stop && found === null) found = view;
      if (!stop) { setView(found); found = null; }
      for (const id of ["pin", "view", "own"]) $(id).classList.toggle("tr-on", !!stop && stop.mark === id);
      if (stop && moved && stop.view) setView(stop.view);
    }, (stop) => ({ part: [$(stop.mark)], pins: [$("pin")] }));
  }
  doc.addEventListener("DOMContentLoaded", start);
})();
