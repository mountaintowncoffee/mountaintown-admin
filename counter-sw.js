/*
 ===== 版本紀錄（最新在最上面）=====
 檔名：counter-sw.js（讓櫃檯頁斷網時也打得開）｜ 放在 GitHub Pages：mountaintown-admin ｜ 由 pos-offline.js 註冊
 2026-12-30-03  多存 pos-phone-orders.js（手機訂單）。
 2026-12-30-02  多留一個檔 lib/qrcode-2.0.4.js（印發票的 QR Code）。
 2026-12-30-01  多留一個檔 pos-invoice.js（電子發票）。
 2026-12-29-01  新增：有網路時一律拿最新的，並在 iPad 留一份；沒有網路才用留著的那份。只管櫃檯頁自己的檔案，不存任何訂單、會員或帳務資料。
*/
var BOX = 'mt-counter-4', FILES = ['counter.html', 'pos-offline.js', 'pos-invoice.js', 'pos-phone-orders.js', 'pay-scan.js', 'lib/qrcode-2.0.4.js', 'lib/zxing-0.21.3.min.js'];
function mine(u) { u = new URL(u); return u.origin === location.origin && FILES.filter(function (f) { return u.pathname === new URL(f, location.href).pathname; })[0]; }
self.addEventListener('install', function (e) { e.waitUntil(caches.open(BOX).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var f = e.request.method === 'GET' && mine(e.request.url); if (!f) return;
  e.respondWith(fetch(e.request).then(function (r) { if (r.ok) { var c = r.clone(); e.waitUntil(caches.open(BOX).then(function (b) { return b.put(f, c); })); } return r; }, function () { return caches.open(BOX).then(function (b) { return b.match(f); }).then(function (r) { return r || Response.error(); }); }));
});
