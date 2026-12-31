/*
 ===== 版本紀錄（最新在最上面）=====
 檔名：pay-scan.js（用鏡頭掃客人的付款碼）｜ 放在 GitHub Pages：mountaintown-admin ｜ 給 linepay-test.html 用，之後櫃檯結帳也用同一支
 2026-12-31-01  負責人 12/31：開啟鏡頭時預設用後置鏡頭（原本是前置），LINE Pay 付款碼和發票載具都一樣；仍可按「切換前後鏡頭」。
 2026-12-30-02  負責人 12/30「可以開始寫」：畫面用字改正式，沒有改做法。
 2026-12-30-01  也可以掃發票載具（Code 39）：start 的 o.read 自己判斷讀到的字對不對；沒給就照舊只收 18 位數字付款碼。
 2026-12-29-01  新增：開鏡頭、讀 LINE Pay 付款碼（條碼或 QR Code，18 位數字）、換前後鏡頭。畫面只在這台裡讀，不存、不上傳。
                讀碼程式庫：lib/zxing-0.21.3.min.js（MIT 授權）。
*/
var PayScan = (function () {
  var stream = null, timer = null, run = 0, facing = 'environment', reader = null;
  function stop() { run++; clearTimeout(timer); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  function why(e) {
    var n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return '尚未取得鏡頭權限。請至 iPad「設定」選擇此 App，並開啟「相機」。';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return '找不到鏡頭。';
    if (n === 'NotReadableError') return '鏡頭正由其他 App 使用。';
    return '無法開啟鏡頭（' + (n || (e && e.message) || '不明原因') + '）。';
  }
  function decode(video, cv, turn) {
    var w = video.videoWidth, h = video.videoHeight; if (!w) return null;
    // 一次讀整個畫面、一次只讀中間（離鏡頭遠的時候比較讀得到）
    var k = turn % 2 ? 0.6 : 1, sw = w * k, sh = h * k, s = Math.min(1, 1280 / sw), x = cv.getContext('2d', { willReadFrequently: true });
    cv.width = Math.round(sw * s); cv.height = Math.round(sh * s); x.drawImage(video, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
    var d = x.getImageData(0, 0, cv.width, cv.height).data, g = new Uint8ClampedArray(cv.width * cv.height);
    for (var i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 151 + d[j + 2] * 28) >> 8;
    try { return reader.decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.RGBLuminanceSource(g, cv.width, cv.height)))).getText(); } catch (e) { return null; } finally { reader.reset(); }
  }
  // o = { video, read(讀到的字)→要的內容或 null（沒給＝付款碼）, onCode(18 位數字), onOther(讀到別種碼), onError(原因) }
  function start(o) {
    stop(); var me = run, cv = document.createElement('canvas'), turn = 0;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return o.onError('此 App 不允許網頁使用鏡頭。');
    if (!reader || reader.kind !== !!o.read) {
      var hints = new Map(); hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, o.read ? [ZXing.BarcodeFormat.CODE_39, ZXing.BarcodeFormat.CODE_128, ZXing.BarcodeFormat.QR_CODE] : [ZXing.BarcodeFormat.CODE_128, ZXing.BarcodeFormat.QR_CODE]); hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
      reader = new ZXing.MultiFormatReader(); reader.setHints(hints); reader.kind = !!o.read;
    }
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(function (s) {
      if (me !== run) return s.getTracks().forEach(function (t) { t.stop(); });   // 等權限的時候已經關掉了
      stream = s; o.video.srcObject = s; o.video.setAttribute('playsinline', ''); o.video.muted = true; o.video.style.transform = facing === 'user' ? 'scaleX(-1)' : '';
      return Promise.resolve(o.video.play()).then(function loop() {
        if (me !== run) return;
        var t = decode(o.video, cv, turn++), n = t && t.replace(/\D/g, '');
        if (t && o.read) { var v = o.read(t); if (v) { stop(); return o.onCode(v); } }
        else if (t && n.length === 18 && /^[\d\s]+$/.test(t)) { stop(); return o.onCode(n); }
        if (t && o.onOther) o.onOther(t);
        timer = setTimeout(loop, 120);
      });
    }).catch(function (e) { if (me !== run) return; stop(); o.onError(why(e)); });
  }
  return { start: start, stop: stop, flip: function (o) { facing = facing === 'user' ? 'environment' : 'user'; start(o); } };
})();
