/* 取色器：拖入期刊截图 → 自动提取主色 / 鼠标点选取色
   全部在本地完成，图片不上传。 */
(function () {
  var STORE = "plant_atlas_mycolors";
  var state = { img: null, canvas: null, colors: [], hover: null };
  window.PICKSTATE = state;

  function hex(r, g, b) {
    return "#" + [r, g, b].map(function (v) {
      var s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
      return s.length === 1 ? "0" + s : s;
    }).join("").toUpperCase();
  }
  function rgbOf(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function dist(a, b) {
    var x = rgbOf(a), y = rgbOf(b);
    return Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2));
  }
  function pushColor(h) {
    for (var i = 0; i < state.colors.length; i++) if (dist(state.colors[i], h) < 22) return false;
    state.colors.push(h);
    return true;
  }

  function html() {
    return '' +
      '<div class="picker">' +
      '<div class="pick-head"><b>从截图取色</b><span class="pick-sub">把期刊配图拖进来，或点击选择文件；鼠标移到图上取色，点击加入列表</span></div>' +
      '<div class="pick-body">' +
      '<div class="pick-drop" id="pick-drop">' +
      '<input type="file" id="pick-file" accept="image/*" hidden />' +
      '<canvas id="pick-canvas" width="640" height="320"></canvas>' +
      '<div class="pick-empty" id="pick-empty">拖入图片 / 点击选择</div>' +
      '</div>' +
      '<div class="pick-side">' +
      '<div class="pick-hover" id="pick-hover"><span class="sw-preview"></span><code>悬停取色</code></div>' +
      '<div class="pick-actions">' +
      '<button class="btn" id="pick-auto">自动提取主色</button>' +
      '<button class="btn ghost" id="pick-clear">清空</button>' +
      '</div>' +
      '<div class="pick-note">自动提取会忽略纯白/纯黑背景，合并相近颜色，按占比排序。</div>' +
      '</div></div>' +
      '<div class="pick-list" id="pick-list"></div>' +
      '<div class="pick-foot" id="pick-foot"></div>' +
      '</div>';
  }

  function renderList() {
    var list = document.getElementById("pick-list");
    var foot = document.getElementById("pick-foot");
    if (!list) return;
    if (!state.colors.length) {
      list.innerHTML = '<span class="pick-hint">还没有颜色。自动提取，或在图上点击取色。</span>';
      foot.innerHTML = "";
      return;
    }
    list.innerHTML = state.colors.map(function (h, i) {
      return '<span class="pick-chip" data-pickdel="' + i + '" title="点击移除">' +
        '<i style="background:' + h + '"></i>' + h + "</span>";
    }).join("");
    foot.innerHTML = '<button class="btn" data-pickcopy="hex">复制 Hex</button>' +
      '<button class="btn" data-pickcopy="r">复制 R 向量</button>' +
      '<button class="btn" data-pickcopy="py">复制 Python</button>' +
      '<button class="btn" data-picksave="1">存为我的配色</button>';
  }

  function draw() {
    var cv = document.getElementById("pick-canvas");
    if (!cv || !state.img) return;
    var im = state.img;
    var maxW = 640, maxH = 360;
    var sc = Math.min(maxW / im.width, maxH / im.height, 1);
    cv.width = Math.round(im.width * sc);
    cv.height = Math.round(im.height * sc);
    var ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(im, 0, 0, cv.width, cv.height);
    var empty = document.getElementById("pick-empty");
    if (empty) empty.style.display = "none";
  }

  function loadFile(file) {
    if (!file || !/^image\//.test(file.type)) return;
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        state.img = im;
        draw();
        state.colors = [];
        renderList();
        autoExtract();
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  function samplePixels(step) {
    var cv = document.getElementById("pick-canvas");
    if (!cv) return [];
    var ctx = cv.getContext("2d");
    var d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    var out = [];
    for (var y = 0; y < cv.height; y += step) {
      for (var x = 0; x < cv.width; x += step) {
        var i = (y * cv.width + x) * 4;
        if (d[i + 3] < 200) continue;
        var r = d[i], g = d[i + 1], b = d[i + 2];
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx > 244 && mn > 240) continue;        // 纯白背景
        if (mx < 26) continue;                      // 近黑
        out.push([r, g, b]);
      }
    }
    return out;
  }

  function autoExtract() {
    var px = samplePixels(Math.max(2, Math.round((document.getElementById("pick-canvas").width || 300) / 220)));
    if (px.length < 40) return;
    var k = 8, cents = [];
    for (var i = 0; i < k; i++) cents.push(px[Math.floor(px.length * (i + 0.5) / k)].slice());
    for (var iter = 0; iter < 8; iter++) {
      var sums = cents.map(function () { return [0, 0, 0, 0]; });
      px.forEach(function (p) {
        var bi = 0, bd = Infinity;
        for (var j = 0; j < k; j++) {
          var dd = Math.pow(p[0] - cents[j][0], 2) + Math.pow(p[1] - cents[j][1], 2) + Math.pow(p[2] - cents[j][2], 2);
          if (dd < bd) { bd = dd; bi = j; }
        }
        sums[bi][0] += p[0]; sums[bi][1] += p[1]; sums[bi][2] += p[2]; sums[bi][3] += 1;
      });
      for (var j2 = 0; j2 < k; j2++) {
        if (sums[j2][3] > 0) {
          cents[j2] = [sums[j2][0] / sums[j2][3], sums[j2][1] / sums[j2][3], sums[j2][2] / sums[j2][3]];
        }
      }
    }
    var counts = cents.map(function () { return 0; });
    px.forEach(function (p) {
      var bi = 0, bd = Infinity;
      for (var j3 = 0; j3 < cents.length; j3++) {
        var dd = Math.pow(p[0] - cents[j3][0], 2) + Math.pow(p[1] - cents[j3][1], 2) + Math.pow(p[2] - cents[j3][2], 2);
        if (dd < bd) { bd = dd; bi = j3; }
      }
      counts[bi]++;
    });
    var order = counts.map(function (c, i) { return [c, i]; }).sort(function (a, b) { return b[0] - a[0]; });
    state.colors = [];
    order.forEach(function (o) {
      if (o[0] < px.length * 0.02) return;
      var c = cents[o[1]];
      pushColor(hex(c[0], c[1], c[2]));
    });
    renderList();
  }

  function copyText(t) {
    if (navigator.clipboard) navigator.clipboard.writeText(t);
  }

  function init() {
    var drop = document.getElementById("pick-drop");
    if (!drop) return;
    var file = document.getElementById("pick-file");
    drop.addEventListener("click", function (ev) {
      if (ev.target && ev.target.tagName === "CANVAS") return;   // 点画布不触发选文件
      if (file) file.click();
    });
    if (file) file.addEventListener("change", function () { loadFile(file.files[0]); });
    ["dragenter", "dragover"].forEach(function (t) {
      drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (t) {
      drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
    });

    var cv = document.getElementById("pick-canvas");
    if (cv) {
      cv.addEventListener("mousemove", function (e) {
        if (!state.img) return;
        var rect = cv.getBoundingClientRect();
        var x = Math.round((e.clientX - rect.left) * cv.width / rect.width);
        var y = Math.round((e.clientY - rect.top) * cv.height / rect.height);
        var ctx = cv.getContext("2d");
        try {
          var d = ctx.getImageData(x, y, 1, 1).data;
          state.hover = hex(d[0], d[1], d[2]);
          var box = document.getElementById("pick-hover");
          if (box) {
            box.querySelector(".sw-preview").style.background = state.hover;
            box.querySelector("code").textContent = state.hover + "  ·  rgb(" + d[0] + "," + d[1] + "," + d[2] + ")";
          }
        } catch (err) {}
      });
      cv.addEventListener("click", function () {
        if (state.hover && pushColor(state.hover)) renderList();
      });
    }

    var auto = document.getElementById("pick-auto");
    if (auto) auto.addEventListener("click", function () { if (state.img) autoExtract(); });
    var clear = document.getElementById("pick-clear");
    if (clear) clear.addEventListener("click", function () { state.colors = []; renderList(); });

    var list = document.getElementById("pick-list");
    if (list) list.addEventListener("click", function (e) {
      var t = e.target.closest("[data-pickdel]");
      if (!t) return;
      state.colors.splice(parseInt(t.getAttribute("data-pickdel"), 10), 1);
      renderList();
    });

    var foot = document.getElementById("pick-foot");
    if (foot) foot.addEventListener("click", function (e) {
      var c = e.target.closest("[data-pickcopy]");
      if (c) {
        var fmt = c.getAttribute("data-pickcopy");
        var txt = fmt === "r" ? "c(" + state.colors.map(function (h) { return '"' + h + '"'; }).join(", ") + ")"
          : fmt === "py" ? "[" + state.colors.map(function (h) { return '"' + h + '"'; }).join(", ") + "]"
            : state.colors.join(" ");
        copyText(txt);
        var old = c.textContent; c.textContent = "已复制";
        setTimeout(function () { c.textContent = old; }, 1400);
        return;
      }
      var save = e.target.closest("[data-picksave]");
      if (save && state.colors.length) {
        var arr = [];
        try { arr = JSON.parse(localStorage.getItem(STORE) || "[]"); } catch (err) { arr = []; }
        arr.unshift({ zh: "我的取色 " + (arr.length + 1), colors: state.colors.slice() });
        arr = arr.slice(0, 30);
        try { localStorage.setItem(STORE, JSON.stringify(arr)); } catch (err) {}
        save.textContent = "已保存";
        setTimeout(function () { save.textContent = "存为我的配色"; }, 1400);
      }
    });

    renderList();
    if (state.img) draw();
  }

  function renderSaved() {
    var box = document.getElementById("my-pals");
    if (!box) return;
    var arr = [];
    try { arr = JSON.parse(localStorage.getItem(STORE) || "[]"); } catch (e) { arr = []; }
    if (!arr.length) { box.innerHTML = ""; return; }
    box.innerHTML = '<div class="side-t" style="margin:18px 0 8px">我的取色 ' + arr.length + ' 套</div>' +
      '<div class="pal-grid">' + arr.map(function (p, i) {
        return '<div class="pal-card"><div class="pal-head"><b>' + p.zh + '</b>' +
          '<span class="pal-meta">' + p.colors.length + ' 色</span>' +
          '<button class="btn ghost" style="margin-left:auto" data-mydel="' + i + '">删除</button></div>' +
          '<div class="pal-swatches" style="grid-template-columns:repeat(' + Math.min(p.colors.length, 12) + ',1fr)">' +
          p.colors.map(function (c) { return '<div class="sw" style="background:' + c + '" title="' + c + '"></div>'; }).join("") +
          '</div><div class="pal-hex">' + p.colors.map(function (c) { return '<code>' + c + '</code>'; }).join(" ") + '</div>' +
          '<div class="pal-actions">' +
          '<button class="btn" data-mycopy="' + i + '" data-fmt="hex">复制 Hex</button>' +
          '<button class="btn" data-mycopy="' + i + '" data-fmt="r">复制 R 向量</button>' +
          '</div></div>';
      }).join("") + '</div>';
    box.querySelectorAll("[data-mydel]").forEach(function (b) {
      b.addEventListener("click", function () {
        arr.splice(parseInt(b.getAttribute("data-mydel"), 10), 1);
        localStorage.setItem(STORE, JSON.stringify(arr));
        renderSaved();
      });
    });
    box.querySelectorAll("[data-mycopy]").forEach(function (b) {
      b.addEventListener("click", function () {
        var p2 = arr[parseInt(b.getAttribute("data-mycopy"), 10)];
        var txt = b.getAttribute("data-fmt") === "r"
          ? "c(" + p2.colors.map(function (c) { return '"' + c + '"'; }).join(", ") + ")"
          : p2.colors.join(" ");
        copyText(txt);
        var old = b.textContent; b.textContent = "已复制";
        setTimeout(function () { b.textContent = old; }, 1400);
      });
    });
  }

  var _init = init;
  init = function () { _init(); renderSaved(); };

  window.Picker = { html: html, init: function () { init(); }, state: state };
})();
