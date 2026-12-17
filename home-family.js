/*
===== 版本紀錄（最新在最上面）=====
檔名：home-family.js（家庭餐費結算卡，共用）｜放在 GitHub Pages：mountaintown-admin
用在：home-ledger.html（太太的家用記帳頁）、ledger.html（負責人記帳頁）最下面
2026-12-18-01  第一版：本月兩邊家庭餐費、即時誰欠誰；上個月起每月 1 號結算，付款的人按「我已付款」（轉帳／現金）、收款的人按「已收到」，兩本帳各記一筆
====================================
用法：HomeFamily.render(容器, 呼叫後端的函式(action, data) → Promise)
*/
(function () {
  'use strict';
  function money(v) { return Number(v).toLocaleString('zh-TW'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mLabel(m) { return Number(String(m).slice(5, 7)) + ' 月'; }

  var CSS = '.hf h3{margin:0 0 4px;font-size:16px}.hf .big{font-size:20px;font-weight:700;margin:8px 0}.hf .row2{display:flex;gap:8px;margin:6px 0}' +
    '.hf .box{flex:1;background:#f6f3f0;border-radius:10px;padding:8px 10px;font-size:13px;color:#8a7f78}.hf .box b{display:block;font-size:17px;color:#2b2420}' +
    '.hf .due{border:1.5px solid #e9c27a;background:#fffaf0;border-radius:12px;padding:10px 12px;margin-top:10px}' +
    '.hf .btns{display:flex;gap:8px;margin-top:8px}.hf .btns button{flex:1;border:0;border-radius:10px;padding:11px;font-size:15px;font-weight:600;background:#BE5A34;color:#fff}' +
    '.hf .btns button.sec{background:#fff;color:#2b2420;border:1px solid #e6dfd9;font-weight:400}' +
    '.hf .muted{font-size:13px;color:#8a7f78}.hf .it{display:flex;justify-content:space-between;font-size:14px;padding:4px 0;border-bottom:1px solid #f0ebe6}' +
    '.hf details summary{cursor:pointer;color:#8a7f78;font-size:14px;margin-top:10px}.hf .err{color:#b3261e;font-size:14px;margin-top:6px}';

  function render(el, api) {
    if (!document.getElementById('hf-css')) { var s = document.createElement('style'); s.id = 'hf-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.classList.add('hf');
    el.innerHTML = '<div class="muted">家庭餐費載入中…</div>';
    api('family').then(function (r) { draw(el, api, r); }).catch(function (e) { el.innerHTML = '<div class="err">' + esc(e.message) + '</div>'; });
  }

  function draw(el, api, r) {
    var me = r.role === 'owner' ? 'owner' : 'wife';
    var other = me === 'owner' ? '太太' : '老公';
    var myPaid = me === 'owner' ? r.owner_paid : r.wife_paid, otherPaid = me === 'owner' ? r.wife_paid : r.owner_paid;
    // net > 0：太太要給負責人
    var iOwe = me === 'wife' ? r.net > 0 : r.net < 0, abs = Math.abs(r.net);
    var h = '<h3>👫 家庭餐費（' + mLabel(r.month) + '）</h3>' +
      '<div class="row2"><div class="box">你付<b>' + money(myPaid) + '</b></div><div class="box">' + other + '付<b>' + money(otherPaid) + '</b></div></div>' +
      '<div class="big">' + (abs === 0 ? '目前打平' : (iOwe ? '目前你要給' + other + ' ' : '目前' + other + '要給你 ') + money(abs)) + '</div>' +
      (r.carry ? '<div class="muted">含之前月份補記、修改的差額 ' + money(Math.abs(r.carry)) + '</div>' : '') +
      '<div class="muted">各付一半。每月 1 號自動結算上個月。' + (r.start > r.month + '-01' ? '從 ' + Number(r.start.slice(5, 7)) + '/' + Number(r.start.slice(8)) + ' 開始算。' : '') + '</div>';

    (r.open || []).forEach(function (s) {
      var payerIsMe = s.payer === me;
      h += '<div class="due" data-m="' + esc(s.month) + '"><b>' + mLabel(s.month) + '結算：' + (payerIsMe ? '你要給' + other + ' ' : other + '要給你 ') + money(s.amount) + '</b>' +
        '<div class="muted">你付 ' + money(me === 'owner' ? s.owner_paid : s.wife_paid) + '、' + other + '付 ' + money(me === 'owner' ? s.wife_paid : s.owner_paid) +
        (s.carry ? '；含之前的差額 ' + money(Math.abs(s.carry)) : '') + '</div>';
      if (s.status === 'due' && payerIsMe) h += '<div class="btns"><button data-pay="轉帳">我已付款（轉帳）</button><button class="sec" data-pay="現金">付現金</button></div>';
      else if (s.status === 'due') h += '<div class="muted" style="margin-top:6px">等' + other + '付款</div>';
      else if (s.status === 'paid' && !payerIsMe) h += '<div class="muted" style="margin-top:6px">' + other + '說已用' + esc(s.paid_method) + '付款</div><div class="btns"><button data-recv="1">已收到 ' + money(s.amount) + '</button></div>';
      else h += '<div class="muted" style="margin-top:6px">已用' + esc(s.paid_method) + '付款，等' + other + '確認收到</div>';
      h += '<div class="err hidden"></div></div>';
    });
    if (r.last_done && !(r.open || []).length) h += '<div class="muted" style="margin-top:8px">✓ ' + mLabel(r.last_done.month) + '已結清</div>';

    var mine = me === 'owner' ? r.owner_items : r.wife_items, theirs = me === 'owner' ? r.wife_items : r.owner_items;
    function items(list) { return list.length ? list.map(function (x) { return '<div class="it"><span>' + Number(x.entry_date.slice(5, 7)) + '/' + Number(x.entry_date.slice(8)) + ' ' + esc(x.description) + '</span><span>' + money(x.amount) + '</span></div>'; }).join('') : '<div class="muted">還沒有</div>'; }
    h += '<details><summary>看本月明細</summary><div style="margin-top:6px;font-weight:600">你付的</div>' + items(mine) +
      '<div style="margin-top:10px;font-weight:600">' + other + '付的</div>' + items(theirs) + '</details>';
    el.innerHTML = h;

    el.querySelectorAll('[data-pay]').forEach(function (b) {
      b.addEventListener('click', function () {
        var box = b.closest('.due'), m = box.getAttribute('data-m');
        b.disabled = true;
        api('settle_pay', { month: m, method: b.getAttribute('data-pay') }).then(function () { render(el, api); })
          .catch(function (e) { b.disabled = false; var er = box.querySelector('.err'); er.textContent = e.message; er.classList.remove('hidden'); });
      });
    });
    el.querySelectorAll('[data-recv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var box = b.closest('.due'), m = box.getAttribute('data-m');
        b.disabled = true;
        api('settle_receive', { month: m }).then(function () { render(el, api); })
          .catch(function (e) { b.disabled = false; var er = box.querySelector('.err'); er.textContent = e.message; er.classList.remove('hidden'); });
      });
    });
  }

  window.HomeFamily = { render: render };
})();
