/* 植物科研绘图图鉴 · 前端逻辑（无依赖） */
(function () {
  "use strict";

  var D = window.ATLAS || { analyses: [], examples: [], counts: {} };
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

  var S = { mode: "home", q: "", an: null, ft: null, lic: "all", sort: "cited" };
  var CUR = [];   // 当前弹层可切换的图集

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

  function cardHTML(e) {
    var t = FT[e.ft] || { zh: "未分类" };
    return '<div class="card" data-ex="' + esc(e.id) + '">' +
      '<img class="im" loading="lazy" src="' + esc(e.thumb) + '" alt="">' +
      (e.public ? "" : '<span class="lock">本地</span>') +
      '<div class="body"><div class="t">' + esc(t.zh) + "</div>" +
      '<div class="s">' + esc(t.analysisZh || "") + "</div>" +
      '<div class="src">' + esc((e.journal || "—") + " · " + (e.year || "")) + "</div></div></div>";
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
    var h = '<div class="side-t">分析类型（' + D.analyses.length + "）</div>";
    h += '<div class="nav-item' + (S.mode === "home" ? " on" : "") + '" data-nav="home"><span class="dot"></span>全部类型概览</div>';
    h += '<div class="nav-item' + (S.mode === "all" ? " on" : "") + '" data-nav="all"><span class="dot"></span>实例图库<span class="n">' + D.examples.length + "</span></div>";
    D.analyses.forEach(function (a) {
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
    var h = '<div class="crumb"><span data-nav="home">全部类型</span> / ' + esc(a.zh) + "</div>" +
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
    var h = '<div class="crumb"><span data-nav="home">全部类型</span> / <span data-nav="an" data-id="' +
      esc(t.analysis) + '">' + esc(t.analysisZh) + "</span> / " + esc(t.zh) + "</div>" +
      '<div class="an-head"><h2>' + esc(t.zh) + '</h2><div class="en">' + esc(t.en) + "</div>" +
      '<p class="sum">' + esc(t.use) + "</p>" +
      '<div class="ft-meta"><div><b>需要什么数据</b>' + esc(t.data) + "</div>" +
      "<div><b>版式要点</b>" + esc(t.layout) + "</div></div></div>";
    h += '<div class="count" style="margin-bottom:10px">同一图型的 ' + ex.length + " 个实例（点图看大图与原文出处）</div>";
    h += '<div class="wall">' + (ex.length ? ex.map(cardHTML).join("") : '<div class="empty">暂无实例</div>') + "</div>";
    return h;
  }

  function filtered() {
    var list = D.examples.slice();
    if (S.an) list = list.filter(function (e) { return e.an === S.an; });
    if (S.lic === "public") list = list.filter(function (e) { return e.public; });
    if (S.sort === "cited") list.sort(function (a, b) { return (b.cited || 0) - (a.cited || 0); });
    else if (S.sort === "year") list.sort(function (a, b) { return (b.year || 0) - (a.year || 0); });
    return list;
  }

  function renderAll() {
    var list = filtered();
    CUR = list;
    var h = '<div class="crumb"><span data-nav="home">全部类型</span> / 实例图库</div>';
    h += '<div class="filters"><select id="f-an"><option value="">全部分析类型</option>' +
      D.analyses.map(function (a) {
        return '<option value="' + esc(a.id) + '"' + (S.an === a.id ? " selected" : "") + ">" + esc(a.zh) + "</option>";
      }).join("") + "</select>" +
      '<span class="chip' + (S.lic === "all" ? " on" : "") + '" data-lic="all">全部</span>' +
      '<span class="chip' + (S.lic === "public" ? " on" : "") + '" data-lic="public">仅 CC BY（可公开发布）</span>' +
      '<select id="f-sort"><option value="cited"' + (S.sort === "cited" ? " selected" : "") + ">按被引排序</option>" +
      '<option value="year"' + (S.sort === "year" ? " selected" : "") + ">按年份</option></select>" +
      '<span class="count">' + list.length + " 张</span></div>";
    h += '<div class="wall">' + (list.length ? list.map(cardHTML).join("") : '<div class="empty">没有符合条件的图</div>') + "</div>";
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
    var tabs = document.querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) {
      var k = tabs[i].getAttribute("data-nav");
      tabs[i].classList.toggle("on", (k === "home" && (S.mode === "home" || S.mode === "an" || S.mode === "ft")) ||
        (k === "all" && S.mode === "all"));
    }
    var q = S.q.trim();
    if (q) { main.innerHTML = renderSearch(q); return; }
    if (S.mode === "an") main.innerHTML = renderAnalysis(S.an);
    else if (S.mode === "ft") main.innerHTML = renderType(S.ft);
    else if (S.mode === "all") main.innerHTML = renderAll();
    else main.innerHTML = renderHome();
  }

  /* ---------------- 弹层 ---------------- */
  var mask = $("#mask"), modal = $("#modal"), mImg = $("#m-img"), mSide = $("#m-side");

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
    mImg.innerHTML = '<img src="' + esc(e.img) + '" alt="">';
    var lic = e.public
      ? '<span class="lic">' + esc(e.license) + " · 可公开发布（需署名）</span>"
      : '<span class="lic priv">' + esc(e.license) + " · 仅本地学习，勿公开发布</span>";
    var doi = e.doi ? '<a href="https://doi.org/' + esc(e.doi) + '" target="_blank" rel="noopener">' + esc(e.doi) + "</a>" : "—";
    var pmc = e.pmcid ? '<a href="https://europepmc.org/article/PMC/' + esc(String(e.pmcid).replace("PMC", "")) +
      '" target="_blank" rel="noopener">' + esc(e.pmcid) + "</a>" : "—";
    mSide.innerHTML =
      "<h3>" + esc(t.zh) + '</h3><div class="en">' + esc(t.en) + "</div>" +
      '<div class="m-sec"><div class="k">这张图干什么用</div><div class="v">' + esc(t.use) + "</div></div>" +
      '<div class="m-sec"><div class="k">版式要点</div><div class="v dim">' + esc(t.layout) + "</div></div>" +
      '<div class="m-sec"><div class="k">需要什么数据</div><div class="v dim">' + esc(t.data) + "</div></div>" +
      '<div class="m-sec"><div class="k">原文图注</div><div class="cap-box">' + esc(e.caption) + "</div></div>" +
      '<div class="m-sec"><div class="k">来源</div><div class="v dim">' + esc(e.journal || "—") + " · " + esc(e.year || "") +
      "<br>" + esc(e.title || "") + "<br>DOI: " + doi + "<br>" + pmc + "</div></div>" +
      '<div class="m-sec"><div class="k">许可证</div><div class="v">' + lic + "</div></div>" +
      '<div class="m-nav"><button class="btn" data-step="-1">← 上一张</button>' +
      '<button class="btn" data-step="1">下一张 →</button>' +
      '<span class="hint" style="align-self:center;margin-left:auto">' + (i + 1) + " / " + CUR.length + "</span></div>" +
      '<div class="m-nav"><button class="btn" data-nav="ft" data-id="' + esc(e.ft) + '">看同类图 ' +
      ((BY_FT[e.ft] || []).length) + ' 张</button>' +
      '<button class="btn" data-copy="' + esc(citeOf(e)) + '">复制引用</button></div>';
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

  /* ---------------- 事件 ---------------- */
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-nav],[data-ex],[data-step],[data-lic],[data-copy]");
    if (!el) return;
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
    var kind = el.getAttribute("data-nav");
    close();
    if (kind === "home") { S.mode = "home"; S.an = null; S.ft = null; S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "all") { S.mode = "all"; S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "an") { S.mode = "an"; S.an = el.getAttribute("data-id"); S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
    else if (kind === "ft") { S.mode = "ft"; S.ft = el.getAttribute("data-id"); S.q = ""; qBox.value = ""; render(); window.scrollTo(0, 0); }
  });

  document.addEventListener("change", function (ev) {
    if (ev.target.id === "f-an") { S.an = ev.target.value || null; render(); }
    if (ev.target.id === "f-sort") { S.sort = ev.target.value; render(); }
  });

  var timer = null;
  qBox.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { S.q = qBox.value; render(); }, 120);
  });

  mask.addEventListener("click", close);
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { close(); return; }
    if (modal.classList.contains("on")) {
      if (ev.key === "ArrowLeft") step(-1);
      if (ev.key === "ArrowRight") step(1);
      return;
    }
    if (ev.key === "/" && document.activeElement !== qBox) { ev.preventDefault(); qBox.focus(); }
  });

  var priv = D.examples.filter(function (e) { return !e.public; }).length;
  $("#foot").innerHTML = "共 <b>" + D.analyses.length + "</b> 类分析 · <b>" + Object.keys(FT).length +
    "</b> 种图型 · <b>" + D.examples.length + "</b> 张实例图" +
    (priv ? "；其中 <b>" + priv + "</b> 张为许可证受限的本地学习图（标「本地」角标），不随公开版本发布" : "") +
    "。实例图全部来自开放获取文献，逐图标注期刊、年份、DOI 与许可证；引用请按原文许可署名。";

  render();
})();
