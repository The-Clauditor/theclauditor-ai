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
