/* 植物科研绘图图鉴 · 前端逻辑（无依赖） */
(function () {
  "use strict";

  var D = window.ATLAS || { analyses: [], examples: [], counts: {} };
  var PAL = window.PALETTES || { sets: [] };
  var AN = {}, FT = {}, BY_FT = {};
  D.analyses.forEach(function (a) { AN[a.id] = a; });
  D.analyses.forEach(function (a) {
    a.figures.forEach(function (t) {
      t.analysis = a.id;
      t.analysisZh = a.zh;
      FT[t.id] = t;
      BY_FT[t.id] = [];
    });
  });
  D.examples.forEach(function (e) { (BY_FT[e.ft] = BY_FT[e.ft] || []).push(e); });

  var S = {
    show: 120, favTab: "fig", flag: "", mode: "home", q: "", an: null, ft: null, lic: "all", sort: "cited", role: "", jg: "", tier: "", ptype: "", nq: "", pq: "" };
  var CUR = [];   // 当前弹层可切换的图集

  /* 收藏清单：只存在本机浏览器里，不上传任何服务器 */
  var FKEY = "plant_atlas_favs";
  var FAV = [];
  try { FAV = JSON.parse(localStorage.getItem(FKEY) || "[]"); } catch (e) { FAV = []; }
  var PKEY = "plant_atlas_fav_pals";
  var FAVP = [];
  try { FAVP = JSON.parse(localStorage.getItem(PKEY) || "[]"); } catch (e) { FAVP = []; }
  function isFavP(k) { return FAVP.indexOf(k) >= 0; }
  function saveFavP() { try { localStorage.setItem(PKEY, JSON.stringify(FAVP)); } catch (e) {} }
  function toggleFavP(k) {
    var i = FAVP.indexOf(k), added = i < 0;
    if (added) FAVP.push(k); else FAVP.splice(i, 1);
    saveFavP();
    if (added) toast('已收藏配色 · <a data-nav="fav">点这里查看</a>');
    var nodes = document.querySelectorAll('[data-favp="' + k + '"]');
    for (var j = 0; j < nodes.length; j++) {
      nodes[j].textContent = added ? "★" : "☆";
      nodes[j].classList.toggle("on", added);
    }
  }
  function isFav(id) { return FAV.indexOf(id) >= 0; }
  function saveFav() { try { localStorage.setItem(FKEY, JSON.stringify(FAV)); } catch (e) {} }
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast"; el.className = "toast";
      document.body.appendChild(el);
    }
    el.innerHTML = msg;
    el.classList.add("on");
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove("on"); }, 2600);
  }

  function toggleFav(id) {
    var i = FAV.indexOf(id);
    var added = i < 0;
    if (added) FAV.push(id); else FAV.splice(i, 1);
    saveFav();
    if (added) toast('已加入我的收藏 · <a data-nav="fav">点这里查看</a>');
    var tabF = document.getElementById("tab-fav");
    if (tabF) tabF.textContent = "我的收藏" + (FAV.length ? "（" + FAV.length + "）" : "");
    var nodes = document.querySelectorAll('[data-fav="' + id + '"]');
    for (var k = 0; k < nodes.length; k++) {
      nodes[k].classList.toggle("on", isFav(id));
      nodes[k].textContent = nodes[k].classList.contains("star")
        ? (isFav(id) ? "★" : "☆")
        : (isFav(id) ? "★ 已收藏" : "☆ 收藏");
    }
    renderNav();
    if (S.mode === "fav") render();
  }

  var $ = function (s) { return document.querySelector(s); };
  var main = $("#main"), nav = $("#nav"), qBox = $("#q");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function uniq(a) { var o = {}, r = []; a.forEach(function (x) { if (!o[x]) { o[x] = 1; r.push(x); } }); return r; }

  /* ---------------- 检索 ---------------- */
  function scoreAnalysis(a, q) {
    var s = 0;
    if (a.zh.indexOf(q) >= 0) s += 120;
    if (a.en.toLowerCase().indexOf(q) >= 0) s += 110;
    if ((a.summary || "").toLowerCase().indexOf(q) >= 0) s += 24;
    a.figures.forEach(function (t) {
      if (t.zh.indexOf(q) >= 0 || t.en.toLowerCase().indexOf(q) >= 0) s += 40;
      else if ((t.use || "").toLowerCase().indexOf(q) >= 0) s += 10;
    });
    return s;
  }
  function scoreType(t, q) {
    var s = 0;
    if (t.zh.indexOf(q) >= 0) s += 90;
    if (t.en.toLowerCase().indexOf(q) >= 0) s += 80;
    if ((t.use || "").toLowerCase().indexOf(q) >= 0) s += 26;
    if ((t.layout || "").toLowerCase().indexOf(q) >= 0) s += 14;
    if ((t.data || "").toLowerCase().indexOf(q) >= 0) s += 10;
    if (t.analysisZh.indexOf(q) >= 0) s += 18;
    return s;
  }
  function scoreExample(e, q) {
    var s = 0;
    if ((e.caption || "").toLowerCase().indexOf(q) >= 0) s += 30;
    if ((e.title || "").toLowerCase().indexOf(q) >= 0) s += 12;
    var t = FT[e.ft];
    if (t) {
      if (t.zh.indexOf(q) >= 0) s += 16;
      if ((t.use || "").toLowerCase().indexOf(q) >= 0) s += 6;
    }
    return s;
  }

  /* ---------------- 通用渲染块 ---------------- */
  function thumbHTML(e) {
    return '<div class="thumb" data-ex="' + esc(e.id) + '" title="' + esc((e.journal || "") + " " + (e.year || "")) + '">' +
      '<img loading="lazy" src="' + esc(e.thumb) + '" alt="">' +
      (e.public ? "" : '<span class="lock">本地</span>') +
      '<div class="cap">' + esc((e.journal || "—").slice(0, 22)) + " " + esc(e.year || "") + "</div></div>";
  }

  function tierDotClass(t) {
    if (t === "1区") return "t1";
    if (t === "2区") return "t2";
    if (t === "3区") return "t3";
    return "tx";
  }

  function cardHTML(e) {
    var t = FT[e.ft] || { zh: "未分类" };
    return '<div class="card" data-ex="' + esc(e.id) + '" title="' + esc((e.title || "") + (e.doi ? " · DOI " + e.doi : "")) + '">' +
      '<button class="star' + (isFav(e.id) ? " on" : "") + '" data-fav="' + esc(e.id) +
      '" title="加入我的收藏">' + (isFav(e.id) ? "★" : "☆") + "</button>" +
      '<img class="im" loading="lazy" src="' + esc(e.thumb) + '" alt="">' +
      (function () {
        var b = "";
        if (e.supp) b += '<span class="supp">补充 · ' + esc(e.tier || "非1区") + "</span>";
        if (!e.public) b += '<span class="lock">本地</span>';
        return b ? '<div class="badges">' + b + "</div>" : "";
      })() +
      '<div class="body"><div class="t">' + esc(t.zh) + "</div>" +
      '<div class="s">' + esc(t.analysisZh || "") + "</div>" +
      '<div class="src">' + '<span class="tier-dot ' + tierDotClass(e.tier) + '" title="中科院 ' +
      esc(e.tier || "未标注") + '"></span>' + esc((e.journal || "—") + " · " + (e.year || "")) + "</div></div></div>";
  }

  function ftBlockHTML(t) {
    var ex = BY_FT[t.id] || [];
    var h = '<section class="ft-block" id="ft-' + esc(t.id) + '">' +
      '<div class="ft-top"><h4>' + esc(t.zh) + '</h4><span class="en">' + esc(t.en) + "</span>" +
      '<span class="badge">' + ex.length + " 个实例</span></div>" +
      '<p class="ft-use">' + esc(t.use) + "</p>" +
      '<div class="ft-meta"><div><b>需要什么数据</b>' + esc(t.data) + "</div>" +
      "<div><b>版式要点</b>" + esc(t.layout) + "</div></div>";
    if (ex.length) {
      h += '<div class="thumbs">' + ex.slice(0, 8).map(thumbHTML).join("") + "</div>";
      if (ex.length > 8) h += '<div class="hint" style="margin-top:6px">还有 ' + (ex.length - 8) + " 个实例，点任一图可翻页浏览</div>";
    } else {
      h += '<div class="hint" style="margin-top:10px">该图型暂未采集到开放获取实例图，可先用下面的版式要点自己搭。</div>';
    }
    return h + "</section>";
  }

  /* ---------------- 视图 ---------------- */
  function renderNav() {
    var h = '<div class="side-t">分析类型（' + D.analyses.length + "）</div>" +
      '<input id="nq" class="nav-q" type="search" placeholder="筛分析名，如 GWAS" value="' + esc(S.nq || "") + '">';
    h += '<div class="nav-item' + (S.mode === "home" ? " on" : "") + '" data-nav="home"><span class="dot"></span>全部类型概览</div>';
    h += '<div class="nav-item' + (S.mode === "all" ? " on" : "") + '" data-nav="all"><span class="dot"></span>实例图库<span class="n">' + D.examples.length + "</span></div>";
    h += '<div class="nav-item' + (S.mode === "fav" ? " on" : "") + '" data-nav="fav"><span class="dot"></span>我的收藏<span class="n">' + FAV.length + "</span></div>";
    var nq = (S.nq || "").trim().toLowerCase();
    D.analyses.filter(function (a) {
      if (!nq) return true;
      return (a.zh + " " + (a.en || "")).toLowerCase().indexOf(nq) >= 0;
    }).forEach(function (a) {
      var n = 0;
      a.figures.forEach(function (t) { n += (BY_FT[t.id] || []).length; });
      h += '<div class="nav-item' + (S.mode === "an" && S.an === a.id ? " on" : "") +
        '" data-nav="an" data-id="' + esc(a.id) + '"><span class="dot"></span>' + esc(a.zh) +
        '<span class="n">' + n + "</span></div>";
    });
    nav.innerHTML = h;
  }

  function renderHome() {
    var h = '<div class="hero"><h2>不知道某个分析该画什么图？先来这里看别人怎么画。</h2>' +
      "<p>按<strong>分析方法</strong>组织，不按图型组织：每一类分析先列清楚「通常要画哪几张图、每张图回答什么问题、需要什么数据」，" +
      "再给出同一图型下多篇开放获取论文的实例图，可以直接照着搭版式。</p>" +
      '<div class="meta"><div><b>' + D.analyses.length + "</b>类分析</div>" +
      "<div><b>" + Object.keys(FT).length + "</b>种图型</div>" +
      "<div><b>" + D.examples.length + "</b>张实例图</div></div></div>";
    h += '<div class="grid-an">';
    D.analyses.forEach(function (a) {
      var n = 0;
      a.figures.forEach(function (t) { n += (BY_FT[t.id] || []).length; });
      h += '<div class="an-card" data-nav="an" data-id="' + esc(a.id) + '">' +
        "<h3>" + esc(a.zh) + '</h3><div class="en">' + esc(a.en) + "</div>" +
        "<p>" + esc(a.summary) + "</p>" +
        '<div class="foot"><span>' + a.figures.length + " 种图型</span><span>" + n + " 张实例</span></div></div>";
    });
    return h + "</div>";
  }

  function renderAnalysis(id) {
    var a = AN[id];
    if (!a) return renderHome();
    var h = '<div class="crumb">' + backBtn() + '<span data-nav="home">全部类型</span> / ' + esc(a.zh) + "</div>" +
      '<div class="an-head"><h2>' + esc(a.zh) + '</h2><div class="en">' + esc(a.en) + "</div>" +
      '<p class="sum">' + esc(a.summary) + "</p>" +
      '<div class="req"><b>开工前需要准备：</b>' + esc(a.inputs) + "</div></div>";
    h += a.figures.map(ftBlockHTML).join("");
    CUR = [];
    a.figures.forEach(function (t) { CUR = CUR.concat(BY_FT[t.id] || []); });
    return h;
  }

  function renderType(id) {
    var t = FT[id];
    if (!t) return renderHome();
    var ex = BY_FT[id] || [];
    CUR = ex;
    var h = '<div class="crumb">' + backBtn() + '<span data-nav="home">全部类型</span> / <span data-nav="an" data-id="' +
      esc(t.analysis) + '">' + esc(t.analysisZh) + "</span> / " + esc(t.zh) + "</div>" +
      '<div class="an-head"><h2>' + esc(t.zh) + '</h2><div class="en">' + esc(t.en) + "</div>" +
      '<p class="sum">' + esc(t.use) + "</p>" +
      '<div class="ft-meta"><div><b>需要什么数据</b>' + esc(t.data) + "</div>" +
      "<div><b>版式要点</b>" + esc(t.layout) + "</div></div></div>";
    h += '<div class="count" style="margin-bottom:10px">同一图型的 ' + ex.length + " 个实例（点图看大图与原文出处）</div>";
    h += '<div class="wall">' + (ex.length ? ex.map(cardHTML).join("") : '<div class="empty">暂无实例</div>') + "</div>";
    return h;
  }

  function journalGroup(j) {
    j = (j || "").toLowerCase();
    // 只按「刊物类型」分组，不对分区/影响力下判断
    if (j === "nature" || j === "science" || j === "cell") return "cns";
    if (j.indexOf("nature genetics") >= 0 || j.indexOf("nature plants") >= 0 ||
        j.indexOf("nature communications") >= 0 || j.indexOf("nature food") >= 0 ||
        j.indexOf("science advances") >= 0 || j.indexOf("national academy") >= 0) return "sub";
    if (j.indexOf("molecular plant") >= 0 || j.indexOf("plant cell") >= 0 ||
        j.indexOf("plant physiology") >= 0 || j.indexOf("plant journal") >= 0 ||
        j.indexOf("plant biotechnology") >= 0 || j.indexOf("integrative plant biology") >= 0 ||
        j.indexOf("new phytologist") >= 0 || j.indexOf("plant communications") >= 0 ||
        j.indexOf("crop journal") >= 0) return "plant";
    return "other";
  }

  function filtered() {
    var list = D.examples.slice();
    if (S.an) list = list.filter(function (e) { return e.an === S.an; });
    if (S.lic === "public") list = list.filter(function (e) { return e.public; });
    if (S.role) list = list.filter(function (e) { var t = FT[e.ft]; return t && t.role === S.role; });
    if (S.jg) list = list.filter(function (e) { return journalGroup(e.journal) === S.jg; });
    if (S.tier === "1") list = list.filter(function (e) { return e.tier === "1区"; });
    else if (S.tier === "supp") list = list.filter(function (e) { return e.supp; });
    if (S.flag === "single") list = list.filter(function (e) { return (e.pn || 0) <= 1; });
    else if (S.flag === "multi") list = list.filter(function (e) { return (e.pn || 0) >= 2; });
    else if (S.flag === "stat") list = list.filter(function (e) { return e.st; });
    else if (S.flag === "eb") list = list.filter(function (e) { return e.eb; });
    var tr = function (e) { return e.tier === "1区" ? 0 : (e.tier === "2区" ? 1 : 2); };
    list.sort(function (a, b) {
      if (tr(a) !== tr(b)) return tr(a) - tr(b);        // 1 区永远排在补充前面
      if (S.sort === "year") return (b.year || 0) - (a.year || 0);
      return (b.cited || 0) - (a.cited || 0);
    });
    return list;
  }

  function renderAll() {
    var list = filtered();
    CUR = list;
    var jgOpts = [["", "全部期刊来源"], ["cns", "CNS 正刊"], ["sub", "CNS 子刊与综合刊"],
                  ["plant", "植物学专业刊"], ["other", "其他期刊"]];
    var tierOpts = [["", "全部分区（1 区在前）"], ["1", "仅中科院 1 区"],
                    ["supp", "仅补充（2 区及以下）"]];
    var h = '<div class="crumb">' + backBtn() + '<span data-nav="home">全部类型</span> / 实例图库</div>';
    h += '<div class="filters">' +
      '<select id="f-an"><option value="">全部分析类型</option>' +
      D.analyses.map(function (a) {
        return '<option value="' + esc(a.id) + '"' + (S.an === a.id ? " selected" : "") + ">" + esc(a.zh) + "</option>";
      }).join("") + "</select>" +
      '<select id="f-jg">' + jgOpts.map(function (g) {
        return '<option value="' + g[0] + '"' + (S.jg === g[0] ? " selected" : "") + ">" + g[1] + "</option>";
      }).join("") + "</select>" +
      '<select id="f-tier">' + tierOpts.map(function (g) {
        return '<option value="' + g[0] + '"' + (S.tier === g[0] ? " selected" : "") + ">" + g[1] + "</option>";
      }).join("") + "</select>" +
      '<select id="f-sort"><option value="cited"' + (S.sort === "cited" ? " selected" : "") + ">按被引排序</option>" +
      '<option value="year"' + (S.sort === "year" ? " selected" : "") + ">按年份</option></select>" +
      '<span class="chip' + (S.lic === "public" ? " on" : "") + '" data-lic="' + (S.lic === "public" ? "all" : "public") +
      '">仅 CC BY</span></div>' +
      '<div class="flag-row">' +
      '<span class="chip' + (S.flag === "" ? " on" : "") + '" data-flag="">全部</span>' +
      '<span class="chip' + (S.flag === "single" ? " on" : "") + '" data-flag="single">单图</span>' +
      '<span class="chip' + (S.flag === "multi" ? " on" : "") + '" data-flag="multi">多面板</span>' +
      '<span class="chip' + (S.flag === "stat" ? " on" : "") + '" data-flag="stat">含统计检验</span>' +
      '<span class="chip' + (S.flag === "eb" ? " on" : "") + '" data-flag="eb">含误差棒</span>' +
      '<span class="count">' + list.length + " 张</span></div>";
    if (D.roles && D.roles.length) {
      h += '<div class="role-row"><span class="role-t">想展示什么：</span>' +
        '<span class="chip' + (S.role === "" ? " on" : "") + '" data-role="">全部</span>' +
        D.roles.map(function (r) {
          return '<span class="chip' + (S.role === r.id ? " on" : "") + '" data-role="' +
            esc(r.id) + '">' + esc(r.zh) + "</span>";
        }).join("") + "</div>";
    }
    var shown = list.slice(0, S.show);
    h += '<div class="wall">' + (shown.length ? shown.map(cardHTML).join("") : '<div class="empty">没有符合条件的图</div>') + "</div>";
    if (list.length > shown.length) {
      h += '<div class="more"><button class="btn" data-more>显示更多（还剩 ' +
        (list.length - shown.length) + " 张）</button></div>";
    }
    return h;
  }

  /* ---------------- 期刊配色 ---------------- */
  function palText(p, fmt) {
    var hex = p.colors.map(function (c) { return '"' + c + '"'; });
    if (fmt === "r") return "c(" + hex.join(", ") + ")";
    if (fmt === "py") return "[" + hex.join(", ") + "]";
    return p.colors.join(", ");
  }

  function cmapText(c, fmt) {
    var hex = c.stops.map(function (x) { return '"' + x + '"'; });
    if (fmt === "css") return "linear-gradient(90deg, " + c.stops.join(", ") + ")";
    if (fmt === "r") return "colorRampPalette(c(" + hex.join(", ") + "))(100)";
    return c.stops.join(", ");
  }

  function starP(k) {
    var on = isFavP(k);
    return '<button class="pal-star' + (on ? " on" : "") + '" data-favp="' + esc(k) +
      '" title="收藏这套配色">' + (on ? "★" : "☆") + "</button>";
  }

  function palCard(p) {
    var sw = p.colors.map(function (c, i) {
      var lb = (p.labels && p.labels[i]) ? p.labels[i] : "";
      return '<div class="sw" style="background:' + esc(c) + '" title="' + esc(c) + (lb ? " · " + esc(lb) : "") + '">' +
        (lb ? "<span>" + esc(lb) + "</span>" : "") + "</div>";
    }).join("");
    var hexes = p.colors.map(function (c) { return "<code>" + esc(c) + "</code>"; }).join(" ");
    return '<div class="pal-card">' +
      '<div class="pal-head"><b>' + esc(p.zh) + "</b>" +
      '<span class="pal-meta">' + p.n + " 色</span>" + starP("s:" + p.id) + "</div>" +
      '<div class="pal-swatches" style="grid-template-columns:repeat(' + Math.min(p.n, 12) + ',1fr)">' + sw + "</div>" +
      '<div class="pal-hex">' + hexes + "</div>" +
      (p.note ? '<div class="pal-note">' + esc(p.note) + "</div>" : "") +
      '<div class="pal-src">来源：' + esc(p.src || "") + "</div>" +
      '<div class="pal-actions">' +
      '<button class="btn" data-pal="' + esc(p.id) + '" data-fmt="hex">复制 Hex</button>' +
      '<button class="btn" data-pal="' + esc(p.id) + '" data-fmt="r">复制 R 向量</button>' +
      '<button class="btn" data-pal="' + esc(p.id) + '" data-fmt="py">复制 Python</button>' +
      "</div></div>";
  }

  function cmapCard(c) {
    var grad = "linear-gradient(90deg," + c.stops.join(",") + ")";
    var hexes = c.stops.map(function (x) { return "<code>" + esc(x) + "</code>"; }).join(" ");
    return '<div class="pal-card">' +
      '<div class="pal-head"><b>' + esc(c.zh) + "</b>" +
      '<span class="pal-meta">' + esc(c.type) + "</span>" + starP("c:" + c.id) + "</div>" +
      '<div class="pal-ramp" style="background:' + grad + '"></div>' +
      '<div class="pal-hex">' + hexes + "</div>" +
      '<div class="pal-src">来源：' + esc(c.src || "") + "</div>" +
      '<div class="pal-actions">' +
      '<button class="btn" data-cmap="' + esc(c.id) + '" data-fmt="css">复制 CSS 渐变</button>' +
      '<button class="btn" data-cmap="' + esc(c.id) + '" data-fmt="r">复制 R 插值</button>' +
      '<button class="btn" data-cmap="' + esc(c.id) + '" data-fmt="hex">复制色标</button>' +
      "</div></div>";
  }

  function renderPalettes() {
    var q = (S.pq || "").trim().toLowerCase();
    var sets = (PAL.sets || []).filter(function (p) {
      if (S.ptype && S.ptype !== "cmap" && p.type !== S.ptype) return false;
      if (S.ptype === "cmap") return false;
      if (!q) return true;
      return (p.zh + " " + (p.en || "") + " " + (p.src || "")).toLowerCase().indexOf(q) >= 0;
    });
    var cmaps = (PAL.cmaps || []).filter(function (c) {
      if (S.ptype && S.ptype !== "cmap") return false;
      if (!q) return true;
      return (c.zh + " " + (c.src || "") + " " + c.type).toLowerCase().indexOf(q) >= 0;
    });
    var types = [["", "全部"], ["qualitative", "分类色"], ["sequential", "连续色"],
                 ["diverging", "发散色"], ["semantic", "语义色"], ["cmap", "连续色图"]];
    var h = '<div class="crumb">' + backBtn() + '<span data-nav="home">全部类型</span> / 期刊配色</div>' +
      '<div class="an-head"><h2>顶刊科研配色</h2><div class="en">Journal colour palettes</div>' +
      '<p class="sum">' + (PAL.sets || []).length + " 套离散配色 + " + (PAL.cmaps || []).length +
      ' 张连续色图。每套给出色值与编号，可一键复制成 Hex、R 向量、Python 列表或 CSS 渐变。正文全篇固定 1–2 套，比每张图换色更专业。</p></div>' +
      '<div id="pick-wrap">' + (window.Picker ? Picker.html() : "") + '</div>' +
      '<div id="my-pals"></div>' +
      '<div class="pal-bar"><input id="pq" type="search" placeholder="搜配色名或来源，例如 NPG、Lancet、色盲" value="' +
      esc(S.pq || "") + '"><span class="count">' + sets.length + " 套 / " + cmaps.length + " 张</span></div>" +
      '<div class="role-row"><span class="role-t">类型：</span>' +
      types.map(function (t) {
        return '<span class="chip' + (S.ptype === t[0] ? " on" : "") + '" data-ptype="' + t[0] + '">' + t[1] + "</span>";
      }).join("") + "</div>";
    if (sets.length) {
      h += '<div class="side-t" style="margin:14px 0 8px">离散配色 ' + sets.length + " 套</div>" +
        '<div class="pal-grid">' + sets.map(palCard).join("") + "</div>";
    }
    if (cmaps.length) {
      h += '<div class="side-t" style="margin:22px 0 8px">连续色图 ' + cmaps.length + " 张</div>" +
        '<div class="pal-grid">' + cmaps.map(cmapCard).join("") + "</div>";
    }
    if (!sets.length && !cmaps.length) h += '<div class="empty">没有匹配的配色，换个关键词试试。</div>';
    h += '<div class="tier-note">' + esc(PAL.note || "") + "</div>";
    return h;
  }

  /* ---------------- 我的收藏 ---------------- */
  function palExportText(fmt) {
    var items = favPalettes();
    if (fmt === "r") {
      return items.map(function (it) {
        var o = it.obj, cols = o.colors || o.stops || [];
        return o.zh + " <- c(" + cols.map(function (c) { return '"' + c + '"'; }).join(", ") + ")";
      }).join("\n");
    }
    if (fmt === "py") {
      return "PALETTES = {\n" + items.map(function (it) {
        var o = it.obj, cols = o.colors || o.stops || [];
        return '    "' + o.zh + '": [' + cols.map(function (c) { return '"' + c + '"'; }).join(", ") + "]";
      }).join(",\n") + "\n}";
    }
    return items.map(function (it) {
      var o = it.obj, cols = o.colors || o.stops || [];
      return o.zh + ": " + cols.join(" ");
    }).join("\n");
  }

  function favPalettes() {
    var out = [];
    FAVP.forEach(function (k) {
      var kind = k.slice(0, 2), id = k.slice(2);
      if (kind === "s:") {
        var p = (PAL.sets || []).filter(function (x) { return x.id === id; })[0];
        if (p) out.push({ kind: "set", obj: p });
      } else if (kind === "c:") {
        var c = (PAL.cmaps || []).filter(function (x) { return x.id === id; })[0];
        if (c) out.push({ kind: "cmap", obj: c });
      }
    });
    return out;
  }

  function favExamples() {
    var out = [];
    FAV.forEach(function (id) {
      for (var i = 0; i < D.examples.length; i++) {
        if (D.examples[i].id === id) { out.push(D.examples[i]); break; }
      }
    });
    return out;
  }

  function favMarkdown() {
    var ex = favExamples();
    var groups = {};
    ex.forEach(function (e) { (groups[e.ft] = groups[e.ft] || []).push(e); });
    var lines = ["# 我的配图收藏", "", "共 " + ex.length + " 张参考图，涉及 " +
      Object.keys(groups).length + " 种图型。导出自「植物科研绘图图鉴」。", ""];
    Object.keys(groups).forEach(function (ft) {
      var t = FT[ft] || {};
      lines.push("## " + (t.analysisZh || "") + " · " + (t.zh || ft));
      lines.push("");
      lines.push("- 英文名：" + (t.en || ""));
      lines.push("- 用途：" + (t.use || ""));
      lines.push("- 需要的数据：" + (t.data || ""));
      lines.push("- 版式要点：" + (t.layout || ""));
      lines.push("- 参考实例（" + groups[ft].length + " 张）：");
      groups[ft].forEach(function (e) {
        lines.push("  - " + (e.journal || "") + " " + (e.year || "") +
          " · DOI " + (e.doi || "—") + " · " + (e.license || "") +
          (e.public ? "" : "（仅本地）"));
      });
      lines.push("");
    });
    return lines.join("\n");
  }

  function downloadText(name, text) {
    var blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 600);
  }

  function favThumbHTML(e) {
    return '<div class="thumb fav-thumb" data-ex="' + esc(e.id) + '" title="' +
      esc((e.journal || "") + " " + (e.year || "")) + '">' +
      '<img loading="lazy" src="' + esc(e.thumb) + '" alt="">' +
      (e.public ? "" : '<span class="lock">本地</span>') +
      '<button class="unfav" data-fav="' + esc(e.id) + '" title="取消收藏">×</button>' +
      '<div class="cap">' + esc((e.journal || "—").slice(0, 22)) + " " + esc(e.year || "") + "</div></div>";
  }

  function printHTML(ex) {
    var groups = {};
    ex.forEach(function (e) { (groups[e.ft] = groups[e.ft] || []).push(e); });
    var h = '<h1>我的配图收藏</h1>' +
      '<div class="pa-meta">共 ' + ex.length + ' 张参考图 · ' + Object.keys(groups).length +
      ' 种图型 · 导出于 ' + new Date().toISOString().slice(0, 10) + '</div>';
    Object.keys(groups).forEach(function (ft) {
      var t = FT[ft] || {};
      h += '<section class="pa-group">' +
        '<h2>' + esc(t.analysisZh || "") + " · " + esc(t.zh || ft) + "</h2>" +
        '<div class="pa-en">' + esc(t.en || "") + "</div>" +
        '<table class="pa-info">' +
        "<tr><th>用途</th><td>" + esc(t.use || "") + "</td></tr>" +
        "<tr><th>需要的数据</th><td>" + esc(t.data || "") + "</td></tr>" +
        "<tr><th>版式要点</th><td>" + esc(t.layout || "") + "</td></tr>" +
        "</table><div class=\"pa-figs\">";
      groups[ft].forEach(function (e) {
        h += '<figure><img src="' + esc(e.img) + '" alt="">' +
          "<figcaption><b>" + esc((e.journal || "") + " " + (e.year || "")) + "</b>" +
          "<br>DOI " + esc(e.doi || "—") +
          (e.supp ? " · " + esc(e.tier || "") + "（补充）" : "") +
          "<br><span>" + esc((e.caption || "").slice(0, 180)) + "</span></figcaption></figure>";
      });
      h += "</div></section>";
    });
    h += '<div class="pa-foot">图片版权归原作者与期刊所有，本清单仅供个人学习与版式参考；' +
      "正式引用或复用请按原文许可署名，必要时联系版权方获取授权。</div>";
    return h;
  }

  function exportFavPDF() {
    var ex = favExamples();
    if (!ex.length) { toast("收藏是空的，先加几张再看"); return; }
    var area = document.getElementById("print-area");
    if (!area) {
      area = document.createElement("div");
      area.id = "print-area";
      document.body.appendChild(area);
    }
    area.innerHTML = printHTML(ex);
    document.documentElement.classList.add("print-mode");
    toast("在打印窗口里把目标选成「另存为 PDF」");
    setTimeout(function () {
      try { window.print(); } catch (e) {}
      // 兜底：打印对话框若被取消，afterprint 在个别环境不触发，避免页面停留在空白态
      setTimeout(function () {
        document.documentElement.classList.remove("print-mode");
      }, 900);
    }, 150);
  }

  window.addEventListener("afterprint", function () {
    document.documentElement.classList.remove("print-mode");
  });

  function renderFav() {
    var ex = favExamples();
    ex.sort(function (a, b) {
      var ta = FT[a.ft] || {}, tb = FT[b.ft] || {};
      return (ta.analysisZh || "").localeCompare(tb.analysisZh || "") ||
        (ta.zh || "").localeCompare(tb.zh || "");
    });
    CUR = ex;
    var h = '<div class="crumb">' + backBtn() + '<span data-nav="home">全部类型</span> / 我的收藏</div>' +
      '<div class="an-head"><h2>我的收藏</h2><div class="en">My list</div>' +
      '<p class="sum">图例与配色分两类收藏：图例用于照着画版式，配色用于直接取色。收藏只存在本机，不上传。</p></div>';
    var pals = favPalettes();
    var tab = S.favTab || "fig";
    h += '<div class="fav-tabs">' +
      '<span class="fav-tab' + (tab === "fig" ? " on" : "") + '" data-favtab="fig">图例收藏（' + ex.length + '）</span>' +
      '<span class="fav-tab' + (tab === "pal" ? " on" : "") + '" data-favtab="pal">配色收藏（' + pals.length + '）</span></div>';

    if (tab === "pal") {
      if (!pals.length) {
        return h + '<div class="empty">还没有收藏配色。<br>去「期刊配色」页，点卡片右上角的 ☆ 就能收进来。</div>';
      }
      h += '<div class="fav-bar"><span class="count">共 ' + pals.length + ' 套配色</span>' +
        '<button class="btn" data-palexport="r">导出 R 脚本</button>' +
        '<button class="btn" data-palexport="py">导出 Python 字典</button>' +
        '<button class="btn" data-palexport="hex">复制全部 Hex</button>' +
        '<button class="btn ghost" data-palclear="1">清空配色收藏</button></div>' +
        '<div class="pal-grid">' + pals.map(function (it) {
          return it.kind === "cmap" ? cmapCard(it.obj) : palCard(it.obj);
        }).join("") + '</div>';
      return h;
    }

    if (!ex.length) {
      return h + '<div class="empty">还没有收藏图例。<br>在实例图库或详情页点 ☆ 就能加进来。</div>';
    }
    var groups = {};
    ex.forEach(function (e) { (groups[e.ft] = groups[e.ft] || []).push(e); });
    h += '<div class="fav-bar"><span class="count">共 ' + ex.length + ' 张，' +
      Object.keys(groups).length + ' 种图型</span>' +
      '<button class="btn" data-export="pdf">导出 PDF（打印）</button>' +
      '<button class="btn" data-export="md">导出 Markdown 收藏夹</button>' +
      '<button class="btn" data-export="copy">复制收藏文本</button>' +
      '<button class="btn ghost" data-clear="1">清空全部收藏</button></div>';
    Object.keys(groups).forEach(function (ft) {
      var t = FT[ft] || {};
      h += '<section class="ft-block"><div class="ft-top"><h4>' + esc(t.zh || ft) +
        '</h4><span class="en">' + esc(t.en || "") + '</span>' +
        '<span class="badge">' + groups[ft].length + ' 张</span></div>' +
        '<p class="ft-use">' + esc(t.use || "") + '</p>' +
        '<div class="ft-meta"><div><b>需要什么数据</b>' + esc(t.data || "") + '</div>' +
        '<div><b>版式要点</b>' + esc(t.layout || "") + '</div></div>' +
        '<div class="thumbs">' + groups[ft].map(favThumbHTML).join("") + '</div>' +
        '<div class="fav-hint">点缩略图左上角 × 可单独取消这一张；整组不要了可以逐个取消。</div></section>';
    });
    return h;
  }

  function renderSearch(q) {
    var an = [], tp = [], ex = [];
    D.analyses.forEach(function (a) { var s = scoreAnalysis(a, q); if (s > 0) an.push([s, a]); });
    Object.keys(FT).forEach(function (k) { var s = scoreType(FT[k], q); if (s > 0) tp.push([s, FT[k]]); });
    D.examples.forEach(function (e) { var s = scoreExample(e, q); if (s > 0) ex.push([s, e]); });
    an.sort(function (a, b) { return b[0] - a[0]; });
    tp.sort(function (a, b) { return b[0] - a[0]; });
    ex.sort(function (a, b) { return b[0] - a[0]; });

    if (!an.length && !tp.length && !ex.length) {
      return '<div class="empty">没有找到「<b>' + esc(q) + '</b>」。<br>试试更短的关键词，例如「单倍型」「热图」「QTL」「富集」。</div>';
    }
    var h = "";
    if (an.length) {
      h += '<div class="side-t" style="margin:6px 0 10px">分析类型 ' + an.length + "</div><div class=\"grid-an\">";
      an.slice(0, 8).forEach(function (p) {
        var a = p[1], n = 0;
        a.figures.forEach(function (t) { n += (BY_FT[t.id] || []).length; });
        h += '<div class="an-card" data-nav="an" data-id="' + esc(a.id) + '"><h3>' + esc(a.zh) +
          '</h3><div class="en">' + esc(a.en) + "</div><p>" + esc(a.summary) + "</p>" +
          '<div class="foot"><span>' + a.figures.length + " 种图型</span><span>" + n + " 张实例</span></div></div>";
      });
      h += "</div>";
    }
    if (tp.length) {
      h += '<div class="side-t" style="margin:22px 0 10px">图型 ' + tp.length + "</div>";
      h += '<div class="wall" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">';
      tp.slice(0, 12).forEach(function (p) {
        var t = p[1], n = (BY_FT[t.id] || []).length;
        h += '<div class="card" data-nav="ft" data-id="' + esc(t.id) + '" style="cursor:pointer">' +
          '<div class="body"><div class="t">' + esc(t.zh) + '</div><div class="s">' + esc(t.analysisZh) +
          ' · <span class="pub">' + n + '</span> 个实例</div><div class="src">' + esc(t.en) + "</div></div></div>";
      });
      h += "</div>";
    }
    if (ex.length) {
      h += '<div class="side-t" style="margin:22px 0 10px">相关实例图 ' + ex.length + "</div>";
      h += '<div class="wall">' + ex.slice(0, 24).map(function (p) { return cardHTML(p[1]); }).join("") + "</div>";
      CUR = ex.slice(0, 24).map(function (p) { return p[1]; });
    }
    return h;
  }

  function render() {
    renderNav();
    var tf = document.getElementById("tab-fav");
    if (tf) tf.textContent = "我的收藏" + (FAV.length ? "（" + FAV.length + "）" : "");
    var tabs = document.querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) {
      var k = tabs[i].getAttribute("data-nav");
      tabs[i].classList.toggle("on", (k === "home" && (S.mode === "home" || S.mode === "an" || S.mode === "ft")) ||
        (k === "all" && S.mode === "all") ||
        (k === "palette" && S.mode === "palette") ||
        (k === "fav" && S.mode === "fav"));
    }
    var q = S.q.trim();
    if (q) { main.innerHTML = renderSearch(q); return; }
    if (S.mode === "an") main.innerHTML = renderAnalysis(S.an);
    else if (S.mode === "ft") main.innerHTML = renderType(S.ft);
    else if (S.mode === "all") main.innerHTML = renderAll();
    else if (S.mode === "fav") main.innerHTML = renderFav();
    else if (S.mode === "palette") main.innerHTML = renderPalettes();
    else main.innerHTML = renderHome();
    if (S.mode === "palette" && window.Picker && !S.q.trim()) { try { Picker.init(); } catch (e) {} }
    var on = document.querySelector("#nav .nav-item.on");
    if (on && on.scrollIntoView) {
      try { on.scrollIntoView({ block: "nearest" }); } catch (e) {}
    }
  }

  /* ---------------- 弹层 ---------------- */
  var mask = $("#mask"), modal = $("#modal"), mImg = $("#m-img"), mSide = $("#m-side");

  /* ---------------- 示例图缩放 / 平移 ---------------- */
  var Z = { s: 1, x: 0, y: 0, min: 1, max: 8 };
  var zBox = document.getElementById("zoom-box");
  var zVal = document.getElementById("zoom-val");

  function applyZoom() {
    if (!zBox) return;
    zBox.style.transform = "translate(" + Z.x + "px," + Z.y + "px) scale(" + Z.s + ")";
    if (zVal) zVal.textContent = Math.round(Z.s * 100) + "%";
    mImg.classList.toggle("zoomed", Z.s > 1.01);
  }

  function resetZoom() {
    Z.s = 1; Z.x = 0; Z.y = 0;
    applyZoom();
  }

  function zoomAt(cx, cy, factor) {
    var ns = Math.min(Z.max, Math.max(Z.min, Z.s * factor));
    if (Math.abs(ns - Z.s) < 1e-4) return;
    if (ns === Z.min) { Z.x = 0; Z.y = 0; }
    else {
      Z.x = cx - (cx - Z.x) * ns / Z.s;
      Z.y = cy - (cy - Z.y) * ns / Z.s;
    }
    Z.s = ns;
    applyZoom();
  }

  function zoomCenter(factor) {
    var r = mImg.getBoundingClientRect();
    zoomAt(r.width / 2, r.height / 2, factor);
  }

  if (mImg && zBox) {
    mImg.addEventListener("wheel", function (ev) {
      if (!modal.classList.contains("on")) return;
      ev.preventDefault();
      var r = mImg.getBoundingClientRect();
      var f = ev.deltaY < 0 ? 1.16 : 1 / 1.16;
      zoomAt(ev.clientX - r.left, ev.clientY - r.top, f);
    }, { passive: false });

    var drag = null;
    mImg.addEventListener("mousedown", function (ev) {
      if (Z.s <= 1.01) return;
      drag = { x: ev.clientX - Z.x, y: ev.clientY - Z.y };
      mImg.classList.add("dragging");
      ev.preventDefault();
    });
    window.addEventListener("mousemove", function (ev) {
      if (!drag) return;
      Z.x = ev.clientX - drag.x;
      Z.y = ev.clientY - drag.y;
      applyZoom();
    });
    window.addEventListener("mouseup", function () {
      drag = null;
      mImg.classList.remove("dragging");
    });

    mImg.addEventListener("dblclick", function (ev) {
      var r = mImg.getBoundingClientRect();
      if (Z.s > 1.01) { resetZoom(); return; }
      zoomAt(ev.clientX - r.left, ev.clientY - r.top, 2.2);
    });
  }

  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-zoom]");
    if (!b) return;
    var k = b.getAttribute("data-zoom");
    if (k === "in") zoomCenter(1.25);
    else if (k === "out") zoomCenter(1 / 1.25);
    else resetZoom();
  });

  function openExample(id) {
    var idx = -1;
    for (var i = 0; i < CUR.length; i++) { if (CUR[i].id === id) { idx = i; break; } }
    if (idx < 0) {
      for (var j = 0; j < D.examples.length; j++) { if (D.examples[j].id === id) { CUR = D.examples; idx = j; break; } }
    }
    if (idx < 0) return;
    showAt(idx);
    mask.classList.add("on"); modal.classList.add("on");
  }

  function showAt(i) {
    var e = CUR[i];
    if (!e) return;
    var t = FT[e.ft] || { zh: "未分类", en: "", use: "", layout: "", data: "", analysisZh: "" };
    var fig = document.getElementById("m-fig");
    if (!fig) {
      fig = document.createElement("img");
      fig.id = "m-fig";
      var zb = document.getElementById("zoom-box");
      if (zb) zb.appendChild(fig);
    }
    if (fig) { fig.src = e.img; }
    resetZoom();
    var oldHint = mImg.querySelector(".zoom-hint");
    if (oldHint) oldHint.remove();
    var hint = document.createElement("div");
    hint.className = "zoom-hint";
    hint.textContent = "滚轮缩放 · 拖动平移 · 双击放大 · 0 恢复";
    mImg.appendChild(hint);
    setTimeout(function () { if (hint.parentNode) hint.remove(); }, 3600);
    var lic = e.public
      ? '<span class="lic">' + esc(e.license) + " · 可公开发布（需署名）</span>"
      : '<span class="lic priv">' + esc(e.license) + " · 仅本地学习，勿公开发布</span>";
    var sib = (BY_FT[e.ft] || []).filter(function (x) { return x.id !== e.id; }).slice(0, 6);
    var near = [];
    if (t.analysis && AN[t.analysis]) {
      near = AN[t.analysis].figures.filter(function (x) {
        return x.id !== e.ft && x.role === t.role;
      }).slice(0, 5);
    }
    var doi = e.doi ? '<a href="https://doi.org/' + esc(e.doi) + '" target="_blank" rel="noopener">' + esc(e.doi) + "</a>" : "—";
    var pmc = e.pmcid ? '<a href="https://europepmc.org/article/PMC/' + esc(String(e.pmcid).replace("PMC", "")) +
      '" target="_blank" rel="noopener">' + esc(e.pmcid) + "</a>" : "—";
    mSide.innerHTML =
      "<h3>" + esc(t.zh) + '</h3><div class="en">' + esc(t.en) + "</div>" +
      '<div class="m-sec"><div class="k">这张图干什么用</div><div class="v">' + esc(t.use) + "</div></div>" +
      '<div class="m-sec"><div class="k">版式要点</div><div class="v dim">' + esc(t.layout) + "</div></div>" +
      '<div class="m-sec"><div class="k">需要什么数据</div><div class="v dim">' + esc(t.data) + "</div></div>" +
      '<div class="m-sec"><div class="k">原文图注</div><div class="cap-box">' + esc(e.caption) + "</div></div>" +
      (e.caption_zh ? '<div class="m-sec"><div class="k">图注中文翻译</div><div class="cap-box cap-zh">' + esc(e.caption_zh) + "</div></div>" : "") +
      '<div class="m-sec"><div class="k">来源</div><div class="v dim">' + esc(e.journal || "—") + " · " + esc(e.year || "") +
      "<br>" + (e.doi ? '<a href="https://doi.org/' + esc(e.doi) + '" target="_blank" rel="noopener">' + esc(e.title || "") + "</a>" : esc(e.title || "")) +
      "<br>DOI: " + doi + "<br>" + pmc +
      "<br>中科院分区：" + esc(e.tier || "未标注") +
      (e.supp ? '（<b>补充图</b>：非 1 区来源，仅供拓展参考）' : "") + "</div></div>" +
      '<div class="m-sec"><div class="k">许可证</div><div class="v">' + lic + "</div></div>" +
      '<div class="m-nav"><button class="btn" data-step="-1">← 上一张</button>' +
      '<button class="btn" data-step="1">下一张 →</button>' +
      '<span class="hint" style="align-self:center;margin-left:auto">' + (i + 1) + " / " + CUR.length + "</span></div>" +
      '<div class="m-nav"><button class="btn' + (isFav(e.id) ? " star on" : " star") +
      '" data-fav="' + esc(e.id) + '">' + (isFav(e.id) ? "★ 已收藏" : "☆ 收藏") + "</button>" +
      '<button class="btn" data-nav="ft" data-id="' + esc(e.ft) + '">看同类图 ' +
      ((BY_FT[e.ft] || []).length) + ' 张</button>' +
      '<button class="btn" data-copy="' + esc(citeOf(e)) + '">复制引用</button>' +
      '<button class="btn" data-copy2="' + esc(e.title || "") + '">复制题目</button>' +
      (e.doi ? '<button class="btn" data-copy2="' + esc(e.doi) + '">复制 DOI</button>' : "") + "</div>" +
      (sib.length ? '<div class="m-sec"><div class="k">同图型的其他实例（换个版式参考）</div>' +
        '<div class="sim-row">' + sib.map(thumbHTML).join("") + '</div></div>' : "") +
      (near.length ? '<div class="m-sec"><div class="k">同一分析里的相近图型</div><div class="sim-row">' +
        near.map(function (x) {
          return '<button class="near-chip" data-nav="ft" data-id="' + esc(x.id) + '">' +
            esc(x.zh) + '<span>' + ((BY_FT[x.id] || []).length) + ' 张</span></button>';
        }).join("") + "</div></div>" : "");
  }

  function citeOf(e) {
    var au = (e.authors || "").replace(/,\s*$/, "");
    return au + " (" + (e.year || "") + "). " + (e.title || "") + ". " +
      (e.journal || "") + ". DOI: " + (e.doi || "") + " (" + (e.license || "") + ")";
  }

  function close() { mask.classList.remove("on"); modal.classList.remove("on"); }
  function step(d) {
    var cur = mSide.querySelector(".m-nav .hint").textContent.split("/")[0].trim();
    var i = parseInt(cur, 10) - 1 + d;
    if (i < 0) i = CUR.length - 1;
    if (i >= CUR.length) i = 0;
    showAt(i);
  }

  /* ---------------- 浏览历史（返回键） ---------------- */
  var HIST = [];
  function snap() {
    return { mode: S.mode, an: S.an, ft: S.ft, role: S.role, jg: S.jg,
             tier: S.tier, lic: S.lic, sort: S.sort, q: S.q,
             scroll: window.scrollY || 0 };
  }
  function pushHist() {
    HIST.push(snap());
    if (HIST.length > 40) HIST.shift();
  }
  function backBtn() {
    return HIST.length ? '<button class="back" data-back title="返回上一页（Backspace）">← 返回</button>' : "";
  }
  function goBack() {
    var st = HIST.pop();
    if (!st) { S.mode = "home"; S.an = null; S.ft = null; render(); return; }
    S.mode = st.mode; S.an = st.an; S.ft = st.ft; S.role = st.role;
    S.jg = st.jg; S.tier = st.tier; S.lic = st.lic; S.sort = st.sort;
    S.q = st.q; qBox.value = st.q || "";
    render();
    var y = st.scroll || 0;
    setTimeout(function () { window.scrollTo(0, y); }, 0);
  }

  /* ---------------- 主题 ---------------- */
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("atlas-theme", t); } catch (e) {}
  }
  function toggleTheme() {
    var cur = document.documentElement.getAttribute("data-theme") || "light";
    setTheme(cur === "dark" ? "light" : "dark");
  }
  var themeBtn = document.getElementById("theme");
  if (themeBtn) themeBtn.addEventListener("click", toggleTheme);

  /* ---------------- 事件 ---------------- */
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-nav],[data-ex],[data-step],[data-lic],[data-copy],[data-fav],[data-role],[data-jg],[data-tier],[data-export],[data-clear],[data-pal],[data-cmap],[data-ptype],[data-copy2],[data-back],[data-more],[data-favp],[data-favtab],[data-flag]");
    if (!el) return;
    if (el.hasAttribute("data-fav")) {
      ev.stopPropagation();
      ev.preventDefault();
      toggleFav(el.getAttribute("data-fav"));
      return;
    }
    if (el.hasAttribute("data-flag")) { S.flag = el.getAttribute("data-flag"); render(); return; }
    if (el.hasAttribute("data-role")) { S.role = el.getAttribute("data-role"); S.show = 120; render(); return; }
    if (el.hasAttribute("data-jg")) { S.jg = el.getAttribute("data-jg"); render(); return; }
    if (el.hasAttribute("data-tier")) { S.tier = el.getAttribute("data-tier"); render(); return; }
    if (el.hasAttribute("data-export")) {
      if (el.getAttribute("data-export") === "pdf") { exportFavPDF(); return; }
      if (el.getAttribute("data-export") === "md") {
        downloadText("我的配图收藏.md", favMarkdown());
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(favMarkdown()).then(function () {
          el.textContent = "已复制";
          setTimeout(function () { el.textContent = "复制收藏文本"; }, 1400);
        });
      }
      return;
    }
    if (el.hasAttribute("data-favtab")) {
      S.favTab = el.getAttribute("data-favtab");
      render();
      return;
    }
    if (el.hasAttribute("data-palclear")) {
      if (window.confirm("清空配色收藏？图例收藏不受影响。")) { FAVP = []; saveFavP(); render(); }
      return;
    }
    if (el.hasAttribute("data-palexport")) {
      var fmt = el.getAttribute("data-palexport");
      var txt = palExportText(fmt);
      if (navigator.clipboard) {
        navigator.clipboard.writeText(txt).then(function () {
          el.textContent = "已复制";
          setTimeout(function () { el.textContent = "复制全部 Hex"; }, 1400);
        });
      }
      return;
    }
    if (el.hasAttribute("data-clear")) {
      if (window.confirm("清空全部收藏？此操作不可撤销。")) { FAV = []; saveFav(); renderNav(); render(); }
      return;
    }
    if (el.hasAttribute("data-pal")) {
      var pid = el.getAttribute("data-pal"), fmt = el.getAttribute("data-fmt");
      var set = (PAL.sets || []).filter(function (x) { return x.id === pid; })[0];
      if (set && navigator.clipboard) {
        navigator.clipboard.writeText(palText(set, fmt)).then(function () {
          var old = el.textContent;
          el.textContent = "已复制";
          setTimeout(function () { el.textContent = old; }, 1400);
        });
      }
      return;
    }
    if (el.hasAttribute("data-cmap")) {
      var cid = el.getAttribute("data-cmap"), cfmt = el.getAttribute("data-fmt");
      var cm = (PAL.cmaps || []).filter(function (x) { return x.id === cid; })[0];
      if (cm && navigator.clipboard) {
        navigator.clipboard.writeText(cmapText(cm, cfmt)).then(function () {
          var o = el.textContent; el.textContent = "已复制";
          setTimeout(function () { el.textContent = o; }, 1400);
        });
      }
      return;
    }
    if (el.hasAttribute("data-ptype")) { S.ptype = el.getAttribute("data-ptype"); render(); return; }
    if (el.hasAttribute("data-copy2")) {
      var t2 = el.getAttribute("data-copy2");
      if (navigator.clipboard) {
        navigator.clipboard.writeText(t2).then(function () {
          var o2 = el.textContent; el.textContent = "已复制";
          setTimeout(function () { el.textContent = o2; }, 1400);
        });
      }
      return;
    }
    if (el.hasAttribute("data-copy")) {
      var txt = el.getAttribute("data-copy");
      if (navigator.clipboard) {
        navigator.clipboard.writeText(txt).then(function () {
          el.textContent = "已复制";
          setTimeout(function () { el.textContent = "复制引用"; }, 1400);
        });
      }
      return;
    }
    if (el.hasAttribute("data-lic")) {
      S.lic = el.getAttribute("data-lic"); render(); return;
    }
    if (el.hasAttribute("data-step")) { step(parseInt(el.getAttribute("data-step"), 10)); return; }
    if (el.hasAttribute("data-ex")) { openExample(el.getAttribute("data-ex")); return; }
    if (el.hasAttribute("data-back")) { goBack(); return; }
    if (el.hasAttribute("data-favp")) { toggleFavP(el.getAttribute("data-favp")); return; }
    if (el.hasAttribute("data-more")) { S.show += 120; render(); return; }
    var kind = el.getAttribute("data-nav");
    close();
    if (kind) pushHist();
    if (kind === "home") { S.mode = "home"; S.an = null; S.ft = null; S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "all") { S.mode = "all"; S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "fav") { S.mode = "fav"; S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "palette") { S.mode = "palette"; S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "an") { S.mode = "an"; S.an = el.getAttribute("data-id"); S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "ft") { S.mode = "ft"; S.ft = el.getAttribute("data-id"); S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
  });

  document.addEventListener("change", function (ev) {
    var id = ev.target.id;
    if (id === "f-an") { S.show = 120; S.an = ev.target.value || null; render(); }
    else if (id === "f-jg") { S.show = 120; S.jg = ev.target.value; render(); }
    else if (id === "f-tier") { S.show = 120; S.tier = ev.target.value; render(); }
    else if (id === "f-sort") { S.show = 120; S.sort = ev.target.value; render(); }
  });

  var timer = null;
  qBox.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { S.q = qBox.value; render(); }, 120);
  });
  document.addEventListener("input", function (ev) {
    if (ev.target && ev.target.id === "nq") {
      S.nq = ev.target.value;
      var p2 = ev.target.selectionStart;
      renderNav();
      var b2 = document.getElementById("nq");
      if (b2) { b2.focus(); try { b2.setSelectionRange(p2, p2); } catch (e) {} }
      return;
    }
    if (ev.target && ev.target.id === "pq") {
      S.pq = ev.target.value;
      var pos = ev.target.selectionStart;
      render();
      var box = document.getElementById("pq");
      if (box) { box.focus(); try { box.setSelectionRange(pos, pos); } catch (e) {} }
    }
  });

  mask.addEventListener("click", close);
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { close(); return; }
    if (modal.classList.contains("on")) {
      if (ev.key === "ArrowLeft") step(-1);
      if (ev.key === "ArrowRight") step(1);
      if (ev.key === "+" || ev.key === "=") { zoomCenter(1.25); ev.preventDefault(); }
      if (ev.key === "-" || ev.key === "_") { zoomCenter(1 / 1.25); ev.preventDefault(); }
      if (ev.key === "0") { resetZoom(); ev.preventDefault(); }
      return;
    }
    if (ev.key === "/" && document.activeElement !== qBox) { ev.preventDefault(); qBox.focus(); }
    if ((ev.key === "t" || ev.key === "T") && document.activeElement !== qBox) { toggleTheme(); }
    if (ev.key === "Backspace" && !modal.classList.contains("on") &&
        document.activeElement !== qBox &&
        document.activeElement.tagName !== "INPUT") { goBack(); ev.preventDefault(); }
  });

  var priv = D.examples.filter(function (e) { return !e.public; }).length;
  $("#foot").innerHTML = "共 <b>" + D.analyses.length + "</b> 类分析 · <b>" + Object.keys(FT).length +
    "</b> 种图型 · <b>" + D.examples.length + "</b> 张实例图" +
    (priv ? "；其中 <b>" + priv + "</b> 张为许可证受限的本地学习图（标「本地」角标），不随公开版本发布" : "") +
    "。实例图全部来自开放获取文献，逐图标注期刊、年份、DOI 与许可证；引用请按原文许可署名。";

  render();
})();
