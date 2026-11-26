#!/usr/bin/env node
// test-score.mjs - runs every fixture in tests/fixtures.json against SuccessionScore.
//
//   node tools/test-score.mjs                         the built src/static/assets/score.js
//   node tools/test-score.mjs --files <a> <b> ...     those files, concatenated in order
//   node tools/test-score.mjs --fixtures <file>       another fixture file
//
// The bytes run in a Node vm context, as one classic script, the way the page runs them. The
// context has stand-ins that absorb what theme.js and the page code ask of a browser, so the
// built file loads; the scorer itself uses none of them. Compares total, band, points, max,
// floorHeld, flags, firstThree, excluded, each section's points, max and state, and mapStates,
// all exactly; an error fixture is compared whole. Exits 1 on any miss, naming the fixture.
// Node built-ins only.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
let files = [path.join(pkg, "src/static/assets/score.js")];
let fixturesPath = path.join(pkg, "tests/fixtures.json");
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--fixtures") { fixturesPath = args[++i]; }
  else if (args[i] === "--files") {
    files = [];
    while (i + 1 < args.length && !args[i + 1].startsWith("--")) { files.push(args[++i]); }
  } else { console.error("test-score: unknown argument " + args[i]); process.exit(2); }
}
if (!files.length) { console.error("test-score: --files needs at least one file"); process.exit(2); }

// Something that absorbs any use: every property is itself, every call returns itself.
function absorber() {
  const target = function () {};
  const p = new Proxy(target, {
    get(t, k) {
      if (k === Symbol.toPrimitive) { return () => ""; }
      if (k === Symbol.iterator) { return function* () {}; }
      if (k === "then") { return undefined; }
      if (k === "length") { return 0; }
      return p;
    },
    set() { return true; },
    has() { return true; },
    apply() { return p; },
    construct() { return p; },
  });
  return p;
}
const sandbox = {};
for (const name of ["window", "self", "document", "navigator", "location", "history", "localStorage",
  "sessionStorage", "matchMedia", "requestAnimationFrame", "cancelAnimationFrame", "setTimeout",
  "clearTimeout", "addEventListener", "removeEventListener", "getComputedStyle", "IntersectionObserver",
  "MutationObserver", "ResizeObserver", "CustomEvent", "Event", "HTMLElement", "Element", "Node"]) {
  sandbox[name] = absorber();
}
sandbox.console = console;
const ctx = vm.createContext(sandbox);
const code = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
try {
  vm.runInContext(code, ctx, { filename: files.length === 1 ? files[0] : "concatenated" });
} catch (e) {
  console.error("test-score: the script threw while loading: " + e.message);
  process.exit(1);
}
const SS = ctx.SuccessionScore;
if (!SS || typeof SS.scoreAnswers !== "function" || typeof SS.mapStates !== "function") {
  console.error("test-score: no SuccessionScore.scoreAnswers and mapStates after loading " + files.join(" "));
  process.exit(1);
}

const doc = JSON.parse(fs.readFileSync(fixturesPath, "utf8"));
const plain = (x) => JSON.parse(JSON.stringify(x)); // values from the vm context, as plain data
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const results = {};
let pass = 0;
const misses = [];

for (const f of doc.fixtures) {
  const answers = vm.runInContext("(" + JSON.stringify(f.answers) + ")", ctx);
  const got = plain(SS.scoreAnswers(f.track, answers, f.depth));
  const map = plain(SS.mapStates(f.track, answers, f.depth));
  results[f.name] = { got, map };
  const why = [];
  const want = f.expect;
  if (want.error !== undefined) {
    if (!same(got, want)) { why.push("got " + JSON.stringify(got) + ", want " + JSON.stringify(want)); }
    if (!same(map, want)) { why.push("mapStates " + JSON.stringify(map) + ", want " + JSON.stringify(want)); }
  } else if (got.error !== undefined) {
    why.push("got " + JSON.stringify(got));
  } else {
    if (got.version !== "1.3") { why.push("version " + JSON.stringify(got.version)); }
    if (got.track !== f.track || got.depth !== f.depth) { why.push("track or depth not echoed"); }
    for (const k of ["total", "band", "points", "max", "floorHeld", "flags", "firstThree", "excluded"]) {
      if (!same(got[k], want[k])) { why.push(k + " " + JSON.stringify(got[k]) + ", want " + JSON.stringify(want[k])); }
    }
    const secs = (got.sections || []).map((s) => ({ id: s.id, points: s.points, max: s.max, state: s.state }));
    if (!same(secs, want.sections)) { why.push("sections " + JSON.stringify(secs) + ", want " + JSON.stringify(want.sections)); }
    if (!same(map, want.map)) { why.push("mapStates " + JSON.stringify(map) + ", want " + JSON.stringify(want.map)); }
  }
  if (f.sameAs) {
    const other = results[f.sameAs];
    if (!other) { why.push("sameAs " + f.sameAs + " is not an earlier fixture"); }
    else if (!same(got, other.got) || !same(map, other.map)) { why.push("not identical to " + f.sameAs + " in every field"); }
  }
  if (why.length) { misses.push(f.name); console.log("FAIL " + f.name + " - " + why.join("; ")); }
  else { pass++; console.log("PASS " + f.name); }
}

const n = doc.fixtures.length;
console.log(pass + "/" + n);
if (misses.length) { console.log("MISSED: " + misses.join(", ")); }
process.exit(pass === n ? 0 : 1);
