/*
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：admin-invest.js（後台「帳務 › 投資專區」）｜放在 GitHub Pages：mountaintown-admin
 * 2027-01-02-01  再打開時先顯示剛才的內容、背後更新（admin-speed.js）
 * 2026-12-15-01  第一版：投資專區畫面。總共投入／拿回／淨投入；每個投資帳戶一張卡（每年表、明細可展開、明細可作廢）；
 *                已結清的帳戶收在下面，直接顯示賺賠；右邊「記一筆投資」（投入／拿回、投資帳戶、銀行帳戶、日期、台幣金額、備註）。
 *                後端 acct-api 2026-12-15-02 的 invest_summary、invest_save，作廢用 entry_void（book＝personal）。
 * 用法：index.html 載入這個檔，切到「投資專區」時呼叫 renderInvest(容器元素)。
 * 登入沿用後台帳務的登入（sessionStorage 的 mt_acct_session），這個檔不另外登入、不存任何資料。
 * ====================================
 */
(function () {
  'use strict';
  var URL_ = 'https://bgzmfkcxnlrdtbwgjcpv.supabase.co/functions/v1/acct-api';
  var KEY = 'mt_acct_session';
  var st = { data: null, kind: 'in', acc: null, bank: null, open: {} };
  var box = null;

  var call = AdminSpeed.wrap('acct', function (action, data) {
    var s = null;
    try { s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!s || !s.token || s.expiresAt < Date.now()) return Promise.reject(new Error('帳務登入已過期，請登出後重新登入。'));
    var body = Object.assign({ action: action, token: s.token }, data || {});
    return fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (res) { if (!res.ok) throw new Error(res.error === 'unauthorized' ? '帳務登入已過期，請登出後重新登入。' : (res.error || '發生錯誤')); return res; });
  });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n(v) { return Number(v || 0).toLocaleString('zh-TW'); }
  function wan(v) { v = Number(v || 0); return Math.abs(v) >= 10000 ? (Math.round(v / 1000) / 10).toLocaleString('zh-TW') + ' 萬' : n(v); }
  function today() { var d = new Date(Date.now() + 8 * 3600000); return d.toISOString().slice(0, 10); }

  function css() {
    if (document.getElementById('invCss')) return;
    var el = document.createElement('style'); el.id = 'invCss';
    el.textContent = [
      '.inv-wrap{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(280px,1fr);gap:16px;align-items:start}',
      '@media (max-width:820px){.inv-wrap{grid-template-columns:1fr}}',
      '.inv-tot{display:flex;gap:10px;margin:10px 0 4px}',
      '.inv-tot div{flex:1;background:var(--bg,#f6f3f0);border-radius:8px;padding:10px;text-align:center}',
      '.inv-tot small{display:block;color:var(--muted,#8a7f78);font-size:12px}',
      '.inv-tot b{font-size:20px;font-variant-numeric:tabular-nums}',
      '.inv-acc{border:1px solid var(--line,#e6dfd9);border-radius:8px;padding:12px 14px;margin-top:12px}',
      '.inv-acc .h{display:flex;justify-content:space-between;gap:8px;font-weight:600}',
      '.inv-acc .s{display:flex;justify-content:space-between;font-size:13px;color:var(--muted,#8a7f78);margin-top:4px}',
      '.inv-acc table{margin-top:8px}.inv-acc td,.inv-acc th{font-variant-numeric:tabular-nums}',
      '.inv-acc td.r,.inv-acc th.r{text-align:right}',
      '.inv-tag{display:inline-block;font-size:11px;font-weight:400;border-radius:4px;padding:1px 6px;margin-left:6px;vertical-align:2px}',
      '.inv-tag.on{background:#e9eef7;color:#3a5a8c}.inv-tag.zero{background:#fbeaea;color:#b3261e}.inv-tag.done{background:#e8f3ec;color:#2e7d4f}',
      '.inv-neg{color:var(--danger,#b3261e)}.inv-pos{color:var(--ok,#2e7d4f)}',
      '.inv-link{background:none;border:0;color:var(--muted,#8a7f78);padding:6px 0;font-size:13px;cursor:pointer}',
      '.inv-seg{display:flex;border:1px solid var(--line,#e6dfd9);border-radius:8px;overflow:hidden}',
      '.inv-seg button{flex:1;background:#fff;color:var(--text,#2b2420);border:0;border-radius:0;padding:9px 4px}',
      '.inv-seg button+button{border-left:1px solid var(--line,#e6dfd9)}',
      '.inv-seg button.on{background:var(--brand,#BE5A34);color:#fff;font-weight:600}',
      '.inv-chips{display:flex;flex-wrap:wrap;gap:6px}',
      '.inv-chips button{background:#fff;color:var(--text,#2b2420);border:1px solid var(--line,#e6dfd9);border-radius:16px;padding:6px 12px}',
      '.inv-chips button.on{border-color:var(--brand,#BE5A34);background:var(--brand-soft,#f6e6df)}',
      '.inv-form label{display:block;font-size:13px;color:var(--muted,#8a7f78);margin:12px 0 6px}',
      '.inv-form input{width:100%;font-size:15px;padding:8px 10px;border:1px solid var(--line,#e6dfd9);border-radius:6px}',
      '.inv-form .amt{font-size:22px;text-align:right;font-weight:600}',
      '.inv-form .go{width:100%;margin-top:14px;padding:11px;font-size:16px}',
      '.inv-void{background:none;border:0;color:var(--danger,#b3261e);font-size:12px;padding:0 4px;cursor:pointer}'
    ].join('\n');
    document.head.appendChild(el);
  }

  function load() {
    box.innerHTML = '<div class="card"><p class="muted">讀取中…</p></div>';
    return call('invest_summary').then(function (res) {
      st.data = res;
      var act = res.accounts.filter(function (a) { return a.active; });
      if (!st.acc || !find(act, st.acc)) st.acc = act[0] ? act[0].id : null;
      draw();
    }).catch(function (e) { box.innerHTML = '<div class="card"><p class="error">' + esc(e.message) + '</p></div>'; });
  }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i]; return null; }

  function accCard(a) {
    var net = a.put_in - a.took_out;
    var right, tag;
    if (a.active) { tag = '<span class="inv-tag on">使用中</span>'; right = '還在裡面 ' + wan(net); }
    else {
      tag = /歸零/.test(a.note || '') ? '<span class="inv-tag zero">已歸零</span>' : '<span class="inv-tag done">已結清</span>';
      right = net > 0 ? '<span class="inv-neg">賠 ' + n(net) + '</span>' : '<span class="inv-pos">賺 ' + n(-net) + '</span>';
    }
    var h = '<div class="inv-acc"><div class="h"><span>' + esc(a.name) + tag + '</span><span>' + right + '</span></div>';
    if (!a.years.length) return h + '<div class="s"><span>還沒有紀錄</span></div></div>';
    h += '<div class="s"><span>投入 ' + n(a.put_in) + '</span><span>拿回 ' + n(a.took_out) + '</span></div>';
    if (a.note && !a.active) h += '<div class="s"><span>' + esc(a.note) + '</span></div>';
    h += '<table><tr><th>年</th><th class="r">投入</th><th class="r">拿回</th><th class="r">淨投入</th></tr>';
    a.years.forEach(function (y) {
      h += '<tr><td>' + y.year + '</td><td class="r">' + n(y.put_in) + '</td><td class="r">' + n(y.took_out) + '</td><td class="r">' + n(y.put_in - y.took_out) + '</td></tr>';
    });
    h += '</table>';
    var rows = st.data.entries.filter(function (e) { return String(e.account_id) === String(a.id); });
    h += '<button type="button" class="inv-link" data-open="' + a.id + '">' + (st.open[a.id] ? '▼ 收起明細' : '▶ 看 ' + rows.length + ' 筆明細') + '</button>';
    if (st.open[a.id]) {
      h += '<table><tr><th>日期</th><th>投入／拿回</th><th class="r">金額</th><th>銀行帳戶</th><th>說明</th><th></th></tr>';
      rows.forEach(function (e) {
        h += '<tr><td>' + esc(e.date) + '</td><td>' + (e.kind === 'in' ? '投入' : '拿回') + '</td><td class="r">' + n(e.amount) + '</td><td>' + esc(e.bank || '—') +
          '</td><td style="white-space:normal">' + esc(e.description) + '</td><td><button type="button" class="inv-void" data-void="' + e.id + '">作廢</button></td></tr>';
      });
      h += '</table>';
    }
    return h + '</div>';
  }

  function draw() {
    var d = st.data, accs = d.accounts;
    var tin = 0, tout = 0;
    accs.forEach(function (a) { tin += a.put_in; tout += a.took_out; });
    var act = accs.filter(function (a) { return a.active; }), done = accs.filter(function (a) { return !a.active; });
    var left = '<div class="card"><h3 style="margin:0">投資專區</h3>' +
      '<div class="inv-tot"><div><small>總共投入</small><b>' + wan(tin) + '</b></div><div><small>總共拿回</small><b>' + wan(tout) + '</b></div><div><small>淨投入</small><b>' + wan(tin - tout) + '</b></div></div>' +
      '<p class="muted">淨投入＝投入－拿回，還沒算市值和匯率。金額都是台幣（從銀行實際轉出或轉入的錢）。</p>' +
      act.map(accCard).join('') +
      (done.length ? '<p class="muted" style="margin-top:18px">已結清的帳戶（' + done.length + '）</p>' + done.map(accCard).join('') : '') +
      '</div>';
    var banks = d.banks, actOpts = act;
    var right = '<div class="card inv-form"><h3 style="margin:0 0 10px">記一筆投資</h3>' +
      '<div class="inv-seg" id="invKind"><button type="button" data-v="in" class="' + (st.kind === 'in' ? 'on' : '') + '">投入（錢轉進去）</button><button type="button" data-v="out" class="' + (st.kind === 'out' ? 'on' : '') + '">拿回（錢轉出來）</button></div>' +
      '<label>投資帳戶</label><div class="inv-chips" id="invAcc">' + actOpts.map(function (a) { return '<button type="button" data-v="' + a.id + '" class="' + (String(st.acc) === String(a.id) ? 'on' : '') + '">' + esc(a.name) + '</button>'; }).join('') + '</div>' +
      '<label>' + (st.kind === 'in' ? '從哪個銀行帳戶轉出' : '轉回哪個銀行帳戶') + '</label><div class="inv-chips" id="invBank">' + banks.map(function (b) { return '<button type="button" data-v="' + b.id + '" class="' + (String(st.bank) === String(b.id) ? 'on' : '') + '">' + esc(b.name) + '</button>'; }).join('') + '</div>' +
      '<label>日期</label><input type="date" id="invDate" value="' + today() + '">' +
      '<label>金額（台幣）</label><input class="amt" id="invAmt" inputmode="numeric" placeholder="0">' +
      '<label>備註（選填）</label><input id="invNote" maxlength="100" placeholder="例：換美金 1,580 元">' +
      '<button type="button" class="go" id="invSave">記這筆投資</button><div id="invMsg"></div>' +
      '<p class="muted">記成個人帳的「轉帳」、標籤「投資」，不算支出或收入。</p></div>';
    box.innerHTML = '<div class="inv-wrap"><div>' + left + '</div><div>' + right + '</div></div>';
  }

  function msg(t, ok) { var m = document.getElementById('invMsg'); if (m) { m.className = ok ? 'success' : 'error'; m.textContent = t; } }

  function onClick(ev) {
    var b = ev.target.closest('button'); if (!b || !box.contains(b)) return;
    if (b.dataset.open) { st.open[b.dataset.open] = !st.open[b.dataset.open]; draw(); return; }
    if (b.dataset.void) {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '確定作廢？'; return; }
      b.disabled = true;
      call('entry_void', { book: 'personal', id: Number(b.dataset.void) }).then(load).catch(function (e) { b.textContent = e.message; });
      return;
    }
    var grp = b.parentNode && b.parentNode.id;
    if (grp === 'invKind') { keep(); st.kind = b.dataset.v; draw(); restore(); return; }
    if (grp === 'invAcc') { keep(); st.acc = b.dataset.v; draw(); restore(); return; }
    if (grp === 'invBank') { keep(); st.bank = String(st.bank) === b.dataset.v ? null : b.dataset.v; draw(); restore(); return; }
    if (b.id === 'invSave') save(b);
  }
  var kept = null;
  function keep() { kept = { d: val('invDate'), a: val('invAmt'), n: val('invNote') }; }
  function restore() { if (!kept) return; set('invDate', kept.d); set('invAmt', kept.a); set('invNote', kept.n); kept = null; }
  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function set(id, v) { var e = document.getElementById(id); if (e && v != null) e.value = v; }

  function save(btn) {
    var amt = Number(String(val('invAmt')).replace(/[,\s]/g, ''));
    if (!st.acc) return msg('請選投資帳戶。');
    if (!Number.isInteger(amt) || amt <= 0) return msg('請填金額（整數台幣）。');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val('invDate'))) return msg('請填日期。');
    btn.disabled = true;
    var acc = find(st.data.accounts, st.acc);
    call('invest_save', { kind: st.kind, account_id: Number(st.acc), bank_id: st.bank ? Number(st.bank) : null, amount: amt, entry_date: val('invDate'), note: val('invNote').trim() })
      .then(function () {
        var t = '已記：' + (st.kind === 'in' ? '投入 ' : '拿回 ') + (acc ? acc.name : '') + ' ' + n(amt);
        return load().then(function () { msg(t, true); });
      })
      .catch(function (e) { btn.disabled = false; msg(e.message); });
  }

  window.renderInvest = function (container) {
    if (!container) return;
    css();
    if (box !== container) { box = container; box.addEventListener('click', onClick); }
    load();
  };
})();
