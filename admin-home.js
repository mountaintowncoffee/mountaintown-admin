/*
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：admin-home.js（後台「帳務 › 寶寶帳務」）｜放在 GitHub Pages：mountaintown-admin
 * 2026-12-19-01  第一版（負責人 12/19「可以寫」）：看太太（寶寶記帳）的帳。每月收入／支出／結餘與各分類、家庭餐費結算卡（home-family.js）、
 *                逐筆明細（可改、可作廢、看修改紀錄；改了會標「已被修改」讓她看到）、分類與付款方式管理、Siri 捷徑金鑰（看、作廢）。
 *                後端 home-api 2026-12-19-01；負責人的後台通行證（和帳務同一張）home-api 認得，只有負責人。
 * 用法：index.html 載入這個檔和 home-family.js，切到「寶寶帳務」時呼叫 renderBaobao(容器元素)。
 * 登入沿用後台帳務的登入（sessionStorage 的 mt_acct_session），這個檔不另外登入、不存任何資料。
 * ====================================
 */
(function () {
  'use strict';
  var URL_ = 'https://bgzmfkcxnlrdtbwgjcpv.supabase.co/functions/v1/home-api';
  var KEY = 'mt_acct_session';
  var st = { meta: null, month: null, entries: [], edit: null };
  var box = null;

  function call(action, data) {
    var s = null;
    try { s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!s || !s.token || s.expiresAt < Date.now()) return Promise.reject(new Error('帳務登入已過期，請登出後重新登入。'));
    return fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action, token: s.token }, data || {})) })
      .then(function (r) { return r.json(); })
      .then(function (res) { if (!res.ok) throw new Error(res.error === 'unauthorized' ? '帳務登入已過期，請登出後重新登入。' : (res.error || '發生錯誤')); return res; });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n(v) { return Number(v || 0).toLocaleString('zh-TW'); }
  function today() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
  function monthRange(m) { var y = +m.slice(0, 4), mo = +m.slice(5, 7); return { from: m + '-01', to: m + '-' + String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0') }; }

  function css() {
    if (document.getElementById('bbCss')) return;
    var el = document.createElement('style'); el.id = 'bbCss';
    el.textContent = [
      '.bb-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(300px,1fr);gap:16px;align-items:start}',
      '@media (max-width:900px){.bb-grid{grid-template-columns:1fr}}',
      '.bb-tot{display:flex;gap:10px;margin:10px 0}',
      '.bb-tot div{flex:1;background:var(--bg,#f6f3f0);border-radius:8px;padding:10px;text-align:center}',
      '.bb-tot small{display:block;color:var(--muted,#8a7f78);font-size:12px}',
      '.bb-tot b{font-size:18px}',
      '.bb-row{display:flex;justify-content:space-between;gap:8px;padding:8px 4px;border-bottom:1px solid #eee;cursor:pointer}',
      '.bb-row:hover{background:#faf6f3}',
      '.bb-row .s{font-size:12px;color:#8a7f78}',
      '.bb-tag{display:inline-block;font-size:11px;border-radius:4px;padding:1px 5px;margin-right:4px;background:#f6e6df;color:#BE5A34}',
      '.bb-tag.e{background:#fff1dc;color:#9a5a10}',
      '.bb-in{color:#2e7d4f}',
      '.bb-form label{display:block;font-size:12px;color:#8a7f78;margin:8px 0 3px}',
      '.bb-form input,.bb-form select{width:100%}',
      '.bb-grp{padding:6px 0;border-bottom:1px solid #eee}',
      '.bb-grp .hd{display:flex;justify-content:space-between;font-weight:600}',
      '.bb-grp .sub{display:flex;justify-content:space-between;font-size:13px;color:#8a7f78;padding-left:12px}',
      '.bb-cat{display:flex;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid #f1ece8}',
      '.bb-cat .n{flex:1}.bb-cat.child .n{padding-left:16px}.bb-cat.hid .n{color:#bbb;text-decoration:line-through}',
      '.bb-rev{font-size:12px;color:#6b625c;padding:4px 0;border-top:1px dashed #e6dfd9}'
    ].join('');
    document.head.appendChild(el);
  }

  function catName(id) {
    var c = st.meta.categories.filter(function (x) { return x.id === id; })[0]; if (!c) return '';
    var p = c.parent_id && st.meta.categories.filter(function (x) { return x.id === c.parent_id; })[0];
    return (p ? p.name + '／' : '') + c.name;
  }
  function isLeaf(c) { return !st.meta.categories.some(function (x) { return x.parent_id === c.id; }); }
  function catOptions(sel) {
    var h = '';
    ['expense', 'income'].forEach(function (dir) {
      h += '<optgroup label="' + (dir === 'expense' ? '支出' : '收入') + '">';
      st.meta.categories.filter(function (c) { return c.direction === dir && isLeaf(c) && (!c.is_hidden || c.id === sel); })
        .forEach(function (c) { h += '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(catName(c.id)) + '</option>'; });
      h += '</optgroup>';
    });
    return h;
  }
  function msg(text, ok) {
    var m = box.querySelector('#bbMsg'); if (!m) return;
    m.textContent = text || ''; m.className = text ? (ok ? 'card' : 'card error') : 'hidden'; if (text) m.style.margin = '0 0 12px';
    if (text && ok) setTimeout(function () { m.className = 'hidden'; }, 3000);
  }

  function shell() {
    var d = new Date(Date.now() + 8 * 3600000), opts = '';
    for (var i = 0; i < 24; i++) {
      var y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, v = y + '-' + String(m).padStart(2, '0');
      opts += '<option value="' + v + '">' + y + ' 年 ' + m + ' 月</option>'; d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
    }
    box.innerHTML = '<div id="bbMsg" class="hidden"></div>' +
      '<div class="bb-grid"><div>' +
      '<div class="card"><div class="toolbar"><h3 style="margin:0">寶寶帳務</h3><select id="bbMonth" style="width:auto">' + opts + '</select>' +
      '<a class="secondary small" href="home-ledger.html" target="_blank" style="text-decoration:none;padding:6px 10px;border:1px solid #e6dfd9;border-radius:8px">寶寶記帳頁 ↗</a></div>' +
      '<div class="bb-tot"><div><small>收入</small><b id="bbIn">0</b></div><div><small>支出</small><b id="bbOut">0</b></div><div><small>結餘</small><b id="bbNet">0</b></div></div>' +
      '<div id="bbGroups"></div></div>' +
      '<div class="card"><h3 style="margin-top:0">明細</h3><p class="muted">點一筆可以修改或作廢，修改會留紀錄，她那邊會看到「已被修改」。</p><div id="bbList">載入中…</div></div>' +
      '</div><div>' +
      '<div class="card" id="bbEdit" style="display:none"></div>' +
      '<div class="card" id="bbFamily"></div>' +
      '<div class="card" id="bbSetup"></div>' +
      '</div></div>';
    box.querySelector('#bbMonth').addEventListener('change', function () { st.month = this.value; loadMonth(); });
    st.month = box.querySelector('#bbMonth').value;
  }

  function loadMonth() {
    var r = monthRange(st.month);
    Promise.all([call('month', { month: st.month }), call('entries', { from: r.from, to: r.to })]).then(function (x) {
      var m = x[0]; st.entries = x[1].entries;
      box.querySelector('#bbIn').textContent = n(m.income); box.querySelector('#bbOut').textContent = n(m.expense); box.querySelector('#bbNet').textContent = n(m.income - m.expense);
      box.querySelector('#bbGroups').innerHTML = m.groups.length ? m.groups.map(function (g) {
        return '<div class="bb-grp"><div class="hd"><span>' + (g.direction === 'income' ? '收入・' : '') + esc(g.big) + '</span><span>' + n(g.total) + '</span></div>' +
          ((g.items.length > 1 || g.items[0].name !== g.big) ? g.items.map(function (s) { return '<div class="sub"><span>' + esc(s.name) + '</span><span>' + n(s.total) + '</span></div>'; }).join('') : '') + '</div>';
      }).join('') : '<p class="muted">這個月還沒有記錄</p>';
      drawList();
    }).catch(function (e) { msg(e.message); });
  }

  function drawList() {
    var el = box.querySelector('#bbList');
    if (!st.entries.length) { el.innerHTML = '<p class="muted">這個月沒有帳</p>'; return; }
    el.innerHTML = st.entries.map(function (x) {
      return '<div class="bb-row" data-id="' + x.id + '"><div><div>' + (x.family ? '<span class="bb-tag">家庭</span>' : '') + (x.owner_edited ? '<span class="bb-tag e">已被修改</span>' : '') + esc(x.description) + '</div>' +
        '<div class="s">' + x.entry_date.slice(5) + '・' + esc(x.category) + (x.account ? '・' + esc(x.account) : '') + '</div></div>' +
        '<div class="' + (x.direction === 'income' ? 'bb-in' : '') + '"><b>' + (x.direction === 'income' ? '+' : '') + n(x.amount) + '</b></div></div>';
    }).join('');
    Array.prototype.forEach.call(el.querySelectorAll('.bb-row'), function (r) {
      r.addEventListener('click', function () { openEdit(Number(r.getAttribute('data-id'))); });
    });
  }

  function openEdit(id) {
    var x = st.entries.filter(function (e) { return e.id === id; })[0]; if (!x) return;
    var ed = box.querySelector('#bbEdit'); ed.style.display = '';
    var settle = x.source === 'settle';
    ed.innerHTML = '<h3 style="margin-top:0">修改這一筆</h3>' + (settle ? '<p class="muted">這是結算自動產生的帳，不能改（要改請到家庭餐費結算處理）。</p>' : '') +
      '<div class="bb-form"><label>品名</label><input id="bbD" value="' + esc(x.description) + '">' +
      '<label>金額</label><input id="bbA" inputmode="numeric" value="' + x.amount + '">' +
      '<label>分類</label><select id="bbC">' + catOptions(x.category_id) + '</select>' +
      '<label>付款方式</label><select id="bbP"><option value="">（未填）</option>' + st.meta.accounts.map(function (a) { return '<option value="' + a.id + '"' + (a.id === x.account_id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select>' +
      '<label>日期</label><input type="date" id="bbDt" value="' + x.entry_date + '">' +
      '<label><input type="checkbox" id="bbF" style="width:auto"' + (x.family ? ' checked' : '') + '> 👫 家庭餐費（兩人平分）</label></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px">' +
      (settle ? '' : '<button id="bbSave">儲存修改</button><button class="secondary" id="bbVoid" style="color:#b3261e">作廢</button>') +
      '<button class="secondary" id="bbClose">關閉</button></div><div id="bbRev"></div>';
    ed.querySelector('#bbClose').onclick = function () { ed.style.display = 'none'; };
    if (!settle) {
      ed.querySelector('#bbSave').onclick = function () {
        call('save', { entry: { id: x.id, entry_date: ed.querySelector('#bbDt').value, amount: ed.querySelector('#bbA').value, description: ed.querySelector('#bbD').value,
          category_id: ed.querySelector('#bbC').value, account_id: ed.querySelector('#bbP').value, family: ed.querySelector('#bbF').checked } })
          .then(function () { ed.style.display = 'none'; msg('已修改，她那邊會看到「已被修改」', true); loadMonth(); loadFamily(); })
          .catch(function (e) { msg(e.message); });
      };
      ed.querySelector('#bbVoid').onclick = function () {
        if (!confirm('作廢「' + x.description + ' ' + x.amount + '」？會留紀錄，不能復原（要的話重新記一筆）。')) return;
        call('void', { id: x.id }).then(function () { ed.style.display = 'none'; msg('已作廢', true); loadMonth(); loadFamily(); }).catch(function (e) { msg(e.message); });
      };
    }
    call('entry_revisions', { id: x.id }).then(function (r) {
      if (!r.revisions.length) return;
      ed.querySelector('#bbRev').innerHTML = '<h4 style="margin:14px 0 4px">修改紀錄</h4>' + r.revisions.map(function (v) {
        var b = v.before || {}, a = v.after;
        return '<div class="bb-rev">' + String(v.changed_at).slice(0, 16).replace('T', ' ') + '（UTC）' + (v.role === 'owner' ? '老公' : '太太') + (v.action === 'void' ? ' 作廢' : ' 修改') +
          '<br>' + esc(b.description) + ' ' + n(b.amount) + (b.family === 'true' ? '（家庭）' : '') + (a ? ' → ' + esc(a.description) + ' ' + n(a.amount) + (a.family === 'true' ? '（家庭）' : '') : '') + '</div>';
      }).join('');
    }).catch(function () {});
    ed.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function loadFamily() { if (window.HomeFamily) HomeFamily.render(box.querySelector('#bbFamily'), call); }

  // ---------- 設定：分類、付款方式、捷徑金鑰 ----------
  function drawSetup() {
    var el = box.querySelector('#bbSetup');
    var m = st.meta, tops = m.categories.filter(function (c) { return !c.parent_id; });
    function catRow(c, child) {
      return '<div class="bb-cat' + (child ? ' child' : '') + (c.is_hidden ? ' hid' : '') + '"><span class="n">' + (c.direction === 'income' && !child ? '收入・' : '') + esc(c.name) + (c.is_system ? '（結算用）' : '') + '</span>' +
        (c.is_system ? '' : '<button class="secondary small" data-c="' + c.id + '" data-k="up">↑</button><button class="secondary small" data-c="' + c.id + '" data-k="ren">改名</button><button class="secondary small" data-c="' + c.id + '" data-k="hid">' + (c.is_hidden ? '顯示' : '隱藏') + '</button>') + '</div>';
    }
    var cats = tops.map(function (t) { return catRow(t, false) + m.categories.filter(function (c) { return c.parent_id === t.id; }).map(function (c) { return catRow(c, true); }).join(''); }).join('');
    var accs = m.accounts.map(function (a) {
      return '<div class="bb-cat' + (a.is_hidden ? ' hid' : '') + '"><span class="n">' + esc(a.name) + '</span><button class="secondary small" data-a="' + a.id + '" data-k="up">↑</button><button class="secondary small" data-a="' + a.id + '" data-k="ren">改名</button><button class="secondary small" data-a="' + a.id + '" data-k="hid">' + (a.is_hidden ? '顯示' : '隱藏') + '</button></div>';
    }).join('');
    el.innerHTML = '<h3 style="margin-top:0">付款方式</h3>' + accs +
      '<div style="display:flex;gap:6px;margin-top:8px"><input id="bbNewAcc" placeholder="新增付款方式"><select id="bbNewAccK" style="width:auto"><option value="bank">銀行／卡</option><option value="cash">現金</option></select><button class="small" id="bbAddAcc">新增</button></div>' +
      '<h3>分類</h3>' + cats +
      '<div style="display:flex;gap:6px;margin-top:8px"><input id="bbNewCat" placeholder="新增分類"><select id="bbNewCatP" style="width:auto"><option value="">大分類（支出）</option><option value="income">收入</option>' +
      tops.filter(function (t) { return t.direction === 'expense'; }).map(function (t) { return '<option value="' + t.id + '">放在「' + esc(t.name) + '」下</option>'; }).join('') + '</select><button class="small" id="bbAddCat">新增</button></div>' +
      '<h3>Siri 捷徑金鑰</h3><div id="bbKeys" class="muted">載入中…</div>';

    function done(p) { return p.then(reload).catch(function (e) { msg(e.message); }); }
    Array.prototype.forEach.call(el.querySelectorAll('button[data-k]'), function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-k'), isCat = b.hasAttribute('data-c'), id = Number(b.getAttribute(isCat ? 'data-c' : 'data-a'));
        var list = isCat ? m.categories : m.accounts, item = list.filter(function (x) { return x.id === id; })[0];
        var act = isCat ? 'category_save' : 'account_save', fld = isCat ? 'category' : 'account';
        function save(o) { var d = {}; d[fld] = o; return call(act, d); }
        if (k === 'ren') { var nn = prompt('新的名稱', item.name); if (!nn || !nn.trim()) return; return done(save({ id: id, name: nn.trim() })); }
        if (k === 'hid') return done(save({ id: id, is_hidden: !item.is_hidden }));
        var sib = list.filter(function (x) { return isCat ? (x.parent_id === item.parent_id && x.direction === item.direction) : true; }), i = sib.indexOf(item);
        if (i <= 0) return; var prev = sib[i - 1];
        done(save({ id: prev.id, sort_order: item.sort_order }).then(function () { return save({ id: id, sort_order: prev.sort_order === item.sort_order ? item.sort_order - 1 : prev.sort_order }); }));
      };
    });
    el.querySelector('#bbAddAcc').onclick = function () { var v = el.querySelector('#bbNewAcc').value.trim(); if (v) done(call('account_save', { account: { name: v, kind: el.querySelector('#bbNewAccK').value } })); };
    el.querySelector('#bbAddCat').onclick = function () {
      var v = el.querySelector('#bbNewCat').value.trim(), pv = el.querySelector('#bbNewCatP').value; if (!v) return;
      done(call('category_save', { category: { name: v, parent_id: pv && pv !== 'income' ? Number(pv) : null, direction: pv === 'income' ? 'income' : 'expense' } }));
    };
    call('shortcut_keys').then(function (r) {
      var k = el.querySelector('#bbKeys');
      k.innerHTML = r.keys.length ? r.keys.map(function (x) {
        return '<div class="bb-cat' + (x.revoked_at ? ' hid' : '') + '"><span class="n">' + esc(x.email) + '・建立 ' + String(x.created_at).slice(0, 10) + (x.last_used_at ? '・最後使用 ' + String(x.last_used_at).slice(0, 16).replace('T', ' ') + '（UTC）' : '・沒用過') + (x.revoked_at ? '・已作廢' : '') + '</span>' +
          (x.revoked_at ? '' : '<button class="secondary small" data-key="' + x.id + '">作廢</button>') + '</div>';
      }).join('') : '還沒有人產生金鑰（在寶寶記帳頁「設定」產生）。';
      Array.prototype.forEach.call(k.querySelectorAll('button[data-key]'), function (b) {
        b.onclick = function () { if (confirm('作廢這把金鑰？她的 Siri 捷徑會立刻失效，要到寶寶記帳頁重新產生。')) done(call('shortcut_key_revoke', { id: Number(b.getAttribute('data-key')) })); };
      });
    }).catch(function () {});
  }
  function reload() { return call('meta').then(function (r) { st.meta = r; drawSetup(); loadMonth(); }); }

  window.renderBaobao = function (container) {
    css(); box = container;
    box.innerHTML = '<div class="card">載入中…</div>';
    call('meta').then(function (r) {
      st.meta = r; shell(); drawSetup(); loadMonth(); loadFamily();
    }).catch(function (e) { box.innerHTML = '<div class="card error">' + esc(e.message) + '</div>'; });
  };
})();
