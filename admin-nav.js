/*
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：admin-nav.js（後台共用選單）｜放在 GitHub Pages：mountaintown-admin
 * 2026-12-30-03  門市加「銷售報表」（sales）
 * 2026-12-30-02  門市加「發票」（invoice）
 * 2026-12-30-01  門市加「會員」（member）
 * 2026-12-27-02  人事加「文件簽署」（docs.html）
 * 2026-12-27-01  人事加「補助審核」（subsidy）
 * 2026-12-26-01  人事加「勞健保支出」（insurance）
 * 2026-12-19-01  帳務加「寶寶帳務」（acBaobao）
 * 2026-12-15-01  19:50  第一版：後台所有頁共用同一條選單。上排 4 組（首頁／人事／帳務／門市），下排是該組的小分頁；
 *                右邊放員工端 LIFF、手機記帳頁。index.html 裡的分頁直接切換；其他頁（排班、菜單管理、座位平面圖）點了會回 index.html#分頁。
 *                櫃檯頁、手機記帳頁、員工端不放這條選單（給店員或手機用）。
 * 用法：
 *   index.html：AdminNav.render(容器, { current: '分頁 id', onTab: function (id) {...}, hide: ['acct'] })
 *   其他頁：<div id="adminNav"></div> ＋ AdminNav.render(document.getElementById('adminNav'), { current: 'menu' })
 * 這個檔只有選單，不含任何資料。
 * ====================================
 */
(function () {
  'use strict';
  // 沒有 href 的項目是 index.html 裡的分頁
  var GROUPS = [
    { id: 'home', label: '首頁', items: [{ id: 'home', label: '首頁' }] },
    { id: 'hr', label: '人事', items: [
      { id: 'stats', label: '出勤休假統計' },
      { id: 'payroll', label: '薪資草稿' },
      { id: 'overtime', label: '加班審核' },
      { id: 'salary', label: '員工薪資設定' },
      { id: 'insurance', label: '勞健保支出' },
      { id: 'subsidy', label: '補助審核' },
      { id: 'schedule', label: '排班', href: 'schedule.html' },
      { id: 'docs', label: '文件簽署', href: 'docs.html' }
    ] },
    { id: 'acct', label: '帳務', items: [
      { id: 'acYears', label: '歷年收支' },
      { id: 'acPnl', label: '月報' },
      { id: 'acDetail', label: '明細' },
      { id: 'acUpload', label: '對帳上傳' },
      { id: 'acRecurring', label: '固定支出' },
      { id: 'acPersonal', label: '個人帳' },
      { id: 'acInvest', label: '投資專區' },
      { id: 'acBaobao', label: '寶寶帳務' }
    ] },
    { id: 'store', label: '門市', items: [
      { id: 'store', label: '門市總覽' },
      { id: 'sales', label: '銷售報表' },
      { id: 'member', label: '會員' },
      { id: 'invoice', label: '發票' },
      { id: 'menu', label: '菜單管理', href: 'menu.html' },
      { id: 'floor', label: '座位平面圖', href: 'floor.html' },
      { id: 'counter', label: '櫃檯頁 ↗', href: 'counter.html', blank: true },
      { id: 'guestMenu', label: '客人菜單 ↗', href: 'https://mountaintowncoffee.github.io/menu/', blank: true }
    ] }
  ];
  var EXTRA = [
    { label: '員工端 LIFF ↗', href: 'https://liff.line.me/2011700774-SyRPvpY4' },
    { label: '手機記帳頁 ↗', href: 'ledger.html' }
  ];

  var CSS = '' +
    '.an-bar{background:#fff;border-bottom:1px solid #e6dfd9;font-family:-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif}' +
    '.an-row{display:flex;align-items:center;gap:2px;padding:0 16px;overflow-x:auto}' +
    '.an-row a{display:inline-block;text-decoration:none;white-space:nowrap;cursor:pointer}' +
    '.an-g a.an-i{color:#8a7f78;padding:12px 16px;font-size:15px;border-bottom:3px solid transparent}' +
    '.an-g a.an-i.on{color:#BE5A34;border-bottom-color:#BE5A34;font-weight:600}' +
    '.an-g .an-sp{flex:1}' +
    '.an-g a.an-x{color:#BE5A34;font-size:13px;padding:0 8px}' +
    '.an-s{background:#faf6f3;border-top:1px solid #efe8e2;padding-top:6px;padding-bottom:6px;gap:6px}' +
    '.an-s a{color:#5a4f49;font-size:14px;padding:5px 12px;border-radius:14px}' +
    '.an-s a:hover{background:#f1e7e1}' +
    '.an-s a.on{background:#BE5A34;color:#fff}' +
    '.an-s.an-empty{display:none}';

  function groupOf(id) {
    for (var i = 0; i < GROUPS.length; i++) {
      if (GROUPS[i].id === id) return GROUPS[i];
      for (var j = 0; j < GROUPS[i].items.length; j++) if (GROUPS[i].items[j].id === id) return GROUPS[i];
    }
    return GROUPS[0];
  }
  function firstTab(g) {
    for (var j = 0; j < g.items.length; j++) if (!g.items[j].href) return g.items[j].id;
    return g.items[0].id;
  }

  function render(box, opts) {
    opts = opts || {};
    if (!document.getElementById('an-css')) {
      var st = document.createElement('style'); st.id = 'an-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    var inPage = typeof opts.onTab === 'function';
    var hidden = opts.hide || [];
    var cur = opts.current || 'home';
    var g = groupOf(cur);

    box.innerHTML = '';
    var bar = document.createElement('div'); bar.className = 'an-bar';
    var r1 = document.createElement('div'); r1.className = 'an-row an-g';
    GROUPS.forEach(function (x) {
      if (hidden.indexOf(x.id) >= 0) return;
      var a = document.createElement('a');
      a.className = 'an-i' + (x === g ? ' on' : '');
      a.textContent = x.label;
      var t = firstTab(x);
      if (inPage) a.addEventListener('click', function (e) { e.preventDefault(); opts.onTab(t); });
      else a.href = 'index.html#' + t;
      r1.appendChild(a);
    });
    var sp = document.createElement('span'); sp.className = 'an-sp'; r1.appendChild(sp);
    EXTRA.forEach(function (x) {
      var a = document.createElement('a'); a.className = 'an-x'; a.textContent = x.label; a.href = x.href;
      a.target = '_blank'; a.rel = 'noopener'; r1.appendChild(a);
    });
    bar.appendChild(r1);

    var r2 = document.createElement('div'); r2.className = 'an-row an-s' + (g.items.length > 1 ? '' : ' an-empty');
    g.items.forEach(function (it) {
      var a = document.createElement('a');
      a.textContent = it.label;
      if (it.id === cur) a.className = 'on';
      if (it.href) { a.href = it.href; if (it.blank) { a.target = '_blank'; a.rel = 'noopener'; } }
      else if (inPage) a.addEventListener('click', function (e) { e.preventDefault(); opts.onTab(it.id); });
      else a.href = 'index.html#' + it.id;
      r2.appendChild(a);
    });
    bar.appendChild(r2);
    box.appendChild(bar);
  }

  function isTab(id) {
    for (var i = 0; i < GROUPS.length; i++) for (var j = 0; j < GROUPS[i].items.length; j++) {
      var it = GROUPS[i].items[j];
      if (it.id === id && !it.href) return true;
    }
    return false;
  }

  window.AdminNav = { render: render, isTab: isTab, groupOf: function (id) { return groupOf(id).id; } };
})();
