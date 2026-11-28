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
