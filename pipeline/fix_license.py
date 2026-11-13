# -*- coding: utf-8 -*-
"""重新核定已缓存文献的许可证（正文中的 CC 链接不能当成本文许可）。

早期采集只在整个 XML 里搜 creativecommons 链接，会把引用他人材料的说法误判为
本文是 CC BY。这个脚本对每篇重新取 XML，只认 <permissions> 节点，结果写回缓存。
"""

import json
import os
import sys

import collect as C

ART = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "cache", "articles")


def main():
    files = sorted(f for f in os.listdir(ART) if f.endswith(".json"))
    todo = []
    for f in files:
        p = os.path.join(ART, f)
        with open(p, encoding="utf-8") as fh:
            rec = json.load(fh)
        if rec["meta"].get("lic_fixed"):
            continue
        todo.append((p, rec))
    print(f"待核定 {len(todo)} / {len(files)} 篇")
    changed = 0
    for i, (p, rec) in enumerate(todo, 1):
        before = (rec["meta"].get("license") or "").strip().lower()
        pmcid = rec["meta"]["pmcid"]
        C.throttle()
        body = C.get("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"
                     f"?db=pmc&id={pmcid.replace('PMC', '')}&rettype=xml", timeout=60)
        if body is None:
            continue
        lic = C.parse_license(body.decode("utf-8", "ignore"))
        if lic:
            rec["meta"]["license"] = lic
        else:
            rec["meta"]["license"] = rec["meta"].get("license") or ""
        rec["meta"]["lic_fixed"] = True
        if (rec["meta"]["license"] or "").lower() != before:
            changed += 1
            print(f"  {pmcid}: {before or '—'} -> {rec['meta']['license']}")
        with open(p, "w", encoding="utf-8") as fh:
            json.dump(rec, fh, ensure_ascii=False, indent=1)
        if i % 40 == 0:
            print(f"  ... {i}/{len(todo)}", flush=True)
    print(f"完成，许可证变更 {changed} 篇")


if __name__ == "__main__":
    main()
