/* Интерфейс мини-приложения «Инструменты». Расчёты — в CALC, справочники — в DATA. */
(function () {
  "use strict";
  var C = window.CALC, D = window.DATA;
  var tg = (window.Telegram && window.Telegram.WebApp) || null;
  var inTG = !!(tg && tg.initData);

  var BOT = "smeta_pod_lupoy_bot";
  var CHANNEL_URL = "https://t.me/smeta_pod_lupoy";
  var APP_LINK = "https://t.me/" + BOT + "?startapp";
  var DOCS_URL = "https://aosr-generator-0lh2.onrender.com/";
  var KEY = "szl.tools.v1";
  // Что сервер документов выдаёт сейчас. Генератор открывается своим мини-приложением бота
  // (t.me/smeta_pod_lupoy_bot/aosr): переход на Render изнутри этого приложения зависал на проверке подписки.
  // /api/checklist на сервере пока нет — плитка чек-листа ведёт на пост в канале.
  var DOCS = { aosr: true, gsn: false };
  var AOSR_APP = "https://t.me/" + BOT + "/aosr";
  try { if (window.__szlDocs) DOCS = window.__szlDocs; } catch (e) { }
  var GSN_POST = CHANNEL_URL + "/54";
  var NB = "\u00a0";

  // Исходный hash запуска нужен серверу документов, чтобы проверить подписку
  var launchHash = "";
  try {
    if (/tgWebAppData=/.test(location.hash)) { launchHash = location.hash; sessionStorage.setItem("szl.launch", launchHash); }
    else launchHash = sessionStorage.getItem("szl.launch") || "";
  } catch (e) { if (/tgWebAppData=/.test(location.hash)) launchHash = location.hash; }

  // ---------- память значений ----------
  var S = { tab: "smeta", t: {} };
  (function load() {
    try {
      var v = localStorage.getItem(KEY);
      if (!v) return;
      var o = JSON.parse(v);
      if (o && typeof o === "object") {
        if (o.tab === "smeta" || o.tab === "pto" || o.tab === "eng") S.tab = o.tab;
        if (o.t && typeof o.t === "object") S.t = o.t;
      }
    } catch (e) { /* без памяти значений тоже работаем */ }
  })();
  var saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }, 200);
  }
  function st(id, defaults) {
    var o = S.t[id];
    if (!o || typeof o !== "object" || Array.isArray(o)) o = S.t[id] = {};
    for (var k in defaults) if (!(k in o) || typeof o[k] !== typeof defaults[k] || Array.isArray(o[k]) !== Array.isArray(defaults[k])) o[k] = defaults[k];
    return o;
  }

  // ---------- DOM ----------
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { for (var i = 0; i < c.length; i++) add(el, c[i]); return; }
    el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "svg") el.innerHTML = v;                 // только константы ICON
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  var ICON = {
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    logo: '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="13.5" cy="13.5" r="8" stroke="#f28a1c" stroke-width="3"/><path d="M19.8 19.8L27 27" stroke="#f28a1c" stroke-width="3.4" stroke-linecap="round"/><path d="M10 13.5h7M10 10.5h4.5M10 16.5h5.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };

  var N = C.parseNum;
  function money(n) { return isFinite(n) ? C.fmt(n) + NB + "₽" : "—"; }
  function q(n, d, unit) { return isFinite(n) ? C.fmtq(n, d) + (unit ? NB + unit : "") : "—"; }
  function pctText(n) { return isFinite(n) ? C.fmtq(n, 2) + NB + "%" : "0" + NB + "%"; }

  var uid = 0;
  function numField(o, key, label, opt) {
    opt = opt || {};
    var id = "f" + (++uid);
    var input = h("input", {
      id: id, type: "text", inputmode: "decimal", autocomplete: "off", enterkeyhint: "done",
      value: o[key] || "", placeholder: opt.ph || "0", "data-k": key,
      oninput: function () { o[key] = input.value; save(); if (opt.on) opt.on(); }
    });
    return h("label", { class: "f", for: id },
      h("span", { class: "lab", text: label }),
      h("span", { class: "inp" + (opt.unit ? " hasunit" : "") }, input, opt.unit ? h("span", { class: "unit", text: opt.unit }) : null),
      opt.hint ? h("span", { class: "hint", text: opt.hint }) : null);
  }
  function textField(o, key, label, opt) {
    opt = opt || {};
    var id = "f" + (++uid);
    var input = h("input", {
      id: id, type: "text", autocomplete: "off", value: o[key] || "", placeholder: opt.ph || "", maxlength: 80, "data-k": key,
      oninput: function () { o[key] = input.value; save(); if (opt.on) opt.on(); }
    });
    return h("label", { class: "f", for: id }, h("span", { class: "lab", text: label }), h("span", { class: "inp" }, input),
      opt.hint ? h("span", { class: "hint", text: opt.hint }) : null);
  }
  // options: [[value, text], ...]
  function selField(o, key, label, options, opt) {
    opt = opt || {};
    var id = "f" + (++uid);
    var sel = h("select", {
      id: id, "data-k": key,
      onchange: function () { o[key] = sel.value; save(); if (opt.on) opt.on(); }
    });
    var found = false;
    options.forEach(function (p) {
      var op = h("option", { value: p[0], text: p[1] });
      if (String(o[key]) === String(p[0])) { op.selected = true; found = true; }
      sel.appendChild(op);
    });
    if (!found && options.length) { o[key] = String(options[0][0]); sel.selectedIndex = 0; }
    return h("label", { class: "f", for: id }, h("span", { class: "lab", text: label }), sel,
      opt.hint ? h("span", { class: "hint", text: opt.hint }) : null);
  }
  function seg(o, key, options, on, label) {
    var box = h("div", { class: "seg", role: "group", "aria-label": label || "" });
    options.forEach(function (p) {
      var b = h("button", {
        type: "button", text: p[1], "aria-pressed": String(o[key]) === String(p[0]) ? "true" : "false", "data-v": p[0],
        onclick: function () {
          o[key] = p[0]; save();
          Array.prototype.forEach.call(box.children, function (c) { c.setAttribute("aria-pressed", c === b ? "true" : "false"); });
          if (on) on();
        }
      });
      box.appendChild(b);
    });
    return box;
  }
  // rows: [[key, label, cls], ...]
  function makeSum(rows) {
    var el = h("div", { class: "panel sum" }), vs = {}, ls = {}, rs = {};
    rows.forEach(function (r) {
      var l = h("span", { class: "l", text: r[1] }), v = h("span", { class: "v", text: "—", "data-o": r[0] });
      var row = h("div", { class: "row" + (r[2] ? " " + r[2] : "") }, l, h("span", { class: "dots" }), v);
      vs[r[0]] = v; ls[r[0]] = l; rs[r[0]] = row; el.appendChild(row);
    });
    return {
      el: el,
      set: function (k, text) { vs[k].textContent = text; },
      label: function (k, text) { ls[k].textContent = text; },
      show: function (k, on) { rs[k].style.display = on ? "" : "none"; }
    };
  }
  function ref(id) {
    return h("details", { class: "ref" }, h("summary", { text: "На чём основан расчёт" }), h("p", { text: D.refs[id] }));
  }
  function btn(text, cls, onclick) { return h("button", { type: "button", class: "btn" + (cls ? " " + cls : ""), text: text, onclick: onclick }); }

  // ---------- сообщения, копирование, отправка ----------
  var toastTimer = 0;
  function toast(text) {
    var t = document.getElementById("toast");
    t.textContent = text; t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("on"); }, 2200);
  }
  function haptic(kind) { try { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(kind || "success"); } catch (e) { } }
  function copy(text, okText) {
    function done() { toast(okText || "Скопировано"); haptic(); }
    function legacy() {
      var ta = h("textarea", { style: "position:fixed;left:-9999px;top:0", readonly: true });
      ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { }
      document.body.removeChild(ta);
      if (ok) done(); else toast("Не получилось скопировать: выделите текст вручную");
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, legacy);
      else legacy();
    } catch (e) { legacy(); }
  }
  var SIGN = "Посчитано в «Инструментах» канала «Смета за лупой»";
  function shareText(body, toolId) {
    var link = APP_LINK + (toolId ? "=" + toolId : "");
    var text = body + "\n\n" + SIGN;
    var url = "https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent(text);
    if (inTG && tg.openTelegramLink && url.length < 3800) {
      try { tg.openTelegramLink(url); return; } catch (e) { }
    }
    copy(text + "\n" + link, inTG ? "Расчёт длинный: скопирован, вставьте его в чат" : "Скопировано: вставьте в чат или заметку");
  }
  function actions(getText, toolId, extra) {
    return h("div", { class: "acts" },
      btn(inTG ? "Отправить в чат" : "Скопировать расчёт", "primary", function () {
        var t = getText();
        if (!t) { toast("Сначала введите данные"); return; }
        shareText(t, toolId);
      }),
      inTG ? btn("Скопировать", "", function () {
        var t = getText();
        if (!t) { toast("Сначала введите данные"); return; }
        copy(t + "\n\n" + SIGN + "\n" + APP_LINK + "=" + toolId);
      }) : null,
      extra || null);
  }
  function openLink(url) {
    if (inTG && tg.openTelegramLink) { try { tg.openTelegramLink(url); return; } catch (e) { } }
    window.open(url, "_blank");
  }
  function openChannel() { openLink(CHANNEL_URL); }

  // ---------- инструменты ----------
  var TOOLS = [];
  function reg(t) { TOOLS.push(t); }
  function tool(id) { for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i]; return null; }
  var vatOptions = D.vatRates.map(function (r) { return [String(r), r === 0 ? "без НДС" : r + " %"]; });

  // ===== Сметчику =====
  reg({
    id: "itog", tab: "smeta", title: "Итог сметы", sub: "От прямых затрат и ФОТ до суммы с НДС",
    render: function (root) {
      var o = st("itog", { pz: "", fot: "", nr: "", sp: "", vrem: "", zim: "", nepred: "", nds: String(D.vatDefault) });
      var sum = makeSum([
        ["pz", "Прямые затраты"], ["nr", "Накладные расходы"], ["sp", "Сметная прибыль"],
        ["smr", "СМР: ПЗ + НР + СП", "sub"],
        ["vrem", "Временные здания и сооружения"], ["zim", "Зимнее удорожание"], ["nepred", "Непредвиденные"],
        ["bez", "Итого без НДС", "sub"], ["nds", "НДС"], ["total", "Всего по смете", "total"]
      ]);
      var warn = h("div", { class: "warn", style: "display:none" });
      function vals() {
        return { pz: N(o.pz), fot: N(o.fot), nrPct: N(o.nr), spPct: N(o.sp), vremPct: N(o.vrem), zimPct: N(o.zim), nepredPct: N(o.nepred), ndsPct: N(o.nds) };
      }
      function update() {
        var v = vals(), r = C.smetaTotal(v);
        sum.set("pz", money(isFinite(r.total) ? v.pz : NaN));
        sum.set("nr", money(r.nr)); sum.set("sp", money(r.sp)); sum.set("smr", money(r.smr));
        sum.set("vrem", money(r.vrem)); sum.set("zim", money(r.zim)); sum.set("nepred", money(r.nepred));
        sum.set("bez", money(r.bezNds)); sum.set("nds", money(r.nds)); sum.set("total", money(r.total));
        sum.label("nds", v.ndsPct > 0 ? "НДС " + pctText(v.ndsPct) : "НДС не начисляется");
        var w = "";
        if (isFinite(v.pz) && isFinite(v.fot) && v.fot > v.pz) w = "ФОТ больше прямых затрат. Проверьте ввод: ФОТ входит в прямые затраты.";
        else if (isFinite(v.pz) && !isFinite(v.fot) && (v.nrPct > 0 || v.spPct > 0)) w = "Введите ФОТ: накладные расходы и сметная прибыль считаются от него.";
        warn.textContent = w; warn.style.display = w ? "" : "none";
      }
      function text() {
        var v = vals(), r = C.smetaTotal(v);
        if (!isFinite(r.total)) return "";
        var L = ["Итог сметы", "Прямые затраты — " + money(v.pz)];
        if (isFinite(v.fot)) L.push("ФОТ — " + money(v.fot));
        if (r.nr) L.push("НР " + pctText(v.nrPct) + " от ФОТ — " + money(r.nr));
        if (r.sp) L.push("СП " + pctText(v.spPct) + " от ФОТ — " + money(r.sp));
        L.push("СМР — " + money(r.smr));
        if (r.vrem) L.push("Временные " + pctText(v.vremPct) + " — " + money(r.vrem));
        if (r.zim) L.push("Зимнее " + pctText(v.zimPct) + " — " + money(r.zim));
        if (r.nepred) L.push("Непредвиденные " + pctText(v.nepredPct) + " — " + money(r.nepred));
        L.push("Итого без НДС — " + money(r.bezNds));
        if (v.ndsPct > 0) L.push("НДС " + pctText(v.ndsPct) + " — " + money(r.nds));
        L.push("Всего — " + money(r.total));
        return L.join("\n");
      }
      var on = { on: update };
      add(root, [
        h("div", { class: "panel form" },
          numField(o, "pz", "Прямые затраты", { unit: "₽", on: update }),
          numField(o, "fot", "Фонд оплаты труда (ФОТ)", { unit: "₽", on: update, hint: "Оплата труда рабочих и машинистов: от неё считают НР и СП" }),
          h("div", { class: "grid2" }, numField(o, "nr", "Накладные расходы", { unit: "%", on: update }), numField(o, "sp", "Сметная прибыль", { unit: "%", on: update })),
          h("div", { class: "grid2" }, numField(o, "vrem", "Временные здания", { unit: "%", on: update, hint: "от СМР" }), numField(o, "zim", "Зимнее удорожание", { unit: "%", on: update, hint: "от СМР с временными" })),
          h("div", { class: "grid2" }, numField(o, "nepred", "Непредвиденные", { unit: "%", on: update, hint: "от итога с зимним" }), selField(o, "nds", "НДС", vatOptions, on))),
        warn, sum.el, ref("itog"),
        actions(text, "itog", btn("Очистить", "quiet", function () { S.t.itog = {}; save(); render(); }))
      ]);
      update();
    }
  });

  reg({
    id: "index", tab: "smeta", title: "Индексы и договор", sub: "Текущие цены, коэффициент договора, НДС",
    render: function (root) {
      var o = st("index", { base: "", idx: "", smeta: "", contract: "", pos: "", sum: "", pct: String(D.vatDefault), mode: "add" });
      var s1 = makeSum([["cur", "В текущих ценах", "total"]]);
      var s2 = makeSum([["k", "Коэффициент договора"], ["drop", "Снижение от сметы"], ["pos", "Сумма с коэффициентом", "total"]]);
      var s3 = makeSum([["net", "Без НДС"], ["nds", "НДС"], ["tot", "С НДС", "total"]]);
      function update() {
        s1.set("cur", money(C.indexCalc({ base: N(o.base), index: N(o.idx) }).current));
        var k = C.contractK({ smeta: N(o.smeta), contract: N(o.contract) });
        s2.set("k", isFinite(k.k) ? C.fmtq(k.k, 6) : "—");
        s2.set("drop", isFinite(k.dropPct) ? C.fmtq(k.dropPct, 2) + NB + "%" : "—");
        s2.label("drop", k.dropPct < 0 ? "Превышение над сметой" : "Снижение от сметы");
        if (k.dropPct < 0) s2.set("drop", C.fmtq(-k.dropPct, 2) + NB + "%");
        var p = N(o.pos);
        s2.set("pos", isFinite(k.k) && isFinite(p) ? money(C.r2(p * k.k)) : "—");
        s2.show("pos", isFinite(p));
        var n = C.ndsSplit({ sum: N(o.sum), pct: N(o.pct), mode: o.mode });
        s3.set("net", money(n.net)); s3.set("nds", money(n.nds)); s3.set("tot", money(n.total));
        s3.label("nds", "НДС " + pctText(N(o.pct)));
      }
      function text() {
        var L = [];
        var cur = C.indexCalc({ base: N(o.base), index: N(o.idx) }).current;
        if (isFinite(cur)) L.push("В текущие цены: " + money(N(o.base)) + " × " + C.fmtq(N(o.idx), 4) + " = " + money(cur));
        var k = C.contractK({ smeta: N(o.smeta), contract: N(o.contract) });
        if (isFinite(k.k)) {
          L.push("Коэффициент договора: " + money(N(o.contract)) + " / " + money(N(o.smeta)) + " = " + C.fmtq(k.k, 6) +
            (k.dropPct >= 0 ? " (снижение " : " (превышение ") + C.fmtq(Math.abs(k.dropPct), 2) + NB + "%)");
          if (isFinite(N(o.pos))) L.push("Сумма с коэффициентом: " + money(N(o.pos)) + " → " + money(C.r2(N(o.pos) * k.k)));
        }
        var n = C.ndsSplit({ sum: N(o.sum), pct: N(o.pct), mode: o.mode });
        if (isFinite(n.total)) L.push("НДС " + pctText(N(o.pct)) + ": без НДС " + money(n.net) + ", НДС " + money(n.nds) + ", всего " + money(n.total));
        return L.length ? ["Индексы и договор"].concat(L).join("\n") : "";
      }
      add(root, [
        h("h3", { class: "part", text: "В текущие цены" }),
        h("div", { class: "panel form" }, h("div", { class: "grid2" },
          numField(o, "base", "В базисных ценах", { unit: "₽", on: update }), numField(o, "idx", "Индекс", { on: update, ph: "8,52" }))),
        s1.el,
        h("h3", { class: "part", text: "Коэффициент договора" }),
        h("div", { class: "panel form" },
          h("div", { class: "grid2" }, numField(o, "smeta", "Сметная стоимость", { unit: "₽", on: update }), numField(o, "contract", "Цена договора", { unit: "₽", on: update })),
          numField(o, "pos", "Пересчитать сумму", { unit: "₽", on: update, hint: "Необязательно: любая сумма из сметы, которую нужно привести к цене договора" })),
        s2.el,
        h("h3", { class: "part", text: "НДС" }),
        h("div", { class: "panel form" },
          seg(o, "mode", [["add", "Начислить сверху"], ["extract", "Выделить из суммы"]], update, "Действие с НДС"),
          h("div", { class: "grid2" }, numField(o, "sum", "Сумма", { unit: "₽", on: update }), selField(o, "pct", "Ставка", vatOptions.filter(function (p) { return p[0] !== "0"; }), { on: update }))),
        s3.el, ref("index"),
        actions(text, "index", btn("Очистить", "quiet", function () { S.t.index = {}; save(); render(); }))
      ]);
      update();
    }
  });

  reg({
    id: "ks", tab: "smeta", title: "Контроль КС-2 и КС-3", sub: "Остаток по договору, зачёт аванса, к оплате",
    render: function (root) {
      var o = st("ks", { contract: "", before: "", period: "", adv: "", advOff: "", offPct: "", ret: "", net: "", nds: "", pct: String(D.vatDefault) });
      var sum = makeSum([
        ["done", "Выполнено с начала работ"], ["pct", "Процент выполнения"], ["remain", "Остаток по договору", "sub"],
        ["offset", "Зачёт аванса за период"], ["advLeft", "Аванс к зачёту дальше", "muted"], ["ret", "Гарантийное удержание"],
        ["pay", "К оплате за период", "total"]
      ]);
      var chk = makeSum([["exp", "НДС должен быть"], ["diff", "Расхождение", "total"]]);
      var warn = h("div", { class: "warn", style: "display:none" });
      function vals() {
        return { contract: N(o.contract), doneBefore: N(o.before), donePeriod: N(o.period), advancePaid: N(o.adv), advanceOffsetBefore: N(o.advOff), advanceOffsetPct: N(o.offPct), retentionPct: N(o.ret) };
      }
      function update() {
        var v = vals(), r = C.ks3(v);
        sum.set("done", money(r.doneTotal));
        sum.set("pct", isFinite(r.pctDone) ? C.fmtq(r.pctDone, 2) + NB + "%" : "—");
        sum.set("remain", money(r.remain));
        sum.set("offset", money(r.offset)); sum.set("ret", money(r.retention)); sum.set("pay", money(r.toPay));
        sum.set("advLeft", money(r.advanceLeft));
        sum.show("advLeft", isFinite(v.advancePaid) && v.advancePaid > 0);
        var w = r.overrun ? "Выполнение больше цены договора на " + money(-r.remain) + ". Проверьте объёмы и дополнительные соглашения." : "";
        warn.textContent = w; warn.style.display = w ? "" : "none";
        var c = C.ndsCheck({ net: N(o.net), nds: N(o.nds), pct: N(o.pct) });
        chk.set("exp", money(c.expected));
        chk.set("diff", isFinite(c.diff) ? (c.diff === 0 ? "нет" : money(c.diff)) : "—");
      }
      function text() {
        var v = vals(), r = C.ks3(v);
        if (!isFinite(r.toPay)) return "";
        var L = ["Контроль КС-2 и КС-3"];
        if (isFinite(v.contract)) L.push("Цена договора — " + money(v.contract));
        L.push("Выполнено за период — " + money(v.donePeriod));
        L.push("С начала работ — " + money(r.doneTotal) + (isFinite(r.pctDone) ? " (" + C.fmtq(r.pctDone, 2) + NB + "%)" : ""));
        if (isFinite(r.remain)) L.push("Остаток по договору — " + money(r.remain));
        if (r.offset) L.push("Зачёт аванса — " + money(r.offset));
        if (r.retention) L.push("Гарантийное удержание — " + money(r.retention));
        L.push("К оплате за период — " + money(r.toPay));
        return L.join("\n");
      }
      add(root, [
        h("div", { class: "panel form" },
          numField(o, "contract", "Цена договора", { unit: "₽", on: update, hint: "Все суммы вводите одинаково: либо с НДС, либо без" }),
          h("div", { class: "grid2" }, numField(o, "before", "Выполнено ранее", { unit: "₽", on: update }), numField(o, "period", "Выполнено за период", { unit: "₽", on: update })),
          h("div", { class: "grid2" }, numField(o, "adv", "Аванс получен", { unit: "₽", on: update }), numField(o, "advOff", "Зачтено ранее", { unit: "₽", on: update })),
          h("div", { class: "grid2" }, numField(o, "offPct", "Зачёт аванса", { unit: "%", on: update, hint: "от выполнения за период" }), numField(o, "ret", "Удержание", { unit: "%", on: update, hint: "гарантийное, по договору" }))),
        warn, sum.el,
        h("h3", { class: "part", text: "Проверка НДС в КС-3" }),
        h("div", { class: "panel form" },
          h("div", { class: "grid2" }, numField(o, "net", "Сумма без НДС", { unit: "₽", on: update }), numField(o, "nds", "НДС в документе", { unit: "₽", on: update })),
          selField(o, "pct", "Ставка", vatOptions.filter(function (p) { return p[0] !== "0"; }), { on: update })),
        chk.el, ref("ks"),
        actions(text, "ks", btn("Очистить", "quiet", function () { S.t.ks = {}; save(); render(); }))
      ]);
      update();
    }
  });

  // ===== ПТО =====
  var AKT = [
    ["Форма и подписи", [
      ["f1", "Акт составлен по форме приложения № 3 к приказу Минстроя № 344/пр, а не по старому шаблону РД-11-02-2006"],
      ["f2", "Подписывают те, кто реально участвовал в освидетельствовании: никто не был в отпуске или на другом объекте"],
      ["f3", "У каждого представителя указаны должность, ФИО и реквизиты документа о полномочиях"],
      ["f4", "У представителей по вопросам строительного контроля — застройщика и подрядчика — указан номер в НРС"],
      ["f5", "Если работы выполнял субподрядчик или к проверке привлечён проектировщик, их представители тоже в акте"]
    ]],
    ["Пункты акта", [
      ["p1", "Пункт 1: работы названы конкретно — конструкция, оси, отметки"],
      ["p2", "Пункт 2: указаны шифр, раздел, номера листов и изменения, а не «по проекту»"],
      ["p3", "Пункт 3: у каждого материала документ о качестве с номером и датой, а не «паспорт б/н»"],
      ["p4", "Пункт 4: исполнительные схемы и протоколы испытаний перечислены поимённо"],
      ["p5", "Пункт 5: даты начала и окончания работ совпадают с общим журналом работ"],
      ["p6", "Пункт 6: названы конкретные нормативные документы и разделы проекта"],
      ["p7", "Пункт 7: последующие работы и место названы конкретно, а не «всех»"]
    ]],
    ["Даты и приложения", [
      ["d1", "Дата акта не раньше даты окончания работ"],
      ["d2", "Акт подписан до начала последующих работ: скрытое ещё можно осмотреть"],
      ["d3", "Приложения перечислены и совпадают с документами из пункта 4; для бумажного акта указано число экземпляров"]
    ]]
  ];
  reg({
    id: "aktcheck", tab: "pto", title: "Проверка акта перед подписью", sub: "15 вопросов к АОСР, из-за которых его возвращают",
    render: function (root) {
      var o = st("aktcheck", { done: {} });
      var total = 0; AKT.forEach(function (g) { total += g[1].length; });
      var count = h("b"), bar = h("i");
      function update() {
        var n = 0; AKT.forEach(function (g) { g[1].forEach(function (it) { if (o.done[it[0]]) n++; }); });
        count.textContent = n + " из " + total;
        bar.style.width = (n / total * 100) + "%";
      }
      function text() {
        var miss = [];
        AKT.forEach(function (g) { g[1].forEach(function (it) { if (!o.done[it[0]]) miss.push("— " + it[1]); }); });
        if (!miss.length) return "АОСР проверен по списку: все " + total + " пунктов отмечены.";
        return "Проверка АОСР перед подписью. Осталось проверить или исправить:\n" + miss.join("\n");
      }
      add(root, [
        h("div", { class: "progress" }, h("span", { text: "Отмечено" }), count),
        h("div", { class: "meter" }, bar)
      ]);
      AKT.forEach(function (g) {
        add(root, h("h3", { class: "part", text: g[0] }));
        var p = h("div", { class: "panel" });
        g[1].forEach(function (it) {
          var cb = h("input", { type: "checkbox", "data-c": it[0], onchange: function () { if (cb.checked) o.done[it[0]] = 1; else delete o.done[it[0]]; save(); update(); } });
          cb.checked = !!o.done[it[0]];
          p.appendChild(h("label", { class: "check" }, cb, h("span", { text: it[1] })));
        });
        add(root, p);
      });
      add(root, [ref("aktcheck"),
        h("div", { class: "acts" },
          btn(inTG ? "Отправить, что осталось" : "Скопировать, что осталось", "primary", function () { shareText(text(), "aktcheck"); }),
          btn("Снять все отметки", "quiet", function () { o.done = {}; save(); render(); }))]);
      update();
    }
  });

  // fb — запасной путь, пока сервер не выдаёт документ: {cap, text, label, url}
  function lockedTool(id, title, sub, lead, steps, openLabel, fb, direct) {
    reg({
      id: id, tab: "pto", title: title, sub: sub, locked: true, offCap: fb ? fb.cap : "",
      render: function (root) {
        if (!DOCS[id] && fb) {
          add(root, h("div", { class: "panel locked" }, h("p", { text: lead }), h("p", { text: fb.text })));
          add(root, h("div", { class: "acts" },
            btn(fb.label, "primary", function () { openLink(fb.url); }),
            btn("Подписаться на канал", "", openChannel)));
          return;
        }
        var box = h("div", { class: "panel locked" }, h("p", { text: lead }), h("ol", null, steps.map(function (s) { return h("li", { text: s }); })));
        add(root, box);
        if (!DOCS[id]) {
          add(root, h("div", { class: "warn", text: "Сервер документов сейчас обновляется, поэтому раздел временно недоступен. Когда он вернётся, сообщим в канале." }));
          add(root, h("div", { class: "acts" }, btn("Подписаться на канал", "primary", openChannel)));
        } else if (direct) {
          add(root, h("div", { class: "acts" },
            btn(openLabel, "primary", function () { openLink(direct); }),
            btn("Подписаться на канал", "", openChannel)));
          add(root, h("p", { class: "note", text: "Генератор откроется отдельным окном. Первое открытие может занять до минуты: сервер документов просыпается." }));
        } else if (inTG && launchHash) {
          add(root, h("div", { class: "acts" },
            btn(openLabel, "primary", function () { location.href = DOCS_URL + launchHash; }),
            btn("Подписаться на канал", "", openChannel)));
          add(root, h("p", { class: "note", text: "Первое открытие может занять до минуты: сервер документов просыпается. Чтобы вернуться к инструментам, закройте окно и откройте приложение снова." }));
        } else {
          add(root, h("div", { class: "acts" },
            h("a", { class: "btn primary", href: "https://t.me/" + BOT, target: "_blank", rel: "noopener", text: "Открыть бота в Telegram" }),
            btn("Подписаться на канал", "", openChannel)));
          add(root, h("p", { class: "note", text: "Документы выдаёт бот: он проверяет подписку на канал, поэтому этот раздел работает только внутри Telegram." }));
        }
      }
    });
  }
  lockedTool("aosr", "Генератор АОСР", "Word с актами и реестром по форме 344/пр",
    "Акты освидетельствования скрытых работ по форме приказа Минстроя № 344/пр. Бесплатно для подписчиков канала «Смета за лупой».",
    ["Один раз вносите объект, стороны и подписантов.", "На каждый акт — работы, проект, материалы, даты.", "В чат с ботом приходит Word: каждый акт на своём листе и реестр исполнительной документации."],
    "Открыть генератор", null, AOSR_APP);
  lockedTool("gsn", "Чек-лист «Завтра ГСН»", "PDF: что должно лежать на объекте к проверке",
    "Что должно лежать на объекте к проверке госстройнадзора: документы заказчика, журналы, исполнительная, организация работ и самопроверка на расхождения. Бесплатно для подписчиков канала.",
    ["Откройте страницу документов.", "Нажмите «Получить чек-лист» вверху страницы.", "PDF придёт в чат с ботом."],
    "Открыть страницу документов",
    { cap: "PDF — в комментариях канала",
      text: "Бот начнёт присылать чек-лист после обновления сервера. Пока PDF лежит в канале — в комментариях под серией 3 «Свои».",
      label: "Открыть пост с чек-листом", url: GSN_POST });

  // ===== Инженеру =====
  var METAL_KINDS = [
    ["rebar", "Арматура"], ["angle", "Уголок равнополочный"], ["channel", "Швеллер"], ["ibeam", "Двутавр"],
    ["tubeSq", "Труба профильная квадратная"], ["tubeRect", "Труба профильная прямоугольная"], ["pipe", "Труба круглая"],
    ["sheet", "Лист"], ["strip", "Полоса"], ["round", "Круг"], ["square", "Квадрат"]
  ];
  function names(list) { return list.map(function (r) { return [r.name, r.name]; }); }
  function tons(kg) { return isFinite(kg) ? C.fmtq(kg / 1000, 3) + NB + "т" : "—"; }
  function specPanel(items, rowView, onDelete, emptyText) {
    if (!items.length) return h("div", { class: "panel empty", text: emptyText });
    var p = h("div", { class: "panel spec" });
    items.forEach(function (it, i) {
      var v = rowView(it, i);
      p.appendChild(h("div", { class: "srow" },
        h("span", { class: "n", text: String(i + 1) }),
        h("span", { class: "nm" }, v[0], v[1] ? h("small", { text: v[1] }) : null),
        h("span", { class: "m", text: v[2] }),
        h("button", { type: "button", class: "x", "aria-label": "Удалить позицию " + (i + 1), svg: ICON.x, onclick: function () { onDelete(i); } })));
    });
    return p;
  }

  reg({
    id: "metal", tab: "eng", title: "Металл: спецификация и вес", sub: "Арматура, прокат, трубы, лист — с итогом в тоннах",
    render: function (root) {
      var o = st("metal", { kind: "rebar", d: "12", name_angle: "50×5", name_channel: "16", name_ibeam: "20", name_tubeSq: "60×60×3", name_tubeRect: "60×40×3", D: "", s: "", t: "", a: "", b: "", sd: "", sa: "", sb: "", st: "", len: "", qty: "", items: [], reserve: "" });
      var sizes = h("div", { class: "slot" }), preview = makeSum([["unit", "Масса 1 м"], ["tot", "Позиция всего", "total"]]);
      var listBox = h("div"), totals = makeSum([["sum", "Итого"], ["res", "С запасом", "total"]]);
      function cur() {
        var k = o.kind, p = { kind: k }, label = "";
        if (k === "rebar") { p.d = N(o.d); label = "Арматура Ø" + C.fmtq(p.d, 1); }
        else if (k === "round") { p.d = N(o.sd); label = "Круг Ø" + C.fmtq(p.d, 1); }
        else if (k === "square") { p.a = N(o.sa); label = "Квадрат " + C.fmtq(p.a, 1); }
        else if (k === "strip") { p.b = N(o.sb); p.t = N(o.st); label = "Полоса " + C.fmtq(p.b, 1) + "×" + C.fmtq(p.t, 1); }
        else if (k === "sheet") { p.t = N(o.t); p.a = N(o.a); p.b = N(o.b); label = "Лист " + C.fmtq(p.t, 1) + " мм, " + C.fmtq(p.a, 3) + "×" + C.fmtq(p.b, 3) + " м"; }
        else if (k === "pipe") { p.D = N(o.D); p.s = N(o.s); label = "Труба " + C.fmtq(p.D, 1) + "×" + C.fmtq(p.s, 1); }
        else {
          p.name = o["name_" + k];
          label = ({ angle: "Уголок ", channel: "Швеллер ", ibeam: "Двутавр ", tubeSq: "Труба профильная ", tubeRect: "Труба профильная " })[k] + p.name;
        }
        var unit = C.metalUnitMass(p), isSheet = k === "sheet";
        var len = isSheet ? 1 : N(o.len), qty = isFinite(N(o.qty)) ? N(o.qty) : 1;
        return { label: label, unit: unit, length: len, qty: qty, sheet: isSheet, total: unit * len * qty };
      }
      function drawSizes() {
        sizes.textContent = "";
        var k = o.kind, on = { on: update }, f;
        if (k === "rebar") f = selField(o, "d", "Диаметр, мм", D.rebar.map(function (r) { return [String(r.d), "Ø" + C.fmtq(r.d, 1)]; }), on);
        else if (k === "round") f = numField(o, "sd", "Диаметр", { unit: "мм", on: update });
        else if (k === "square") f = numField(o, "sa", "Сторона", { unit: "мм", on: update });
        else if (k === "strip") f = h("div", { class: "grid2" }, numField(o, "sb", "Ширина", { unit: "мм", on: update }), numField(o, "st", "Толщина", { unit: "мм", on: update }));
        else if (k === "sheet") f = h("div", { class: "grid3" }, numField(o, "t", "Толщина", { unit: "мм", on: update }), numField(o, "a", "Ширина", { unit: "м", on: update, ph: "1,5" }), numField(o, "b", "Длина", { unit: "м", on: update, ph: "6" }));
        else if (k === "pipe") f = h("div", { class: "grid2" }, numField(o, "D", "Наружный диаметр", { unit: "мм", on: update }), numField(o, "s", "Стенка", { unit: "мм", on: update }));
        else f = selField(o, "name_" + k, k === "channel" ? "Номер (серии У и П)" : k === "ibeam" ? "Номер" : "Размер, мм", names(D[k]), on);
        add(sizes, f);
        lenField.style.display = k === "sheet" ? "none" : "";
      }
      function update() {
        var c = cur();
        preview.label("unit", c.sheet ? "Масса листа" : "Масса 1 м");
        preview.set("unit", q(c.unit, 3, "кг"));
        preview.set("tot", q(c.total, 2, "кг"));
        addBtn.disabled = !(isFinite(c.total) && c.total > 0);
      }
      function drawList() {
        listBox.textContent = "";
        add(listBox, specPanel(o.items, function (it) {
          return [it.label, it.sheet ? C.fmtq(it.qty, 2) + " шт" : C.fmtq(it.length, 3) + " м × " + C.fmtq(it.qty, 2) + " шт", q(it.unit * it.length * it.qty, 1, "кг")];
        }, function (i) { o.items.splice(i, 1); save(); drawList(); }, "Спецификация пуста. Выберите прокат, укажите длину и количество и добавьте позицию."));
        var t = C.specTotal(o.items, N(o.reserve));
        totals.set("sum", o.items.length ? q(t.sum, 1, "кг") + " = " + tons(t.sum) : "—");
        totals.set("res", o.items.length ? q(t.sumReserve, 1, "кг") + " = " + tons(t.sumReserve) : "—");
        totals.label("res", "С запасом " + pctText(N(o.reserve)));
        totals.show("res", N(o.reserve) > 0);
      }
      function text() {
        if (!o.items.length) return "";
        var t = C.specTotal(o.items, N(o.reserve));
        var L = ["Спецификация металла"];
        o.items.forEach(function (it, i) {
          L.push((i + 1) + ". " + it.label + (it.sheet ? " — " + C.fmtq(it.qty, 2) + " шт" : " — " + C.fmtq(it.length, 3) + " м × " + C.fmtq(it.qty, 2) + " шт") + " — " + q(t.rows[i], 1, "кг"));
        });
        L.push("Итого: " + q(t.sum, 1, "кг") + " (" + tons(t.sum) + ")");
        if (N(o.reserve) > 0) L.push("С запасом " + pctText(N(o.reserve)) + ": " + q(t.sumReserve, 1, "кг") + " (" + tons(t.sumReserve) + ")");
        return L.join("\n");
      }
      var lenField = numField(o, "len", "Длина одной штуки", { unit: "м", on: update, ph: "11,7" });
      var addBtn = btn("Добавить в спецификацию", "add", function () {
        var c = cur();
        if (!(isFinite(c.total) && c.total > 0)) return;
        o.items.push({ label: c.label, unit: C.rN(c.unit, 4), length: c.length, qty: c.qty, sheet: c.sheet });
        save(); drawList(); haptic(); toast("Позиция добавлена");
      });
      add(root, [
        h("div", { class: "panel form" },
          selField(o, "kind", "Вид проката", METAL_KINDS, { on: function () { drawSizes(); update(); } }),
          sizes,
          h("div", { class: "grid2" }, lenField, numField(o, "qty", "Количество", { unit: "шт", on: update, ph: "1" }))),
        preview.el, addBtn,
        h("h3", { class: "part", text: "Спецификация" }), listBox,
        h("div", { class: "panel form" }, numField(o, "reserve", "Запас на отходы", { unit: "%", on: drawList })),
        totals.el, ref("metal"),
        actions(text, "metal", btn("Очистить спецификацию", "quiet", function () { o.items = []; save(); drawList(); }))
      ]);
      drawSizes(); update(); drawList();
    }
  });

  reg({
    id: "beton", tab: "eng", title: "Бетон", sub: "Объём плит, лент, колонн и число миксеров",
    render: function (root) {
      var o = st("beton", { kind: "slab", a: "", b: "", h: "", len: "", n: "", d: "", v: "", items: [], reserve: "", mixer: "9" });
      var KINDS = [["slab", "Плита"], ["strip", "Лента или балка"], ["colRect", "Колонны прямоугольные"], ["colRound", "Колонны круглые"], ["custom", "Свой объём"]];
      var fields = h("div", { class: "slot" }), preview = makeSum([["v", "Объём элемента", "total"]]);
      var listBox = h("div"), totals = makeSum([["sum", "Всего бетона"], ["res", "С запасом"], ["mix", "Миксеров", "total"]]);
      function cur() {
        var k = o.kind, p = { kind: k }, label;
        if (k === "slab") { p.a = N(o.a); p.b = N(o.b); p.h = N(o.h); label = "Плита " + C.fmtq(p.a) + "×" + C.fmtq(p.b) + "×" + C.fmtq(p.h) + " м"; }
        else if (k === "strip") { p.length = N(o.len); p.b = N(o.b); p.h = N(o.h); label = "Лента " + C.fmtq(p.length) + " м, сечение " + C.fmtq(p.b) + "×" + C.fmtq(p.h) + " м"; }
        else if (k === "colRect") { p.n = isFinite(N(o.n)) ? N(o.n) : 1; p.a = N(o.a); p.b = N(o.b); p.h = N(o.h); label = "Колонны " + C.fmtq(p.a) + "×" + C.fmtq(p.b) + " м, высота " + C.fmtq(p.h) + " м, " + C.fmtq(p.n) + " шт"; }
        else if (k === "colRound") { p.n = isFinite(N(o.n)) ? N(o.n) : 1; p.d = N(o.d); p.h = N(o.h); label = "Колонны Ø" + C.fmtq(p.d) + " м, высота " + C.fmtq(p.h) + " м, " + C.fmtq(p.n) + " шт"; }
        else { p.v = N(o.v); label = "Свой объём"; }
        return { label: label, v: C.concreteVolume(p) };
      }
      function drawFields() {
        fields.textContent = "";
        var k = o.kind;
        function F(key, lab, ph) { return numField(o, key, lab, { unit: "м", on: update, ph: ph }); }
        if (k === "slab") add(fields, h("div", { class: "grid3" }, F("a", "Длина"), F("b", "Ширина"), F("h", "Толщина", "0,3")));
        else if (k === "strip") add(fields, h("div", { class: "grid3" }, F("len", "Длина по оси"), F("b", "Ширина", "0,4"), F("h", "Высота", "0,6")));
        else if (k === "colRect") add(fields, [h("div", { class: "grid3" }, F("a", "Сторона a", "0,4"), F("b", "Сторона b", "0,4"), F("h", "Высота", "3")), numField(o, "n", "Количество", { unit: "шт", on: update, ph: "1" })]);
        else if (k === "colRound") add(fields, h("div", { class: "grid3" }, F("d", "Диаметр", "0,5"), F("h", "Высота", "3"), numField(o, "n", "Количество", { unit: "шт", on: update, ph: "1" })));
        else add(fields, numField(o, "v", "Объём", { unit: "м³", on: update }));
      }
      function update() {
        var c = cur();
        preview.set("v", q(c.v, 3, "м³"));
        addBtn.disabled = !isFinite(c.v);
      }
      function drawList() {
        listBox.textContent = "";
        add(listBox, specPanel(o.items, function (it) { return [it.label, "", q(it.v, 2, "м³")]; },
          function (i) { o.items.splice(i, 1); save(); drawList(); }, "Элементов пока нет. Задайте размеры и добавьте элемент: объёмы сложатся."));
        var sum = 0; o.items.forEach(function (it) { sum += it.v; });
        var m = C.mixers(sum, N(o.reserve), N(o.mixer));
        totals.set("sum", o.items.length ? q(sum, 2, "м³") : "—");
        totals.set("res", q(m.withReserve, 2, "м³"));
        totals.label("res", "С запасом " + pctText(N(o.reserve)));
        totals.show("res", N(o.reserve) > 0);
        totals.set("mix", isFinite(m.count) ? String(m.count) : "—");
        totals.label("mix", "Миксеров по " + (isFinite(N(o.mixer)) ? C.fmtq(N(o.mixer)) : "—") + " м³");
      }
      function text() {
        if (!o.items.length) return "";
        var sum = 0, L = ["Бетон"];
        o.items.forEach(function (it, i) { sum += it.v; L.push((i + 1) + ". " + it.label + " — " + q(it.v, 2, "м³")); });
        var m = C.mixers(sum, N(o.reserve), N(o.mixer));
        L.push("Всего: " + q(sum, 2, "м³"));
        if (N(o.reserve) > 0) L.push("С запасом " + pctText(N(o.reserve)) + ": " + q(m.withReserve, 2, "м³"));
        if (isFinite(m.count)) L.push("Миксеров по " + C.fmtq(N(o.mixer)) + " м³: " + m.count);
        return L.join("\n");
      }
      var addBtn = btn("Добавить элемент", "add", function () {
        var c = cur(); if (!isFinite(c.v)) return;
        o.items.push({ label: c.label, v: C.rN(c.v, 4) }); save(); drawList(); haptic(); toast("Элемент добавлен");
      });
      add(root, [
        h("div", { class: "panel form" }, selField(o, "kind", "Элемент", KINDS, { on: function () { drawFields(); update(); } }), fields),
        preview.el, addBtn,
        h("h3", { class: "part", text: "Элементы" }), listBox,
        h("div", { class: "panel form" }, h("div", { class: "grid2" }, numField(o, "reserve", "Запас", { unit: "%", on: drawList }), numField(o, "mixer", "Объём миксера", { unit: "м³", on: drawList, ph: "9" }))),
        totals.el, ref("beton"),
        actions(text, "beton", btn("Очистить список", "quiet", function () { o.items = []; save(); drawList(); }))
      ]);
      drawFields(); update(); drawList();
    }
  });

  reg({
    id: "kirpich", tab: "eng", title: "Кирпич", sub: "Количество кирпича и раствора по стенам",
    render: function (root) {
      var o = st("kirpich", { brick: "1nf", th: "2", jv: "10", jh: "12", len: "", hgt: "", open: "", items: [], reserve: "5" });
      var thBox = h("div", { class: "slot" }), preview = makeSum([["per", "На 1 м² стены"], ["cnt", "Кирпича в стене", "total"]]);
      var listBox = h("div"), totals = makeSum([["area", "Площадь стен"], ["vol", "Объём кладки"], ["mortar", "Раствор"], ["cnt", "Кирпича"], ["res", "С запасом", "total"]]);
      function brickDef(id) { for (var i = 0; i < D.brick.length; i++) if (D.brick[i].id === id) return D.brick[i]; return D.brick[0]; }
      function thName(w) { for (var i = 0; i < D.wallThickness.length; i++) if (D.wallThickness[i].wythes === w) return D.wallThickness[i].name.toLowerCase(); return ""; }
      function calc(it) {
        var b = brickDef(it.brick);
        return C.brick({ length: it.len, height: it.hgt, openings: it.open, wythes: it.wythes, l: b.l, w: b.w, h: b.h, jointV: it.jv, jointH: it.jh, reservePct: 0 });
      }
      function cur() {
        return { brick: o.brick, wythes: parseInt(o.th, 10) || 1, jv: isFinite(N(o.jv)) ? N(o.jv) : 10, jh: isFinite(N(o.jh)) ? N(o.jh) : 12, len: N(o.len), hgt: N(o.hgt), open: isFinite(N(o.open)) ? N(o.open) : 0 };
      }
      function drawTh() {
        thBox.textContent = "";
        var b = brickDef(o.brick), jv = isFinite(N(o.jv)) ? N(o.jv) : 10;
        var list = D.wallThickness.filter(function (t) { return t.wythes === 1 || C.isModular(b.l, b.w, jv); });
        var opts = list.map(function (t) { return [String(t.wythes), t.name + " — " + C.wallThicknessMm(t.wythes, b.l, b.w, jv) + " мм"]; });
        add(thBox, selField(o, "th", "Толщина стены", opts, { on: update, hint: list.length === 1 ? "Для этого формата считаем только кладку в полкирпича (облицовку)" : "" }));
      }
      function update() {
        var c = cur(), r = calc(c);
        preview.set("per", isFinite(r.perM2) ? C.fmtq(r.perM2, 1) + " шт" : "—");
        preview.set("cnt", isFinite(r.count) ? C.fmtq(r.count, 0) + " шт" : "—");
        addBtn.disabled = !isFinite(r.count);
      }
      function sums() {
        var a = 0, v = 0, m = 0, exact = 0;
        o.items.forEach(function (it) { var r = calc(it); if (isFinite(r.area)) { a += r.area; v += r.volume; m += r.mortar; exact += r.area * r.perM2; } });
        return { area: a, volume: v, mortar: m, count: Math.ceil(exact - 1e-9), reserve: Math.ceil(exact * (1 + (isFinite(N(o.reserve)) ? N(o.reserve) : 0) / 100) - 1e-9) };
      }
      function wallLabel(it) { return "Стена " + C.fmtq(it.len) + "×" + C.fmtq(it.hgt) + " м, " + thName(it.wythes); }
      function drawList() {
        listBox.textContent = "";
        add(listBox, specPanel(o.items, function (it) {
          var r = calc(it), b = brickDef(it.brick);
          return [wallLabel(it), b.name.split(" — ")[0] + (it.open ? ", проёмы " + C.fmtq(it.open) + " м²" : ""), isFinite(r.count) ? C.fmtq(r.count, 0) + " шт" : "—"];
        }, function (i) { o.items.splice(i, 1); save(); drawList(); }, "Стен пока нет. Задайте размеры и добавьте стену: количество сложится."));
        var s = sums(), has = o.items.length > 0;
        totals.set("area", has ? q(s.area, 2, "м²") : "—"); totals.set("vol", has ? q(s.volume, 2, "м³") : "—");
        totals.set("mortar", has ? q(s.mortar, 2, "м³") : "—"); totals.set("cnt", has ? C.fmtq(s.count, 0) + " шт" : "—");
        totals.set("res", has ? C.fmtq(s.reserve, 0) + " шт" : "—");
        totals.label("res", "С запасом " + pctText(N(o.reserve)));
        totals.show("res", N(o.reserve) > 0);
      }
      function text() {
        if (!o.items.length) return "";
        var s = sums(), L = ["Кирпич"];
        o.items.forEach(function (it, i) {
          var r = calc(it), b = brickDef(it.brick);
          L.push((i + 1) + ". " + wallLabel(it) + ", " + b.name.split(" — ")[0].toLowerCase() + (it.open ? ", проёмы " + C.fmtq(it.open) + " м²" : "") + " — " + C.fmtq(r.count, 0) + " шт");
        });
        L.push("Площадь стен: " + q(s.area, 2, "м²") + ", кладка: " + q(s.volume, 2, "м³"));
        L.push("Кирпича: " + C.fmtq(s.count, 0) + " шт" + (N(o.reserve) > 0 ? ", с запасом " + pctText(N(o.reserve)) + ": " + C.fmtq(s.reserve, 0) + " шт" : ""));
        L.push("Раствор: " + q(s.mortar, 2, "м³") + " (по геометрии, без потерь)");
        return L.join("\n");
      }
      var addBtn = btn("Добавить стену", "add", function () {
        var c = cur(); if (!isFinite(calc(c).count)) return;
        o.items.push(c); save(); drawList(); haptic(); toast("Стена добавлена");
      });
      add(root, [
        h("div", { class: "panel form" },
          selField(o, "brick", "Кирпич", D.brick.map(function (b) { return [b.id, b.name]; }), { on: function () { drawTh(); update(); } }),
          thBox,
          h("div", { class: "grid3" }, numField(o, "len", "Длина стены", { unit: "м", on: update }), numField(o, "hgt", "Высота", { unit: "м", on: update }), numField(o, "open", "Проёмы", { unit: "м²", on: update })),
          h("div", { class: "grid2" }, numField(o, "jh", "Шов горизонтальный", { unit: "мм", on: update, ph: "12" }), numField(o, "jv", "Шов вертикальный", { unit: "мм", on: function () { drawTh(); update(); }, ph: "10" }))),
        preview.el, addBtn,
        h("h3", { class: "part", text: "Стены" }), listBox,
        h("div", { class: "panel form" }, numField(o, "reserve", "Запас на бой и подрезку", { unit: "%", on: drawList })),
        totals.el, ref("kirpich"),
        actions(text, "kirpich", btn("Очистить список", "quiet", function () { o.items = []; save(); drawList(); }))
      ]);
      drawTh(); update(); drawList();
    }
  });

  reg({
    id: "elektro", tab: "eng", title: "Электрика и кабель", sub: "Ток, сечение, потери напряжения, спецификация кабеля",
    render: function (root) {
      var o = st("elektro", {
        view: "load", know: "p", p: "", i: "", ph: "3", u3: "400", u1: "230", cos: "0,9", mat: "cu", lay: "air", open: "no",
        di: "", dl: "", ds: "2.5", dmat: "cu", dph: "3", du: "", dcos: "0,9", rho: "",
        mark: "", clen: "", lines: "1", cres: "", items: []
      });
      var body = h("div");
      function U() { return o.ph === "3" ? N(o.u3) : N(o.u1); }
      function loadCurrent() {
        return o.know === "i" ? N(o.i) : C.current({ pKw: N(o.p), u: U(), cos: N(o.cos), phases: o.ph === "3" ? 3 : 1 });
      }
      function viewLoad() {
        var sum = makeSum([["i", "Расчётный ток"], ["s", "Сечение жилы", "total"], ["a", "Допустимый ток", "muted"]]);
        var note = h("div", { class: "note" }), src = h("div", { class: "slot" });
        function cores() { return o.open === "yes" ? 1 : (o.ph === "3" ? 3 : 2); }
        function update() {
          var i = loadCurrent(), lay = o.open === "yes" ? "air" : o.lay;
          var pick = C.pickSection({ i: i, material: o.mat, laying: lay, cores: cores() });
          sum.set("i", q(i, 2, "А"));
          sum.set("s", pick ? C.fmtq(pick.s, 1) + NB + "мм²" : "—");
          sum.set("a", pick ? pick.a + NB + "А" : "—");
          var colName = cores() === 1 ? "одножильные, открыто в воздухе" : (cores() === 2 ? "двухжильные" : "трёхжильные") + (lay === "air" ? ", в воздухе" : ", в земле");
          note.textContent = !isFinite(i) ? "" : pick
            ? "Колонка таблицы: " + colName + ". Защитный и нулевой рабочий проводники в число жил не входят. Сечение проверьте ещё по автомату защиты и потерям напряжения."
            : "Ток больше значений таблицы для этой прокладки. Нужны параллельные кабели или расчёт по другим таблицам ПУЭ.";
        }
        function drawSrc() {
          src.textContent = "";
          if (o.know === "p") {
            add(src, [
              h("div", { class: "grid2" }, numField(o, "p", "Мощность", { unit: "кВт", on: update }), numField(o, "cos", "cos φ", { on: update, ph: "0,9" })),
              h("div", { class: "grid2" },
                h("div", { class: "f" }, h("span", { class: "lab", text: "Сеть" }), seg(o, "ph", [["1", "1 фаза"], ["3", "3 фазы"]], function () { drawSrc(); update(); }, "Число фаз")),
                o.ph === "3" ? numField(o, "u3", "Напряжение", { unit: "В", on: update, ph: "400" }) : numField(o, "u1", "Напряжение", { unit: "В", on: update, ph: "230" }))
            ]);
          } else {
            add(src, h("div", { class: "grid2" }, numField(o, "i", "Ток", { unit: "А", on: update }),
              h("div", { class: "f" }, h("span", { class: "lab", text: "Сеть" }), seg(o, "ph", [["1", "1 фаза"], ["3", "3 фазы"]], update, "Число фаз"))));
          }
        }
        add(body, [
          h("div", { class: "panel form" },
            seg(o, "know", [["p", "Знаю мощность"], ["i", "Знаю ток"]], function () { drawSrc(); update(); }, "Что известно"),
            src,
            h("div", { class: "grid2" },
              selField(o, "mat", "Жилы", [["cu", "Медь"], ["al", "Алюминий"]], { on: update }),
              selField(o, "lay", "Прокладка", [["air", "В воздухе"], ["ground", "В земле"]], { on: update })),
            selField(o, "open", "Кабель", [["no", "Многожильный"], ["yes", "Одножильные, открыто в воздухе"]], { on: update })),
          sum.el, note
        ]);
        drawSrc(); update();
        return function () {
          var i = loadCurrent(), pick = C.pickSection({ i: i, material: o.mat, laying: o.open === "yes" ? "air" : o.lay, cores: cores() });
          if (!isFinite(i)) return "";
          var L = ["Ток и сечение кабеля"];
          if (o.know === "p") L.push("Мощность " + q(N(o.p), 2, "кВт") + ", " + (o.ph === "3" ? "3 фазы" : "1 фаза") + ", " + q(U(), 0, "В") + ", cos φ " + C.fmtq(N(o.cos), 2));
          L.push("Расчётный ток — " + q(i, 2, "А"));
          if (pick) L.push("Сечение — " + C.fmtq(pick.s, 1) + " мм², " + (o.mat === "cu" ? "медь" : "алюминий") + " (допустимый ток " + pick.a + " А, ПУЭ табл. " + (o.mat === "cu" ? "1.3.6" : "1.3.7") + ")");
          return L.join("\n");
        };
      }
      function viewDrop() {
        var sum = makeSum([["dv", "Потери напряжения"], ["pct", "В процентах", "total"]]);
        var note = h("div", { class: "note" });
        if (!o.di) { var li = loadCurrent(); if (isFinite(li)) o.di = C.fmtq(li, 2).replace(/\u00a0/g, ""); }
        function uDef() { return o.dph === "3" ? 400 : 230; }
        function vals() {
          return { i: N(o.di), lengthM: N(o.dl), s: N(o.ds), material: o.dmat, phases: o.dph === "3" ? 3 : 1, cos: isFinite(N(o.dcos)) ? N(o.dcos) : 1, u: isFinite(N(o.du)) ? N(o.du) : uDef(), rho: N(o.rho) };
        }
        function update() {
          var r = C.voltageDrop(vals());
          sum.set("dv", q(r.dv, 2, "В")); sum.set("pct", isFinite(r.pct) ? C.fmtq(r.pct, 2) + NB + "%" : "—");
          note.textContent = !isFinite(r.pct) ? "" : r.pct <= 3 ? "Укладывается в ориентир 3 % для освещения и 5 % для прочих электроприёмников."
            : r.pct <= 5 ? "Больше 3 % (ориентир для освещения), но в пределах 5 % для прочих электроприёмников."
              : "Больше 5 %. Обычно увеличивают сечение или сокращают длину линии.";
        }
        var secs = D.sections.cu.map(function (s) { return [String(s), C.fmtq(s, 1) + " мм²"]; });
        add(body, [
          h("div", { class: "panel form" },
            h("div", { class: "grid2" }, numField(o, "di", "Ток", { unit: "А", on: update }), numField(o, "dl", "Длина линии", { unit: "м", on: update })),
            h("div", { class: "grid2" }, selField(o, "ds", "Сечение", secs, { on: update }), selField(o, "dmat", "Жилы", [["cu", "Медь"], ["al", "Алюминий"]], { on: update })),
            h("div", { class: "grid2" },
              h("div", { class: "f" }, h("span", { class: "lab", text: "Сеть" }), seg(o, "dph", [["1", "1 фаза"], ["3", "3 фазы"]], update, "Число фаз")),
              numField(o, "du", "Напряжение", { unit: "В", on: update, ph: "230 / 400" })),
            h("div", { class: "grid2" }, numField(o, "dcos", "cos φ", { on: update, ph: "0,9" }),
              numField(o, "rho", "ρ, Ом·мм²/м", { on: update, ph: "0,0175 / 0,028" }))),
          sum.el, note,
          h("p", { class: "note", text: "Если напряжение и ρ не заполнены, берём 230 или 400 В и ρ при 20 °C: медь 0,0175, алюминий 0,028. Реактивное сопротивление не учитывается." })
        ]);
        update();
        return function () {
          var v = vals(), r = C.voltageDrop(v);
          if (!isFinite(r.pct)) return "";
          return ["Потери напряжения", "Ток " + q(v.i, 2, "А") + ", линия " + q(v.lengthM, 1, "м") + ", " + C.fmtq(v.s, 1) + " мм², " + (v.material === "cu" ? "медь" : "алюминий") + ", " + (v.phases === 3 ? "3 фазы" : "1 фаза") + ", " + q(v.u, 0, "В"),
            "Потери — " + q(r.dv, 2, "В") + " (" + C.fmtq(r.pct, 2) + " %)"].join("\n");
        };
      }
      function viewSpec() {
        var listBox = h("div"), totals = h("div");
        function drawList() {
          listBox.textContent = "";
          add(listBox, specPanel(o.items, function (it) {
            var m = it.length * it.lines * (1 + (it.reservePct || 0) / 100);
            return [it.mark, C.fmtq(it.length, 1) + " м × " + C.fmtq(it.lines, 0) + (it.reservePct ? ", запас " + C.fmtq(it.reservePct, 1) + " %" : ""), q(m, 1, "м")];
          }, function (i) { o.items.splice(i, 1); save(); drawList(); }, "Позиций пока нет. Введите марку и длину трассы и добавьте позицию: одинаковые марки сложатся."));
          totals.textContent = "";
          var sp = C.cableSpec(o.items);
          if (sp.byMark.length) {
            var rows = sp.byMark.map(function (m, i) { return ["m" + i, m.mark]; });
            rows.push(["total", "Всего кабеля", "total"]);
            var sum = makeSum(rows);
            sp.byMark.forEach(function (m, i) { sum.set("m" + i, q(m.meters, 1, "м")); });
            sum.set("total", q(sp.total, 1, "м") + (sp.total >= 1000 ? " = " + C.fmtq(sp.total / 1000, 3) + NB + "км" : ""));
            add(totals, [h("h3", { class: "part", text: "Итого по маркам" }), sum.el]);
          }
        }
        var addBtn = btn("Добавить позицию", "add", function () {
          var mark = String(o.mark || "").trim(), len = N(o.clen), lines = isFinite(N(o.lines)) && N(o.lines) > 0 ? N(o.lines) : 1, res = isFinite(N(o.cres)) ? N(o.cres) : 0;
          if (!mark) { toast("Введите марку кабеля"); return; }
          if (!(len > 0)) { toast("Введите длину трассы"); return; }
          o.items.push({ mark: mark, length: len, lines: lines, reservePct: res });
          o.clen = ""; save();
          var li = body.querySelector('[data-k="clen"]'); if (li) li.value = "";
          drawList(); haptic(); toast("Позиция добавлена");
        });
        add(body, [
          h("div", { class: "panel form" },
            textField(o, "mark", "Марка и сечение", { ph: "ВВГнг(А)-LS 3×2,5" }),
            h("div", { class: "grid3" }, numField(o, "clen", "Длина трассы", { unit: "м" }), numField(o, "lines", "Линий", { unit: "шт", ph: "1" }), numField(o, "cres", "Запас", { unit: "%" }))),
          addBtn, h("h3", { class: "part", text: "Позиции" }), listBox, totals
        ]);
        drawList();
        return function () {
          var sp = C.cableSpec(o.items);
          if (!sp.byMark.length) return "";
          var L = ["Спецификация кабеля"];
          sp.byMark.forEach(function (m, i) { L.push((i + 1) + ". " + m.mark + " — " + q(m.meters, 1, "м")); });
          L.push("Всего: " + q(sp.total, 1, "м"));
          return L.join("\n");
        };
      }
      var getText = function () { return ""; };
      function draw() {
        body.textContent = "";
        getText = o.view === "drop" ? viewDrop() : o.view === "spec" ? viewSpec() : viewLoad();
      }
      add(root, [
        seg(o, "view", [["load", "Ток и сечение"], ["drop", "Потери"], ["spec", "Кабель"]], draw, "Раздел"),
        body, ref("elektro"),
        actions(function () { return getText(); }, "elektro", btn("Очистить", "quiet", function () { S.t.elektro = { view: o.view }; save(); render(); }))
      ]);
      draw();
    }
  });

  // ---------- экраны ----------
  var app = document.getElementById("app");
  var current = null;
  var TABS = [["smeta", "С", "Сметчику"], ["pto", "П", "ПТО"], ["eng", "И", "Инженеру"]];

  function renderHome() {
    var list = h("div", { class: "panel list", role: "tabpanel", "aria-label": "Инструменты" });
    function drawList() {
      list.textContent = "";
      TOOLS.filter(function (t) { return t.tab === S.tab; }).forEach(function (t) {
        list.appendChild(h("button", { type: "button", class: "item", "data-tool": t.id, onclick: function () { go(t.id); } },
          h("span", null, h("b", { text: t.title }), h("span", { class: "sub", text: t.sub }),
            t.locked ? h("span", { class: "lockcap" }, h("span", { svg: ICON.lock, style: "display:inline-grid" }), DOCS[t.id] ? "для подписчиков канала" : (t.offCap || "временно недоступно")) : null),
          h("span", { class: "go", svg: ICON.go })));
      });
    }
    var axes = h("div", { class: "axes", role: "tablist", "aria-label": "Для кого" });
    TABS.forEach(function (t) {
      var b = h("button", {
        type: "button", class: "axis", role: "tab", "aria-selected": S.tab === t[0] ? "true" : "false", "data-tab": t[0],
        onclick: function () {
          S.tab = t[0]; save();
          Array.prototype.forEach.call(axes.children, function (c) { c.setAttribute("aria-selected", c === b ? "true" : "false"); });
          drawList();
        }
      }, h("span", { class: "bub", text: t[1], "aria-hidden": "true" }), h("span", { class: "cap", text: t[2] }));
      axes.appendChild(b);
    });
    add(app, [
      h("header", { class: "head" }, h("div", { class: "logo", svg: ICON.logo }),
        h("div", null, h("h1", { text: "Инструменты" }), h("p", { text: "для сметчика, ПТО и инженера" }))),
      axes, list,
      h("p", { class: "foot" }, "Разборы смет, КС-2 и исполнительной, новые инструменты — в канале ",
        h("button", { type: "button", class: "linkbtn", text: "«Смета за лупой»", onclick: openChannel }), ".")
    ]);
    drawList();
  }
  function renderTool(t) {
    if (!(tg && tg.BackButton && inTG)) {
      add(app, h("button", { type: "button", class: "back", onclick: goHome }, h("span", { svg: ICON.back, style: "display:inline-grid" }), "Инструменты"));
    }
    add(app, [h("h2", { class: "title", text: t.title }), h("p", { class: "lead", text: t.sub })]);
    t.render(app);
  }
  function render() {
    app.textContent = "";
    uid = 0;
    var t = current && tool(current);
    if (t) renderTool(t); else { current = null; renderHome(); }
    try { if (tg && tg.BackButton && inTG) { if (current) tg.BackButton.show(); else tg.BackButton.hide(); } } catch (e) { }
  }
  function go(id) {
    current = id;
    try { history.pushState({ tool: id }, ""); } catch (e) { }
    render(); window.scrollTo(0, 0);
  }
  function goHome() {
    var st0 = null;
    try { st0 = history.state; } catch (e) { }
    if (st0 && st0.tool) { try { history.back(); return; } catch (e) { } }
    current = null; render(); window.scrollTo(0, 0);
  }
  window.addEventListener("popstate", function (e) {
    current = (e.state && e.state.tool) || null;
    render(); window.scrollTo(0, 0);
  });

  // ---------- запуск ----------
  if (tg) {
    try { tg.ready(); tg.expand(); } catch (e) { }
    try { if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); } catch (e) { }
    try { if (tg.BackButton) tg.BackButton.onClick(goHome); } catch (e) { }
  }
  try { history.replaceState({ tool: null }, ""); } catch (e) { }
  var start = "";
  try { start = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || new URLSearchParams(location.search).get("tool") || ""; } catch (e) { }
  var first = tool(start);
  if (first) { S.tab = first.tab; render(); go(first.id); } else render();

  window.__szl = { state: S, tools: TOOLS.map(function (t) { return t.id; }) };   // для автотестов
})();
