#!/bin/sh
# 確認新網站組出來的沖繩版和舊站（okinawa-cruise-2026）每個檔案一模一樣。
# 用法：tools/check-okinawa-parity.sh <舊站 clone 的路徑>
# 舊站本來就不在新網站的檔案：admin.html（會發布到舊站，不放進對照版）、AGENTS.md、CLAUDE.md、tests/、tools/
set -e
OLD="$1"
[ -d "$OLD/.git" ] || { echo "用法：$0 <okinawa-cruise-2026 的 clone>"; exit 2; }
HERE=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
python3 "$HERE/tools/build.py" --out "$TMP" okinawa-2026 >/dev/null
NEW="$TMP/okinawa-2026"
( cd "$OLD" && git ls-files | grep -vE '^(admin\.html|AGENTS\.md|CLAUDE\.md|tests/|tools/)' | sort ) > "$TMP/old.txt"
( cd "$NEW" && find . -type f | sed 's#^\./##' | sort ) > "$TMP/new.txt"
if ! diff -u "$TMP/old.txt" "$TMP/new.txt"; then echo "檔案清單不同"; exit 1; fi
# 刻意不同的檔案（列在 tools/okinawa-parity-allow.txt）：印出差異給人看，但不算失敗
ALLOW="$HERE/tools/okinawa-parity-allow.txt"
bad=0
while read -r f; do
  cmp -s "$OLD/$f" "$NEW/$f" && continue
  if grep -qx "$f" "$ALLOW" 2>/dev/null; then echo "刻意不同：$f"; diff "$OLD/$f" "$NEW/$f" | sed 's/^/    /' | cut -c1-200; else echo "內容不同：$f"; bad=1; fi
done < "$TMP/old.txt"
[ $bad = 0 ] && echo "沖繩對照版和舊站 $(wc -l < "$TMP/old.txt") 個檔案相同（除了上面列的刻意差異）"
rm -rf "$TMP"
exit $bad
