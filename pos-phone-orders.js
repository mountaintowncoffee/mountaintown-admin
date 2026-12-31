/*
 ===== 版本紀錄（最新在最上面）=====
 檔名：pos-phone-orders.js（櫃檯手機訂單）｜ 放在 GitHub Pages：mountaintown-admin ｜ 由 counter.html 載入，後端：雲端小程式 pos（phonePoll、phonePrinted、phoneTest）
 2026-12-31-01  收手機訂單時，順便更新有幾位顧客在等綁定確認（交給 counter.html 的 mbWait 顯示）。
 2026-12-30-01  第一版（負責人 12/30「可以開始寫」）：每 10 秒收一次手機訂單。手機付好款的自動列印單據和紙本發票，畫面鎖住時也會印；印過的記在這台，不會印兩次；
                沒印成功會在畫面下方提醒並自動再印。清單可以收款、取消、補印、查單。「測試連結」給負責人在開放前用自己的手機試。
 只有 Star webPRNT Browser 能自動列印；這台沒開著時，顧客的手機會顯示暫停點餐。這個檔不存任何顧客資料，只存印過的單據編號。
*/
var PH = (function () {
  var KEY = 'mt_pos_phone', list = [], wait = null, busy = false, bad = {};
  function printedBefore(id) { return (read(KEY) || []).indexOf(id) >= 0; }
  function name(o) { return '手機訂單 No.' + o.no; }
  function waiting() { return list.filter(function (o) { return o.status === 'desk'; }).length; }
  function button() { var n = waiting(); return '<button class="btn" id="phBtn" data-a="phone" aria-label="手機訂單，待收款 ' + n + ' 張"' + (n ? ' style="border-color:var(--out);color:var(--out)"' : '') + '>手機訂單' + (n ? '（' + n + '）' : '') + '</button>'; }
  function say() {
    var b = $('phBar'), n = Object.keys(bad); if (!b) { b = document.createElement('div'); b.id = 'phBar'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.hidden = !n.length; b.textContent = n.length ? n.map(function (k) { return '手機訂單 No.' + bad[k].no; }).join('、') + ' 未成功列印（' + bad[n[0]].why + '）。請確認出單機，系統將自動重新列印。' : '';
  }
  function done(id) { return posApi('phonePrinted', { order_id: id, poll: true }).catch(function () {}); }
  function print(r) {
    var id = r.order.order_id; if (printedBefore(id)) return done(id);   // 印好了但剛才沒回報成功
    if (INV.paper(r.invoice)) r.inv = r.invoice;
    wait = id; wpPrint(r, 'off', { phone: id, no: r.order.order_no });
  }
  function printed(p, code, msg) {
    if (wait === p.phone) wait = null;
    if (code === '0') { store(KEY, (read(KEY) || []).concat(p.phone).slice(-200)); delete bad[p.phone]; toast('手機訂單 No.' + p.no + ' 已列印'); done(p.phone); }
    else bad[p.phone] = { no: p.no, why: msg || '代碼 ' + code };
    say();
  }
  function poll() {
    if (busy || !deviceToken || document.hidden) return Promise.resolve(); busy = true;
    return posApi('phonePoll', { print: WEBPRNT && !wait, poll: true }).then(function (r) {
      busy = false; if (r.error) return; list = r.orders; mbWait(r.bind || 0);
      list.forEach(function (o) { if (o.printed || o.status !== 'paid') delete bad[o.order_id]; }); say();
      if ($('phBtn')) { $('phBtn').outerHTML = button(); posFit(); } if ($('phList')) $('phList').innerHTML = rows();
      if (r.print) print(r.print);
    }).catch(function () { busy = false; });
  }
  setInterval(poll, 10000); setTimeout(poll, 1500);

  // ---------- 清單 ----------
  var HOW = { desk: '待櫃檯收款', paid: '已付款', cancel: '已取消', 'void': '已作廢' };
  function rows() {
    return list.map(function (o) {
      var no = '<b>No.' + esc(o.no) + '　' + (o.kind === 'out' ? OUT : '內用 ' + esc(o.table || '')) + '</b>', off = o.status === 'cancel' || o.status === 'void';
      return '<div class="pg-ln" style="padding:8px 0"><div class="nm"' + (off ? ' style="color:var(--muted)"' : '') + '>' + no + (o.kind === 'out' ? '　' + (o.pickup ? '取餐 ' + esc(o.pickup) : '儘快製作') : '') + (o.test ? '　（測試）' : '') + '<small>' + esc(o.items || '') + '<br>' + posTime(o.at).slice(11) + '　<b style="color:var(' + (o.status === 'desk' ? '--out' : '--muted') + ')">' + HOW[o.status] + '</b>' + (o.status === 'paid' && o.method === 'line' ? '　LINE Pay' : '') + (o.status === 'paid' && !o.printed ? '　尚未列印' : '') + '</small></div><b>' + money(o.due) + '</b>' +
        (o.status === 'desk' ? '<button class="btn del" data-a="drop" data-v="' + o.id + '">取消</button><button class="btn pri" data-a="pay" data-v="' + o.id + '">收款</button>' : off ? '' : '<button class="btn" data-a="again" data-v="' + o.order_id + '">補印</button><button class="btn" data-a="see" data-v="' + esc(o.no) + '">查單</button>') + '</div>';
    }).join('') || '<p class="pg-empty">今日尚無手機訂單。</p>';
  }
  function find(id) { return list.filter(function (o) { return o.id === id; })[0]; }
  function open() {
    posDlg('<h2>今日手機訂單</h2><p>' + (WEBPRNT ? '已於手機付款的訂單將自動列印。請保持此畫面開啟，關閉時顧客將無法使用手機點餐。' : '此瀏覽器無法自動列印手機訂單，請改用 Star webPRNT Browser。') + '</p><div class="pg-found" id="phList">' + rows() + '</div><div class="acts"><button class="btn" data-a="test">測試連結</button><button class="btn" data-a="shut">關閉</button></div>', true, {
      shut: posClose, test: test, again: function (id) { posReprint(id); }, see: function (no) { F.date = null; F.q = no; F.all = false; posFindOpen(); }, pay: function (id) { group(id, function (g) { P.at = g.table_code || OUT; P.g = g; P.cat = 0; P.find = null; posClose(); posDraw(); posPay(); }); }, drop: drop });
    poll();
  }
  function group(id, go) {   // 這張手機單在哪一組；剛送來的可能還沒讀到，重讀一次
    var o = find(id); function at() { return o && P.groups.filter(function (g) { return g.group_id === o.group_id; })[0]; }
    function has(g) { return g && g.phone && g.phone.some(function (f) { return f.no === o.no; }); }
    if (has(at())) return go(at(), o);
    posLoad().then(function () { if (has(at())) go(at(), o); else { toast('此訂單已變更，請重新確認'); poll(); } });
  }
  function drop(id) {
    group(id, function (g, o) {
      posDlg('<h2>確定取消此訂單？</h2><p>' + name(o) + '　' + esc(o.items || '') + '</p><p>此訂單尚未收款，取消後品項將自桌位移除。</p><div class="acts"><button class="btn" data-a="back">返回</button><button class="btn pri" data-a="yes">取消訂單</button></div>', false, { back: open, yes: function () {
        var f = g.phone.filter(function (x) { return x.no === o.no; })[0], left = g.cart.filter(function (l) { return f.uids.indexOf(l.uid) < 0; }); posClose();
        var go; if (left.length || g.paid.length) { g.cart = left; posTouch(g); go = posWait(g).then(function () { return posLoad(); }); } else go = posClearGroups([g]);
        go.then(function () { return poll(); }).then(function () { toast(name(o) + ' 已取消'); open(); }, function (e) { toast(e.message); });
      } });
    });
  }

  // ---------- 開放前測試 ----------
  function test() {
    posApi('phoneTest').then(function (r) {
      if (r.error) return toast(r.error);
      var q = qrcode(0, 'M'); q.addData(r.url); q.make();
      posDlg('<h2>手機點餐測試</h2><p>請以手機掃描，兩小時內有效。僅供內部測試，請勿提供給顧客。</p><div style="display:grid;place-items:center">' + q.createSvgTag({ cellSize: 6, margin: 12 }) + '</div><p style="margin-top:10px">測試訂單會進入桌位、列印單據並計入當日營業額，測試後請作廢。' + (r.linepay === 'test' ? '<br>LINE Pay 為測試環境，不會實際扣款。' : r.linepay === 'live' ? '<br><b style="color:var(--out)">LINE Pay 為正式環境，將實際扣款。</b>' : '') + '</p><div class="acts"><button class="btn pri" data-a="back">返回</button></div>', false, { back: open });
    }).catch(function (e) { toast(e.message); });
  }
  return { button: button, open: open, printed: printed, poll: poll };
})();
