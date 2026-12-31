/*
 ===== 版本紀錄（最新在最上面）=====
 檔名：pos-offline.js（櫃檯斷網模式）｜ 放在 GitHub Pages：mountaintown-admin ｜ 由 counter.html 載入，後端：雲端小程式 pos 的 offlineSync
 2026-12-30-03  負責人 12/30「可以寫」混合付款：離線時可以現金＋信用卡，補傳時分開記。
 2026-12-30-02  負責人 12/30「可以開始寫」：畫面用字改正式，沒有改做法。
 2026-12-30-01  斷網時結帳選的發票方式（載具、統編、捐贈）一起存、一起補傳；紙本發票等網路恢復後到「查單」印。
 2026-12-29-02  會員結帳遇到斷網時，提醒剛才可能已經扣到，先查單再收錢（會員儲值上線一起改）。
 2026-12-29-01  新增（負責人 12/29「可以寫」）：網路斷掉時先請店員連手機熱點；連不上就用「斷網模式」，點單、現金、信用卡、印單、開錢櫃、清桌、換桌照常，
                單子先存在這台 iPad（單號「離01」），網路恢復後自動補傳，換成正式單號，同一張不會重複。
                LINE Pay、會員、儲值、查以前的單、刪單、退款、關帳不行。斷網時沒辦法核對密碼，所以不鎖畫面，選名字就能用。
 做法：從外面包住 counter.html 的 posApi、api、drawStaff、toMain，counter.html 本身不用知道有沒有斷網。
*/
(function () {
  var KEY = 'mt_pos_off', SNAP = 'mt_pos_snap', STAFF = 'mt_pos_staff', NUM = 'mt_pos_off_n';
  var O = null;                       // 斷網中的資料：{ since, menu, seats, groups, gone, orders, hold }
  var syncing = null, asking = null, net = false, auth = false, tryAt = 0, err = '', snapT = null, lpGroup = {};
  var send = posApi, sendApi = api, drawNames = drawStaff, main = toMain, IDLE = IDLE_MIN;
  var ASK = { menu: 1, board: 1, groupSave: 1, checkout: 1, groupsClear: 1, groupsMove: 1, groupsMerge: 1, linepayCheck: 1 };
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function day(t) { return new Date((t ? new Date(t).getTime() : Date.now()) + 288e5).toISOString().slice(0, 10); }   // 台灣日期
  function fail(t, isNet) { var e = new Error(t); e.net = isNet; return e; }
  function limit(p, ms) { return Promise.race([p, new Promise(function (ok, no) { setTimeout(function () { no(fail('網路回應逾時', true)); }, ms); })]); }
  function probe() { return limit(fetch(POS_API, { cache: 'no-store' }), 5000).then(function (r) { return r.ok; }).catch(function () { return false; }); }
  function keep() {   // 存不進去就要說，不然關掉會不見
    try { localStorage.setItem(KEY, JSON.stringify(O)); return true; } catch (e) { return false; }
  }

  // ---------- 平常就先備著：菜單、桌位、每一組，斷網時才有東西可用 ----------
  function plain(g) {
    return { group_id: g.group_id, table_code: g.table_code, guests: g.guests, rev: g.rev, since: new Date(g.since).toISOString(), paid: g.paid,
      cart: g.cart.map(function (l) { return { uid: l.uid, item_id: l.item_id, variant_id: l.variant_id, name: l.name, variant: l.variant, base: l.base, adj: l.adj, quick: l.quick, note: l.note, qty: l.qty, options: l.options, opt_names: l.opt_names }; }) };
  }
  function alive() { return P.groups.filter(function (g) { return g.rev || g.cart.length; }).map(plain); }
  function snap() {
    clearTimeout(snapT); snapT = setTimeout(function () { if (!O && P.loaded && P.menu) store(SNAP, { date: day(), menu: P.menu, seats: P.seats, groups: alive() }); }, 600);
  }

  // ---------- 網路斷了：先問要連熱點還是用斷網模式 ----------
  function ask() {
    if (asking) return asking;
    asking = new Promise(function (done) {
      var s = P.loaded && P.menu ? 1 : read(SNAP), b = document.createElement('div'); b.id = 'offAsk';
      b.innerHTML = '<div><h2>網路已中斷</h2><p><b>請先連接熱點：</b>開啟刷卡 iPhone 的「個人熱點」，再至此 iPad 的「設定 › Wi-Fi」選擇該 iPhone。連線後按「已連線」，所有功能可正常使用。</p><p><b>無法連線時，請啟用離線模式：</b>可點單、收取現金、刷卡及列印單據；無法使用 LINE Pay、會員、作廢訂單與關帳。</p><p class="e" role="alert"></p>' +
        '<div class="b"><button class="btn" data-o="off"' + (s ? '' : ' disabled') + '>啟用離線模式</button><button class="btn pri" data-o="again">已連線，重新嘗試</button></div></div>';
      document.body.appendChild(b);
      b.onclick = function (e) {
        var k = e.target.dataset && e.target.dataset.o, t = b.querySelector('.e'); if (!k || e.target.disabled) return;
        if (k === 'off') { if (!enter()) { t.textContent = '此 iPad 無法儲存資料，無法啟用離線模式。請先連接熱點。'; return; } end('off'); return; }
        e.target.disabled = true; t.textContent = '連線中…';
        probe().then(function (ok) { e.target.disabled = false; if (ok) end('again'); else t.textContent = '仍無法連線，請確認 iPad 已連接 Wi-Fi。'; });
      };
      function end(v) { b.remove(); asking = null; done(v); }
    });
    return asking;
  }
  // 連線失敗：網路其實還在就再送一次，真的斷了才問
  function down(e, n) { return probe().then(function (ok) { if (ok) { if (n >= 2) throw e; return 'again'; } return ask(); }); }

  function enter() {
    if (O) return true;
    var s = P.loaded && P.menu ? { date: day(), menu: P.menu, seats: P.seats, groups: alive() } : read(SNAP); if (!s) return false;
    O = { since: new Date().toISOString(), menu: copy(s.menu), seats: copy(s.seats), groups: s.date === day() ? copy(s.groups) : [], gone: [], orders: [], hold: [] };
    O.groups.forEach(function (g) { g.base = g.rev; });
    if (!keep()) { O = null; return false; }
    on(); return true;
  }
  function on() { net = false; err = ''; IDLE_MIN = 1e9; P.lp = 'off'; bar(); }

  // ---------- 斷網時代替後端回答 ----------
  var NO = '離線時無法使用此功能，請於網路恢復後再操作';
  function group(id) { return O.groups.filter(function (g) { return g.group_id === id; })[0]; }
  function take(x) {   // 畫面送來的一組：完整內容從畫面上拿（送出的那份沒有品名）
    var live = P.groups.filter(function (g) { return g.group_id === x.group_id; })[0], g = group(x.group_id), rev = (g ? g.rev : 0) + 1;
    if (!live) return null; var n = plain(live); n.rev = rev; n.base = g ? g.base : 0; n.paid = g ? g.paid : [];
    if (g) O.groups[O.groups.indexOf(g)] = n; else O.groups.push(n); return n;
  }
  function gone(g) { g.cleared_at = new Date().toISOString(); g.cart = []; O.groups.splice(O.groups.indexOf(g), 1); O.gone.push(g); }
  function me() {   // 目前店員的編號：在通行證裡
    if (op && op.employee_id) return op.employee_id;
    try { return JSON.parse(atob(op.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).e; } catch (e) { return null; }
  }
  function number() { var n = read(NUM), d = day(); n = n && n.d === d ? n.n + 1 : 1; store(NUM, { d: d, n: n }); return '離' + (n < 10 ? '0' : '') + n; }
  function pk(o, t) { return o.invoice && o.invoice.type === t ? o.invoice.value : null; }
  function shown(o) {   // 給畫面和印單用的樣子，跟後端回的一樣
    return { order: { order_id: o.request_id, order_no: o.offline_no, business_date: day(o.at), table_code: o.table_code, group_id: o.group_id, total: o.total, is_addon: o.is_addon, is_today: true, status: 'paid', paid_at: o.at, staff_name: o.staff_name },
      lines: o.lines.map(function (l, i) { return { line_id: posUuid(), sort_no: i + 1, status: 'active', name_snapshot: l.name, variant_snapshot: l.variant, options: l.options, quick: l.quick, note: l.note, qty: l.qty, price_adjust: l.adj, base_price: l.base, unit_price: l.base + l.adj, line_total: (l.base + l.adj) * l.qty }; }),
      payments: o.cash ? [{ method: o.method, amount: o.total - o.cash, received: o.total - o.cash, change_given: 0 }, { method: 'cash', amount: o.cash, received: o.cash, change_given: 0 }] : [{ method: o.method, amount: o.total, received: o.received, change_given: o.received - o.total }], refunds: [],
      invoice: o.total ? { offline: true, amount: o.total, carrier_id: pk(o, 'carrier'), buyer_ubn: pk(o, 'ubn'), love_code: pk(o, 'love') } : null };
  }
  function checkout(x) {
    var old = O.orders.filter(function (o) { return o.request_id === x.request_id; })[0];
    if (old) return Object.assign(shown(old), { group: group(old.group_id) || null });
    if (x.member) return { error: '離線時無法使用會員功能。如先前已按過結帳，可能已扣款，請先連接熱點查單，勿重複收款；如尚未結帳，請改為不使用會員' };
    if (x.method !== 'cash' && x.method !== 'card') return { error: '離線時僅能收取現金與信用卡' };
    var live = P.groups.filter(function (g) { return g.group_id === x.group.group_id; })[0]; if (!live) return { error: '查無此組，請返回桌位圖重新選擇' };
    if (!live.guests) return { error: '請先填寫顧客人數' };
    var lines = [], left = [], total = 0;
    plain(live).cart.forEach(function (l) {
      var n = x.pick.reduce(function (a, k) { return a + (k.uid === l.uid ? k.qty : 0); }, 0), it = posFind(l.item_id), delta = {};
      if (it) it.groups.forEach(function (q) { q.options.forEach(function (o) { delta[o.id] = o.price_delta; }); });
      if (n) { total += (l.base + l.adj) * n; lines.push(Object.assign({}, l, { qty: n, options: l.options.map(function (id, i) { return { id: id, name: l.opt_names[i] || '', price_delta: delta[id] || 0 }; }) })); }
      if (n < l.qty) left.push(Object.assign({}, l, { qty: l.qty - n }));
    });
    if (!lines.length) return { error: '尚未選擇結帳品項' };
    var part = x.cash || 0; if (part && (x.method !== 'card' || part >= total)) return { error: '現金金額須小於應收金額，請重新確認' };
    if (total !== x.expect || (x.method === 'cash' && x.received < total)) return { error: '金額已變更，請重新確認後結帳' };
    var back = copy(O), g = take(x.group), o = { request_id: x.request_id, offline_no: number(), at: new Date().toISOString(), group_id: g.group_id, table_code: g.table_code, method: x.method, cash: part, received: x.method === 'card' ? total : x.received, total: total,
      is_addon: g.paid.length > 0, staff_id: me(), staff_name: op ? op.name : '', lines: lines, invoice: x.invoice || null };
    O.orders.push(o); g.cart = left;
    g.paid = [{ order_id: o.request_id, order_no: o.offline_no, total: total, lines: lines.map(function (l) { return { name: l.name, variant: l.variant, opt_names: l.opt_names, quick: l.quick, note: l.note, adj: l.adj, qty: l.qty }; }) }].concat(g.paid);
    var end = !g.table_code && !left.length; if (end) gone(g);
    if (!keep()) { O = back; return { error: '此 iPad 無法儲存訂單，請先連接熱點再結帳' }; }
    bar(); return Object.assign(shown(o), { group: end ? null : g });
  }
  function local(a, x) {
    var ids = x.group_ids || (x.group ? [x.group.group_id] : []), g, r;
    if (ids.some(function (i) { return O.hold.indexOf(i) >= 0; })) return { error: '此組的 LINE Pay 尚未確認收款，請等候網路恢復' };
    if (a === 'menu') return { ok: true, categories: O.menu };
    if (a === 'board') return { ok: true, seats: O.seats, groups: O.groups, linepay: 'off', lp_open: [] };
    if (a === 'groupSave') { g = take(x.group); if (!g) return { error: '查無此組，請返回桌位圖重新選擇' }; return keep() ? { ok: true, group: g } : { error: '此 iPad 無法儲存資料，請先連接熱點' }; }
    if (a === 'checkout') return checkout(x);
    if (a === 'groupsClear') { ids.forEach(function (i) { if ((g = group(i))) gone(g); }); keep(); return { ok: true }; }
    if (a === 'groupsMove') { r = ids.map(group).filter(Boolean); r.forEach(function (q) { q.table_code = x.table_code; q.rev++; }); O.orders.forEach(function (o) { if (ids.indexOf(o.group_id) >= 0) o.table_code = x.table_code; }); keep(); return { ok: true, groups: r }; }
    if (a === 'groupsMerge') return { error: '離線時無法合併，請分開結帳' };
    if (a === 'ordersFind') return { ok: true, today: day(), min_date: day(), orders: O.orders.slice().reverse().filter(function (o) { return !x.q || JSON.stringify([o.offline_no, o.table_code || OUT, o.total, o.lines.map(function (l) { return l.name; })]).indexOf(x.q) >= 0; }).map(function (o) {
      return { order_id: o.request_id, order_no: o.offline_no, business_date: day(o.at), is_today: true, table_code: o.table_code, group_id: o.group_id, total: o.total, status: 'paid', paid_at: o.at, is_addon: o.is_addon, staff_name: o.staff_name, refunded: 0, method: o.method, cash: o.cash || (o.method === 'cash' ? o.total : 0), ext: o.total, items: o.lines.map(function (l) { return l.name + '×' + l.qty; }).join('、') }; }) };
    if (a === 'orderGet') { r = O.orders.filter(function (o) { return o.request_id === x.order_id; })[0]; return r ? shown(r) : { error: '離線時僅能查看離線後結帳的訂單' }; }
    if (a === 'printed') return { ok: true };
    return { error: NO };
  }

  posApi = function (a, x, n) {
    x = x || {}; n = n || 0;
    if (syncing) return syncing.then(function () { return posApi(a, x, n); });
    if (O) return Promise.resolve().then(function () { return O ? copy(local(a, x)) : posApi(a, x, n); });
    if (a === 'linepayPay') lpGroup[x.request_id] = x.group.group_id;
    var p = send(a, x); if (a !== 'linepayPay' && a !== 'linepayCancel') p = limit(p, a === 'linepayCheck' ? 30000 : 15000);
    return p.then(function (r) { if (!r.error && ASK[a]) snap(); return r; }, function (e) {
      if (!e.net || x.poll || !ASK[a]) throw e;
      return down(e, n).then(function (v) {
        if (v === 'off' && a === 'linepayCheck') {   // 正在等 LINE Pay 結果：先放著，網路恢復後接著確認
          if (lpGroup[x.request_id] && O.hold.indexOf(lpGroup[x.request_id]) < 0) O.hold.push(lpGroup[x.request_id]);
          keep(); P.busy = false; posClose(); P.at = null; P.g = null; posDraw(); toast('此筆 LINE Pay 將於網路恢復後自動確認'); throw e;
        }
        return posApi(a, x, n + 1);
      });
    });
  };

  // ---------- 登入：斷網時沒辦法核對密碼，選名字就能用 ----------
  api = function (a, x) {
    if (O && !auth) return a === 'staff' && read(STAFF) ? Promise.resolve({ ok: true, staff: read(STAFF) }) : Promise.reject(fail(NO));
    return limit(sendApi(a, x), a === 'staff' || a === 'login' ? 15000 : 120000).then(function (r) { if (a === 'staff' && r.staff) store(STAFF, r.staff); return r; }, function (e) {
      if (a !== 'staff' && a !== 'login' || !deviceToken) throw e;
      return down(e, 1).then(function (v) { auth = false; if (v !== 'off') return api(a, x); if (a === 'staff') return api(a, x); drawStaff(); throw fail('離線中，請選擇姓名'); });
    });
  };
  drawStaff = function () {
    drawNames(); if (!O || auth) return;
    $('pinWho').textContent = '離線中，請選擇姓名，無須輸入密碼';
    [].forEach.call($('staff').children, function (b) {
      b.onclick = function () { var s = staffList.filter(function (q) { return q.employee_id === b.getAttribute('data-id'); })[0]; op = { name: s.name, employee_id: s.employee_id, token: '' }; store(OKEY, op); mode = 'pos'; toMain(); };
    });
  };
  // 背景自動更新（盤點提醒、Sold Out）斷網時先停，不要一直跳「不能用」
  var stock = loadStock, fresh = refresh;
  loadStock = function (quiet) { return O && quiet ? Promise.resolve() : stock(quiet); };
  refresh = function (poll) { return O && poll ? Promise.resolve() : fresh(poll); };
  toMain = function () { if (O) mode = 'pos'; if (O && auth && op && op.token) { auth = false; main(); sync(); } else main(); };

  // 平常就先把店員名單存在這台：已經登入的 iPad 開頁時不會問名單，等斷網才問就來不及了
  function names() { if (deviceToken && !O) sendApi('staff').then(function (r) { if (r.staff) store(STAFF, r.staff); }).catch(function () {}); }

  // ---------- 網路恢復：補傳 ----------
  function valid() { try { return JSON.parse(atob(op.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')).replace(/[^\x20-\x7e]/g, '')).exp > Date.now() + 5000; } catch (e) { return false; } }
  function idle() { return !P.busy && !P.writing && $('posDlg').classList.contains('hide'); }
  function sync() {
    if (!O || syncing) return; P.groups.forEach(function (g) { if (g.dirty && !g.timer && !g.job) posSave(g); });
    if (!valid()) { if (P.busy) return; posClose(); auth = true; toLogin(); return; }
    if (!idle() || P.groups.some(function (g) { return g.dirty || g.job; })) { tryAt = 0; return; }
    var held = function (g) { return O.hold.indexOf(g.group_id) < 0; }, lite = function (g) { return { group_id: g.group_id, table_code: g.table_code, guests: g.guests, since: g.since, cleared_at: g.cleared_at || null, rev: g.base || 0, cart: g.cart }; };
    var body = { orders: O.orders, groups: O.gone.concat(O.groups).filter(held).map(lite) }, sent = O.orders.slice(); err = '';
    auth = true;   // 補傳時如果通行證剛好過期，要走正常的登入
    var job = limit(send('offlineSync', body), 40000); bar('補傳中…');
    syncing = job.then(function (r) {
      if (r.error) { err = r.error; tryAt = Date.now() + 30000; return; }
      var bad = sent.filter(function (o) { return r.bad.some(function (b) { return b.request_id === o.request_id; }); });
      if (bad.length) store('mt_pos_off_bad', (read('mt_pos_off_bad') || []).concat(bad));   // 沒傳上去的留一份在這台，不會不見
      O = null; store(KEY, null); IDLE_MIN = IDLE; lastAct = Date.now(); P.groups.forEach(function (g) { g.dirty = false; }); return { r: r, sent: sent, bad: bad };
    }, function (e) { if (!e.net && !op) return; tryAt = Date.now() + 10000; if (!e.net) err = e.message; }).then(function (d) {
      syncing = null; if (d) auth = false; else if (op) auth = false; bar(); if (d) finish(d);
    });
  }
  function finish(d) {
    if (mode === 'pos') posLoad();
    if (!d.sent.length && !d.r.notes.length) return toast('網路已恢復，所有功能可正常使用');
    var no = {}; d.r.done.forEach(function (x) { no[x.request_id] = x.order_no; });
    posDlg('<h2>網路恢復了，已補傳 ' + d.r.done.length + ' 張訂單</h2><div class="pg-found" style="height:auto;max-height:40vh">' + d.sent.filter(function (o) { return no[o.request_id]; }).map(function (o) {
      return '<div class="pg-ln" style="padding:8px 0"><div class="nm">' + esc(o.offline_no) + ' → 單號 ' + esc(no[o.request_id]) + '　' + esc(o.table_code || OUT) + '</div><b>' + money(o.total) + '</b></div>'; }).join('') + '</div>' +
      (d.bad.length ? '<p style="color:var(--out);font-weight:700">' + d.bad.map(function (o) { return esc(o.offline_no) + '（' + money(o.total) + '）'; }).join('、') + ' 上傳失敗。款項已收取，訂單仍保存在此 iPad，請通知負責人。</p>' : '') +
      (d.sent.some(function (o) { return no[o.request_id] && o.total && !pk(o, 'carrier') && !pk(o, 'love'); }) ? '<p>如顧客需要紙本發票，請至「查單」開啟訂單，按「列印發票」。</p>' : '') +
      d.r.notes.map(function (t) { return '<p style="color:var(--out)">' + esc(t) + '</p>'; }).join('') + '<div class="acts"><button class="btn pri" data-a="shut">確定</button></div>', false);
  }
  setInterval(function () {
    if (!O || syncing || asking || document.hidden) return;
    probe().then(function (ok) { if (!O || syncing) return; net = ok; if (ok && Date.now() > tryAt && valid() && idle() && !$('sMain').classList.contains('hide')) sync(); else bar(); });
  }, 6000);

  // ---------- 最上面的提示條 ----------
  function bar(t) {
    var b = $('offBar'); document.body.classList.toggle('off', !!O); if (!O) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'offBar'; b.setAttribute('role', 'status'); document.body.appendChild(b); b.onclick = function (e) { if (e.target.dataset.o === 'sync') { tryAt = 0; sync(); } }; }
    var n = O.orders.length, w = n ? '有 ' + n + ' 張訂單尚未上傳' : '訂單暫存於此 iPad';
    b.className = net ? 'back' : '';
    b.innerHTML = t ? '<b>' + t + '</b>' : net ? '<b>網路恢復了</b><span>' + (err ? '補傳失敗：' + esc(err) : w) + '</span>' + (auth ? '' : '<button data-o="sync">' + (valid() ? '現在補傳' : '輸入密碼，恢復連線') + '</button>') : '<b>離線中</b><span>' + w + (cached() ? '' : '。請勿關閉或重新整理此頁') + '</span>';
  }
  function cached() { return !!(navigator.serviceWorker && navigator.serviceWorker.controller); }

  var css = document.createElement('style');
  css.textContent = '#offBar{position:fixed;inset:0 0 auto;height:40px;z-index:25;background:#9c3b1f;color:#fff;display:flex;align-items:center;gap:14px;padding:0 16px;font-size:15px}#offBar.back{background:#2f6b46}#offBar button{font:inherit;font-weight:700;border:0;border-radius:8px;padding:5px 14px;background:#fff;color:#2a2622;margin-left:auto}' +
    'body.off{padding-top:40px}body.off .main{min-height:calc(100vh - 40px)}body.off .posmode.main{height:calc(100vh - 40px);height:calc(100dvh - 40px);min-height:520px}body.off .posmode~#toast{top:52px}' +
    '#offAsk{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px}#offAsk>div{background:#fff;border-radius:18px;padding:24px;max-width:560px;color:var(--ink)}#offAsk h2{margin:0 0 10px;color:var(--out)}#offAsk p{margin:0 0 12px;line-height:1.6}#offAsk .e{min-height:1.5em;color:var(--out);font-weight:700}#offAsk .b{display:flex;gap:10px}#offAsk .b .btn{flex:1;min-height:58px}';
  document.head.appendChild(css);

  // 可以的話，把這一頁也存在 iPad：斷網時重新整理還打得開（Star webPRNT Browser 不一定支援）
  if (navigator.serviceWorker) navigator.serviceWorker.register('counter-sw.js').catch(function () {});

  O = read(KEY); names(); if (O) { on(); if (op) { mode = 'pos'; toMain(); } else toLogin(); }   // 斷網到一半重新打開：接著用
  else if (deviceToken && !op) toLogin();                       // 斷網時才打開這一頁：重新問一次名單，才會跳出斷網的說明
})();
