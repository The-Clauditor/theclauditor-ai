#!/usr/bin/env bash
# build-trust.sh - build the script of /someone-you-trust/.
#
#   bash tools/build-trust.sh
#
# trust.js is theme.js and trust-page.js, in that order, with one newline between them: the page loads one script, and it
# begins with the site's theme.js byte for byte (check_site.py G35). Run it again after a change to either file.
set -eu
pkg="$(cd "$(dirname "$0")/.." && pwd)"
theme="$pkg/src/static/assets/theme.js"
page="$pkg/src/js/trust-page.js"
out="$pkg/src/static/assets/trust.js"
for f in "$theme" "$page"; do [ -f "$f" ] || { echo "build-trust: missing $f" >&2; exit 1; }; done
if LC_ALL=C grep -q '[^[:print:][:space:]]' "$theme" "$page"; then echo "build-trust: FAIL (not ASCII)" >&2; exit 1; fi
{ cat "$theme"; printf '\n'; cat "$page"; } > "$out"
echo "trust.js: $(wc -c < "$out" | tr -d ' ') bytes, sha256 $(shasum -a 256 "$out" | cut -c1-64)"
