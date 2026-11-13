# -*- coding: utf-8 -*-
"""从 Europe PMC / PMC 采集开放获取论文的图件与图注。

流程
----
1. Europe PMC search API 按主题检索，只保留 OPEN_ACCESS:y 且带 PMCID 的记录，按被引排序。
2. 取 fullTextXML，解析 <fig> 节点：图号、图注原文、graphic 文件名。
3. 抓 PMC 文章页 HTML，从 cdn.ncbi.nlm.nih.gov/pmc/blobs/ 地址中建立
   "graphic 文件名 -> 真实图片 URL" 的映射（PMC 的图片地址带哈希，无法直接拼）。
4. 下载原图到 cache/img/，元数据写入 cache/articles/<pmcid>.json（可断点续跑）。

用法
----
    python collect.py count          # 只看每类命中数
    python collect.py fetch          # 全量采集
    python collect.py fetch haplotype gwas   # 只采指定类别
"""

import json
import os
import re
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import quote

from targets import PLANT, TARGETS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "cache")
ART_DIR = os.path.join(CACHE, "articles")
IMG_DIR = os.path.join(CACHE, "img")
for d in (CACHE, ART_DIR, IMG_DIR):
    os.makedirs(d, exist_ok=True)

EPMC = "https://www.ebi.ac.uk/europepmc/webservices/rest"
PMCPAGE = "https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")



_rl_lock = threading.Lock()
_rl_last = [0.0]
_rate_sem = threading.Semaphore(1)


def throttle(min_gap=0.36):
    """NCBI 未用 API key 时限 3 req/s，全局串行排队。"""
    with _rate_sem:
        gap = time.time() - _rl_last[0]
        if gap < min_gap:
            time.sleep(min_gap - gap)
        _rl_last[0] = time.time()


def get(url, tries=3, timeout=45, **kw):
    """用系统 curl 取内容。

    注意：PMC 对 requests 的默认请求头会返回一个 ~20 KB 的壳页面（拿不到图片
    地址），而 curl 的默认头能拿到完整 280 KB 页面，所以这里统一走 curl。
    """
    last = None
    for i in range(tries):
        try:
            p = subprocess.run(
                ["curl", "-sL", "--max-time", str(min(timeout, 28)), "-A", UA,
                 "--retry", "2", "--retry-all-errors", "--retry-delay", "1",
                 "--connect-timeout", "8", "--tlsv1.2", url],
                capture_output=True, timeout=min(timeout, 28) + 12)
            if p.returncode == 0 and p.stdout:
                body = p.stdout
                if body[:15] == b"<!DOCTYPE html>" and b"WWW Error" in body[:2000]:
                    last = "NCBI error page"
                else:
                    return body
            else:
                last = f"rc={p.returncode}"
        except Exception as e:  # noqa: BLE001
            last = repr(e)
        time.sleep(0.8 * (i + 1))
    print(f"    ! {last} {url[:100]}", flush=True)
    return None


def build_query(topic):
    return (f"{topic} AND {PLANT} AND OPEN_ACCESS:y AND SRC:MED "
            f"AND HAS_FT:y")


def search(topic, n):
    q = build_query(topic)
    url = (f"{EPMC}/search?query={quote(q)}&format=json&pageSize={n}"
           f"&resultType=core&sort=CITED%20desc")
    body = get(url)
    if body is None:
        return []
    out = []
    for rec in json.loads(body).get("resultList", {}).get("result", []):
        pmcid = rec.get("pmcid")
        if not pmcid:
            continue
        out.append({
            "pmcid": pmcid,
            "doi": rec.get("doi"),
            "title": re.sub(r"<[^>]+>", "", rec.get("title") or "").strip(),
            "journal": (rec.get("journalInfo") or {}).get("journal", {}).get("title"),
            "year": (rec.get("journalInfo") or {}).get("yearOfPublication") or rec.get("pubYear"),
            "authors": rec.get("authorString"),
            "cited": rec.get("citedByCount", 0),
            "license": (rec.get("license") or "").strip().lower(),
            "isOA": rec.get("isOpenAccess"),
        })
    return out


TAG = re.compile(r"<[^>]+>")


def clean(txt):
    txt = TAG.sub(" ", txt or "")
    txt = txt.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
    return re.sub(r"\s+", " ", txt).strip()


FIG_RE = re.compile(r"<fig\b[^>]*>(.*?)</fig>", re.S)


def parse_figs(xml):
    figs = []
    for i, block in enumerate(FIG_RE.findall(xml), 1):
        label = re.search(r"<label>(.*?)</label>", block, re.S)
        cap = re.search(r"<caption>(.*?)</caption>", block, re.S)
        href = re.search(r'xlink:href="([^"]+)"', block)
        if not href:
            continue
        figs.append({
            "order": i,
            "label": clean(label.group(1)) if label else f"Figure {i}",
            "caption": clean(cap.group(1)) if cap else "",
            "graphic": os.path.basename(href.group(1)),
        })
    return figs


BLOB_RE = re.compile(
    r"(https://cdn\.ncbi\.nlm\.nih\.gov/pmc/blobs/[^\"'\s]+?/"
    r"([^/\"'\s]+\.(?:webp|jpg|jpeg|png|gif)))",
    re.I)


LIC_CC = re.compile(
    r"creativecommons\.org/(licenses|publicdomain)/([a-z\-0-9]+)", re.I)


def parse_license(xml):
    """只认 <permissions> 里的许可证声明。

    正文中出现的 creativecommons 链接常常是引用的其他材料，不能当成本文许可，
    否则会把受限图误判成 CC BY，所以这里严格限定在 permissions 节点内。
    """
    block = re.search(r"<permissions>.*?</permissions>", xml, re.S)
    if not block:
        return ""
    seg = block.group(0)
    m = LIC_CC.search(seg)
    if m:
        if m.group(1).lower() == "publicdomain":
            return "cc0"
        return "cc " + m.group(2).split("/")[0].split(".")[0].lower()
    ltype = re.search(r'license-type="([^"]+)"', seg)
    if ltype:
        t = ltype.group(1).lower()
        if "cc" in t:
            return "cc " + t.split("cc")[-1].strip(" -")
        return t
    return ""


def blob_map(pmcid):
    body = get(PMCPAGE.format(pmcid=pmcid), timeout=60)
    if body is None:
        return {}
    m = {}
    for url, fname in BLOB_RE.findall(body.decode("utf-8", "ignore")):
        m.setdefault(fname.lower(), url)
    return m


def collect_article(meta):
    pmcid = meta["pmcid"]
    out_path = os.path.join(ART_DIR, f"{pmcid}.json")
    if os.path.exists(out_path):
        with open(out_path, encoding="utf-8") as f:
            return json.load(f)

    throttle()
    body = get("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"
               f"?db=pmc&id={pmcid.replace('PMC', '')}&rettype=xml", timeout=60)
    if body is None:
        body = get(f"{EPMC}/{pmcid}/fullTextXML", timeout=90)
    if body is None:
        return None
    xml = body.decode("utf-8", "ignore")
    figs = parse_figs(xml)
    if not figs:
        return None
    # license 以正文 XML 声明为准，其次用检索结果
    meta["license"] = parse_license(xml) or meta.get("license") or ""
    m = blob_map(pmcid)
    if not m:
        return None

    saved = []
    for fig in figs[:10]:
        url = m.get(fig["graphic"].lower())
        if not url:
            continue
        ext = os.path.splitext(fig["graphic"])[1].lower()
        fname = f"{pmcid}_{fig['graphic']}"
        dest = os.path.join(IMG_DIR, fname)
        if not os.path.exists(dest) or os.path.getsize(dest) < 20000:
            blob = get(url, timeout=90)
            if blob is None or len(blob) < 8000:
                continue
            with open(dest, "wb") as f:
                f.write(blob)
        saved.append({**fig, "file": fname, "url": url})

    rec = {"meta": meta, "figs": saved}
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(rec, f, ensure_ascii=False, indent=1)
    return rec


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "count"
    only = set(sys.argv[2:])

    if mode == "count":
        for tid, zh, en, topic, n in TARGETS:
            q = build_query(topic)
            url = f"{EPMC}/search?query={quote(q)}&format=json&pageSize=1"
            body = get(url)
            hits = json.loads(body).get("hitCount", 0) if body else 0
            print(f"{tid:14s} {zh:22s} hits={hits}")
        return

    for tid, zh, en, topic, n in TARGETS:
        if only and tid not in only:
            continue
        print(f"\n### {tid} {zh}", flush=True)
        hits = search(topic, n)
        print(f"  检索到 {len(hits)} 篇", flush=True)
        done = 0
        with ThreadPoolExecutor(max_workers=8) as ex:
            futs = {ex.submit(collect_article, h): h for h in hits}
            for fut in as_completed(futs):
                try:
                    rec = fut.result()
                except Exception as e:  # noqa: BLE001
                    print(f"    x {repr(e)[:80]}", flush=True)
                    continue
                if rec:
                    done += 1
                    rec["meta"]["analysis"] = tid
                    rec["meta"]["analyses"] = sorted(
                        set(rec["meta"].get("analyses", [])) | {tid})
                    with open(os.path.join(ART_DIR, f"{rec['meta']['pmcid']}.json"),
                              "w", encoding="utf-8") as f:
                        json.dump(rec, f, ensure_ascii=False, indent=1)
        print(f"  入库 {done} 篇", flush=True)


if __name__ == "__main__":
    main()
