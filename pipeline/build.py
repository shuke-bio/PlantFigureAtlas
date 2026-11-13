# -*- coding: utf-8 -*-
"""把采集到的图件归类、过滤、生成缩略图，并输出前端要用的 atlas.js。

规则
----
1. 许可证分流：cc by / cc0 → figures/public（可公开发布）；
   cc by-nc* / cc by-nd / cc by-sa / 未标明 → figures/local_only（仅本地学习）。
2. 质量硬门槛：宽 ≥560 px、高 ≥300 px、宽高比 0.35–4.0、文件 ≥20 KB。
3. 图型归属：图注关键词加权匹配（按关键词出现在多少个图型里做降权，避免
   accessions / number of 这类泛词抢分），本类分析的图型额外加成。
4. 每个图型最多保留 MAX_PER_TYPE 张，按文献被引次数优先。
"""

import json
import os
import re
import shutil
from collections import defaultdict

from PIL import Image

import tax_breed
import tax_genome
import tax_omics
import tax_transcript

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "cache")
ART = os.path.join(CACHE, "articles")
IMG = os.path.join(CACHE, "img")
PUB = os.path.join(ROOT, "figures", "public")
LOC = os.path.join(ROOT, "figures", "local_only")
THUMB = os.path.join(ROOT, "figures", "thumbs")
DATA = os.path.join(ROOT, "data")

MAX_PER_TYPE = 10
MIN_W, MIN_H = 560, 300
MIN_BYTES = 20000
SCORE_MIN = 0.9

# 文献标题里必须出现作物/植物名，防止检索式漏进非植物研究
PLANT_TITLE = re.compile(
    r"rice|oryza|arabidopsis|maize|zea mays|wheat|triticum|soybean|glycine max"
    r"|barley|hordeum|sorghum|cotton|gossypium|tomato|solanum|brassica|rapeseed"
    r"|potato|grape|vitis|apple|malus|tea plant|camellia sinensis|cassava|millet"
    r"|peanut|arachis|cucumber|cucumis|setaria|foxtail|plant|legume|cereal"
    r"|oryza|populus|eucalyptus|citrus|banana|musa|sugarcane|saccharum",
    re.I)

PUBLIC_LIC = {"cc by", "cc by 4.0", "cc0", "cc0 1.0"}

# 明确不是"数据图"的图注特征：流程图、三元相图、照片、凝胶、显微图
EXCLUDE_PAT = re.compile(
    r"\bflow ?chart\b|\bworkflow\b|\bternary\b|\bphotograph|\bmicrograph"
    r"|\bconfocal\b|\belectrophores|\bsem (image|micrograph)"
    r"|\bschematic (representation|illustration) of the (experimental|workflow)")


def all_analyses():
    return (tax_genome.GENOME_BLOCK + tax_transcript.TRANSCRIPT_BLOCK
            + tax_omics.OMICS_BLOCK + tax_breed.BREED_BLOCK)


def build_types():
    out = []
    for an in all_analyses():
        for ft in an["figures"]:
            out.append({**ft, "analysis": an["id"], "analysisZh": an["zh"]})
    return out


def kw_weights(types):
    """关键词按"出现在多少个图型里"降权：越独有越可信。"""
    df = defaultdict(int)
    for t in types:
        for kw in set(t["kw"]):
            df[kw] += 1
    w = {}
    for kw, n in df.items():
        if n <= 2:
            base = 1.0
        elif n <= 5:
            base = 0.75
        elif n <= 10:
            base = 0.4
        else:
            base = 0.15
        w[kw] = base * (1 + 0.25 * (len(kw.split()) - 1))
    return w, df


def match_type(caption, types, w, df):
    """只在候选图型里选（候选=本文所属分析的图型），跨类型不互相竞争。"""
    low = caption.lower()
    best, best_score, best_kw_df = None, 0.0, 99
    for t in types:
        s = 0.0
        top_df = 99
        for kw in t["kw"]:
            if kw in low:
                s += w.get(kw, 0.2)
                top_df = min(top_df, df[kw])
        if s > best_score + 1e-9:
            best, best_score, best_kw_df = t["id"], s, top_df
    if best_kw_df > 12:      # 只靠泛词匹配上的不算
        return None, 0.0
    if best_score < SCORE_MIN:
        return None, 0.0
    return best, best_score


def image_info(path):
    try:
        with Image.open(path) as im:
            return im.size
    except Exception:  # noqa: BLE001
        return None


def main():
    types = build_types()
    by_id = {t["id"]: t for t in types}
    w, df = kw_weights(types)
    for d in (PUB, LOC, THUMB, DATA):
        os.makedirs(d, exist_ok=True)

    records = []
    pool = []
    stats = defaultdict(int)
    for fname in sorted(os.listdir(ART)):
        with open(os.path.join(ART, fname), encoding="utf-8") as f:
            rec = json.load(f)
        meta = rec["meta"]
        analyses = set(meta.get("analyses") or
                       ([meta["analysis"]] if meta.get("analysis") else []))
        if not PLANT_TITLE.search(meta.get("title") or ""):
            stats["not_plant"] += 1
            continue
        lic = (meta.get("license") or "").strip().lower()
        is_public = lic in PUBLIC_LIC
        cand = [t for t in types if t["analysis"] in analyses]
        if not cand:
            stats["no_candidate_type"] += 1
            continue

        for fig in rec["figs"]:
            stats["candidates"] += 1
            caption = fig.get("caption") or ""
            if len(caption) < 60:
                stats["no_caption"] += 1
                continue
            if EXCLUDE_PAT.search(caption.lower()):
                stats["not_data_figure"] += 1
                continue
            src = os.path.join(IMG, fig["file"])
            if not os.path.exists(src):
                continue
            size = image_info(src)
            if not size:
                stats["bad_image"] += 1
                continue
            wx, hx = size
            if wx < MIN_W or hx < MIN_H:
                stats["too_small"] += 1
                continue
            ratio = wx / max(hx, 1)
            if ratio < 0.35 or ratio > 4.0:
                stats["bad_ratio"] += 1
                continue
            if os.path.getsize(src) < MIN_BYTES:
                stats["tiny_file"] += 1
                continue

            ft_id, score = match_type(caption, cand, w, df)
            if not ft_id:
                stats["unmatched"] += 1
                pool.append({"meta": meta, "fig": fig, "analyses": analyses,
                             "lic": lic, "is_public": is_public,
                             "size": size, "ext": ext,
                             "caption": caption})
                continue
            ft = by_id[ft_id]

            nid = f"{meta['pmcid']}_{ft_id}_{fig['order']}"
            ext = os.path.splitext(fig["file"])[1].lower() or ".jpg"
            dest_dir = PUB if is_public else LOC
            dest = os.path.join(dest_dir, nid + ext)
            thumb = os.path.join(THUMB, nid + ".webp")
            if not os.path.exists(dest):
                shutil.copy2(src, dest)
            if not os.path.exists(thumb):
                try:
                    with Image.open(src) as im:
                        im = im.convert("RGB")
                        tw = 640
                        th = max(1, int(im.height * tw / im.width))
                        im.resize((tw, th), Image.LANCZOS).save(
                            thumb, "WEBP", quality=80, method=4)
                except Exception:  # noqa: BLE001
                    stats["thumb_fail"] += 1
                    continue

            records.append({
                "id": nid, "ft": ft_id, "an": ft["analysis"],
                "img": f"figures/{'public' if is_public else 'local_only'}/{nid}{ext}",
                "thumb": f"figures/thumbs/{nid}.webp",
                "w": wx, "h": hx,
                "journal": meta.get("journal"), "year": meta.get("year"),
                "doi": meta.get("doi"), "pmcid": meta.get("pmcid"),
                "title": meta.get("title"),
                "authors": (meta.get("authors") or "")[:150],
                "license": lic or "not-stated", "public": is_public,
                "caption": caption, "url": fig.get("url"),
                "cited": meta.get("cited") or 0, "score": round(score, 2),
            })
            stats["kept"] += 1
            stats["public" if is_public else "local"] += 1

    def save_example(meta, fig, analyses, lic, is_public, size, ext, ft_id):
        wx, hx = size
        ft = by_id[ft_id]
        nid = f"{meta['pmcid']}_{ft_id}_{fig['order']}"
        dest_dir = PUB if is_public else LOC
        dest = os.path.join(dest_dir, nid + ext)
        thumb = os.path.join(THUMB, nid + ".webp")
        if not os.path.exists(dest):
            shutil.copy2(os.path.join(IMG, fig["file"]), dest)
        if not os.path.exists(thumb):
            try:
                with Image.open(os.path.join(IMG, fig["file"])) as im:
                    im = im.convert("RGB")
                    tw = 640
                    th = max(1, int(im.height * tw / im.width))
                    im.resize((tw, th), Image.LANCZOS).save(
                        thumb, "WEBP", quality=80, method=4)
            except Exception:  # noqa: BLE001
                return None
        return {
            "id": nid, "ft": ft_id, "an": ft["analysis"],
            "img": f"figures/{'public' if is_public else 'local_only'}/{nid}{ext}",
            "thumb": f"figures/thumbs/{nid}.webp", "w": wx, "h": hx,
            "journal": meta.get("journal"), "year": meta.get("year"),
            "doi": meta.get("doi"), "pmcid": meta.get("pmcid"),
            "title": meta.get("title"),
            "authors": (meta.get("authors") or "")[:150],
            "license": lic or "not-stated", "public": is_public,
            "caption": fig.get("caption") or "", "url": fig.get("url"),
            "cited": meta.get("cited") or 0, "score": 0,
        }

    # 补漏：0 实例的图型从未匹配池里按关键词松匹配补 1-3 张
    have = {r["ft"] for r in records}
    filled = 0
    for t in types:
        if t["id"] in have:
            continue
        kws = t["kw"]
        scored = []
        for c in pool:
            if t["analysis"] not in c["analyses"]:
                continue
            low = c["caption"].lower()
            sc = sum(w.get(kw, 0.2) for kw in kws if kw in low)
            if sc >= 0.5:
                scored.append((sc, c))
        scored.sort(key=lambda x: (-x[0], -x[1]["meta"].get("cited") or 0))
        got = 0
        used_pmc = set()
        for sc, c in scored:
            if c["meta"]["pmcid"] in used_pmc:
                continue
            rec = save_example(c["meta"], c["fig"], c["analyses"], c["lic"],
                               c["is_public"], c["size"], c["ext"], t["id"])
            if rec:
                rec["score"] = round(sc, 2)
                records.append(rec)
                stats["filled"] = stats.get("filled", 0) + 1
                stats["public" if c["is_public"] else "local"] += 1
                used_pmc.add(c["meta"]["pmcid"])
                got += 1
            if got >= 3:
                break
        if got:
            filled += 1
    print(f"补漏：为 {filled} 个空图型补了 {stats.get('filled', 0)} 张")

    # 每个图型内按被引优先；同一篇文献最多贡献 2 张
    by_type = defaultdict(list)
    for r in records:
        by_type[r["ft"]].append(r)
    final = []
    for rows in by_type.values():
        rows.sort(key=lambda x: (-x["cited"], -x["w"] * x["h"]))
        picked, per_paper = [], defaultdict(int)
        for r in rows:
            if per_paper[r["pmcid"]] >= 2:
                continue
            per_paper[r["pmcid"]] += 1
            picked.append(r)
            if len(picked) >= MAX_PER_TYPE:
                break
        final.extend(picked)

    final.sort(key=lambda r: (r["an"], r["ft"], -r["cited"]))
    for i, r in enumerate(final, 1):
        r["n"] = i

    payload = {
        "generated": "2026-11-13",
        "counts": dict(stats),
        "analyses": [{
            "id": a["id"], "zh": a["zh"], "en": a["en"],
            "summary": a["summary"], "inputs": a["inputs"],
            "figures": [{
                "id": t["id"], "zh": t["zh"], "en": t["en"],
                "use": t["use"], "data": t["data"], "layout": t["layout"],
                "examples": sum(1 for r in final if r["ft"] == t["id"]),
            } for t in a["figures"]],
        } for a in all_analyses()],
        "examples": final,
    }

    with open(os.path.join(DATA, "atlas.js"), "w", encoding="utf-8") as f:
        f.write("window.ATLAS = ")
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    with open(os.path.join(DATA, "atlas.json"), "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)

    total_types = sum(len(a["figures"]) for a in payload["analyses"])
    covered = sum(1 for a in payload["analyses"] for t in a["figures"] if t["examples"])
    print("统计：", dict(stats))
    print(f"最终入库：{len(final)} 张（公开 {stats['public']} / "
          f"本地 {stats['local']}）；覆盖图型 {covered}/{total_types}")


if __name__ == "__main__":
    main()
