#!/usr/bin/env node
// score_run.mjs - drive the Succession Readiness Score in the installed Google Chrome and check it.
//
//   node tools/score_run.mjs --base <origin> --out <dir> [--only R01,R02,...]
//
// Starts headless Chrome with a fresh profile in a mktemp folder and a free debugging port, drives
// it over the DevTools protocol with Node built-ins only (Node 22 or newer: the global WebSocket),
// and writes <dir>/score-run.txt (one "Rnn PASS|FAIL - <what>" line per check) and score-run.json,
// plus the shots and the PDF of R16 and R19. Exits 1 on any FAIL. It only reads the pages it loads;
// it sends nothing anywhere but to --base. The checks (orders v1.1, C6 as amended by Part B):
//   R01 household core then full (C-H-partway, F-H-deeper) and the request log   R11 reload and Back
//   R02 business core then full (C-S-partway, F-S-partway)                       R12 stale result
//   R03 the gate, both tracks   R04 the gate undone   R05 storage                 R13 a press with gaps
//   R06 a law-firm code (?ref=ctl)   R07 unknown and malformed codes   R08 scripts off              R14 keyboard alone
//   R09 scripts on   R10 the two links   R15 the accessibility tree   R16 print   R17 track switch, Start over
//   R18 the 39 fixtures in the page   R19 true-width shots   R20 the hand-off to /contact/
//   R21 GD3 said in the live region after Go deeper   R22 the page's last call link and check 16 (run 2 fix 1, X1 and X4)
//   R23 a tapped option holds still   R24 after Score me the result's top is in view, focus on it (run 2 fix 3, Z1)
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const BASE = (opt("--base") || "").replace(/\/$/, "");
const OUT = opt("--out");
const ONLY = (opt("--only") || "").split(",").filter(Boolean);
if (!/^https?:\/\/[^/]+$/.test(BASE) || !OUT) {
  console.error("usage: node tools/score_run.mjs --base <origin> --out <dir> [--only R01,R02]");
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FIX = JSON.parse(fs.readFileSync(path.join(PKG, "tests/fixtures.json"), "utf8")).fixtures;
const fx = (n) => { const f = FIX.find((x) => x.name === n); if (!f) throw new Error("no fixture " + n); return f; };
const results = [];
function report(id, ok, what) {
  results.push({ id, status: ok ? "PASS" : "FAIL", what });
  console.log(`${id} ${ok ? "PASS" : "FAIL"} — ${what}`);
}

// ---- Chrome and the protocol ----
function freePort() {
  return new Promise((res, rej) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); });
    s.on("error", rej);
  });
}
async function launch() {
  const port = await freePort();
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "score-run-"));
  const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-extensions",
    "--hide-scrollbars", "--force-color-profile=srgb", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
    "about:blank"], { stdio: ["ignore", "ignore", "ignore"] });
  let ver = null;
  for (let i = 0; i < 150 && !ver; i++) {
    try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(100); }
  }
  if (!ver) { proc.kill(); throw new Error("Chrome did not open its debugging port"); }
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map(), listeners = new Set();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result);
    } else if (m.method) { for (const l of listeners) l(m); }
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq; pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  return { proc, prof, version: ver.Browser, send, listeners,
    async close() { try { await send("Browser.close"); } catch {} try { proc.kill(); } catch {} } };
}

// The site is dark by default whatever the device says (run 2 fix 4, W15): a page opens dark; dark: false stores the
// light choice in localStorage before any page script runs, as the footer button would, under its name "theme-v2"
// (run 2 fix 6, V2: theme.js forgets the old "theme" key).
async function newPage(B, { scripts = true, width = 1280, height = 900, mobile = false, dark = true } = {}) {
  const { targetId } = await B.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await B.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => B.send(m, p, sessionId);
  const P = { targetId, reqs: [], extra: {}, cached: new Set(), dialogs: [], dialogAnswer: true, errors: [], loads: 0 };
  const on = (m) => {
    if (m.sessionId !== sessionId) return;
    const p = m.params;
    if (m.method === "Network.requestWillBeSent") {
      P.reqs.push({ id: p.requestId, url: p.request.url, method: p.request.method, headers: p.request.headers,
        post: p.request.postData || "", frag: p.request.urlFragment || "", type: p.type });
    }
    if (m.method === "Network.requestWillBeSentExtraInfo") P.extra[p.requestId] = p.headers;
    // Chrome answered it from its own cache: the request never went on the wire (run 2 fix 6, V8).
    if (m.method === "Network.requestServedFromCache") P.cached.add(p.requestId);
    if (m.method === "Network.responseReceived" && (p.response.fromDiskCache || p.response.fromPrefetchCache)) P.cached.add(p.requestId);
    if (m.method === "Page.javascriptDialogOpening") {
      P.dialogs.push(p.message);
      s("Page.handleJavaScriptDialog", { accept: P.dialogAnswer }).catch(() => {});
    }
    if (m.method === "Runtime.exceptionThrown") P.errors.push(p.exceptionDetails.text);
    if (m.method === "Page.loadEventFired") P.loads++;
  };
  B.listeners.add(on);
  await s("Page.enable"); await s("Runtime.enable"); await s("Network.enable");
  await s("Network.setCacheDisabled", { cacheDisabled: false });
  await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height });
  await s("Emulation.setEmulatedMedia", { media: "", features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  if (!dark) await s("Page.addScriptToEvaluateOnNewDocument", { source: 'try { localStorage.setItem("theme-v2", "light"); } catch (e) {}' });
  if (!scripts) await s("Emulation.setScriptExecutionDisabled", { value: true });
  Object.assign(P, {
    s,
    async goto(url, settle = 300) {
      const before = P.loads;
      await s("Page.navigate", { url });
      for (let i = 0; i < 150 && P.loads === before; i++) await sleep(50);
      await sleep(settle);
    },
    async reload(settle = 300) {
      const before = P.loads;
      await s("Page.reload", {});
      for (let i = 0; i < 150 && P.loads === before; i++) await sleep(50);
      await sleep(settle);
    },
    async ev(expr) {
      const r = await s("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error("page: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    async key(type, key, code, vk, text) {
      await s("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
    },
    async tab() { await P.key("rawKeyDown", "Tab", "Tab", 9); await P.key("keyUp", "Tab", "Tab", 9); await sleep(15); },
    async space() { await P.key("keyDown", " ", "Space", 32, " "); await P.key("keyUp", " ", "Space", 32); await sleep(15); },
    async close() { B.listeners.delete(on); await B.send("Target.closeTarget", { targetId }); },
  });
  return P;
}

// ---- Page helpers (they run inside the page under test) ----
const IN_PAGE = `
  window.__q = (s) => document.querySelector(s);
  window.__vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  window.__t = (el) => el ? el.textContent.replace(/\\s+/g, " ").trim() : null;
  window.__state = () => {
    const r = __q("[data-result]"), vis = __vis;
    const band = [...document.querySelectorAll("[data-band]")].filter(vis).map((b) => b.getAttribute("data-band"));
    const track = (__q("input[name=track]:checked") || {}).value;
    const svg = __q('svg[data-map="' + track + '"]');
    return {
      shown: vis(r), total: __t(__q("[data-total]")), band, live: __t(__q("[data-live]")),
      meters: [...document.querySelectorAll("li[data-meter]")].filter(vis).map((li) => li.getAttribute("data-meter") + " " + __t(li.querySelector("[data-pts]")) + " " + li.querySelector("meter").getAttribute("value") + "/" + li.querySelector("meter").getAttribute("max")),
      g2b: vis(__q("[data-g2b]")), stale: vis(__q("[data-stale]")), partner: vis(__q("[data-partner]")),
      map: svg ? [...svg.querySelectorAll("line")].map((l) => l.getAttribute("data-node") + ":" + l.getAttribute("class")) : [],
      mapLabel: svg ? svg.getAttribute("aria-label") : "", call: (__q("[data-call]") || {}).getAttribute?.("href"),
      mail: __q("[data-mail]") ? __q("[data-mail]").getAttribute("href") : null, mailShown: vis(__q("[data-mail]")),
      p28: vis(__q("[data-p28]")), f5: vis(__q("[data-f5]")), f6: vis(__q("[data-f6]")),
      count: __t(__q("[data-prog-count]")), moves: [...document.querySelectorAll("[data-moves] li")].map(__t),
      checked: document.querySelectorAll(".bank input:checked").length, track,
    };
  };
  window.__answer = (a) => { for (const [id, v] of Object.entries(a)) {
    const el = __q('input[name="' + id + '"][value="' + v + '"]');
    if (!el) throw new Error("no option " + id + ":" + v);
    if (!el.checked) el.click();
  } };
  true;`;
async function prep(P) { await P.ev(IN_PAGE); }
const st = (P) => P.ev("__state()");
async function press(P) { await P.ev('__q("[data-score-me]").click()'); await sleep(120); return st(P); }
async function answer(P, a) { await P.ev("__answer(" + JSON.stringify(a) + ")"); await sleep(40); }
const mapWant = (f) => f.expect.map.map((n) => n.id + ":" + (n.state === "unasked" ? "ln" : n.state));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const top = (P, track) => P.ev(`[...document.querySelectorAll('.bank[data-track=${track}] fieldset[data-q]')].map(f => f.getAttribute("data-q"))`);

// ---- The checks ----
const checks = {};

checks.R01 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  const c = fx("C-H-partway"), f = fx("F-H-deeper"), why = [];
  await answer(P, c.answers);
  let s = await press(P);
  if (s.total !== "58" || !eq(s.band, ["partway"]) || s.meters.length !== 3 || !eq(s.map, mapWant(c)))
    why.push("core: " + JSON.stringify({ total: s.total, band: s.band, meters: s.meters.length, map: s.map }));
  if (s.live !== "Your Succession Readiness Score: 58, Partway there") why.push("live " + s.live);
  await P.ev('__q("[data-go-deeper]").click()'); await sleep(80);
  await answer(P, f.answers);
  s = await press(P);
  if (s.total !== "49" || !eq(s.band, ["starting"]) || s.meters.length !== 5 || !s.g2b || !eq(s.map, mapWant(f)))
    why.push("full: " + JSON.stringify({ total: s.total, band: s.band, meters: s.meters.length, g2b: s.g2b, map: s.map }));
  const leak = auditRequests(P, ["58", "49"]);
  why.push(...leak.problems);
  report("R01", !why.length, why.length ? why.join("; ") : `household: core 58 Partway there, 3 meters, map = C-H-partway; Go deeper then 49 Starting out, 5 meters, G2b, map = F-H-deeper; ${leak.summary}`);
  await P.close();
};

// Every request: a GET to --base, for the page or its own assets; no answer, score or code in it.
function auditRequests(P, scores, code) {
  const problems = [], origin = new URL(BASE).origin, cssRef = new Set();
  // Every asset address carries ?v=<12 hex> (run 2 fix 6, V3).
  const ok = /^\/(score\/(\?(track=(household|business)|ref=[^&]*))?|assets\/score\.js\?v=[0-9a-f]{12}|assets\/site\.css\?v=[0-9a-f]{12}|fonts\/[a-z0-9-]+\.woff2\?v=[0-9a-f]{12}|favicon\.svg\?v=[0-9a-f]{12})$/;
  for (const r of P.reqs) {
    const u = new URL(r.url);
    if (r.method !== "GET") problems.push(r.method + " " + r.url);
    if (u.origin !== origin) problems.push("off-origin " + r.url);
    if (!ok.test(u.pathname + u.search)) problems.push("unexpected " + u.pathname + u.search);
    if (r.post) problems.push("a body on " + r.url);
    const hay = (u.pathname + u.search + r.frag + JSON.stringify(P.extra[r.id] || r.headers)).toLowerCase();
    if (/[hs]-[aihncx][0-9]/.test(hay)) problems.push("a question id in " + r.url);
    if (/score=1|#score|;h;|;s;/.test(hay)) problems.push("a result in " + r.url);
    if (code && hay.includes(code) && !u.search.includes("ref=" + code)) problems.push("the code in " + r.url);
    // The page's own requests carry no Referer (its referrer meta). A font that site.css asks for
    // carries the stylesheet's address, which the browser sets and the page cannot change; it is
    // allowed only when it is exactly <base>/assets/site.css?v=<12 hex> (no page address, no code, no score).
    // A request Chrome served from its own cache never went on the wire, and an empty Referer is none: Chrome's
    // provisional headers show "" there (run 2 fix 6, V8; the live trial's flag 4).
    const hdr = P.extra[r.id] || r.headers;
    const ref = P.cached.has(r.id) ? null : Object.entries(hdr).find(([k, v]) => k.toLowerCase() === "referer" && v !== "");
    if (ref && !/^\/assets\/site\.css\?v=[0-9a-f]{12}$/.test(ref[1].startsWith(origin + "/") ? ref[1].slice(origin.length) : ref[1])) problems.push("a Referer on " + u.pathname + ": " + ref[1]);
    if (ref) cssRef.add(u.pathname);
  }
  return { problems, summary: `${P.reqs.length} requests (${[...P.cached].filter((id) => P.reqs.some((r) => r.id === id)).length} from Chrome's cache), all GET to ${origin} (page, score.js, site.css, fonts, favicon, each ?v=), none with a body, an answer, a score or a code; no Referer but on ${cssRef.size} font request(s) made by site.css, whose Referer is ${origin}/assets/site.css?v=` };
}

checks.R02 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/?track=business"); await prep(P);
  const c = fx("C-S-partway"), f = fx("F-S-partway"), why = [];
  await answer(P, c.answers);
  let s = await press(P);
  if (s.track !== "business" || s.total !== "50" || !eq(s.band, ["partway"]) || s.meters.length !== 3 || !eq(s.map, mapWant(c)))
    why.push("core: " + JSON.stringify({ track: s.track, total: s.total, band: s.band, meters: s.meters.length, map: s.map }));
  await P.ev('__q("[data-go-deeper]").click()'); await sleep(80);
  await answer(P, f.answers);
  s = await press(P);
  if (s.total !== "56" || !eq(s.band, ["partway"]) || s.meters.length !== 6 || !eq(s.map, mapWant(f)))
    why.push("full: " + JSON.stringify({ total: s.total, band: s.band, meters: s.meters.length, map: s.map }));
  const leak = auditRequests(P, ["50", "56"]);
  why.push(...leak.problems);
  report("R02", !why.length, why.length ? why.join("; ") : `business: core 50 Partway there, 3 meters, map = C-S-partway; Go deeper then 56, 6 meters, map = F-S-partway; ${leak.summary}`);
  await P.close();
};

async function gateRun(B, track, gateId, total) {
  const P = await newPage(B);
  await P.goto(BASE + "/score/?track=" + track); await prep(P);
  const ids = await top(P, track), core = await P.ev(`[...document.querySelectorAll('.bank[data-track=${track}] fieldset.core')].map(f => f.getAttribute("data-q"))`);
  const why = [];
  await answer(P, Object.fromEntries(core.map((id) => [id, "a"])));
  await press(P);
  await P.ev('__q("[data-go-deeper]").click()'); await sleep(80);
  const sec = ids.filter((id) => id.startsWith(gateId.slice(0, 3)) && id !== gateId);
  await answer(P, Object.fromEntries(sec.map((id) => [id, "a"])));
  await answer(P, { [gateId]: "na" }); await sleep(120);
  const g = await P.ev(`(() => { const ids = ${JSON.stringify(sec)}; return { disabled: ids.every(id => __q('fieldset[data-q="' + id + '"]').disabled), cleared: ids.every(id => !__q('input[name="' + id + '"]:checked')), live: __t(__q("[data-live]")), count: __t(__q("[data-prog-count]")) }; })()`);
  const want = track === "household" ? "of 23" : "of 26";
  if (!g.disabled || !g.cleared) why.push("section not disabled and cleared");
  if (!g.count.includes(want)) why.push("count " + g.count);
  if (g.live !== "AI & agents is left out of your score.") why.push("live " + g.live);
  const rest = ids.filter((id) => !id.startsWith(gateId.slice(0, 3)));
  await answer(P, Object.fromEntries(rest.map((id) => [id, "a"])));
  const s = await press(P);
  if (s.total !== String(total) || s.meters.length !== 5 || !s.g2b) why.push("score " + JSON.stringify({ total: s.total, meters: s.meters.length, g2b: s.g2b }));
  await answer(P, { [gateId]: "b" }); await sleep(60);
  const back = await P.ev(`${JSON.stringify(sec)}.every(id => !__q('fieldset[data-q="' + id + '"]').disabled)`);
  await P.close();
  return { why, back, g, s };
}
checks.R03 = async (B) => {
  const h = await gateRun(B, "household", "H-X1", 100), b = await gateRun(B, "business", "S-X1", 100);
  report("R03", !h.why.length && !b.why.length, (h.why.length || b.why.length) ? "household: " + h.why.join("; ") + " business: " + b.why.join("; ")
    : `Doesn't apply on H-X1 and S-X1: the section's other questions disabled and cleared; "${h.g.count}" and "${b.g.count}"; P08 announced; 5 meters and G2b; everything else top = 100 on both tracks`);
  report("R04", h.back && b.back, h.back && b.back ? "another answer to H-X1 and to S-X1 re-enables the section's questions" : `re-enabled: household ${h.back}, business ${b.back}`);
};

checks.R05 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  await answer(P, fx("C-H-partway").answers); await press(P);
  await P.ev('__q("[data-go-deeper]").click()');
  await answer(P, fx("F-H-deeper").answers); await press(P);
  const s = await P.ev(`(async () => ({ local: Object.keys(localStorage), session: sessionStorage.length, cookie: document.cookie, idb: indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : "n/a" }))()`);
  const ok = s.local.every((k) => k === "theme-v2") && s.session === 0 && s.cookie === "" && Array.isArray(s.idb) && s.idb.length === 0;
  report("R05", ok, `after a core and a full run: localStorage keys [${s.local}] · sessionStorage ${s.session} · document.cookie "${s.cookie}" · IndexedDB databases [${s.idb}]`);
  await P.close();
};

checks.R06 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/?ref=ctl"); await prep(P);
  await answer(P, fx("C-H-partway").answers);
  const s = await press(P), why = [];
  if (!s.partner) why.push("no partner line");
  if (s.mailShown) why.push("email button shown");
  if (!s.p28) why.push("no P28");
  if (s.call !== "/contact/#ref=ctl") why.push("call link " + s.call);
  if (!s.f6 || s.f5) why.push("F6/F5 " + s.f6 + "/" + s.f5);
  const leak = auditRequests(P, ["58"], "ctl");
  why.push(...leak.problems);
  report("R06", !why.length, why.length ? why.join("; ") : `?ref=ctl: partner line shown; email button absent; P28 shown; F6 in place of F5; the call link is /contact/#ref=ctl; ${leak.summary}`);
  await P.close();
};

checks.R07 = async (B) => {
  const why = [];
  for (const q of ["zzz", "BAD!code"]) {
    const P = await newPage(B);
    await P.goto(BASE + "/score/?ref=" + encodeURIComponent(q)); await prep(P);
    await answer(P, fx("C-H-partway").answers);
    const s = await press(P);
    const subj = decodeURIComponent((/subject=([^&]*)/.exec(s.mail || "") || [])[1] || "");
    if (s.partner) why.push(q + ": partner line");
    if (!s.mailShown) why.push(q + ": no email button");
    if (/;r=|#ref=/.test(s.call) || subj.includes("ref")) why.push(q + ": a code in " + s.call + " / " + subj);
    await P.close();
  }
  report("R07", !why.length, why.length ? why.join("; ") : "?ref=zzz and ?ref=BAD!code: no partner line; the email button is there; no code in the call link's fragment or the subject");
};

checks.R08 = async (B) => {
  const P = await newPage(B, { scripts: false });
  await P.goto(BASE + "/score/");
  const r = await P.ev(`(() => { const vis = (el) => !!el && el.getClientRects().length > 0;
    const allv = (s) => [...document.querySelectorAll(s)].length > 0 && [...document.querySelectorAll(s)].every(vis);
    return { box: vis(document.querySelector(".handscore")), pts: allv(".pts"), moves: allv(".q-moves"), cm: allv(".cm"),
      cms: document.querySelectorAll(".cm").length, scoreMe: !!document.querySelector("[data-score-me]"),
      ask: vis(document.querySelector('.nojs-ask a[href="/contact/"]')), p32: document.body.textContent.includes("Use your browser\\u2019s Print command to keep this page."),
      privacy: vis(document.querySelector(".privacy")), both: document.querySelectorAll(".bank:not([hidden])").length }; })()`);
  const ok = r.box && r.pts && r.moves && r.cm && r.cms === 18 && !r.scoreMe && r.ask && r.p32 && r.privacy && r.both === 2;
  report("R08", ok, `scripts off: hand-score box ${r.box}, bracketed points ${r.pts}, moves ${r.moves}, core marks ${r.cm} (${r.cms}), Score me in the DOM ${r.scoreMe}, the ask ${r.ask}, P32 ${r.p32}, privacy block ${r.privacy}, both banks ${r.both}`);
  await P.close();
};

checks.R09 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  const r = await P.ev(`(() => { const none = (s) => [...document.querySelectorAll(s)].every(el => getComputedStyle(el).display === "none" || el.getClientRects().length === 0);
    return { box: none(".handscore"), pts: none(".pts"), moves: none(".q-moves"), cm: none(".cm"), scoreMe: !!document.querySelector("[data-score-me]"), shown: [...document.querySelectorAll("fieldset[data-q]")].filter(f => f.getClientRects().length).length }; })()`);
  const ok = r.box && r.pts && r.moves && r.cm && r.scoreMe && r.shown === 9;
  report("R09", ok, `scripts on: hand-score box hidden ${r.box}, points hidden ${r.pts}, moves hidden ${r.moves}, core marks hidden ${r.cm}; Score me present ${r.scoreMe}; questions shown ${r.shown} (the core)`);
  await P.close();
};

function parseMail(href) {
  const m = /^mailto:([^?]+)\?subject=([^&]*)&body=(.*)$/.exec(href || "");
  return m ? { to: m[1], subject: decodeURIComponent(m[2]), body: decodeURIComponent(m[3]), len: href.length } : null;
}
checks.R10 = async (B) => {
  const why = [];
  let P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  await answer(P, fx("C-H-partway").answers);
  const s = await press(P), m = parseMail(s.mail);
  const labels = await P.ev(`[...document.querySelectorAll('.bank label.ch > span:first-of-type')].map(e => e.textContent.replace(/[\\u2018\\u2019]/g, "'").replace(/[\\u201c\\u201d]/g, '"'))`);
  const want = ["A household", "Your Succession Readiness Score: 58, Partway there", "The core: 9 questions",
    "Access 5 of 12", "Inventory 10 of 12", "Instructions 6 of 12", "Do these first",
    ...s.moves.map((t, i) => `${i + 1}. ${t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')}`), "Please send me the written report."];
  if (!m) why.push("no mail link: " + s.mail);
  else {
    if (m.to !== "hello@theclauditor.ai") why.push("to " + m.to);
    if (m.subject !== "Succession Readiness Score — written report") why.push("subject " + m.subject);
    if (!eq(m.body.split("\r\n"), want)) why.push("body " + JSON.stringify(m.body.split("\r\n")));
    if (/[HS]-[AIHNCX][0-9]/.test(m.body)) why.push("a question id in the body");
    const lines = m.body.split("\r\n");
    const hit = labels.filter((l) => lines.includes(l) || (l.length > 12 && m.body.includes(l)));
    if (hit.length) why.push("option labels in the body: " + hit.slice(0, 3).join(" | "));
  }
  if (s.call !== "/contact/#score=1;h;c;58;p;5-12,10-12,6-12") why.push("call " + s.call);
  await P.close();
  // The longest case: the three longest moves of each track, at full depth.
  let longest = 0;
  for (const track of ["household", "business"]) {
    P = await newPage(B);
    await P.goto(BASE + "/score/?track=" + track); await prep(P);
    const plan = await P.ev(`(() => { const out = {}, lens = [];
      document.querySelectorAll('.bank[data-track=${track}] fieldset[data-q]').forEach(f => {
        const id = f.getAttribute("data-q"), mv = f.querySelector('[data-move="' + id + '"] .mv-t');
        const zero = [...f.querySelectorAll("label.ch")].filter(l => l.querySelector(".pts").textContent === "[0]" && l.querySelector("input").value !== "ns")[0];
        out[id] = "a"; lens.push([mv.textContent.length, id, zero.querySelector("input").value]); });
      lens.sort((a, b) => b[0] - a[0]); lens.slice(0, 3).forEach(x => { out[x[1]] = x[2]; }); return out; })()`);
    const core = await P.ev(`[...document.querySelectorAll('.bank[data-track=${track}] fieldset.core')].map(f => f.getAttribute("data-q"))`);
    await answer(P, Object.fromEntries(core.map((id) => [id, plan[id]])));
    await press(P);
    await P.ev('__q("[data-go-deeper]").click()');
    await answer(P, plan);
    const t = await press(P), mm = parseMail(t.mail);
    longest = Math.max(longest, mm ? mm.len : 99999);
    if (!mm || mm.len > 1800) why.push(track + " longest mail link " + (mm && mm.len));
    if (!/^\/contact\/#score=1;[hs];f;[0-9]{1,3};[rps];([0-9]+-[0-9]+|x)(,([0-9]+-[0-9]+|x)){5}$/.test(t.call)) why.push("full call link " + t.call);
    await P.close();
  }
  report("R10", !why.length, why.length ? why.join("; ") : `report mail: to hello@theclauditor.ai, subject P22, body = track, X20, DL1, three section totals, "Do these first", the three moves, P23; no option label, no question id; call link /contact/#score=1;h;c;58;p;5-12,10-12,6-12 = the result on screen; longest link with the three longest moves ${longest} characters (cap 1,800)`);
};

checks.R11 = async (B) => {
  const P = await newPage(B), why = [];
  await P.goto(BASE + "/score/"); await prep(P);
  await answer(P, fx("C-H-partway").answers); await press(P);
  await P.reload(); await prep(P);
  let s = await st(P);
  if (s.checked || s.shown) why.push(`reload: ${s.checked} checked, result shown ${s.shown}`);
  await answer(P, fx("C-H-partway").answers); await press(P);
  await P.goto(BASE + "/proof/");
  const before = P.loads;
  await P.ev("history.back()");
  for (let i = 0; i < 60 && P.loads === before; i++) await sleep(50);
  await sleep(400); await prep(P);
  s = await st(P);
  const url = await P.ev("location.pathname");
  if (url !== "/score/" || s.checked || s.shown) why.push(`back: ${url}, ${s.checked} checked, result shown ${s.shown}`);
  report("R11", !why.length, why.length ? why.join("; ") : "after Reload and after Back from /proof/: no radio checked, no result shown");
  await P.close();
};

checks.R12 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  await answer(P, fx("C-H-partway").answers);
  const a = await press(P);
  await P.ev('__q("[data-live]").textContent = "probe"');
  await answer(P, { "H-A1": "a" }); await sleep(150);
  const b = await st(P);
  const ok = !a.stale && b.stale && b.live === "probe" && b.total === "58";
  report("R12", ok, `after a score, changing H-A1 shows P06 (${b.stale}); the live region is not written (${b.live === "probe" ? "unchanged" : b.live}); the old number stays until the next press`);
  await P.close();
};

checks.R13 = async (B) => {
  const P = await newPage(B), why = [];
  await P.goto(BASE + "/score/"); await prep(P);
  const c = { ...fx("C-H-partway").answers }; delete c["H-N3"];
  await answer(P, c); await press(P);
  let r = await P.ev(`({ live: __t(__q("[data-live]")), focus: document.activeElement.name })`);
  if (r.live !== "Answer 1 more question to see your score." || r.focus !== "H-N3") why.push("one gap: " + JSON.stringify(r));
  await P.reload(); await prep(P);
  await answer(P, { "H-A1": "a", "H-A2": "a", "H-A3": "a" }); await press(P);
  r = await P.ev(`({ live: __t(__q("[data-live]")), focus: document.activeElement.name })`);
  if (r.live !== "Answer 6 more questions to see your score." || r.focus !== "H-I1") why.push("six gaps: " + JSON.stringify(r));
  report("R13", !why.length, why.length ? why.join("; ") : "with 1 gap: focus to H-N3, X5 announced; with 6 gaps: focus to H-I1, \"Answer 6 more questions to see your score.\"");
  await P.close();
};

checks.R14 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  const act = () => P.ev(`(() => { const a = document.activeElement; return { tag: a.tagName, name: a.name || "", type: a.type || "", data: [...a.attributes].map(x => x.name).filter(n => n.startsWith("data-")).join(" ") }; })()`);
  let a, steps = 0, phase = "core", trail = [];
  // Tab until a question's radio has focus, then Space on each question and Tab on; Score me by Space.
  for (; steps < 400; steps++) {
    a = await act();
    if (a.type === "radio" && /^[HS]-/.test(a.name)) { await P.space(); await P.tab(); continue; }
    if (a.data.includes("data-score-me")) {
      await P.space(); await sleep(150);
      const s = await st(P);
      trail.push(phase + " " + s.total);
      if (phase === "full") break;
      phase = "deeper";
      continue;
    }
    if (phase === "deeper" && a.data.includes("data-go-deeper")) { await P.space(); await sleep(100); phase = "full"; continue; }
    await P.tab();
  }
  const s = await st(P);
  const ok = eq(trail, ["core 100", "full 100"]) && s.meters.length === 6;
  report("R14", ok, `keyboard events alone (Tab and Space, ${steps} steps): ${trail.join(", then ")}; ${s.meters.length} meters`);
  await P.close();
};

checks.R15 = async (B) => {
  const why = [];
  for (const track of ["household", "business"]) {
    const P = await newPage(B);
    await P.goto(BASE + "/score/?track=" + track); await prep(P);
    await answer(P, track === "household" ? fx("C-H-partway").answers : fx("C-S-partway").answers); await press(P);
    await P.s("Accessibility.enable"); await P.s("DOM.enable");
    const { nodes } = await P.s("Accessibility.getFullAXTree");
    const name = (n) => (n.name && n.name.value) || "";
    const prop = (n, k) => (n.properties || []).find((p) => p.name === k);
    const live = nodes.filter((n) => !n.ignored && prop(n, "live") && prop(n, "live").value.value === "polite");
    const groups = [];
    for (const n of nodes.filter((x) => !x.ignored && x.role && x.role.value === "group" && x.backendDOMNodeId)) {
      const d = await P.s("DOM.describeNode", { backendNodeId: n.backendDOMNodeId });
      if (d.node.nodeName === "FIELDSET") groups.push(n);
    }
    const fsIds = await P.ev(`[...document.querySelectorAll("fieldset")].filter(f => f.getClientRects().length).length`);
    const unnamed = groups.filter((n) => !name(n));
    if (groups.length !== fsIds) why.push(track + ": " + groups.length + " fieldsets in the tree, " + fsIds + " shown");
    const meters = nodes.filter((n) => !n.ignored && n.role && n.role.value === "meter");
    const badM = meters.filter((n) => !name(n) || !n.value || n.value.value === undefined);
    const imgs = nodes.filter((n) => !n.ignored && n.role && n.role.value === "image" && name(n).startsWith("Your map."));
    const mn = await P.ev(`__t(__q('[data-s="${track === "household" ? "MN-H" : "MN-S"}"]')).split(" \\u00b7 ")`);
    const label = imgs.length === 1 ? name(imgs[0]) : "";
    const counts = mn.map((n) => label.split(n).length - 1);
    if (live.length < 1) why.push(track + ": no polite live region in the tree");
    if (unnamed.length) why.push(track + ": " + unnamed.length + " unnamed groups");
    if (meters.length !== 3 || badM.length) why.push(track + ": meters " + meters.length + ", without a name or value " + badM.length);
    if (imgs.length !== 1 || counts.some((c) => c !== 1)) why.push(track + ": map label " + JSON.stringify(label) + " counts " + counts);
    await P.close();
    if (track === "household") R15h = `${live.length} polite live region; ${groups.length} fieldsets in the tree, each named (${fsIds} shown); ${meters.length} meters named with values; map label "${label}"`;
  }
  report("R15", !why.length, why.length ? why.join("; ") : R15h + "; the business map's label names its six nodes once each too");
};
let R15h = "";

checks.R16 = async (B) => {
  const P = await newPage(B), why = [];
  await P.goto(BASE + "/score/"); await prep(P);
  await answer(P, fx("C-H-partway").answers); await press(P);
  await P.s("Emulation.setEmulatedMedia", { media: "print" });
  await sleep(100);
  const r = await P.ev(`(() => { const vis = el => !!el && el.getClientRects().length > 0;
    const buttons = [...document.querySelectorAll("button, .btn")].filter(vis).map(b => b.textContent.trim());
    const qs = [...document.querySelectorAll("fieldset[data-q]")].filter(vis);
    const answers = qs.map(f => { const shown = [...f.querySelectorAll("label.ch")].filter(vis); return shown.length === 1 && shown[0].querySelector("input").checked; });
    const foot = [...document.querySelectorAll(".print-foot p")].filter(vis).map(p => p.textContent);
    return { nav: vis(document.querySelector(".site-head")), buttons, live: vis(document.querySelector("[data-live]")), qs: qs.length, answers: answers.every(Boolean),
      foot: foot.length, date: __t(__q("[data-print-date]")), dateShown: vis(__q("[data-print-date]")), result: vis(__q("[data-result]")) }; })()`);
  const pdf = await P.s("Page.printToPDF", { printBackground: false });
  const file = path.join(OUT, "score-print.pdf");
  fs.writeFileSync(file, Buffer.from(pdf.data, "base64"));
  if (r.nav || r.buttons.length || r.live) why.push(`shown in print: nav ${r.nav}, buttons [${r.buttons}], live region ${r.live}`);
  if (r.qs !== 9 || !r.answers) why.push(`questions ${r.qs}, each with its one chosen answer ${r.answers}`);
  if (r.foot !== 4 || !r.dateShown || !/^\d{4}-\d{2}-\d{2} · A household$/.test(r.date || "") || !r.result) why.push(`closing lines ${r.foot}, date "${r.date}" shown ${r.dateShown}, result ${r.result}`);
  report("R16", !why.length, why.length ? why.join("; ") : `print media: nav, buttons and live region hidden; the result, then the 9 questions each with only its chosen answer; first line "${r.date}"; the four closing lines; PDF ${path.basename(file)} (${fs.statSync(file).size} bytes)`);
  await P.close();
};

checks.R17 = async (B) => {
  const why = [];
  let P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  let s = await st(P);
  if (s.track !== "household") why.push("no parameter: " + s.track);
  await answer(P, { "H-A1": "a" });
  P.dialogAnswer = false;
  await P.ev('__q("input[name=track][value=business]").click()'); await sleep(80);
  s = await st(P);
  if (s.track !== "household" || s.checked !== 1 || P.dialogs[0] !== "Switching tracks clears your answers. Switch?") why.push("cancel: " + JSON.stringify({ track: s.track, checked: s.checked, dialog: P.dialogs[0] }));
  P.dialogAnswer = true;
  await P.ev('__q("input[name=track][value=business]").click()'); await sleep(80);
  s = await st(P);
  const shown = await P.ev(`[...document.querySelectorAll(".bank")].filter(b => !b.hidden).map(b => b.getAttribute("data-track"))`);
  if (s.track !== "business" || s.checked !== 0 || !eq(shown, ["business"])) why.push("ok: " + JSON.stringify({ track: s.track, checked: s.checked, shown }));
  // Start over.
  await answer(P, fx("C-S-partway").answers); await press(P);
  await P.ev('__q("[data-go-deeper]").click()'); await sleep(60);
  P.dialogAnswer = false;
  await P.ev('__q("[data-start-over]").click()'); await sleep(80);
  s = await st(P);
  if (!s.shown || s.checked !== 9 || P.dialogs[P.dialogs.length - 1] !== "Start over? This clears your answers.") why.push("start over cancel: " + JSON.stringify({ shown: s.shown, checked: s.checked }));
  P.dialogAnswer = true;
  await P.ev('__q("[data-start-over]").click()'); await sleep(80);
  s = await st(P);
  const qn = await P.ev(`[...document.querySelectorAll("fieldset[data-q]")].filter(f => f.getClientRects().length).length`);
  if (s.shown || s.checked !== 0 || qn !== 9 || s.track !== "business") why.push("start over ok: " + JSON.stringify({ shown: s.shown, checked: s.checked, questions: qn, track: s.track }));
  await P.close();
  P = await newPage(B);
  await P.goto(BASE + "/score/?track=business"); await prep(P);
  s = await st(P);
  if (s.track !== "business") why.push("?track=business: " + s.track);
  await P.close();
  report("R17", !why.length, why.length ? why.join("; ") : "with an answer set, a switch asks X4: Cancel keeps the track and the answer, OK switches and clears; Start over asks SO2: Cancel keeps, OK clears and returns to the core of the same track; ?track=business pre-selects; no parameter means household");
};

checks.R18 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/");
  const res = await P.ev(`(() => { const F = ${JSON.stringify(FIX)}; const SS = window.SuccessionScore, miss = [];
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (const f of F) {
      const r = SS.scoreAnswers(f.track, f.answers, f.depth), m = SS.mapStates(f.track, f.answers, f.depth), w = f.expect;
      if (w.error !== undefined) { if (!eq(r, w) || !eq(m, w)) miss.push(f.name); continue; }
      const secs = (r.sections || []).map(s => ({ id: s.id, points: s.points, max: s.max, state: s.state }));
      const ok = r.version === "1.3" && ["total", "band", "points", "max", "floorHeld", "flags", "firstThree", "excluded"].every(k => eq(r[k], w[k])) && eq(secs, w.sections) && eq(m, w.map);
      if (!ok) miss.push(f.name);
    }
    return { n: F.length, miss }; })()`);
  report("R18", res.miss.length === 0, `${res.n - res.miss.length}/${res.n} fixtures through SuccessionScore.scoreAnswers and mapStates in the page${res.miss.length ? "; missed " + res.miss.join(", ") : ""}`);
  await P.close();
};

checks.R19 = async (B) => {
  const dir = path.join(OUT, "shots");
  fs.mkdirSync(dir, { recursive: true });
  const why = [], made = [];
  for (const width of [360, 412, 1280]) {
    for (const dark of [false, true]) {
      for (const state of ["empty", "core", "full", "nojs"]) {
        const P = await newPage(B, { width, height: 900, mobile: width < 600, dark, scripts: state !== "nojs" });
        await P.goto(BASE + "/score/");
        if (state !== "nojs") {
          await prep(P);
          if (state !== "empty") { await answer(P, fx("C-H-partway").answers); await press(P); }
          if (state === "full") { await P.ev('__q("[data-go-deeper]").click()'); await answer(P, fx("F-H-deeper").answers); await press(P); }
          await P.ev("window.scrollTo(0, 0)");
        }
        const m = await P.ev(`({ cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, dark: getComputedStyle(document.body).backgroundColor })`);
        if (m.cw !== width) why.push(`${width} ${state}: clientWidth ${m.cw}`);
        if (m.sw > m.cw) why.push(`${width} ${dark ? "dark" : "light"} ${state}: sideways scroll ${m.sw} > ${m.cw}`);
        const lm = await P.s("Page.getLayoutMetrics");
        const h = Math.ceil(lm.cssContentSize.height);
        const shot = await P.s("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(h, 16000), scale: 1 } });
        const name = `score-${width}-${dark ? "dark" : "light"}-${state}.png`;
        fs.writeFileSync(path.join(dir, name), Buffer.from(shot.data, "base64"));
        made.push(name);
        await P.close();
      }
    }
  }
  report("R19", !why.length, why.length ? why.join("; ") : `${made.length} shots in ${path.basename(OUT)}/shots/ at 360, 412 and 1280 (clientWidth equal to each), light and dark, empty core, core result, full result, scripts off; no sideways scroll`);
};

checks.R20 = async (B) => {
  const why = [];
  let P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  await answer(P, fx("C-H-partway").answers); await press(P);
  P.reqs.length = 0;
  const before = P.loads;
  await P.ev('__q("[data-call]").click()');
  for (let i = 0; i < 100 && P.loads === before; i++) await sleep(50);
  await sleep(300); await prep(P);
  const line = "From your Succession Readiness Score: 58, partway there. Access 5 of 12 · Inventory 10 of 12 · Instructions 6 of 12.";
  let c = await P.ev(`({ h1: __t(__q("main h1")), line: __t(__q("[data-carry] p")), shown: __vis(__q("[data-carry]")), field: __q("input[name=score]").value, hash: location.hash, path: location.pathname })`);
  const docReq = P.reqs.find((r) => r.type === "Document");
  const hdr = docReq ? (P.extra[docReq.id] || docReq.headers) : {};
  const referer = Object.entries(hdr).find(([k]) => k.toLowerCase() === "referer");
  // What goes to the host is the request-target, path and query; a fragment is never sent (RFC 9110).
  const target = docReq ? new URL(docReq.url).pathname + new URL(docReq.url).search : "";
  if (!docReq || target !== "/contact/") why.push("the request for /contact/: " + target);
  if (referer) why.push("a Referer on /contact/: " + referer[1]);
  if (c.path !== "/contact/" || c.h1 !== "Ask for your free 15-minute call." || !c.shown || c.line !== line || c.field !== line || c.hash !== "")
    why.push("contact: " + JSON.stringify(c));
  await P.ev('__q("[data-carry-drop]").click()'); await sleep(60);
  const d = await P.ev(`({ shown: __vis(__q("[data-carry]")), field: __q("input[name=score]").value, h1: __t(__q("main h1")) })`);
  if (d.shown || d.field !== "") why.push("Leave this out: " + JSON.stringify(d));
  await P.close();
  const cases = [["#ref=ctl", "From a link shared by a firm we work with. Link code: ctl."], ["#ref=zzz", null],
    ["#score=1;h;c;99;p;5-12,10-12,6-12", null], ["#score=1;h;c;58;p;5-12,10-12", null], ["#score=1;h;c;58;p;5-12,10-12,6-12;r=ctl", null]];
  for (const [frag, want] of cases) {
    P = await newPage(B);
    await P.goto(BASE + "/contact/" + frag); await prep(P);
    const r = await P.ev(`({ line: __vis(__q("[data-carry]")) ? __t(__q("[data-carry] p")) : null, hash: location.hash })`);
    if (r.line !== want || r.hash !== "") why.push(frag + ": " + JSON.stringify(r));
    await P.close();
  }
  report("R20", !why.length, why.length ? why.join("; ") : `from a core result the call link opens /contact/: headline H1; the line and the hidden field = "${line}"; the request-target was /contact/ (no score, no query) with no Referer; the address keeps no fragment; Leave this out empties both; #ref=ctl: H5 alone; #ref=zzz, a wrong total, a missing pair and a ;r= code show no line`);
};

// R21 (run 2 fix 1, X1): after Go deeper the live region says GD3, read at several times, and the words shown
// above the bank are the same line. Sea trial 1 found the region set to "" because the page had no GD3 string.
checks.R21 = async (B) => {
  const P = await newPage(B);
  await P.goto(BASE + "/score/"); await prep(P);
  await answer(P, fx("C-H-partway").answers); await press(P);
  const want = "The rest of the questions are below. Your core result stays until you press Score me again.";
  await P.ev('__q("[data-go-deeper]").click()');
  const reads = [];
  for (const ms of [100, 400, 1000, 2000]) { await sleep(ms - (reads.length ? [100, 400, 1000, 2000][reads.length - 1] : 0)); reads.push(await P.ev('__t(__q("[data-live]"))')); }
  const shown = await P.ev('({ text: __t(__q("[data-gd3]")), vis: __vis(__q("[data-gd3]")) })');
  const ok = reads.every((r) => r === want) && shown.vis && shown.text === want;
  report("R21", ok, ok ? `after Go deeper the live region says GD3 at 100, 400, 1,000 and 2,000 ms ("${want}"); the same line shows above the bank`
    : `live region read ${JSON.stringify(reads)}; shown ${JSON.stringify(shown)}`);
  await P.close();
};

// R22 (run 2 fix 1, X4): the page ends with the call link (F1), the last element of <main>, so check 16 holds before
// and after a score; it carries the same address as the result's call link, and Start over returns it to /contact/.
checks.R22 = async (B) => {
  const P = await newPage(B), why = [];
  await P.goto(BASE + "/score/"); await prep(P);
  const read = () => P.ev(`(() => { const links = [...document.querySelectorAll("[data-call]")], last = document.querySelector("main").lastElementChild;
    const end = last && last.querySelector("a[data-call]"); const c16 = !!last && (last.matches("a[href], button") || !!last.querySelector("a[href], button"));
    return { n: links.length, end: end ? end.getAttribute("href") : null, endText: end ? __t(end) : null, endShown: __vis(end), result: __q("[data-result] [data-call]").getAttribute("href"), c16 }; })()`);
  let r = await read();
  if (r.n !== 2 || r.end !== "/contact/" || r.endText !== "Ask for a free 15-minute call" || !r.endShown || !r.c16) why.push("before a score: " + JSON.stringify(r));
  const before = r;
  await answer(P, fx("C-H-partway").answers); await press(P);
  r = await read();
  const want = "/contact/#score=1;h;c;58;p;5-12,10-12,6-12";
  if (r.end !== want || r.result !== want || !r.c16 || !r.endShown) why.push("after a score: " + JSON.stringify(r));
  const after = r;
  P.dialogAnswer = true;
  await P.ev('__q("[data-start-over]").click()'); await sleep(100);
  r = await read();
  if (r.end !== "/contact/" || !r.c16) why.push("after Start over: " + JSON.stringify(r));
  report("R22", !why.length, why.length ? why.join("; ") : `<main> ends with the call link "${before.endText}" (check 16 true) before a score (href ${before.end}), after one (href ${after.end}, the same as the result's) and after Start over (href ${r.end})`);
  await P.close();
};

// The height stuck at the top of the screen: the header (or, on a phone, the bar and its edge) and the Score's progress line,
// each counted only while it is stuck.
const STUCK = `(() => { let s = 0; for (const e of document.querySelectorAll(".site-head, .site-head .top, .prog")) { const cs = getComputedStyle(e);
  if (cs.position !== "sticky" || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(); const t = parseFloat(cs.top) || 0;
  if (Math.abs(r.top - t) < 0.6 && r.bottom > 0) s = Math.max(s, r.bottom); } return Math.round(s * 10) / 10; })()`;
async function tapAt(P, x, y) {
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await P.s("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
}
const SIZES = [[390, 844, true], [1440, 900, false]];

// R23 (run 2 fix 3, Z1): a tapped option holds still. Each core question of both tracks, at 390 and 1440: the option is put
// mid-screen and tapped (a real pointer event), first one answer and then another; its top on the screen is the same before
// and after, within 1px. Trial 2's Designer's Eye saw a tapped option drop 60 to 130px as the why line showed above it.
checks.R23 = async (B) => {
  const why = []; let taps = 0, worst = 0;
  for (const [w, h, mobile] of SIZES) {
    const P = await newPage(B, { width: w, height: h, mobile });
    for (const track of ["household", "business"]) {
      await P.goto(BASE + "/score/?track=" + track); await prep(P);
      const n = await P.ev(`document.querySelectorAll(".bank[data-track=${track}] fieldset.q.core").length`);
      for (let qi = 0; qi < n; qi++) for (const oi of [1, 2]) {
        const at = await P.ev(`(() => { const l = document.querySelectorAll(".bank[data-track=${track}] fieldset.q.core")[${qi}].querySelectorAll("label.ch")[${oi}];
          scrollBy(0, l.getBoundingClientRect().top - innerHeight / 2); const r = l.getBoundingClientRect(); window.__l = l; return { top: r.top, x: r.left + 30, y: r.top + r.height / 2 }; })()`);
        await sleep(60);
        const pre = await P.ev("window.__l.getBoundingClientRect().top");
        await tapAt(P, at.x, at.y); await sleep(250); taps++;
        const post = await P.ev("({ top: window.__l.getBoundingClientRect().top, on: window.__l.querySelector('input').checked })");
        const d = Math.round((post.top - pre) * 10) / 10; worst = Math.max(worst, Math.abs(d));
        if (!post.on || Math.abs(d) > 1) why.push(`${w} ${track} q${qi + 1} option ${oi + 1}: moved ${d}px${post.on ? "" : ", not chosen"}`);
      }
    }
    await P.close();
  }
  report("R23", !why.length, why.length ? why.slice(0, 12).join("; ") + (why.length > 12 ? ` and ${why.length - 12} more` : "")
    : `${taps} taps (the core of both tracks, a first answer and a changed one, at 390 and 1440): every tapped option held its place, the largest move ${worst}px`);
};

// R24 (run 2 fix 3, Z1): after Score me, at the core and then the full depth, at 390, 768 and 1440, the number and its band
// heading are on screen under whatever is stuck to the top, and focus is on the result.
checks.R24 = async (B) => {
  const why = [], seen = [];
  for (const [w, h, mobile] of [[390, 844, true], [768, 900, false], [1440, 900, false]]) {
    const P = await newPage(B, { width: w, height: h, mobile });
    await P.goto(BASE + "/score/"); await prep(P);
    const look = async (depth) => {
      const at = await P.ev(`(() => { const b = __q("[data-score-me]"); scrollBy(0, b.getBoundingClientRect().top - innerHeight / 2); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await sleep(60); await tapAt(P, at.x, at.y); await sleep(300);
      const r = await P.ev(`(() => { const res = __q("[data-result]"), num = __q("[data-total]"), band = [...document.querySelectorAll("[data-band]")].find((b) => !b.hidden);
        const hd = band && band.querySelector("h2"), st = ${STUCK}, a = num.getBoundingClientRect(), z = hd ? hd.getBoundingClientRect() : null;
        return { stuck: st, num: Math.round(a.top), band: z ? Math.round(z.bottom) : null, ih: innerHeight, focus: document.activeElement === res, total: __t(num) }; })()`);
      seen.push(`${w} ${depth}: ${r.total}, number at ${r.num}, band ends ${r.band}, under ${r.stuck}`);
      if (!(r.band !== null && r.num >= r.stuck - 0.5 && r.band <= r.ih + 0.5 && r.focus)) why.push(`${w} ${depth}: ${JSON.stringify(r)}`);
    };
    await answer(P, fx("C-H-partway").answers); await look("core");
    await P.ev('__q("[data-go-deeper]").click()'); await sleep(150);
    await answer(P, fx("F-H-deeper").answers); await look("full");
    await P.close();
  }
  report("R24", !why.length, why.length ? why.join("; ") : `the result's number and band heading in view, focus on the result: ${seen.join(" · ")}`);
};

// ---- Run ----
const B = await launch();
const ids = Object.keys(checks).filter((k) => !ONLY.length || ONLY.includes(k));
console.log(`score_run.mjs — ${new Date().toISOString()} — ${BASE} — ${B.version}`);
for (const id of ids) {
  try { await checks[id](B); } catch (e) { report(id, false, "the check threw: " + e.message); }
}
await B.close();
try { fs.rmSync(B.prof, { recursive: true, force: true }); } catch {}
const head = `score_run.mjs — ${new Date().toISOString()} — base ${BASE} — ${B.version}`;
fs.writeFileSync(path.join(OUT, "score-run.txt"), [head, ...results.map((r) => `${r.id} ${r.status} — ${r.what}`)].join("\n") + "\n");
fs.writeFileSync(path.join(OUT, "score-run.json"), JSON.stringify({ base: BASE, chrome: B.version, results }, null, 2) + "\n");
const fails = results.filter((r) => r.status === "FAIL").map((r) => r.id);
console.log(fails.length ? "FAILED: " + fails.join(" ") : `ALL ${results.length} CHECKS PASS`);
process.exit(fails.length ? 1 : 0);
