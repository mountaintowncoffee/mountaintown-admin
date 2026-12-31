/*
 ===== 版本紀錄（最新在最上面）=====
 檔名：pos-invoice.js（櫃檯電子發票）｜ 放在 GitHub Pages：mountaintown-admin ｜ 由 counter.html 載入，後端：雲端小程式 pos
 2026-12-31-02  負責人 12/31：買賣方統一編號、總計放大，金額加千分位。照財政部格式：標題、年期別、號碼（含補印）字高 0.5 公分以上，其他 0.2 公分以上；
                前 9 公分（±3%）的項目和順序不能增減，所以總計前面不加 $。發票排版改字體大小時要一起確認這幾項。
 2026-12-31-01  更正錯字「修修改發票」→「修改發票」。
 2026-12-30-03  負責人 12/30「可以開始寫」：「紙本發票」改成按鈕並預設選取；一格輸入載具、統一編號或捐贈碼，依內容顯示對應的按鈕，捐贈要按一下才算；手機條碼一律叫載具；用字改正式。
 2026-12-30-02  接光貿（負責人 12/30「可以寫」）：正式開立後印真的號碼和 QR Code（新檔 lib/qrcode-2.0.4.js）；還沒開好的不印、會寫原因，開好後到「查單」印；沒開成功的可以用「改發票」重開。
                現在還是測試：紙本照樣印「測試，不是發票」，QR Code 是假的內容，只用來看印得清不清楚。自然人憑證載具只收 TP 開頭（光貿的規定）。
 2026-12-30-01  第一版（負責人 12/30「可以寫」，畫面照預覽第三版）：結帳和儲值多一格「載具或統編」，自己判斷是載具還是統編；掃載具；捐贈；空白＝印紙本。
                改發票（原本那張作廢、重開一張，不用重收錢）、印發票、補印。還沒選加值中心：紙本印「測試，不是發票」和假號碼，不會真的開出去。
 這個檔不存任何載具、統編；會員記住的載具只放在資料庫。
*/
var INV = (function () {
  var logo = new Image(); logo.src = 'data:image/png;base64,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';
  function taxOk(v) {   // 統一編號檢查碼（2023 年起可被 5 整除就算對）
    if (!/^\d{8}$/.test(v)) return false;
    var s = v.split('').reduce(function (a, d, i) { var n = d * [1, 2, 1, 2, 1, 2, 4, 1][i]; return a + Math.floor(n / 10) + n % 10; }, 0);
    return s % 5 === 0 || (v[6] === '7' && (s + 1) % 5 === 0);
  }
  function isCarrier(v) { return /^\/[0-9A-Z.+-]{7}$/.test(v) || /^TP\d{14}$/.test(v); }
  function clean(v) { return String(v || '').toUpperCase().replace(/[^0-9A-Z.+\/-]/g, ''); }

  // ---------- 一格自動判斷。o = { carrier: 會員記住的載具, member: 有沒有會員, change: 內容變了, was: 原本的內容（改發票用） } ----------
  function field(host, o) {
    var val = o.val != null ? o.val : o.carrier || '', give = !!o.give, love = /^\d{3,7}$/;
    function kind() { return !val ? 'paper' : isCarrier(val) ? 'carrier' : taxOk(val) ? 'ubn' : give && love.test(val) ? 'love' : ''; }
    function say() {
      var t = kind();
      if (o.was != null && t && val === o.was && !o.redo) return ['', '與原發票相同。' + (val ? '如需改為列印紙本，請按「紙本發票」。' : '')];
      if (t === 'paper') return ['', '列印紙本發票。'];
      if (t === 'carrier') return ['good', '發票將存入載具，不列印紙本。' + (o.carrier === val ? '已帶入會員上次使用的載具。' : o.member ? '將為此會員記住載具。' : '')];
      if (t === 'ubn') return ['good', '將列印紙本發票並載明統一編號。'];
      if (t === 'love') return ['good', '發票將捐贈至 ' + val + '，不列印紙本。'];
      if (/^\d{8}$/.test(val)) return ['ng', '統一編號不正確，請與顧客確認。'];
      if (love.test(val)) return ['ng', '如為捐贈碼，請按「捐贈發票」；統一編號須為 8 位數字。'];
      return ['ng', '格式不正確。載具為 / 開頭共 8 碼，統一編號為 8 位數字，捐贈碼為 3 至 7 位數字。'];
    }
    function live() {
      var m = say(), e = $('ivMsg'), t = kind(), k = $('ivKind'); if (!e) return;
      e.textContent = m[1]; e.style.color = m[0] === 'ng' ? 'var(--out)' : m[0] === 'good' ? '#2F6B4F' : ''; e.style.fontWeight = m[0] ? 700 : 400;
      $('ivPaper').classList.toggle('on', t === 'paper'); $('ivPaper').setAttribute('aria-pressed', t === 'paper');
      k.innerHTML = t === 'carrier' ? '<button type="button" class="btn on" aria-pressed="true">載具</button>' : t === 'ubn' ? '<button type="button" class="btn on" aria-pressed="true">統一編號</button>' : love.test(val) ? '<button type="button" class="btn' + (give ? ' on' : '') + '" id="ivGive" aria-pressed="' + give + '">捐贈發票</button>' : '';
      if ($('ivGive')) $('ivGive').onclick = function () { if (P.busy) return; give = !give; live(); };
      if (o.change) o.change();
    }
    function draw() {
      host.innerHTML = '<label class="f" for="ivV">發票</label><div class="iv-row"><button type="button" class="btn" id="ivPaper">紙本發票</button><span id="ivKind"></span></div><div class="mb-find" style="margin:0"><input class="pg-fld" id="ivV" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16" style="font-size:16px;padding:0 10px" placeholder="請輸入載具 / 統一編號 / 捐贈碼" value="' + esc(val) + '">' +
        '<button type="button" class="btn" id="ivScan" style="padding:0 10px">掃描載具</button></div><p id="ivMsg" role="status" style="margin:6px 0 0;font-size:14px;min-height:1.5em"></p>';
      $('ivV').oninput = function () { var v = clean($('ivV').value); if (v !== $('ivV').value) $('ivV').value = v; if (!love.test(v)) give = false; val = v; live(); };
      $('ivPaper').onclick = function () { if (P.busy) return; val = ''; give = false; $('ivV').value = ''; live(); };
      $('ivScan').onclick = function () { if (P.busy) return; scan(function (v) { val = v; give = false; if ($('ivV')) draw(); }); };
      live();
    }
    draw();
    return {
      ok: function () { return !!kind() && (o.was == null || val !== o.was || !!o.redo); },
      pick: function () { var t = kind(); return !t || t === 'paper' ? null : { type: t, value: val }; },
      set: function (i) { val = i && (i.value || i.carrier_id || i.buyer_ubn || i.love_code) || ''; give = !!i && (i.type === 'love' || !!i.love_code); draw(); },   // 手機單上顧客自己填的
      member: function (m) { var old = o.carrier || ''; o.member = !!m; o.carrier = m && m.carrier || ''; if (!give && val === old) val = o.carrier; draw(); }   // 換會員：店員自己打的不蓋掉
    };
  }

  // ---------- 掃載具：另外開一層，結帳畫面不會不見 ----------
  function scan(done) {
    var b = document.createElement('div'); b.id = 'ivCam';
    b.innerHTML = '<div role="dialog" aria-label="掃描載具"><div class="pg-cam"><video id="ivVideo" muted playsinline></video><p id="ivCamT">鏡頭開啟中…</p></div><div class="acts"><button class="btn" data-i="shut">改為手動輸入</button><button class="btn" data-i="flip">切換前後鏡頭</button></div></div>';
    document.body.appendChild(b);
    function say(t) { if ($('ivCamT')) $('ivCamT').textContent = t; }
    function shut() { if (window.PayScan) PayScan.stop(); document.removeEventListener('visibilitychange', hid); b.remove(); }
    function hid() { if (document.hidden) shut(); }
    var on = { read: function (t) { t = clean(t); return isCarrier(t) ? t : null; }, onCode: function (v) { shut(); done(v); }, onOther: function () { say('無法辨識載具，請顧客開啟載具畫面'); }, onError: function (m) { say(m + '請改為手動輸入。'); } };
    b.onclick = function (e) { var k = e.target.dataset.i; if (k === 'shut') shut(); if (k === 'flip' && window.PayScan) PayScan.flip(on); };
    document.addEventListener('visibilitychange', hid);
    on.video = b.querySelector('video');
    posLpJs().then(function () { if (!b.isConnected) return; say('請顧客將載具對準鏡頭，距離約 15 公分'); PayScan.start(on); }).catch(function (e) { say(e.message); });
  }

  // ---------- 紙本 ----------
  function paper(i) { return !!i && !i.offline && !i['void'] && !i.carrier_id && !i.love_code && (i.env !== 'live' || !!i.qr_left); }   // 正式的要等光貿開好才能印
  function test(i) { return i.env !== 'live' || !i.invoice_no; }
  function no(i) { return i.invoice_no ? i.invoice_no.slice(0, 2) + '-' + i.invoice_no.slice(2) : 'ZZ-00000000'; }
  function month(i) { var m = +i.period.slice(3); return i.period.slice(0, 3) + '年' + String(m - 1).padStart(2, '0') + '-' + String(m).padStart(2, '0') + '月'; }
  var C39 = { 0: '000110100', 1: '100100001', 2: '001100001', 3: '101100000', 4: '000110001', 5: '100110000', 6: '001110000', 7: '000100101', 8: '100100100', 9: '001100100', A: '100001001', B: '001001001', C: '101001000', D: '000011001', E: '100011000', F: '001011000', G: '000001101', H: '100001100', I: '001001100', J: '000011100', K: '100000011', L: '001000011', M: '101000010', N: '000010011', O: '100010010', P: '001010010', Q: '000000111', R: '100000110', S: '001000110', T: '000010110', U: '110000001', V: '011000001', W: '111000000', X: '010010001', Y: '110010000', Z: '011010000', '*': '010010100' };
  function bars(x, str, left, y, h) {   // Code 39：細 1 點、粗 2 點，字和字中間空 1 點
    ('*' + str + '*').split('').forEach(function (ch) { C39[ch].split('').forEach(function (w, i) { var n = w === '1' ? 2 : 1; if (i % 2 === 0) x.fillRect(left, y, n, h); left += n; }); left += 1; });
    return left;
  }
  function qrs(x, W, y, left, right) {   // 左右兩個一樣大（最小第 6 版、容錯 L）；每個至少 1.5 公分＝120 點
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    function make(s, v) { var q = qrcode(v, 'L'); q.addData(s); q.make(); return q; }
    var v = Math.max(6, (make(left, 0).getModuleCount() - 17) / 4, (make(right, 0).getModuleCount() - 17) / 4), a = make(left, v), n = a.getModuleCount(), k = Math.max(2, Math.min(4, Math.floor((W - 40) / 2 / n))), gap = Math.floor((W - 2 * n * k) / 3);
    [a, make(right, v)].forEach(function (q, j) { for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(gap + j * (n * k + gap) + c * k, y + r * k, k, k); });
    return n * k;
  }
  function canvas(i, r) {
    var W = 384, F = '"PingFang TC", "Noto Sans TC", sans-serif', c = document.createElement('canvas'), x = c.getContext('2d'), y = 0, t = test(i); c.width = W; c.height = 3000;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.textBaseline = 'top';
    function mid(s, n, bold) { x.font = (bold ? 'bold ' : '') + n + 'px ' + F; x.textAlign = 'center'; x.fillText(s, W / 2, y); y += Math.round(n * 1.25); }
    function two(a, b, n, bold) { x.font = (bold ? 'bold ' : '') + n + 'px ' + F; x.textAlign = 'right'; x.fillText(b || '', W - 6, y); var w = W - 24 - x.measureText(b || '').width; x.textAlign = 'left'; while (a.length > 1 && x.measureText(a).width > w) a = a.slice(0, -1); x.fillText(a, 6, y); y += Math.round(n * 1.35); }
    function fit(s, n, bold, max) { do { x.font = (bold ? 'bold ' : '') + n + 'px ' + F; } while (x.measureText(s).width > max && --n > 18); return n; }   // 太寬就縮小到放得下
    function big(s, n) { n = fit(s, n, true, W - 8); x.textAlign = 'center'; x.fillText(s, W / 2, y); y += Math.round(n * 1.14); }
    function pair(a, b, n, m) {   // 左右各一項，m＝右邊的字級（粗體）
      m = m || n; var h = Math.max(n, m); x.textAlign = 'left'; fit(a, n, false, b ? W / 2 - 10 : W - 12); x.fillText(a, 6, y + (h - n) * 0.85);
      if (b) { fit(b, m, m > n, W / 2 - 4); x.textAlign = 'right'; x.fillText(b, W - 6, y); } y += Math.round(h * 1.22);
    }
    function mark() { x.fillRect(0, y, W, 46); x.fillStyle = '#fff'; x.font = 'bold 30px ' + F; x.textAlign = 'center'; x.fillText('測試，不是發票', W / 2, y + 7); x.fillStyle = '#000'; y += 56; }
    if (t) mark();
    if (logo.complete && logo.naturalWidth) { x.drawImage(logo, Math.round((W - logo.naturalWidth) / 2), y); y += logo.naturalHeight + 12; } else mid('貓燙', 40, true);
    big('電子發票證明聯' + (i.printed ? '補印' : ''), 44); big(month(i), 56); big(no(i), 56); y += 2;
    two(when(i.at), i.buyer_ubn ? '格式 25' : '', 24); pair('隨機碼 ' + (t ? '0000' : i.random_code), '總計 ' + num(i.amount), 25, 30); pair('賣方 ' + (i.seller || '00000000'), i.buyer_ubn ? '買方 ' + i.buyer_ubn : '', 28); y += 4;
    var str = t ? i.period + 'ZZ000000000000' : i.barcode; bars(x, str, Math.round((W - (str.length + 2) * 13) / 2), y, 50); y += 62;
    y += qrs(x, W, y, t ? 'ZZ00000000' + i.period.slice(0, 3) + '01010000' + '0000000000000000' + '00000000' + '00000000' + 'AAAAAAAAAAAAAAAAAAAAAA==:**********:1:1:1:' : i.qr_left, t ? '**測試:1:0' : i.qr_right) + 12;
    if (i.buyer_ubn) {
      x.fillRect(0, y, W, 2); y += 10; mid('交易明細', 22, true);
      if (r && r.order) { ticketLines(r).forEach(function (l) { two(l.name_snapshot + ' ×' + l.qty, num(l.line_total), 22); }); ticketMem(r).forEach(function (q) { two(q[0], q[1].replace('$', ''), 22); }); } else two('會員儲值', num(i.amount), 22);
      two('銷售額', num(i.amount - i.tax), 22); two('稅額', num(i.tax), 22); two('總計', num(i.amount), 28, true); y += 4;
    }
    if (t) mark();
    var out = document.createElement('canvas'); out.width = W; out.height = y; out.getContext('2d').drawImage(c, 0, 0); return out;
  }
  function num(n) { return Number(n).toLocaleString('en-US'); }   // 千分位
  function when(t) { var d = new Date(new Date(t).getTime() + 288e5).toISOString(); return d.slice(0, 10) + ' ' + d.slice(11, 19); }

  // 這張發票現在怎樣，一句話
  function text(i) {
    if (!i) return '';
    if (i['void']) return '發票已作廢';
    var how = i.buyer_ubn ? '紙本，統一編號 ' + i.buyer_ubn : i.carrier_id ? '載具 ' + i.carrier_id : i.love_code ? '捐贈 ' + i.love_code : '紙本';
    return '發票 ' + money(i.amount) + '　' + how + (i.offline ? '（網路恢復後開立）' : i.env === 'live' ? (i.invoice_no ? '　' + no(i) : i.status === 'failed' ? '（開立失敗：' + (i.error || '') + '。請按「修改發票」重新開立）' : '（開立中，系統會自動重送' + (i.carrier_id || i.love_code ? '' : '，完成後請至「查單」列印發票') + '）') : '（測試，未實際開立）') + (i.back ? '，已退 ' + money(i.back) : '');
  }
  function html(i) { return i ? '<p>' + esc(text(i)) + '</p>' : ''; }
  // 只印發票
  function print(i, r) {
    var q = { only: true, inv: i, order: r && r.order, lines: r && r.lines, payments: r && r.payments, member: r && r.member };
    P.again = function () { posPrint('invoice', q, 'off', { invoice_id: i.invoice_id, only: true }); }; P.again();
  }
  // 改發票：r = 那張單（儲值沒有）
  function change(i, r, back) {
    var was = i.carrier_id || i.buyer_ubn || i.love_code || '', redo = i.status === 'failed', f;
    posDlg('<h2>修改發票' + (r && r.order ? '　單號 ' + esc(r.order.order_no) : '') + '</h2><p>' + esc(text(i)) + '。</p><p>' + (redo ? '請確認以下內容後重新開立。' : '') + '原發票將作廢' + (paper(i) ? '，請收回顧客持有的紙本' : '') + '，無須重新收款。</p><div id="ivF"></div><p id="mbErr" role="alert" style="color:var(--out);min-height:1.5em;margin:0"></p><div class="acts"><button class="btn" data-a="back">取消</button><button class="btn pri" id="mbOk" data-a="yes">作廢並重新開立</button></div>', false, {
      back: function () { if (!P.busy) back ? back() : posClose(); },
      yes: function () { if (!f.ok()) return; mbSend('mbOk', 'invoiceChange', { invoice_id: i.invoice_id, invoice: f.pick() }, function (x) {
        var n = x.invoice; posDlg('<h2>發票已更新</h2>' + html(n) + '<div class="acts"><button class="btn pri" data-a="shut">確定</button></div>'); if (r) r.invoice = n; if (paper(n)) print(n, r);
      }); }
    });
    f = field($('ivF'), { was: was, val: was, redo: redo, give: !!i.love_code, change: function () { if (f && $('mbOk')) $('mbOk').disabled = !f.ok() || P.busy; } }); $('mbOk').disabled = !redo;
  }
  function changeTopup(id) { mbGo(posApi('invoiceGet', { topup_id: id }), function (r) { if (!r.invoice) return toast('此筆儲值無發票'); if (!r.invoice.can_change) return toast('此發票已無法修改'); change(r.invoice, null); }); }

  var css = document.createElement('style');
  css.textContent = '.iv-row{display:flex;gap:8px;margin-bottom:8px}.pgd .iv-row .btn,.iv-row .btn{min-height:44px}.iv-row .btn.on{background:var(--ink);border-color:var(--ink);color:#fff}#ivCam{position:fixed;inset:0;z-index:55;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:20px}#ivCam>div{background:#fff;border-radius:18px;padding:20px;width:min(640px,100%)}';
  document.head.appendChild(css);
  return { field: field, paper: paper, canvas: canvas, text: text, html: html, print: print, change: change, changeTopup: changeTopup };
})();
