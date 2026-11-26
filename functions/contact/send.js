// functions/contact/send.js - the contact form's endpoint, a Cloudflare Pages Function at /contact/send.
//
// What it does: it reads one form post, checks it, and passes the note to the practice's mailbox
// (hello@theclauditor.ai) with one call to Resend's mail API. The visitor's address goes in Reply-To;
// the site sends nothing to the visitor. Every answer is a 303 to /contact/sent/ or /contact/not-sent/,
// both static pages, or a 405 to anything but a POST. It never returns a page, never echoes what it
// was sent, never redirects to an address taken from the request and sets no cookie.
//
// What it keeps: one count of notes per UTC day for the whole site, in the KV namespace bound as
// CONTACT_RL. No IP address, no field and nothing else from the form is stored. Logs carry a short
// code, never a field's content.
//
// Settings (Cloudflare Pages, per environment): RESEND_API_KEY (a secret, set out of band; never in
// this file) - CONTACT_RL (the KV binding) - CAP (notes per day; 60 when unset) - MAIL_FROM and
// MAIL_TO (plain variables; the defaults below) - MAIL_MODE=stub (local runs only: send nothing,
// log each field's length, answer sent; ignored on the two live hosts).
//
// This file is public on purpose and holds no secret. Its tests: tests/contact-send.test.mjs.

const SENT = "/contact/sent/";
const NOT_SENT = "/contact/not-sent/";
const MAX_BODY_BYTES = 16384;
const MIN_TIME_ON_PAGE_MS = 1500;
const DEFAULT_CAP = 60;
const DAY_KEY_TTL_S = 172800;
const MAIL_API = "https://api.resend.com/emails";
const MAIL_TIMEOUT_MS = 10000;
const DEFAULT_FROM = "The Clauditor site <site@theclauditor.com>";
const DEFAULT_TO = "hello@theclauditor.ai";
const LIVE_HOSTS = ["theclauditor.ai", "www.theclauditor.ai"];
const FIELDS = ["name", "email", "for", "message", "urgent", "website", "t", "score"];
const FOR_LABELS = { business: "A business", family: "A family", other: "Something else" };

// Control characters and the Unicode line and paragraph separators: none may appear in a name or an
// address, so nothing posted can start a new line in the mail's subject or headers.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const EMAIL_SHAPE = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/;
// The hand-off line from the Score: letters, digits, spaces and & : , . - and the middle dot.
const SCORE_LINE = /^[A-Za-z0-9 &:,.\u00b7-]{1,300}$/;

// The site's header lines: the indented "Name: value" lines of src/static/_headers, in order.
// _headers does not reach a response a Function makes, so this Function sets them itself.
// The checker (G31) and the tests (T19) compare this block with _headers. _headers' one removal
// line (! Access-Control-Allow-Origin) means this Function never sets that header.
// HEADERS START
const SITE_HEADERS = [
  ["Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload"],
  ["Content-Security-Policy", "default-src 'none'; script-src 'self'; img-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self' mailto:; frame-ancestors 'none'; upgrade-insecure-requests"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ["Cross-Origin-Opener-Policy", "same-origin"],
  ["Cross-Origin-Resource-Policy", "same-origin"],
];
// HEADERS END

export async function onRequest(context) {
  const { request } = context;
  const env = context.env || {};
  if (request.method !== "POST") {
    return answer(405, null, [["Allow", "POST"]]);
  }
  try {
    return await takePost(request, env);
  } catch {
    return refuse("error");
  }
}

async function takePost(request, env) {
  const url = new URL(request.url);

  // Before anything else: the size, then the origin.
  const raw = await readBody(request, MAX_BODY_BYTES);
  if (raw === null) return refuse("size");
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== url.origin) return refuse("origin");

  const form = new URLSearchParams(new TextDecoder().decode(raw));
  const f = {};
  for (const k of FIELDS) {
    const all = form.getAll(k);
    if (all.length > 1) return refuse("invalid-" + k);
    f[k] = all.length ? all[0] : "";
  }

  // Bots are answered as if all went well, and nothing is sent. The page's script puts the time on
  // the page, in milliseconds, into t; an empty or missing t means scripts were off, and that post
  // is taken.
  if (f.website !== "") return quietly("bot-website");
  if (f.t !== "" && !(/^[0-9]{1,9}$/.test(f.t) && Number(f.t) >= MIN_TIME_ON_PAGE_MS)) {
    return quietly("bot-time");
  }

  // The fields.
  const name = f.name.trim();
  if (name === "" || chars(name) > 100 || CONTROL.test(name)) return refuse("invalid-name");
  const email = f.email.trim();
  if (email.length > 254 || CONTROL.test(email) || !EMAIL_SHAPE.test(email)) return refuse("invalid-email");
  if (!Object.prototype.hasOwnProperty.call(FOR_LABELS, f.for)) return refuse("invalid-for");
  const message = f.message.replace(/\r\n?/g, "\n");
  if (chars(message) > 5000) return refuse("invalid-message");
  if (f.urgent !== "" && f.urgent !== "yes") return refuse("invalid-urgent");
  const urgent = f.urgent === "yes";
  const score = SCORE_LINE.test(f.score) ? f.score : "";   // a bad score line is dropped; the note still goes

  // The daily cap for the whole site. No store, or a store that cannot be read or written: not sent.
  const store = env.CONTACT_RL;
  if (!store || typeof store.get !== "function" || typeof store.put !== "function") return refuse("store");
  const day = "notes:" + new Date().toISOString().slice(0, 10);
  let count;
  try {
    count = parseInt((await store.get(day)) || "0", 10) || 0;
  } catch {
    return refuse("store");
  }
  if (count >= capOf(env.CAP)) return refuse("cap");
  try {
    await store.put(day, String(count + 1), { expirationTtl: DAY_KEY_TTL_S });
  } catch {
    return refuse("store");
  }

  // A local run sends nothing. The two live hosts always send.
  if (env.MAIL_MODE === "stub" && !LIVE_HOSTS.includes(url.hostname)) {
    console.log("contact/send: stub - name " + chars(name) + ", email " + chars(email) + ", for " + chars(f.for) +
      ", message " + chars(message) + ", urgent " + chars(f.urgent) + ", score " + chars(score));
    return answer(303, SENT);
  }

  // The mail: one notification to the practice, plain text, the visitor's address as Reply-To.
  const key = env.RESEND_API_KEY;
  if (!key) return refuse("mail-key");
  const lines = [
    "Your name: " + name,
    "Email: " + email,
    "This is for: " + FOR_LABELS[f.for],
    "Something has already happened - this is urgent: " + (urgent ? "yes" : "no"),
    "What would you like to protect?",
    message === "" ? "(left empty)" : message,
  ];
  if (score !== "") lines.push("", score);
  lines.push("", "Received " + new Date().toISOString() + " (UTC) through the form on " + url.host + ".");
  const mail = {
    from: env.MAIL_FROM || DEFAULT_FROM,
    to: [env.MAIL_TO || DEFAULT_TO],
    reply_to: email,
    subject: (urgent ? "URGENT \u00b7 " : "") + "[site] " + f.for + " \u2014 " + name,
    text: lines.join("\n"),
  };
  let res;
  try {
    res = await fetch(MAIL_API, {
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(mail),
      signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
    });
  } catch (e) {
    return refuse(e && e.name === "TimeoutError" ? "mail-timeout" : "mail-error");
  }
  if (res.status < 200 || res.status > 299) return refuse("mail-" + res.status);
  console.log("contact/send: sent");
  return answer(303, SENT);
}

// Reads the body, at most max bytes; null when it is larger.
async function readBody(request, max) {
  const declared = Number(request.headers.get("Content-Length"));
  if (declared > max) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      try { await reader.cancel(); } catch { /* the answer is the same */ }
      return null;
    }
    parts.push(value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    body.set(p, at);
    at += p.byteLength;
  }
  return body;
}

function capOf(value) {
  const n = /^[0-9]{1,4}$/.test(String(value || "")) ? Number(value) : 0;
  return n > 0 ? n : DEFAULT_CAP;
}

function chars(s) {
  return Array.from(s).length;
}

function refuse(code) {
  console.log("contact/send: not sent - " + code);
  return answer(303, NOT_SENT);
}

function quietly(code) {
  console.log("contact/send: answered sent, nothing sent - " + code);
  return answer(303, SENT);
}

function answer(status, location, extra) {
  const headers = new Headers(SITE_HEADERS);
  headers.set("Cache-Control", "no-store");
  if (location) headers.set("Location", location);
  for (const [k, v] of extra || []) headers.set(k, v);
  return new Response(null, { status, headers });
}
