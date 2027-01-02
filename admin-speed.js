/*
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：admin-speed.js（後台加快，共用）｜放在 GitHub Pages：mountaintown-admin
 * 2027-01-02-01  第一版（負責人 1/2「可以寫」）：
 *                1. 看過的分頁再打開時先顯示剛才的內容，同時在背後讀最新的；有變動就自動換成新的，讀不到會說明。
 *                2. 後台開著、而且 10 分鐘內有操作時，每 20 秒輕輕叫一下後端和資料庫，讓它們保持待命。
 * 用在：index.html、schedule.html、docs.html、menu.html、floor.html（admin-invest.js、admin-home.js 也用）
 * 用法：
 *   fn = AdminSpeed.wrap('admin', fn)      包住呼叫後端的函式 (action, data) → Promise
 *   AdminSpeed.open(載入函式, 鎖住的元素)   打開分頁；有給元素時，讀到最新的之前只能看、不能改（排班、平面圖這類直接編輯的頁）
 *   AdminSpeed.clear()                     登出時清掉
 *   AdminSpeed.keep([{ every: 秒, run: 函式 }])
 * 隱私：剛才的內容放在這一頁的記憶體，離開或登出就沒了。只有 KEEP 列的幾項（沒有薪資、個資、會員）放 sessionStorage，
 *       因為排班、菜單這些是另外的頁；關掉分頁或登出就清掉。
 * ====================================
 */
(function () {
  'use strict';
  var PRE = 'mt_speed|';
  function set(s) { var o = {}; s.split(' ').forEach(function (x) { o[x] = 1; }); return o; }
  // 只有這些「讀取」會先顯示剛才的內容；OTHER 是不用記的讀取；其他動作都當成有修改，做完就把記著的內容清掉
  var READ = {
    admin: set('homeTodo auditRecent salaryList profileAdminList inviteList googleLinks subsidyList insuranceCost attendanceStats otList payrollGet bonusMonthInfo bonusDays memberList memberMonth invoiceMonth salesReport periods get menuGet seatGet docAdminList'),
    acct: set('todo pnl compare recurring entries pnl_years personal_years invest_summary'),
    home: set('meta month entries family')
  };
  var OTHER = set('login me profileAdminGet subsidyPhotos payslipView memberDetail voidLog adjustLog closingLog drawerLog holidayList prearrangeInput stockAdminGet docView entry_revisions');
  var KEEP = set('admin|homeTodo admin|attendanceStats admin|periods admin|get admin|menuGet admin|seatGet admin|docAdminList acct|todo');
  var mem = {}, epoch = 0, cur = null;

  function store(k, v) {
    mem[k] = v;
    if (KEEP[k.split('|').slice(0, 2).join('|')]) try { sessionStorage.setItem(PRE + k, v); } catch (e) {}
  }
  function old(k) {
    if (mem[k]) return mem[k];
    try { return sessionStorage.getItem(PRE + k); } catch (e) { return null; }
  }
  function forget() {
    epoch++; mem = {};
    try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf(PRE) === 0) sessionStorage.removeItem(k); }); } catch (e) {}
  }
  function good(r) { return !!r && !r.error && r.ok !== false; }

  function wrap(ns, send) {
    return function (action, data) {
      if (!READ[ns][action]) {
        if (OTHER[action]) return send(action, data);
        forget();
        return send(action, data).then(function (r) { forget(); return r; }, function (e) { forget(); throw e; });
      }
      var k = ns + '|' + action + '|' + JSON.stringify(data || {}), run = cur && cur.opening ? cur : null, had = run && old(k), at = epoch;
      if (had && run.replay) return Promise.resolve(JSON.parse(had));
      var p = send(action, data).then(function (r) { if (good(r) && at === epoch) store(k, JSON.stringify(r)); return r; });
      if (!had) return p;
      run.wait.push(p.then(function (r) {
        if (!good(r)) run.fail = (r && r.error) || '發生錯誤'; else if (JSON.stringify(r) !== had) run.diff = true;
      }, function (e) { run.fail = /fetch|load failed|network/i.test(e.message) ? '連線失敗' : e.message; }));
      return Promise.resolve(JSON.parse(had));
    };
  }

  // ---------- 打開分頁 ----------
  function start(run) {
    cur = run; run.opening = true; run.wait = [];
    run.fn();
    // 記著的內容會在這之前全部畫好（都不用等網路）
    setTimeout(function () {
      run.opening = false;
      if (run !== cur) return;
      if (run.replay || !run.wait.length) { if (run.lock) run.lock.inert = false; return; }
      if (run.lock) run.lock.inert = true;
      run.timer = setTimeout(function () { if (run === cur) bar('更新中…'); }, 400);
      Promise.all(run.wait).then(function () { done(run); });
    }, 0);
  }
  function done(run) {
    clearTimeout(run.timer);
    if (run !== cur) return;
    bar();
    if (run.fail) return bar('更新失敗：' + run.fail.replace(/。$/, '') + '。目前是剛才的內容' + (run.lock ? '，先不能修改' : '') + '，按這裡再試一次', function () { open(run.fn, run.lock); });
    if (run.at !== epoch && !run.lock) { if (run.diff) bar('內容有更新，按這裡顯示最新的', function () { open(run.fn, run.lock); }); return; }
    if (!run.diff) { if (run.lock) run.lock.inert = false; return; }
    // 已經在這一頁按了或填了東西：不要蓋掉，讓負責人自己按
    if (run.touched && !run.lock) return bar('內容有更新，按這裡顯示最新的', function () { start({ fn: run.fn, replay: true }); });
    start({ fn: run.fn, lock: run.lock, replay: true });
  }
  function open(fn, lock) { if (cur) clearTimeout(cur.timer); bar(); start({ fn: fn, lock: lock || null, at: epoch }); }
  function clear() { forget(); if (cur) { clearTimeout(cur.timer); if (cur.lock) cur.lock.inert = false; } cur = null; bar(); }

  function bar(text, click) {
    var b = document.getElementById('spBar');
    if (!text) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.id = 'spBar'; b.type = 'button'; document.body.appendChild(b); }
    b.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:60;border:0;border-radius:999px;padding:9px 18px;font-size:14px;max-width:92vw;background:#3b322d;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25);cursor:' + (click ? 'pointer' : 'default');
    b.textContent = text; b.onclick = click ? function () { bar(); click(); } : null;
  }

  // ---------- 保持待命 ----------
  var IDLE = 10 * 60000, jobs = [], last = Date.now(), lastRun = Date.now();
  function awake() { return document.visibilityState !== 'hidden' && Date.now() - last < IDLE; }
  function tick() {
    var now = Date.now(); if (!awake()) return;
    lastRun = now;
    jobs.forEach(function (j) { if (now - j.at >= j.every * 1000 - 500) { j.at = now; try { Promise.resolve(j.run()).catch(function () {}); } catch (e) {} } });
  }
  function active() { last = Date.now(); if (jobs.length && last - lastRun > 25000) tick(); }   // 隔一陣子回來：滑鼠一動就先叫醒，不等按下去
  function keep(list) { jobs = list.map(function (j) { return { every: j.every, run: j.run, at: Date.now() }; }); lastRun = Date.now(); }
  setInterval(tick, 20000);
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (t) { document.addEventListener(t, active, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') active(); });
  ['pointerdown', 'keydown', 'input'].forEach(function (t) { document.addEventListener(t, function (e) { if (cur && !(e.target.closest && e.target.closest('#nav,#adminNav,#spBar'))) cur.touched = true; }, true); });

  window.AdminSpeed = { wrap: wrap, open: open, clear: clear, keep: keep };
})();
