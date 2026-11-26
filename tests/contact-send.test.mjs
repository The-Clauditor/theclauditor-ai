// tests/contact-send.test.mjs - the contact endpoint's tests (C7, T01 to T19).
//   node --test tests/contact-send.test.mjs
// Node built-ins only. The Function is imported as a module and given a fake store and a fake fetch;
// nothing leaves the machine. Every message below is made up for the test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SRC = new URL("../functions/contact/send.js", import.meta.url);
const HEADERS_FILE = new URL("../src/static/_headers", import.meta.url);
const { onRequest } = await import(SRC.href);

const ORIGIN = "https://theclauditor.ai";
const GOOD = { name: "Pat Lee", email: "pat@example.com", for: "family", message: "Test note.\r\nSecond line.",
  website: "", t: "4200", score: "" };
const today = () => "notes:" + new Date().toISOString().slice(0, 10);
const answers = [];

function fakeStore(count) {
  const m = new Map(count === undefined ? [] : [[today(), String(count)]]);
  return { m, puts: [], async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v, o) { this.puts.push([k, v, o]); m.set(k, v); } };
}

function fakeMail(status = 200) {
  const calls = [];
  const fn = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) });
    return new Response('{"id":"test"}', { status }); };
  return { calls, fn };
}

// Posts fields to the Function with a fake store and fake mail; returns the answer, the mail calls,
// the store and the log lines.
async function post(fields, { env = {}, store = fakeStore(), mail = fakeMail(), host = "theclauditor.ai",
  origin = "same", method = "POST", body } = {}) {
  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  if (origin === "same") headers.Origin = "https://" + host;
  else if (origin) headers.Origin = origin;
  const init = { method, headers };
  if (method === "POST") init.body = body !== undefined ? body : new URLSearchParams(fields).toString();
  const request = new Request("https://" + host + "/contact/send", init);
  const logs = [];
  const realFetch = globalThis.fetch, realLog = console.log;
  globalThis.fetch = mail.fn;
  console.log = (...a) => logs.push(a.join(" "));
  let res;
  try {
    res = await onRequest({ request, env: { RESEND_API_KEY: "re_test_not_a_key", CONTACT_RL: store, ...env } });
  } finally {
    globalThis.fetch = realFetch;
    console.log = realLog;
  }
  answers.push(res);
  return { res, calls: mail.calls, store, logs };
}

const where = (res) => [res.status, res.headers.get("Location")];

test("T01 a good post makes one mail call with the right JSON and a 303 to sent", async () => {
  const { res, calls, store, logs } = await post(GOOD);
  assert.deepEqual(where(res), [303, "/contact/sent/"]);
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.url, "https://api.resend.com/emails");
  assert.equal(c.init.method, "POST");
  assert.equal(c.init.headers.Authorization, "Bearer re_test_not_a_key");
  assert.equal(c.init.headers["Content-Type"], "application/json");
  assert.deepEqual(Object.keys(c.body).sort(), ["from", "reply_to", "subject", "text", "to"]);
  assert.equal(c.body.from, "The Clauditor site <site@theclauditor.com>");
  assert.deepEqual(c.body.to, ["hello@theclauditor.ai"]);
  assert.equal(c.body.reply_to, "pat@example.com");
  assert.equal(c.body.subject, "[site] family \u2014 Pat Lee");
  assert.match(c.body.text, /^Your name: Pat Lee\nEmail: pat@example\.com\nThis is for: A family\n/);
  assert.match(c.body.text, /this is urgent: no\nWhat would you like to protect\?\nTest note\.\nSecond line\.\n/);
  assert.match(c.body.text, /\nReceived \d{4}-\d\d-\d\dT[0-9:.]+Z \(UTC\) through the form on theclauditor\.ai\.$/);
  assert.equal(store.puts.length, 1);
  assert.equal(store.puts[0][0], today());
  assert.equal(store.puts[0][1], "1");
  assert.ok(store.puts[0][2].expirationTtl >= 60);
  const stored = JSON.stringify([...store.m]);
  for (const v of ["Pat", "pat@example.com", "Test note"]) assert.ok(!stored.includes(v), "the store holds no field");
  assert.deepEqual(logs, ["contact/send: sent"]);
  assert.equal(res.headers.get("Set-Cookie"), null);
  assert.equal(await res.text(), "");
  const env2 = { MAIL_FROM: "Site <a@theclauditor.com>", MAIL_TO: "b@theclauditor.ai" };
  const r2 = await post(GOOD, { env: env2 });
  assert.equal(r2.calls[0].body.from, "Site <a@theclauditor.com>");
  assert.deepEqual(r2.calls[0].body.to, ["b@theclauditor.ai"]);
});

test("T02 the honeypot is answered sent, and nothing is sent or counted", async () => {
  const { res, calls, store, logs } = await post({ ...GOOD, website: "https://spam.example" });
  assert.deepEqual(where(res), [303, "/contact/sent/"]);
  assert.equal(calls.length, 0);
  assert.equal(store.puts.length, 0);
  assert.ok(logs.every((l) => !l.includes("spam")));
});

test("T03 a fast t is answered sent, and nothing is sent", async () => {
  for (const t of ["900", "1499", "0", "abc", "-5"]) {
    const { res, calls, store } = await post({ ...GOOD, t });
    assert.deepEqual(where(res), [303, "/contact/sent/"], "t=" + t);
    assert.equal(calls.length, 0, "t=" + t);
    assert.equal(store.puts.length, 0, "t=" + t);
  }
  const ok = await post({ ...GOOD, t: "1500" });
  assert.equal(ok.calls.length, 1);
});

test("T04 no t (scripts off) is taken, and so is an empty t", async () => {
  const { t, ...noT } = GOOD;
  const a = await post(noT);
  assert.deepEqual(where(a.res), [303, "/contact/sent/"]);
  assert.equal(a.calls.length, 1);
  const b = await post({ ...GOOD, t: "" });
  assert.deepEqual(where(b.res), [303, "/contact/sent/"]);
  assert.equal(b.calls.length, 1);
});

test("T05 no name is not sent", async () => {
  for (const name of [undefined, "", "   "]) {
    const fields = { ...GOOD, name };
    if (name === undefined) delete fields.name;
    const { res, calls, logs } = await post(fields);
    assert.deepEqual(where(res), [303, "/contact/not-sent/"]);
    assert.equal(calls.length, 0);
    assert.deepEqual(logs, ["contact/send: not sent - invalid-name"]);
  }
  const long = await post({ ...GOOD, name: "x".repeat(101) });
  assert.deepEqual(where(long.res), [303, "/contact/not-sent/"]);
  const max = await post({ ...GOOD, name: "x".repeat(100) });
  assert.equal(max.calls.length, 1);
});

test("T06 a bad address is not sent", async () => {
  for (const email of ["", "pat", "pat@", "@example.com", "pat@example", "pat@@example.com", "p at@example.com",
    "pat@exa mple.com", "pat@example.com\nBcc: x@example.com", "a".repeat(250) + "@example.com"]) {
    const { res, calls } = await post({ ...GOOD, email });
    assert.deepEqual(where(res), [303, "/contact/not-sent/"], JSON.stringify(email));
    assert.equal(calls.length, 0);
  }
});

test("T07 a line break in the name is refused (no header injection)", async () => {
  for (const name of ["Pat\nBcc: x@example.com", "Pat\r\nSubject: hi", "Pat\rLee", "Pat\u2028Lee", "Pat\u0085Lee", "Pat\u0000"]) {
    const { res, calls, logs } = await post({ ...GOOD, name });
    assert.deepEqual(where(res), [303, "/contact/not-sent/"], JSON.stringify(name));
    assert.equal(calls.length, 0);
    assert.deepEqual(logs, ["contact/send: not sent - invalid-name"]);
  }
});

test("T08 a for outside its set is not sent", async () => {
  for (const v of ["", "friend", "Family", "toString", "__proto__"]) {
    const { res, calls } = await post({ ...GOOD, for: v });
    assert.deepEqual(where(res), [303, "/contact/not-sent/"], v);
    assert.equal(calls.length, 0);
  }
  for (const v of ["business", "other"]) {
    const { calls } = await post({ ...GOOD, for: v });
    assert.equal(calls[0].body.subject, "[site] " + v + " \u2014 Pat Lee");
  }
  const twice = await post(null, { body: new URLSearchParams(GOOD).toString() + "&for=business" });
  assert.deepEqual(where(twice.res), [303, "/contact/not-sent/"]);
});

test("T09 a body over 16 KB is not sent", async () => {
  const big = new URLSearchParams({ ...GOOD, message: "x".repeat(17 * 1024) }).toString();
  const { res, calls, store, logs } = await post(null, { body: big });
  assert.deepEqual(where(res), [303, "/contact/not-sent/"]);
  assert.equal(calls.length, 0);
  assert.equal(store.puts.length, 0);
  assert.deepEqual(logs, ["contact/send: not sent - size"]);
  const long = await post({ ...GOOD, message: "y".repeat(5001) });
  assert.deepEqual(where(long.res), [303, "/contact/not-sent/"]);
  const crlf = await post({ ...GOOD, message: "a".repeat(4000) + "\r\n".repeat(600) });   // 5,200 code units as posted; 4,600 characters
  assert.equal(crlf.calls.length, 1);
});

test("T10 a bad score is dropped and the note still goes", async () => {
  for (const score of ["<b>58</b>", "58; drop", "x".repeat(301), "Score\n58", "https://example.com/x"]) {
    const { res, calls } = await post({ ...GOOD, score });
    assert.deepEqual(where(res), [303, "/contact/sent/"], JSON.stringify(score));
    assert.equal(calls.length, 1);
    assert.match(calls[0].body.text, /\nSecond line\.\n\nReceived /, "no score block");
    assert.ok(!calls[0].body.text.includes("<b>") && !calls[0].body.text.includes("example.com/x"));
  }
});

test("T11 a good score is in the body", async () => {
  const lines = [
    "From your Succession Readiness Score: 58, partway there. Access 5 of 12 \u00b7 Inventory 10 of 12 \u00b7 Instructions 6 of 12.",
    "From a link shared by a firm we work with. Link code: ctl.",
    "From your Succession Readiness Score: 64, partway there. Access 14 of 20 \u00b7 Inventory 12 of 20 \u00b7 Hardening 20 of 28 \u00b7 Instructions 6 of 12 \u00b7 Continuity 4 of 8 \u00b7 AI & agents: left out.",
  ];
  for (const score of lines) {
    const { calls } = await post({ ...GOOD, score });
    assert.equal(calls.length, 1);
    assert.ok(calls[0].body.text.includes("\n\n" + score + "\n\nReceived "), score);
  }
});

test("T12 urgent changes the subject", async () => {
  const { calls } = await post({ ...GOOD, urgent: "yes" });
  assert.equal(calls[0].body.subject, "URGENT \u00b7 [site] family \u2014 Pat Lee");
  assert.match(calls[0].body.text, /this is urgent: yes\n/);
  const bad = await post({ ...GOOD, urgent: "on" });
  assert.deepEqual(where(bad.res), [303, "/contact/not-sent/"]);
  assert.equal(bad.calls.length, 0);
});

test("T13 the cap reached is not sent", async () => {
  const full = await post(GOOD, { store: fakeStore(60) });
  assert.deepEqual(where(full.res), [303, "/contact/not-sent/"]);
  assert.equal(full.calls.length, 0);
  assert.equal(full.store.puts.length, 0);
  assert.deepEqual(full.logs, ["contact/send: not sent - cap"]);
  const last = await post(GOOD, { store: fakeStore(59) });
  assert.equal(last.calls.length, 1);
  assert.equal(last.store.m.get(today()), "60");
  const preview = await post(GOOD, { store: fakeStore(5), env: { CAP: "5" } });
  assert.deepEqual(where(preview.res), [303, "/contact/not-sent/"]);
  const under = await post(GOOD, { store: fakeStore(4), env: { CAP: "5" } });
  assert.equal(under.calls.length, 1);
  const junk = await post(GOOD, { store: fakeStore(60), env: { CAP: "lots" } });
  assert.deepEqual(where(junk.res), [303, "/contact/not-sent/"]);
});

test("T14 no store bound, or a store that fails, is not sent", async () => {
  const none = await post(GOOD, { store: undefined, env: { CONTACT_RL: undefined } });
  assert.deepEqual(where(none.res), [303, "/contact/not-sent/"]);
  assert.equal(none.calls.length, 0);
  assert.deepEqual(none.logs, ["contact/send: not sent - store"]);
  const broken = { async get() { throw new Error("down"); }, async put() {} };
  const b = await post(GOOD, { store: broken });
  assert.deepEqual(where(b.res), [303, "/contact/not-sent/"]);
  assert.equal(b.calls.length, 0);
  const noWrite = { async get() { return "3"; }, async put() { throw new Error("429"); } };
  const w = await post(GOOD, { store: noWrite });
  assert.deepEqual(where(w.res), [303, "/contact/not-sent/"]);
  assert.equal(w.calls.length, 0);
});

test("T15 Resend answering 500 is not sent", async () => {
  const { res, logs } = await post(GOOD, { mail: fakeMail(500) });
  assert.deepEqual(where(res), [303, "/contact/not-sent/"]);
  assert.deepEqual(logs, ["contact/send: not sent - mail-500"]);
  const r422 = await post(GOOD, { mail: fakeMail(422) });
  assert.deepEqual(where(r422.res), [303, "/contact/not-sent/"]);
  const thrown = { calls: [], fn: async () => { throw new TypeError("network"); } };
  const t = await post(GOOD, { mail: thrown });
  assert.deepEqual(where(t.res), [303, "/contact/not-sent/"]);
  assert.deepEqual(t.logs, ["contact/send: not sent - mail-error"]);
  const nokey = await post(GOOD, { env: { RESEND_API_KEY: "" } });
  assert.deepEqual(where(nokey.res), [303, "/contact/not-sent/"]);
  assert.equal(nokey.calls.length, 0);
});

test("T16 a GET gets 405", async () => {
  for (const method of ["GET", "HEAD", "PUT", "OPTIONS"]) {
    const { res, calls, store } = await post(null, { method, origin: null });
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.get("Allow"), "POST");
    assert.equal(res.headers.get("Location"), null);
    assert.equal(calls.length + store.puts.length, 0);
  }
});

test("T17 the stub sends nothing off the live hosts and is ignored on them", async () => {
  const off = await post({ ...GOOD, urgent: "yes", score: "From a link shared by a firm we work with. Link code: ctl." },
    { env: { MAIL_MODE: "stub" }, host: "run2.clauditor-ai.pages.dev" });
  assert.deepEqual(where(off.res), [303, "/contact/sent/"]);
  assert.equal(off.calls.length, 0);
  assert.equal(off.logs.length, 1);
  assert.equal(off.logs[0], "contact/send: stub - name 7, email 15, for 6, message 23, urgent 3, score 58");
  for (const v of ["Pat", "example", "family", "Test", "ctl"]) assert.ok(!off.logs[0].includes(v), "no content in the log");
  const local = await post(GOOD, { env: { MAIL_MODE: "stub" }, host: "127.0.0.1:8791" });
  assert.equal(local.calls.length, 0);
  for (const host of ["theclauditor.ai", "www.theclauditor.ai"]) {
    const live = await post(GOOD, { env: { MAIL_MODE: "stub" }, host });
    assert.equal(live.calls.length, 1, host);
    assert.ok(live.calls[0].body.text.endsWith("through the form on " + host + "."));
  }
});

test("T18 a foreign Origin is not sent", async () => {
  for (const origin of ["https://evil.example", "http://theclauditor.ai", "https://www.theclauditor.ai", "null"]) {
    const { res, calls, store, logs } = await post(GOOD, { origin });
    assert.deepEqual(where(res), [303, "/contact/not-sent/"], origin);
    assert.equal(calls.length + store.puts.length, 0);
    assert.deepEqual(logs, ["contact/send: not sent - origin"]);
  }
  const none = await post(GOOD, { origin: null });
  assert.equal(none.calls.length, 1);
});

test("T19 every answer carries the header constant, and the constant equals _headers", () => {
  const js = readFileSync(SRC, "utf8");
  const block = js.match(/\/\/ HEADERS START\n([\s\S]*?)\n\s*\/\/ HEADERS END/);
  assert.ok(block, "the HEADERS START / END block");
  const constant = [...block[1].matchAll(/\[\s*"([^"]+)",\s*"([^"]*)"\s*\]/g)].map((m) => [m[1], m[2]]);
  const lines = readFileSync(HEADERS_FILE, "utf8").split("\n");
  const fromFile = lines.filter((l) => /^\s+[A-Za-z-]+:\s/.test(l)).map((l) => {
    const i = l.indexOf(":"); return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  });
  const removed = lines.filter((l) => /^\s+!\s*\S/.test(l)).map((l) => l.replace(/^\s+!\s*/, "").trim());
  assert.equal(constant.length, 8);
  assert.deepEqual(constant, fromFile);
  assert.deepEqual(removed, ["Access-Control-Allow-Origin"]);
  assert.ok(answers.length > 60, "answers collected: " + answers.length);
  for (const res of answers) {
    for (const [k, v] of constant) assert.equal(res.headers.get(k), v, k + " on a " + res.status);
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    for (const k of removed) assert.equal(res.headers.get(k), null, k + " is never set");
    assert.equal(res.headers.get("Set-Cookie"), null);
    assert.ok([303, 405].includes(res.status));
    if (res.status === 303) assert.ok(["/contact/sent/", "/contact/not-sent/"].includes(res.headers.get("Location")));
  }
});
