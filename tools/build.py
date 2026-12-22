"""把共用程式（engine/）和某一趟的資料（trips/<id>/）組成一個可以直接上線的網站資料夾。

用法：
  python3 tools/build.py                 # 全部行程，輸出到 _site/<id>/
  python3 tools/build.py sapporo-2027    # 只建一趟
  python3 tools/build.py --out DIR ...   # 改輸出位置

每趟行程的資料夾 trips/<id>/：
  trip.json   基本設定（名稱、日期、地點、開關）。字串值會填進 engine 檔案裡的 ⟪鍵⟫。
              巢狀的鍵用點連起來，例如 ⟪app.name⟫。
              "features" 裡為 true 的名稱可用在 ⟪if:名稱⟫…⟪/if:名稱⟫；⟪if:!名稱⟫…⟪/if:!名稱⟫ 是相反。
  ⟪# 說明⟫ 是維護者註記，建置時拿掉，不會出現在網站上。
  blocks/     大段內容（HTML、JS 片段），檔名去掉副檔名就是 ⟪block:檔名⟫，內容原樣填入。
  extra/      只有這趟才有的整個檔案（頁面、圖片），原樣複製，會蓋過 engine 的同名檔。

  trip.json 的 shareShopping（from、skip）：沿用別趟的採買排行時，把資料和商品照複製進來。

組好後在輸出資料夾裡產生 offline-manifest.json（整站離線下載清單）。
engine 檔案裡用不到的鍵、填不到的鍵都會讓建置失敗，避免漏填。
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "engine"
TRIPS = ROOT / "trips"
TEXT_EXT = {".html", ".js", ".css", ".json", ".webmanifest", ".txt", ".md"}

TOKEN = re.compile(r"⟪([^⟪⟫\n]+)⟫")
IF_OPEN = re.compile(r"⟪if:(!?)([A-Za-z0-9_.-]+)⟫")
# ⟪# 說明⟫ 是寫給維護者看的註記，建置時整個拿掉（整行只有註記就連換行一起拿掉）
NOTE_LINE = re.compile(r"^[ \t]*⟪#[^⟫]*⟫[ \t]*\n", re.M)
NOTE = re.compile(r"⟪#[^⟫]*⟫")


def flatten(prefix: str, value, out: dict):
    if isinstance(value, dict):
        for k, v in value.items():
            flatten(f"{prefix}.{k}" if prefix else k, v, out)
    else:
        out[prefix] = value


def load_trip(trip_dir: Path):
    trip = json.loads((trip_dir / "trip.json").read_text(encoding="utf-8"))
    values: dict = {}
    flatten("", trip, values)
    features = trip.get("features", {})
    blocks = {}
    bdir = trip_dir / "blocks"
    if bdir.is_dir():
        for p in sorted(bdir.iterdir()):
            if p.is_file():
                blocks[p.stem] = p.read_text(encoding="utf-8")
    return trip, values, features, blocks


def apply_ifs(text: str, features: dict, where: str) -> str:
    # 由內往外處理：找最後一個開頭，配對它後面第一個同名結尾
    while True:
        opens = list(IF_OPEN.finditer(text))
        if not opens:
            break
        m = opens[-1]
        neg, name = m.group(1), m.group(2)
        close = f"⟪/if:{neg}{name}⟫"
        end = text.find(close, m.end())
        if end < 0:
            raise SystemExit(f"{where}: ⟪if:{neg}{name}⟫ 沒有對應的 {close}")
        if name not in features:
            raise SystemExit(f"{where}: features 裡沒有 {name}")
        on = bool(features[name])
        keep = (not on) if neg else on
        inner = text[m.end():end] if keep else ""
        text = text[:m.start()] + inner + text[end + len(close):]
    if "⟪/if:" in text:
        raise SystemExit(f"{where}: 多出來的 ⟪/if:…⟫")
    return text


def fill(text: str, values: dict, blocks: dict, used: set, where: str) -> str:
    def rep(m):
        key = m.group(1)
        if key.startswith("block:"):
            name = key[6:]
            if name not in blocks:
                raise SystemExit(f"{where}: 找不到 blocks/{name}.*")
            used.add(key)
            return blocks[name]
        if key not in values:
            raise SystemExit(f"{where}: trip.json 沒有 {key}")
        v = values[key]
        if isinstance(v, (dict, list)):
            raise SystemExit(f"{where}: {key} 不是單一值")
        used.add(key)
        if isinstance(v, bool):
            return "true" if v else "false"
        return str(v)

    return TOKEN.sub(rep, text)


def render_file(src: Path, rel: str, values, features, blocks, used):
    data = src.read_bytes()
    if src.suffix not in TEXT_EXT:
        return data
    text = data.decode("utf-8")
    if "⟪" not in text:
        return data
    text = NOTE.sub("", NOTE_LINE.sub("", text))
    text = apply_ifs(text, features, rel)
    # 區塊內容本身也可能有 ⟪鍵⟫ 和 ⟪if⟫，填兩輪
    for _ in range(3):
        if "⟪" not in text:
            break
        text = fill(text, values, blocks, used, rel)
        text = apply_ifs(text, features, rel)
    if "⟪" in text:
        raise SystemExit(f"{rel}: 填完還有 ⟪…⟫")
    return text.encode("utf-8")


def build_trip(trip_id: str, out_root: Path, quiet=False) -> Path:
    trip_dir = TRIPS / trip_id
    trip, values, features, blocks = load_trip(trip_dir)
    out = out_root / trip_id
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    used: set = set()
    skip = set(trip.get("skipEngine", []))
    extra = trip_dir / "extra"
    extra_files = {p.relative_to(extra).as_posix() for p in extra.rglob("*") if p.is_file()} if extra.is_dir() else set()
    for src in sorted(ENGINE.rglob("*")):
        if not src.is_file():
            continue
        rel = src.relative_to(ENGINE).as_posix()
        if rel in skip or rel in extra_files:
            continue
        dst = out / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(render_file(src, rel, values, features, blocks, used))
    for rel in sorted(extra_files):
        src = extra / rel
        dst = out / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(render_file(src, rel, values, features, blocks, used))
    share = trip.get("shareShopping")
    if share:  # 沿用別趟的採買排行：資料和照片複製進來，離線才存得到
        subprocess.run(["node", str(ROOT / "tools" / "share-shopping.cjs"), str(TRIPS / share["from"] / "extra"),
                        str(out), ",".join(share.get("skip", []))], check=True, stdout=subprocess.DEVNULL if quiet else None)
    unused_blocks = {f"block:{b}" for b in blocks} - used
    if unused_blocks:
        raise SystemExit(f"{trip_id}: 這些 blocks 沒用到：{sorted(unused_blocks)}")
    data_urls = [str(u) for u in trip.get("offlineData", [])]
    subprocess.run([sys.executable, str(ROOT / "tools" / "build-offline-manifest.py"), str(out), *data_urls],
                   check=True, stdout=subprocess.DEVNULL if quiet else None)
    return out


def main(argv):
    out_root = ROOT / "_site"
    args = list(argv)
    if "--out" in args:
        i = args.index("--out")
        out_root = Path(args[i + 1]).resolve()
        del args[i:i + 2]
    ids = args or sorted(p.name for p in TRIPS.iterdir() if (p / "trip.json").is_file())
    for trip_id in ids:
        out = build_trip(trip_id, out_root)
        print(f"{trip_id} → {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out}")
    index = ROOT / "home" / "index.html"
    if index.is_file() and out_root == ROOT / "_site":
        shutil.copy(index, out_root / "index.html")


if __name__ == "__main__":
    main(sys.argv[1:])
