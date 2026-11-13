# -*- coding: utf-8 -*-
"""把实例图拼成 contact sheet（20 张/版），供人工/视觉复核筛掉丑图与错配图。

用法：
    python review.py sheet            # 生成全部 contact sheet 到 cache/sheets/
    python review.py flag 3,17,24     # 把第 N 张图加入黑名单
    python review.py apply            # 应用黑名单，重写 data/atlas.js
"""

import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
SHEETS = os.path.join(ROOT, "cache", "sheets")
BLACK = os.path.join(DATA, "blacklist.json")

COLS, ROWS = 4, 5
TW, TH = 340, 255
PAD, LABEL = 8, 16


def load():
    with open(os.path.join(DATA, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def load_black():
    if os.path.exists(BLACK):
        with open(BLACK, encoding="utf-8") as f:
            return json.load(f)
    return []


def sheet():
    os.makedirs(SHEETS, exist_ok=True)
    a = load()
    ex = a["examples"]
    per = COLS * ROWS
    for s in range((len(ex) + per - 1) // per):
        chunk = ex[s * per:(s + 1) * per]
        W = COLS * (TW + PAD) + PAD
        H = ROWS * (TH + LABEL + PAD) + PAD
        canvas = Image.new("RGB", (W, H), "white")
        d = ImageDraw.Draw(canvas)
        for i, e in enumerate(chunk):
            r, c = divmod(i, COLS)
            x = PAD + c * (TW + PAD)
            y = PAD + r * (TH + LABEL + PAD)
            p = os.path.join(ROOT, e["thumb"].replace("/", os.sep))
            try:
                im = Image.open(p).convert("RGB")
                im.thumbnail((TW, TH), Image.LANCZOS)
                canvas.paste(im, (x + (TW - im.width) // 2, y + (TH - im.height) // 2))
            except Exception:  # noqa: BLE001
                d.rectangle([x, y, x + TW, y + TH], outline="#ddd")
            n = e["n"]
            d.text((x + 2, y + TH + 2), f"#{n} {e['ft']}", fill="black")
            d.rectangle([x, y, x + TW, y + TH], outline="#cccccc")
        out = os.path.join(SHEETS, f"sheet_{s + 1:02d}.png")
        canvas.save(out)
        print(out, len(chunk))


def flag(nums):
    bl = set(load_black())
    a = load()
    byn = {e["n"]: e for e in a["examples"]}
    for s in nums:
        e = byn.get(int(s))
        if e:
            bl.add(e["id"])
            print("排除", s, e["ft"], e["journal"], e["year"])
    with open(BLACK, "w", encoding="utf-8") as f:
        json.dump(sorted(bl), f, ensure_ascii=False, indent=1)


def apply():
    bl = set(load_black())
    a = load()
    before = len(a["examples"])
    a["examples"] = [e for e in a["examples"] if e["id"] not in bl]
    for i, e in enumerate(a["examples"], 1):
        e["n"] = i
    for an in a["analyses"]:
        for t in an["figures"]:
            t["examples"] = sum(1 for e in a["examples"] if e["ft"] == t["id"])
    with open(os.path.join(DATA, "atlas.json"), "w", encoding="utf-8") as f:
        json.dump(a, f, ensure_ascii=False, indent=1)
    with open(os.path.join(DATA, "atlas.js"), "w", encoding="utf-8") as f:
        f.write("window.ATLAS = ")
        json.dump(a, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"黑名单 {len(bl)} 张，{before} -> {len(a['examples'])}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "sheet"
    if cmd == "sheet":
        sheet()
    elif cmd == "flag":
        flag(sys.argv[2].split(","))
    elif cmd == "apply":
        apply()
