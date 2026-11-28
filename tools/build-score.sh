#!/usr/bin/env bash
# build-score.sh - build the Succession Readiness Score's script and test it.
#
#   bash tools/build-score.sh --sheet <file>   regenerate src/js/questions.js and the bank of
#                                               src/pages/score.html from section 16 of the signed
#                                               sheet, regenerate both again and compare, then build
#                                               and test src/static/assets/score.js
#   bash tools/build-score.sh                   no sheet (the public repository has none): say so,
#                                               then build and test score.js from the files as they stand
#
# score.js is theme.js, questions.js, score.module.js and score-page.js, in that order, with one
# newline between files: the page loads one script, and it begins with the site's theme.js byte for
# byte (check_site.py G26). Its cap is 34,048 bytes (run 2 fix 6, V2: B's allowance for the dark-first theme.js; it was
# 33,792); over it, the build stops and prints the bytes of
# each file. No minifier (N4). Exit 0 only when every step passes; it never prints PASS or
# "identical" for a step it did not run. Standard tools, python3 and node only.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
pkg="$(cd "$here/.." && pwd)"
sheet=""
while [ $# -gt 0 ]; do
  case "$1" in
    --sheet) sheet="${2:-}"; shift 2 ;;
    *) echo "build-score: unknown argument $1" >&2; exit 2 ;;
  esac
done

CAP=34048
theme="$pkg/src/static/assets/theme.js"
q="$pkg/src/js/questions.js"
m="$pkg/src/js/score.module.js"
p="$pkg/src/js/score-page.js"
page="$pkg/src/pages/score.html"
out="$pkg/src/static/assets/score.js"
rc=0
tmp="$(mktemp -d "${TMPDIR:-/tmp}/build-score.XXXXXX")"
cleanup() { rm -f "$tmp/questions.js" "$tmp/score.html" "$tmp/score.js" "$tmp/fixtures.txt"; rmdir "$tmp" 2>/dev/null; }
trap cleanup EXIT

if [ -n "$sheet" ]; then
  [ -f "$sheet" ] || { echo "build-score: no sheet at $sheet" >&2; exit 1; }
  sq_before="absent"; [ -f "$q" ] && sq_before="$(shasum -a 256 "$q" | cut -c1-64)"
  sp_before="absent"; [ -f "$page" ] && sp_before="$(shasum -a 256 "$page" | cut -c1-64)"
  python3 -B "$here/gen_score.py" --sheet "$sheet" --out "$pkg/src/js" --html "$page" >/dev/null \
    || { echo "regeneration: FAIL (gen_score.py)"; exit 1; }
  cp "$page" "$tmp/score.html"
  python3 -B "$here/gen_score.py" --sheet "$sheet" --out "$tmp" --html "$tmp/score.html" >/dev/null \
    || { echo "regeneration: FAIL (second run)"; exit 1; }
  if cmp -s "$q" "$tmp/questions.js" && cmp -s "$page" "$tmp/score.html"; then
    sq="$(shasum -a 256 "$q" | cut -c1-64)"; sp="$(shasum -a 256 "$page" | cut -c1-64)"
    if [ "$sq_before" = "$sq" ] && [ "$sp_before" = "$sp" ]; then
      echo "regeneration: identical (questions.js $sq and the score.html bank unchanged by the sheet)"
    else
      echo "regeneration: identical (two runs agree; updated from the sheet: questions.js $sq_before -> $sq, score.html $sp_before -> $sp)"
    fi
  else
    echo "regeneration: FAIL (two runs on the same sheet differ)"; rc=1
  fi
else
  echo "regeneration: SKIP (no --sheet)"
fi

for f in "$theme" "$q" "$m" "$p"; do [ -f "$f" ] || { echo "build-score: missing $f" >&2; exit 1; }; done
{ cat "$theme"; printf '\n'; cat "$q"; printf '\n'; cat "$m"; printf '\n'; cat "$p"; } > "$tmp/score.js"
size="$(wc -c < "$tmp/score.js" | tr -d ' ')"
table="theme.js $(wc -c < "$theme" | tr -d ' ') · questions.js $(wc -c < "$q" | tr -d ' ') · score.module.js $(wc -c < "$m" | tr -d ' ') · score-page.js $(wc -c < "$p" | tr -d ' ') · separators 3"
if LC_ALL=C grep -q '[^[:print:][:space:]]' "$tmp/score.js" || LC_ALL=C grep -q $'[\x80-\xff]' "$tmp/score.js"; then
  echo "score.js: FAIL (not ASCII)"; exit 1
fi
if [ "$size" -gt "$CAP" ]; then
  echo "score.js: FAIL ($size bytes, over the cap of $CAP; per file: $table)"; exit 1
fi
cp "$tmp/score.js" "$out"
echo "score.js: $size bytes (cap $CAP; per file: $table) sha256 $(shasum -a 256 "$out" | cut -c1-64)"
if node "$here/test-score.mjs" > "$tmp/fixtures.txt"; then
  echo "fixtures: $(tail -1 "$tmp/fixtures.txt") (on the built score.js)"
else
  cat "$tmp/fixtures.txt"; echo "fixtures: FAIL"; rc=1
fi
exit $rc
