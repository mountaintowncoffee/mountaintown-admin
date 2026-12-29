/*
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：admin-invoice.js（後台「門市 › 發票」）｜放在 GitHub Pages：mountaintown-admin
 * 2026-12-30-02  接光貿：沒開成功、還在等的會寫光貿說的原因。
 * 2026-12-30-01  第一版（負責人 12/30「可以寫」）：每月的發票、作廢、折讓；沒送出去和漏記的會用紅字提醒。只能看，改發票請到櫃檯頁。後端 admin 2026-12-30-02（invoiceMonth）。
 * 用法：index.html 載入這個檔，切到「發票」時呼叫 renderInvoice(容器元素, adminFn)。
 * 這個檔不存任何資料；載具、統編只在負責人登入後從後端讀出來。
 * ====================================
 */
(function () {
  'use strict';
  var call, st = { month: null, n: 0 };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function m(v) { return '$' + Number(v || 0).toLocaleString('zh-TW'); }
  function time(t) { return new Date(t).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function thisMonth() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7); }
  function shift(mo, k) { return new Date(Date.UTC(+mo.slice(0, 4), +mo.slice(5) - 1 + k, 1)).toISOString().slice(0, 7); }
  function big(label, v) { return '<div><div class="muted">' + label + '</div><b style="font-size:24px;font-variant-numeric:tabular-nums">' + v + '</b></div>'; }
  function td(v, num) { return '<td' + (num ? ' class="num"' : '') + '>' + v + '</td>'; }
  function why(x) { return x.error ? '：' + esc(x.error) : ''; }
  function state(x) {
    if (x.void && x.status === 'issued') return '<span class="error" style="margin:0">作廢還沒送出</span>' + why(x);
    if (x.void) return '已作廢';
    if (x.env === 'test') return '測試，不會送出';
    return x.status === 'issued' ? '已開' : x.status === 'failed' ? '<span class="error" style="margin:0">開立失敗</span>' + why(x) : '等待送出' + why(x);
  }
  function draw() {
    var n = ++st.n; $('ivMon').textContent = st.month.replace('-', ' 年 ') + ' 月'; $('ivNext').disabled = st.month >= thisMonth();
    call('invoiceMonth', { month: st.month }).then(function (r) {
      if (n !== st.n || !$('ivSum')) return; $('ivErr').classList.add('hidden');
      $('ivWarn').innerHTML = (r.env === 'live' ? '' : '<div class="notice">還在測試：這些發票沒有真的開，之後也不會送出去。正式的發票還是 iCHEF 在開。</div>') +
        (r.late ? '<p class="error">有 ' + r.late + ' 張發票沒有送出去，請告訴 Claude 檢查。</p>' : '') +
        (r.missing.length ? '<p class="error">有 ' + r.missing.length + ' 筆收了錢但沒有發票紀錄：' + r.missing.slice(0, 10).map(function (x) { return time(x.at) + ' ' + esc(x.what) + ' ' + m(x.amount); }).join('、') + '。請告訴 Claude 檢查。</p>' : '');
      $('ivSum').innerHTML = big('發票', r.count + ' 張') + big('金額', m(r.amount)) + big('退款折讓', m(r.back)) + big('作廢', r.void_count + ' 張');
      $('ivRows').innerHTML = r.rows.length ? '<div class="table-wrap"><table><tr><th>時間</th><th>哪一筆</th><th>發票號碼</th><th class="num">金額</th><th>開給誰</th><th>狀態</th><th>說明</th></tr>' + r.rows.map(function (x) {
        var who = x.buyer_ubn ? '統編 ' + esc(x.buyer_ubn) : x.carrier_id ? '載具 ' + esc(x.carrier_id) : x.love_code ? '捐贈 ' + esc(x.love_code) : '紙本';
        return '<tr>' + td(time(x.at)) + td(esc(x.what)) + td(esc(x.invoice_no) || '—') + td(x.kind === 'allowance' ? '−' + m(x.amount) : x.void ? '<s>' + m(x.amount) + '</s>' : m(x.amount), 1) + td(who) + td((x.kind === 'allowance' ? '折讓　' : '') + state(x)) +
          '<td style="white-space:normal">' + [x.reason, x.void ? x.void_by : x.staff].filter(Boolean).map(esc).join('，') + '</td></tr>';
      }).join('') + '</table></div>' : '<p class="muted" style="margin:0">這個月沒有發票。</p>';
    }).catch(function (e) { if ($('ivErr')) { $('ivErr').textContent = e.message; $('ivErr').classList.remove('hidden'); } });
  }
  window.renderInvoice = function (el, fn) {
    call = fn; st.month = thisMonth();
    el.innerHTML = '<div id="ivErr" class="error hidden" style="margin:0 0 12px"></div><div class="card"><div class="toolbar"><button class="secondary small" id="ivPrev" aria-label="上個月">‹</button><h3 id="ivMon" style="margin:0"></h3><button class="secondary small" id="ivNext" aria-label="下個月">›</button></div><div id="ivWarn" style="margin-top:12px"></div><div class="totals" id="ivSum" style="margin:12px 0"><span class="muted">載入中…</span></div><p class="muted">用券和扣儲值的部分不開發票。這頁只能看，要改發票請到櫃檯頁的「查單」。</p><div id="ivRows"></div></div>';
    $('ivPrev').onclick = function () { st.month = shift(st.month, -1); draw(); }; $('ivNext').onclick = function () { st.month = shift(st.month, 1); draw(); };
    draw();
  };
})();
