/*
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：admin-sales.js（後台「門市 › 銷售報表」）｜放在 GitHub Pages：mountaintown-admin
 * 2026-12-30-02  用字「刪單」改「作廢」（負責人 12/30「可以開始寫」用字修改清單）。
 * 2026-12-30-01  第一版（負責人 12/30「可以做」）：日、週、月、自訂日期的營業額、單數、來客數、客單價、每天、時段、品項、收款方式；和上一期比；可下載 CSV。
 *                只能看。後端 admin 2026-12-30-04（salesReport）。
 * 用法：index.html 載入這個檔，切到「銷售報表」時呼叫 renderSales(容器元素, adminFn)。
 * 這個檔不存任何資料；數字只在負責人登入後從後端讀出來。
 * ====================================
 */
(function () {
  'use strict';
  var call, st = { mode: 'month', from: null, to: null, r: null, n: 0 };
  var CSS = '.sl-seg{display:inline-flex;gap:6px}.sl-seg button[aria-pressed=true]{background:var(--brand);color:#fff}' +
    '.sl-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px;margin:16px 0 0}.sl-kpi b{display:block;font-size:26px;font-variant-numeric:tabular-nums;line-height:1.3}' +
    '.sl-tip{min-height:1.6em;margin:0 0 8px;font-variant-numeric:tabular-nums}.sl-ch{display:flex;align-items:flex-end;gap:2px;height:160px;border-bottom:1px solid var(--line)}' +
    '.sl-ch>div{flex:1 1 0;height:100%;display:flex;align-items:flex-end;justify-content:center;cursor:default;outline-offset:1px}.sl-ch i{display:block;width:100%;max-width:26px;background:var(--brand);border-radius:4px 4px 0 0}.sl-ch>div:hover i,.sl-ch>div:focus i{filter:brightness(.8)}' +
    '.sl-ax{display:flex;gap:2px;font-size:12px;color:var(--muted);margin-top:4px}.sl-ax span{flex:1 1 0;text-align:center;overflow:visible;white-space:nowrap;min-width:0}.sl-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:16px}.sl-cat td{background:var(--bg);font-weight:600}';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return Number(v || 0).toLocaleString('zh-TW'); }
  function m(v) { v = Math.round(Number(v || 0)); return (v < 0 ? '−' : '') + '$' + num(Math.abs(v)); }
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function add(d, k) { return iso(Date.parse(d) + k * 864e5); }
  function gap(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  function today() { return iso(Date.now() + 288e5); }
  function md(d) { return +d.slice(5, 7) + '/' + +d.slice(8); }
  function wd(d) { return '日一二三四五六'[new Date(d).getUTCDay()]; }
  function mon(d, k) { return iso(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + (k || 0), 1)); }
  function set(mode, base) {   // base 所在的那一天／週（週一開始）／月；還沒過完的算到今天
    st.mode = mode; if (mode === 'custom') return;
    st.from = mode === 'day' ? base : mode === 'week' ? add(base, -((new Date(base).getUTCDay() + 6) % 7)) : mon(base);
    st.to = mode === 'day' ? base : mode === 'week' ? add(st.from, 6) : add(mon(base, 1), -1);
    if (st.to > today()) st.to = today();
  }
  function prev() {   // 上一期取一樣的天數：日比上週同一天，月比上個月同樣的日期
    var n = gap(st.from, st.to);
    if (st.mode === 'day' || st.mode === 'week') return [add(st.from, -7), add(st.to, -7)];
    if (st.mode === 'month') { var a = mon(st.from, -1), end = add(st.from, -1), b = add(a, n), full = st.to === add(mon(st.from, 1), -1); return [a, full || b > end ? end : b]; }
    return [add(st.from, -n - 1), add(st.from, -1)];
  }
  function range(a, b) { return a === b ? md(a) + '（' + wd(a) + '）' : md(a) + '–' + md(b); }
  function delta(a, b) { return !b ? '上期沒有資料' : (a === b ? '和上期一樣' : (a > b ? '▲ ' : '▼ ') + Math.abs((a - b) / b * 100).toFixed(1).replace(/\.0$/, '') + '%'); }
  function kpi(label, a, b, f) { return '<div><span class="muted">' + label + '</span><b>' + f(a) + '</b><span class="muted">' + delta(a, b) + '</span></div>'; }
  function chart(id, rows) {   // rows：[標籤, 數值, 完整說明]
    var max = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat(1)), step = Math.ceil(rows.length / 10);
    return '<p class="sl-tip" id="' + id + '">最高 ' + m(max === 1 ? 0 : max) + '。點長條可查看明細。</p><div class="sl-ch" data-tip="' + id + '">' + rows.map(function (r) { return '<div tabindex="0" role="img" aria-label="' + esc(r[2]) + '"><i style="height:' + Math.max(0, r[1] / max * 100) + '%"></i></div>'; }).join('') +
      '</div><div class="sl-ax" aria-hidden="true">' + rows.map(function (r, i) { return '<span>' + (i % step ? '' : esc(r[0])) + '</span>'; }).join('') + '</div>';
  }
  function table(head, rows) { return '<div class="table-wrap"><table><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="num"' : '') + '>' + h + '</th>'; }).join('') + '</tr>' + rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i ? ' class="num"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>'; }
  function each(s) { return s.guests ? s.spent / s.guests : 0; }
  function items(r) {   // 同一分類放一起，分類照金額排
    var back = {}, cats = {}; r.refunds.forEach(function (x) { back[x.name + '|' + x.variant] = x; });
    r.items.forEach(function (x) { var c = cats[x.cat] = cats[x.cat] || { name: x.cat, qty: 0, amount: 0, rows: [] }; c.qty += x.qty; c.amount += x.amount; x.back = (back[x.name + '|' + x.variant] || {}).qty || 0; c.rows.push(x); });
    return Object.keys(cats).map(function (k) { return cats[k]; }).sort(function (a, b) { return b.amount - a.amount; });
  }
  function vname(x) { return x.name + (x.variant && x.variant !== '單一' ? ' ' + x.variant : ''); }
  function pays(s) { return [['現金', s.cash, s.refund_cash], ['LINE Pay', s.linepay, s.refund_linepay], ['信用卡', s.card, s.refund_card]]; }
  function show() {
    var r = st.r, s = r.sum, p = r.prev, h = '';
    h += '<div class="card"><p class="muted" style="margin:0">和 ' + range(r.prev_from, r.prev_to) + ' 比較</p><div class="sl-kpi">' + kpi('營業額', s.net, p.net, m) + kpi('結帳單數', s.orders, p.orders, num) + kpi('來客數', s.guests, p.guests, num) + kpi('平均每人消費', each(s), each(p), m) + '</div>' +
      '<p class="muted" style="margin:12px 0 0">營業額和關帳相同：包含會員儲值，已扣除退款，不包含扣儲值和優惠券。平均每人消費以餐點金額計算（扣除優惠券，包含扣儲值）。</p></div>';
    if (r.days.length > 1) h += '<div class="card"><h3>每日營業額</h3>' + chart('slD', r.days.map(function (d) { return [md(d.date), d.net, md(d.date) + '（' + wd(d.date) + '）' + m(d.net) + '，' + d.orders + ' 張單，' + d.guests + ' 人']; })) +
      '<details style="margin-top:12px"><summary>每日明細</summary>' + table(['日期', '營業額', '單數', '來客數'], r.days.map(function (d) { return [md(d.date) + '（' + wd(d.date) + '）', m(d.net), num(d.orders), num(d.guests)]; })) + '</details></div>';
    if (r.hours.length) { var hs = [], a = r.hours[0].h, z = r.hours[r.hours.length - 1].h, by = {}; r.hours.forEach(function (x) { by[x.h] = x; }); for (; a <= z; a++) hs.push(by[a] || { h: a, orders: 0, amount: 0 });
      h += '<div class="card"><h3>各時段消費</h3>' + chart('slH', hs.map(function (x) { return [x.h + ':00', x.amount, x.h + ':00–' + (x.h + 1) + ':00　' + m(x.amount) + '，' + x.orders + ' 張單']; })) + '<p class="muted" style="margin:8px 0 0">以結帳時間計算，為餐點金額，不含儲值。</p></div>'; }
    var cs = items(r);
    h += '<div class="card"><h3>品項銷售</h3>' + (cs.length ? '<div class="table-wrap"><table><tr><th>品項</th><th class="num">數量</th><th class="num">金額</th><th class="num">退款數量</th></tr>' + cs.map(function (c) {
      return '<tr class="sl-cat"><td>' + esc(c.name) + '</td><td class="num">' + num(c.qty) + '</td><td class="num">' + m(c.amount) + '</td><td></td></tr>' + c.rows.map(function (x) { return '<tr><td>' + esc(vname(x)) + '</td><td class="num">' + num(x.qty) + '</td><td class="num">' + m(x.amount) + '</td><td class="num">' + (x.back || '') + '</td></tr>'; }).join('');
    }).join('') + '</table></div>' : '<p class="muted" style="margin:0">這段期間沒有銷售。</p>') + '</div>';
    h += '<div class="sl-two"><div class="card"><h3>收款方式</h3>' + table(['方式', '收款', '退款', '淨額'], pays(s).map(function (x) { return [x[0], m(x[1]), m(x[2]), m(x[1] - x[2])]; }).concat([['合計', m(s.cash + s.card + s.linepay), m(s.refund_cash + s.refund_card + s.refund_linepay), m(s.net)]])) + '</div>' +
      '<div class="card"><h3>其他</h3>' + table(['項目', '金額'], [['會員儲值（' + num(s.topup_count) + ' 筆）', m(s.topup)], ['扣儲值', m(s.stored)], ['優惠券折抵', m(s.voucher)], ['加價', m(r.adjust_up)], ['減價', m(s.discount)], ['作廢（' + num(s.void_count) + ' 張）', m(s.void_amount)]]) + '</div></div>';
    $('slOut').innerHTML = h;
  }
  function draw() {
    var n = ++st.n, q = prev(); [].forEach.call(document.querySelectorAll('.sl-seg button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.m === st.mode)); });
    $('slNav').classList.toggle('hidden', st.mode === 'custom'); $('slCus').classList.toggle('hidden', st.mode !== 'custom');
    $('slLab').textContent = st.from.slice(0, 4) + ' 年 ' + (st.mode === 'month' ? +st.from.slice(5, 7) + ' 月' : range(st.from, st.to)); $('slNext').disabled = st.to >= today(); $('slCsv').disabled = true; $('slFrom').value = st.from; $('slTo').value = st.to; $('slFrom').max = $('slTo').max = today();
    $('slErr').classList.add('hidden');
    call('salesReport', { from: st.from, to: st.to, prev_from: q[0], prev_to: q[1] }).then(function (r) { if (n !== st.n || !$('slOut')) return; st.r = r; show(); $('slCsv').disabled = false; })
      .catch(function (e) { if (n !== st.n || !$('slErr')) return; $('slOut').innerHTML = ''; $('slErr').textContent = e.message; $('slErr').classList.remove('hidden'); });
  }
  function csv() {
    var r = st.r, s = r.sum, rows = [['銷售報表', r.from, r.to], [], ['營業額', s.net], ['結帳單數', s.orders], ['來客數', s.guests], ['平均每人消費', Math.round(each(s))], ['會員儲值', s.topup], ['扣儲值', s.stored], ['優惠券折抵', s.voucher], ['加價', r.adjust_up], ['減價', s.discount], ['作廢', s.void_amount], [], ['收款方式', '收款', '退款']]
      .concat(pays(s), [[], ['日期', '星期', '營業額', '單數', '來客數']], r.days.map(function (d) { return [d.date, wd(d.date), d.net, d.orders, d.guests]; }), [[], ['時段', '單數', '餐點金額']], r.hours.map(function (x) { return [x.h + ':00', x.orders, x.amount]; }), [[], ['分類', '品項', '規格', '數量', '金額', '退款數量']]);
    items(r).forEach(function (c) { c.rows.forEach(function (x) { rows.push([c.name, x.name, x.variant, x.qty, x.amount, x.back]); }); });
    var t = rows.map(function (a) { return a.map(function (v) { v = String(v); if (/^[=+@\t]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/csv;charset=utf-8' })); a.download = '貓燙銷售報表_' + r.from + '_' + r.to + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function tip(e) { var d = e.target.closest && e.target.closest('.sl-ch>div'); if (d) $(d.parentNode.dataset.tip).textContent = d.getAttribute('aria-label'); }
  window.renderSales = function (el, fn) {
    call = fn; set('month', today());
    el.innerHTML = '<style>' + CSS + '</style><div class="card"><div class="toolbar"><div class="sl-seg">' + [['day', '日'], ['week', '週'], ['month', '月'], ['custom', '自訂']].map(function (x) { return '<button class="secondary small" data-m="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<span id="slNav" class="toolbar"><button class="secondary small" id="slPrev" aria-label="上一期">‹</button><b id="slLab"></b><button class="secondary small" id="slNext" aria-label="下一期">›</button></span>' +
      '<span id="slCus" class="toolbar hidden"><input type="date" id="slFrom" aria-label="開始日期" style="width:auto"><span>到</span><input type="date" id="slTo" aria-label="結束日期" style="width:auto"><button class="secondary small" id="slGo">查詢</button></span>' +
      '<button class="secondary small" id="slCsv" disabled>下載 CSV</button></div><div class="notice">目前只有新系統櫃檯的測試資料，不包含 iCHEF 的銷售。</div><div id="slErr" class="error hidden" style="margin-top:12px"></div></div><div id="slOut"><p class="muted">載入中…</p></div>';
    [].forEach.call(el.querySelectorAll('.sl-seg button'), function (b) { b.onclick = function () { set(b.dataset.m, st.to); draw(); }; });
    $('slPrev').onclick = function () { set(st.mode, add(st.from, -1)); draw(); };
    $('slNext').onclick = function () { set(st.mode, st.mode === 'month' ? mon(st.from, 1) : add(st.from, st.mode === 'week' ? 7 : 1)); draw(); };
    $('slGo').onclick = function () { var a = $('slFrom').value, b = $('slTo').value, t = !a || !b ? '請選開始和結束日期' : a > b ? '開始日期要在結束日期之前' : gap(a, b) > 366 ? '一次最多查一年' : ''; if (t) { $('slErr').textContent = t; $('slErr').classList.remove('hidden'); return; } st.from = a; st.to = b; draw(); };
    $('slCsv').onclick = csv; ['mouseover', 'focusin', 'click'].forEach(function (k) { $('slOut').addEventListener(k, tip); });
    draw();
  };
})();
