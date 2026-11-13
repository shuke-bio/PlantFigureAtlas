# -*- coding: utf-8 -*-
"""生成可公开发布的 dist/：只包含 CC BY / CC0 图件，图片统一转 webp 压体积。

本地完整版（含许可证受限的顶刊图）不要发布，只在自己电脑上打开 index.html 看。
"""

import json
import os
import shutil

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
DATA = os.path.join(ROOT, "data")
MAX_W = 1200
QUALITY = 78


def main():
    with open(os.path.join(DATA, "atlas.json"), encoding="utf-8") as f:
        atlas = json.load(f)

    pub = [e for e in atlas["examples"] if e.get("public")]

    if os.path.isdir(DIST):
        shutil.rmtree(DIST)
    for d in ("assets", "data", os.path.join("figures", "public"),
              os.path.join("figures", "thumbs")):
        os.makedirs(os.path.join(DIST, d), exist_ok=True)

    shutil.copy2(os.path.join(ROOT, "index.html"), os.path.join(DIST, "index.html"))
    for f in ("style.css", "app.js"):
        shutil.copy2(os.path.join(ROOT, "assets", f), os.path.join(DIST, "assets", f))

    n = 0
    for e in pub:
        src = os.path.join(ROOT, e["img"].replace("/", os.sep))
        if not os.path.exists(src):
            continue
        new_rel = os.path.splitext(e["img"])[0] + ".webp"
        dst = os.path.join(DIST, new_rel.replace("/", os.sep))
        try:
            with Image.open(src) as im:
                im = im.convert("RGB")
                if im.width > MAX_W:
                    im = im.resize((MAX_W, int(im.height * MAX_W / im.width)),
                                   Image.LANCZOS)
                im.save(dst, "WEBP", quality=QUALITY, method=5)
            e["img"] = new_rel
            n += 1
        except Exception:  # noqa: BLE001
            continue
        st = os.path.join(ROOT, e["thumb"].replace("/", os.sep))
        if os.path.exists(st):
            shutil.copy2(st, os.path.join(DIST, e["thumb"].replace("/", os.sep)))

    atlas_pub = dict(atlas)
    atlas_pub["examples"] = pub
    with open(os.path.join(DIST, "data", "atlas.js"), "w", encoding="utf-8") as f:
        f.write("window.ATLAS = ")
        json.dump(atlas_pub, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")

    # 逐篇署名清单（CC BY 4.0 要求）
    papers = {}
    for e in pub:
        key = e.get("doi") or e.get("pmcid")
        papers.setdefault(key, {"meta": e, "figs": 0})
        papers[key]["figs"] += 1

    lines = ["# 图件来源与署名清单", "",
             f"本图鉴收录 {len(pub)} 张实例图，来自 {len(papers)} 篇开放获取论文，"
             "全部为 CC BY 4.0 / CC0 许可。按 CC BY 4.0 要求逐篇署名如下：", ""]
    for i, (key, v) in enumerate(sorted(papers.items(), key=lambda x: -x[1]["figs"]), 1):
        m = v["meta"]
        lines.append(f"{i}. {m.get('authors') or '作者信息见原文'} ({m.get('year')}). "
                     f"*{m.get('title')}*. {m.get('journal')}. "
                     f"DOI: {m.get('doi') or '—'} · PMCID: {m.get('pmcid')} · "
                     f"许可: {m.get('license')} · 收录 {v['figs']} 图")
    for p in (os.path.join(DIST, "署名与许可.md"), os.path.join(ROOT, "署名与许可.md")):
        with open(p, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")

    readme = f"""植物科研绘图图鉴（公开版）
================================

收录：{len(atlas['analyses'])} 类分析方法 / {sum(len(a['figures']) for a in atlas['analyses'])} 种图型 / {len(pub)} 张实例图。
打开 index.html 即可使用，无需联网、无需安装。

关于图片来源
------------
所有实例图来自开放获取（Open Access）论文，许可证为 CC BY 4.0 或 CC0，
已逐图标注期刊、年份、DOI、PMCID。按 CC BY 4.0 要求，转载或再使用请保留署名，
完整署名清单见「署名与许可.md」。

注意
----
图片为 PMC 提供的网页版分辨率（通常 600-1400 px 宽），用于参考版式与配色，
不适合直接放入投稿图件。真正作图时请按各图型条目里的版式要点自己重绘。
"""
    with open(os.path.join(DIST, "README.txt"), "w", encoding="utf-8") as f:
        f.write(readme)

    size = sum(os.path.getsize(os.path.join(dp, f))
               for dp, _, fs in os.walk(DIST) for f in fs)
    print(f"dist 完成：{n} 张图，{len(papers)} 篇来源，{size/1048576:.1f} MB")


if __name__ == "__main__":
    main()
