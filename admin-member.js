/*
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：admin-member.js（後台「門市 › 會員」）｜放在 GitHub Pages：mountaintown-admin
 * 2026-12-31-02  儲值混合付款時寫出各收多少（資料庫 20261231_member_topup_mixed.sql）。
 * 2026-12-31-01  儲值的贈送張數和預設不同時，下面寫出預設幾張（負責人 12/31；資料庫 20261231_member_topup_coupons.sql）。
 * 2026-12-30-02  加改券紀錄（負責人 12/30 04:37）：每月全部的改券、每位會員的改券，看得到誰改的、原因。
 * 2026-12-30-01  第一版（負責人 12/30「可以寫」）：儲值餘額總和、未用優惠券；每月的儲值和取消儲值（誰做的）；全部會員和每一位的儲值、使用、修改紀錄。
 *                只能看，不能改；要改名字、儲值、取消儲值請到櫃檯頁。後端 admin 2026-12-30-01（memberMonth、memberList、memberDetail）。
 * 用法：index.html 載入這個檔，切到「會員」時呼叫 renderMember(容器元素, adminFn)。
 * 這個檔不存任何會員資料；會員的名字、手機只在負責人登入後從後端讀出來。
 * ====================================
 */
(function () {
  'use strict';
  function how(t) { return t.cash ? HOW[t.method] + ' ' + m(t.amount - t.cash) + '、現金 ' + m(t.cash) : HOW[t.method] || ''; }
  var box, call, st = { month: null, rows: null, q: '', all: false, n: 0 }, HOW = { cash: '現金', card: '信用卡', linepay: 'LINE Pay', stored_value: '扣儲值', import: '從 iCHEF 轉入' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function m(v) { v = Number(v || 0); return (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('zh-TW'); }
  function tel(t) { t = String(t || ''); return esc(t.length === 10 ? t.slice(0, 4) + '-' + t.slice(4, 7) + '-' + t.slice(7) : t); }
  function time(t) { return new Date(t).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function md(d) { return d ? String(d).slice(0, 10).replace(/-/g, '/') : '—'; }
  function thisMonth() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7); }
  function shift(mo, k) { var d = new Date(Date.UTC(+mo.slice(0, 4), +mo.slice(5) - 1 + k, 1)); return d.toISOString().slice(0, 7); }
  function big(label, v, note) { return '<div><div class="muted">' + label + '</div><b style="font-size:24px;font-variant-numeric:tabular-nums">' + v + '</b>' + (note ? '<div class="muted">' + note + '</div>' : '') + '</div>'; }
  function table(head, rows, empty) { return rows.length ? '<div class="table-wrap"><table><tr>' + head.map(function (h) { return '<th' + (h[1] ? ' class="num"' : '') + '>' + h[0] + '</th>'; }).join('') + '</tr>' + rows.join('') + '</table></div>' : '<p class="muted" style="margin:0">' + empty + '</p>'; }
  function td(v, num) { return '<td' + (num ? ' class="num"' : '') + '>' + v + '</td>'; }

  function month() {
    var n = ++st.n; $('mbMon').textContent = st.month.replace('-', ' 年 ') + ' 月'; $('mbNext').disabled = st.month >= thisMonth();
    call('memberMonth', { month: st.month }).then(function (r) {
      if (n !== st.n || !$('mbSum')) return;
      $('mbSum').innerHTML = big('儲值餘額總和', m(r.balance), '店裡還欠客人的，' + r.with_balance + ' 位有餘額') + big('還沒用的優惠券', r.coupons + ' 張') + big('會員', r.members + ' 位');
      $('mbWarn').innerHTML = r.check ? '<div class="notice">有 ' + r.check + ' 位會員的餘額或優惠券和紀錄加起來不一樣，請告訴 Claude 檢查。</div>' : '';
      $('mbMsum').innerHTML = big('儲值', m(r.topup), r.topup_count + ' 筆') + big('取消儲值', m(r.back), r.back_count + ' 筆') + big('扣儲值', m(r.used), '客人用掉的') + big('用掉的優惠券', r.coupons_used + ' 張');
      $('mbTop').innerHTML = table([['時間'], ['會員'], ['金額', 1], ['優惠券', 1], ['收款'], ['誰儲值的'], ['取消']], r.rows.map(function (t) {
        var gone = t.status === 'void', w = t.status === 'pending' ? 'LINE Pay 確認中' : t.status === 'voiding' ? 'LINE Pay 退款確認中' : gone ? time(t.void_at) + ' ' + esc(t.void_by) + '，' + esc(t.void_reason) : '';
        return '<tr class="clickable" data-m="' + esc(t.member_id) + '">' + td(time(t.at)) + td((esc(t.name) || '（沒有名字）') + ' <span class="muted">' + esc(t.tail) + '</span>') + td(gone ? '<s>' + m(t.amount) + '</s>' : m(t.amount), 1) + td((t.coupons || (t.coupons_default ? 0 : '')) + (t.coupons_default != null && t.coupons_default !== t.coupons ? '<br><small style="color:var(--out,#a33)">預設 ' + t.coupons_default + ' 張</small>' : ''), 1) + td(how(t) + (t.env === 'test' ? '（測試）' : '')) + td(esc(t.staff)) + td(w) + '</tr>';
      }), '這個月沒有儲值。') + ((r.adjusts || []).length ? '<h3 style="margin-top:20px">改優惠券張數</h3>' + cups(r.adjusts, true) : '');
    }).catch(fail);
  }
  function cups(a, who) {
    return table([['時間']].concat(who ? [['會員']] : [], [['改了幾張'], ['原因'], ['店員']]), a.map(function (c) { var d = c.to - c.from;
      return '<tr' + (who ? ' class="clickable" data-m="' + esc(c.member_id) + '"' : '') + '>' + td(time(c.at)) + (who ? td((esc(c.name) || '（沒有名字）') + ' <span class="muted">' + esc(c.tail) + '</span>') : '') + td(c.from + ' → ' + c.to + ' 張（' + (d > 0 ? '＋' : '−') + Math.abs(d) + '）') + '<td style="white-space:normal">' + esc(c.reason) + '</td>' + td(esc(c.staff)) + '</tr>'; }), '');
  }
  function list() {
    var q = st.q.toLowerCase(), d = q.replace(/\D/g, ''), a = (st.rows || []).filter(function (x) { return !q || String(x.name).toLowerCase().indexOf(q) >= 0 || (d.length >= 3 && x.phone.indexOf(d) >= 0); }), cut = !st.all && a.length > 50;
    $('mbList').innerHTML = !st.rows ? '<p class="muted">載入中…</p>' : table([['名字'], ['手機'], ['餘額', 1], ['優惠券', 1], ['累積消費', 1], ['三樓'], ['最近消費'], ['加入']], a.slice(0, cut ? 50 : a.length).map(function (x) {
      return '<tr class="clickable" data-m="' + esc(x.id) + '">' + td(esc(x.name) || '（沒有名字）') + td(tel(x.phone)) + td(m(x.balance), 1) + td(x.coupons, 1) + td(m(x.spent), 1) + td(x.floor3 ? '可以' : '') + td(md(x.last)) + td(md(new Date(Date.parse(x.created_at) + 8 * 3600000).toISOString())) + '</tr>';
    }), st.rows.length ? '找不到這位會員。' : '還沒有會員。') + (cut ? '<div class="actions"><button class="secondary" id="mbAll">顯示全部 ' + a.length + ' 位</button></div>' : '');
    if ($('mbAll')) $('mbAll').onclick = function () { st.all = true; list(); };
  }
  function lines(u) {
    return u.lines.map(function (l) {
      var v = [l.variant === '單一' ? '' : l.variant].concat(l.opts || []).filter(Boolean).join('、'), nm = esc(l.name) + (v ? '（' + esc(v) + '）' : ''), n = l.qty - l.cq, more = l.unit * l.cq - l.off;
      return (l.cq ? '<div>' + nm + (l.cq > 1 ? ' ×' + l.cq : '') + '　<span class="tag">用券 ' + l.cq + ' 張</span>' + (more ? ' ＋' + m(more) : '') + '</div>' : '') + (n ? '<div>' + nm + (n > 1 ? ' ×' + n : '') + '　' + m(l.unit * n) + '</div>' : '');
    }).join('');
  }
  function one(id) {
    var c = $('mbOne'); c.classList.remove('hidden'); c.innerHTML = '<p class="muted" style="margin:0">載入中…</p>'; c.scrollIntoView({ block: 'start' });
    call('memberDetail', { member_id: id }).then(function (r) {
      var x = r.member; if (!$('mbOne')) return;
      c.innerHTML = '<div class="toolbar" style="justify-content:space-between"><h3 style="margin:0">' + (esc(x.name) || '（沒有名字）') + '　<span class="muted">' + tel(x.phone) + '</span></h3><button class="secondary small" id="mbShut">關閉</button></div>' +
        '<div class="totals" style="margin-top:12px">' + big('儲值餘額', m(x.balance)) + big('優惠券', x.coupons + ' 張') + big('累積消費', m(x.spent)) + big('三樓', x.floor3 ? '可以坐' : '還不行') + '</div><p class="muted">' + (x.logins.length ? '已綁定手機會員卡（' + x.logins.map(function (g) { return g.provider === 'line' ? 'LINE' : 'Google'; }).join('、') + '）' : '還沒綁定手機會員卡') + '</p>' +
        '<h3>儲值紀錄</h3>' + table([['時間'], ['金額', 1], ['優惠券', 1], ['收款'], ['店員'], ['狀態']], x.topups.map(function (t) {
          return '<tr>' + td(time(t.at)) + td(m(t.amount), 1) + td(t.coupons || '', 1) + td(how(t) + (t.env === 'test' ? '（測試）' : '')) + td(esc(t.staff)) + td({ void: '已取消', voiding: 'LINE Pay 退款確認中', pending: 'LINE Pay 確認中' }[t.status] || '') + '</tr>'; }), '還沒有儲值過。') +
        '<h3 style="margin-top:20px">使用紀錄</h3>' + table([['時間'], ['品項'], ['付款']], x.uses.map(function (u) {
          var p = ['stored_value', 'cash', 'card', 'linepay'].filter(function (k) { return u.pays[k]; }).map(function (k) { return HOW[k] + ' ' + m(u.pays[k]); }), b = [u.refunded ? '已退 ' + m(u.refunded) : '', u.coupons_back ? '還券 ' + u.coupons_back + ' 張' : ''].filter(Boolean).join('，');
          return '<tr>' + td(time(u.at) + '<div class="muted">單號 ' + esc(u.order_no) + '</div>') + '<td style="white-space:normal">' + lines(u) + '</td>' + td(p.join('<br>') + (b ? '<div class="error" style="margin:0">' + b + '</div>' : '')) + '</tr>'; }), '還沒有消費紀錄。') +
        ((x.cups || []).length ? '<h3 style="margin-top:20px">改優惠券張數</h3>' + cups(x.cups) : '') +
        (x.edits.length ? '<h3 style="margin-top:20px">修改紀錄</h3>' + table([['時間'], ['改了什麼'], ['店員']], x.edits.map(function (e) { return '<tr>' + td(time(e.at)) + '<td style="white-space:normal">' + esc(e.note) + '</td>' + td(esc(e.staff)) + '</tr>'; }), '') : '');
      $('mbShut').onclick = function () { c.classList.add('hidden'); c.innerHTML = ''; };
    }).catch(function (e) { c.innerHTML = '<p class="error" style="margin:0">' + esc(e.message) + '</p>'; });
  }
  function fail(e) { if ($('mbErr')) { $('mbErr').textContent = e.message; $('mbErr').classList.remove('hidden'); } }

  window.renderMember = function (el, fn) {
    box = el; call = fn; st.month = thisMonth(); st.rows = null; st.q = ''; st.all = false;
    box.innerHTML = '<div id="mbErr" class="error hidden" style="margin:0 0 12px"></div><div class="card"><h3>會員與儲值</h3><p class="muted" style="margin:0 0 10px">換掉 iCHEF 之前，這裡只有新系統裡的會員，舊會員的餘額還在 iCHEF。這頁只能看，儲值和修改請到櫃檯頁。</p><div class="totals" id="mbSum"><span class="muted">載入中…</span></div><div id="mbWarn"></div></div>' +
      '<div class="card"><div class="toolbar"><button class="secondary small" id="mbPrev" aria-label="上個月">‹</button><h3 id="mbMon" style="margin:0"></h3><button class="secondary small" id="mbNext" aria-label="下個月">›</button></div><div class="totals" id="mbMsum" style="margin:12px 0"></div><div id="mbTop"></div></div>' +
      '<div class="card hidden" id="mbOne"></div><div class="card"><h3>全部會員</h3><input id="mbSearch" placeholder="手機、末三碼或名字" aria-label="找會員" maxlength="20" autocomplete="off" style="max-width:320px;margin-bottom:12px"><div id="mbList"></div></div>';
    $('mbPrev').onclick = function () { st.month = shift(st.month, -1); month(); }; $('mbNext').onclick = function () { st.month = shift(st.month, 1); month(); };
    $('mbSearch').oninput = function () { st.q = this.value.trim(); list(); };
    box.onclick = function (e) { var t = e.target.closest('[data-m]'); if (t) one(t.getAttribute('data-m')); };
    month(); list(); call('memberList').then(function (r) { st.rows = r.rows; if ($('mbList')) list(); }).catch(fail);
  };
})();
