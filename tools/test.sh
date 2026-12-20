#!/bin/sh
# 每趟行程各建一份到暫存資料夾，在裡面跑 tests/ 的測試（測試把上一層當網站根目錄）。
# 採買排行的照片測試只在有排行資料的行程跑。
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
python3 "$HERE/tools/build.py" --out "$TMP" "$@" >/dev/null
fail=0
for site in "$TMP"/*/; do
  id=$(basename "$site")
  mkdir -p "$site/tests"
  for t in "$HERE"/tests/*.test.cjs; do
    n=$(basename "$t")
    [ "$n" = rank-photos.test.cjs ] && [ ! -f "$site/shopping-ranks-data.js" ] && continue
    cp "$t" "$site/tests/$n"
  done
  echo "== $id"
  if ! node --test "$site"/tests/*.test.cjs 2>&1 | grep -E '^# (tests|pass|fail)|^not ok'; then :; fi
  node --test "$site"/tests/*.test.cjs >/dev/null 2>&1 || fail=1
done
echo "== worker"
node --test "$HERE"/tests/worker-routes.test.mjs 2>&1 | grep -E "^# (pass|fail)|^not ok" || true
node --test "$HERE"/tests/worker-routes.test.mjs >/dev/null 2>&1 || fail=1
exit $fail
