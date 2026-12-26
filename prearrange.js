/**
 * ===== 版本紀錄（最新在最上面）=====
 * 檔名：prearrange.js　｜　所屬：mountaintown-admin（排班頁 schedule.html 的自動預排）
 * 2026-12-26-02  17:30  10:30 開店要 2 人（和缺人同等扣分）
 * 2026-12-26-01  17:00  兼職劃假的可上班時間（win）：班照他的時間裁切，不足 3 小時不排；晚到的人仍算當天人數；10:30 開店不到 2 人扣分（盡量 2 人）
 * 2026-12-21-02  17:30  不參加自動預排的人（skip，例：支援人員）不排新班；工作室兩次至少隔 5 天（上一段最後一次也算）
 * 2026-12-21-01  17:00  正職國定假日選「補休」（劃假頁的保留）沒排到班會扣分（優先排上班）；兼職有交劃假、只點「休」的，休以外的日子不再當成「沒給的日子」扣分
 * 2026-12-01-01  23:40  新增：兩週一段的自動預排（模擬退火＋收尾修整），在瀏覽器裡算，結果存成草稿格子
 * ====================================
 *
 * 這個檔案是公開的：不放人名、薪資等資料。誰排領班／吧台／工作室、兼職成本，都是登入後由後台
 * （資料庫 sched_staff_rules）讀進來，這裡只有計算方法。
 *
 * 規則（細節見專案文件「兩週排班頁面_決定紀錄」）：
 *  - 門市平日 2 人、週六日 3 人；剛好 1 位領班；3 人時要有吧台；活動、工作室不算門市人數
 *  - 平日 3 人時兼職的外場排 13:00–19:00，其他 10:30–19:00；工作室 12:00–18:00、每週（每段前 7 天、後 7 天）一次，兩次至少隔 5 天
 *  - 正職：每段休 4 天（例假＋休息日；劃的特休、國定假日等另計），例假至少 2 天；28 天週期正常工時 ≤160 小時；連續上班 ≤12 天
 *  - 兼職：有點「可」的只排「可」的日子；點「休」的不排；有填時間的照時間排；每週 ≤40 小時、每天 ≤8 小時、連續上班 ≤6 天
 *  - 10:30 開店要 2 人（只能下午來的人仍算當天需要的人數）
 *  - 正職在國定假日（雙倍薪資日、沒調移）沒排班＝放國定假日，不算在 4 天休假裡；調移的對調日是固定的「國定假日」
 *  - 兼職依成本排（成本低的先排），沒點「可」或沒交劃假的成本較高；國定假日（雙倍薪資日）兼職上班成本較高（優先排正職）
 */
var PRE = (function () {
  var T_A = ['10:30', '19:00'], T_B = ['13:00', '19:00'], T_W = ['12:00', '18:00'];
  var MIN_A = 480, MIN_B = 330, MIN_W = 330;
  var BIG = 1000;

  // inp: {
  //   days: ['YYYY-MM-DD' x14], need: [2|3], hol: [bool], half: [0|1], weekday: [bool],
  //   emps: [{ id, name, ft, lead, bar, w, cost, submitted, hasCan, can: [bool x14], no: [bool x14], holOff: [bool x14], holWork: [bool x14], win: [null | {from,to} x14], skip, prevRun, prevCycleMin }],
  //   fixed: [[ null | { kind: 'leave', lt } | { kind: 'shift', st, en, pos } | { kind: 'event', min } ] x14 ] x E,
  //   prevW: 上一次工作室在第幾天（負數，-3＝開始前 3 天；沒有就 null）, budgetMs, seed
  // }
  function solve(inp) {
    var E = inp.emps.length, D = inp.days.length, emps = inp.emps, fixed = inp.fixed;
    var rnd = rng(inp.seed || Date.now());
    // 每格可以選的狀態：0 休、1 門市、2 工作室；固定格不排
    var dom = [], free = [];
    for (var e = 0; e < E; e++) {
      dom[e] = [];
      for (var d = 0; d < D; d++) {
        if (fixed[e][d]) { dom[e][d] = null; continue; }
        var em = emps[e], opts = [0];
        var ok = !em.skip && (em.ft || (!em.no[d] && (!em.hasCan || em.can[d])));
        if (ok && mins.apply(null, fit(em, d, T_A)) >= 180) opts.push(1);
        if (ok && em.w != null && fit(em, d, T_W).join() === T_W.join()) opts.push(2);
        dom[e][d] = opts;
        if (opts.length > 1) free.push([e, d]);
      }
    }
    // 初始解：正職除了要休的 4 天都上班；兼職先不排
    var st = [];
    for (e = 0; e < E; e++) {
      st[e] = [];
      var freeDays = [];
      for (d = 0; d < D; d++) { st[e][d] = 0; if (dom[e][d] && dom[e][d].length > 1) freeDays.push(d); }
      if (emps[e].ft) {
        var restNeed = 4 - fixedRest(e), em0 = emps[e];
        shuffle(freeDays, rnd);
        freeDays.sort(function (a, b) { return (em0.holOff && em0.holOff[a] ? 1 : 0) - (em0.holOff && em0.holOff[b] ? 1 : 0); });
        freeDays.forEach(function (dd, i) { st[e][dd] = i < restNeed ? 0 : 1; });
      }
    }
    // 把時段裁到這個人給的時間內（沒填就是原時段）
    function fit(em, d, t) {
      var w = em.win && em.win[d];
      if (!w || em.ft) return t;
      return [w.from && w.from > t[0] ? w.from : t[0], w.to && w.to < t[1] ? w.to : t[1]];
    }
    function fixedRest(e) { var n = 0; for (var d = 0; d < D; d++) { var f = fixed[e][d]; if (f && f.kind === 'leave' && (f.lt === '例假' || f.lt === '休息日')) n++; } return n; }

    var best = null, bestCost = Infinity, cur = evaluate(st).cost;
    var t0 = Date.now(), budget = inp.budgetMs || 2500, it = 0, T = 400;
    if (!free.length) { var r0 = evaluate(st); return finish(st, r0); }
    while (true) {
      it++;
      if ((it & 255) === 0) {
        var el = (Date.now() - t0) / budget;
        if (el >= 1) break;
        T = 400 * Math.pow(0.002, el);
      }
      var mv = move(st), c = evaluate(st).cost;
      if (c <= cur || rnd() < Math.exp((cur - c) / T)) {
        cur = c;
        if (c < bestCost) { bestCost = c; best = copy(st); }
      } else undo(st, mv);
    }
    st = best || st;
    polish(st);
    return finish(st, evaluate(st));

    function move(s) {
      var r = rnd();
      var p = free[Math.floor(rnd() * free.length)], e = p[0], d = p[1];
      if (r < 0.45) {                                   // 單格換狀態
        var o = dom[e][d], v = o[Math.floor(rnd() * o.length)];
        if (v === s[e][d]) v = o[(o.indexOf(v) + 1) % o.length];
        var old = s[e][d]; s[e][d] = v; return [[e, d, old]];
      }
      if (r < 0.8) {                                    // 同一人兩天對調
        var d2 = Math.floor(rnd() * D);
        if (d2 === d || !dom[e][d2] || s[e][d2] === s[e][d] || dom[e][d2].indexOf(s[e][d]) < 0 || dom[e][d].indexOf(s[e][d2]) < 0) return move(s);
        var a = s[e][d], b = s[e][d2]; s[e][d] = b; s[e][d2] = a; return [[e, d, a], [e, d2, b]];
      }
      var e2 = Math.floor(rnd() * E);                   // 同一天兩人對調
      if (e2 === e || !dom[e2][d] || s[e2][d] === s[e][d] || dom[e2][d].indexOf(s[e][d]) < 0 || dom[e][d].indexOf(s[e2][d]) < 0) return move(s);
      var x = s[e][d], y = s[e2][d]; s[e][d] = y; s[e2][d] = x; return [[e, d, x], [e2, d, y]];
    }
    function undo(s, mv) { for (var i = mv.length - 1; i >= 0; i--) s[mv[i][0]][mv[i][1]] = mv[i][2]; }

    // 收尾：逐一試所有單格改動與同人換天，變好就留下
    function polish(s) {
      var c0 = evaluate(s).cost, improved = true, guard = 0;
      while (improved && guard++ < 30) {
        improved = false;
        for (var i = 0; i < free.length; i++) {
          var e = free[i][0], d = free[i][1], o = dom[e][d], old = s[e][d];
          for (var k = 0; k < o.length; k++) {
            if (o[k] === old) continue;
            s[e][d] = o[k];
            var c = evaluate(s).cost;
            if (c < c0) { c0 = c; old = o[k]; improved = true; } else s[e][d] = old;
          }
          for (var d2 = 0; d2 < D; d2++) {
            if (d2 === d || !dom[e][d2] || s[e][d2] === s[e][d]) continue;
            if (dom[e][d2].indexOf(s[e][d]) < 0 || dom[e][d].indexOf(s[e][d2]) < 0) continue;
            var a = s[e][d], b = s[e][d2]; s[e][d] = b; s[e][d2] = a;
            var c2 = evaluate(s).cost;
            if (c2 < c0) { c0 = c2; improved = true; } else { s[e][d] = a; s[e][d2] = b; }
          }
        }
      }
    }

    // 計算成本，並把每天的崗位、時間排出來
    function evaluate(s) {
      var cost = 0, issues = [], plan = [];
      var workMin = [], works = [];
      for (var e = 0; e < E; e++) { workMin[e] = new Array(D).fill(0); works[e] = new Array(D).fill(false); plan[e] = new Array(D).fill(null); }
      var wCount = [0, 0], wDays = inp.prevW != null ? [inp.prevW] : [];
      for (var d = 0; d < D; d++) {
        var store = [], lead = 0, bar = 0;
        for (var e = 0; e < E; e++) {
          var f = fixed[e][d];
          if (f) {
            if (f.kind === 'shift') {
              works[e][d] = true; workMin[e][d] = mins(f.st, f.en);
              if (f.pos === '工作室') { wCount[inp.half[d]]++; wDays.push(d); }
              else { store.push({ e: e, pos: f.pos, fixed: true }); if (f.pos === '領班') lead++; if (f.pos === '吧台') bar++; }
            } else if (f.kind === 'event') { works[e][d] = true; workMin[e][d] = f.min || MIN_A; }
            continue;
          }
          var v = s[e][d];
          if (v === 1) { store.push({ e: e, pos: null }); works[e][d] = true; }
          else if (v === 2) { works[e][d] = true; workMin[e][d] = MIN_W; plan[e][d] = { st: T_W[0], en: T_W[1], pos: '工作室' }; wCount[inp.half[d]]++; wDays.push(d); cost += emps[e].w === 1 ? 0 : 100 * (emps[e].w - 1); }
        }
        var n = store.length, need = inp.need[d];
        if (n < need) { cost += BIG * (need - n); issues.push({ d: d, kind: '缺人', n: need - n }); }
        if (n > need) cost += 400 * (n - need);
        // 崗位：固定的照填；沒有領班就從可當領班的人挑順位最前的
        var freeIdx = store.filter(function (x) { return !x.pos; });
        if (n > 0 && lead === 0) {
          var bl = pick(freeIdx, 'lead');
          if (bl) { bl.pos = '領班'; lead = 1; cost += 3 * emps[bl.e].lead; }
          else { cost += BIG; issues.push({ d: d, kind: '領班' }); }
        } else if (lead > 1) { cost += BIG; issues.push({ d: d, kind: '領班' }); }
        if (n >= 3 && bar === 0) {
          var bb = pick(freeIdx.filter(function (x) { return !x.pos; }), 'bar');
          if (bb) { bb.pos = '吧台'; cost += 3 * emps[bb.e].bar; }
          else { cost += 300; issues.push({ d: d, kind: '吧台' }); }
        }
        var outs = freeIdx.filter(function (x) { return !x.pos; });
        outs.forEach(function (x) { x.pos = '外場'; });
        // 平日 3 人：兼職的外場排 13:00–19:00（挑成本最高的那位）
        var bWho = null;
        if (inp.weekday[d] && n === 3) {
          outs.filter(function (x) { return !emps[x.e].ft && !(emps[x.e].win && emps[x.e].win[d]); }).forEach(function (x) { if (!bWho || emps[x.e].cost > emps[bWho.e].cost) bWho = x; });
        }
        freeIdx.forEach(function (x) {
          var em = emps[x.e];
          var t = x === bWho ? T_B : fit(em, d, T_A);
          plan[x.e][d] = { st: t[0], en: t[1], pos: x.pos };
          workMin[x.e][d] = mins(t[0], t[1]);
          if (workMin[x.e][d] < MIN_A && x !== bWho) cost += 2 * Math.ceil((MIN_A - workMin[x.e][d]) / 60);
          if (!em.ft) {
            cost += em.cost;
            if (!em.submitted || (em.hasCan && !em.can[d])) cost += 30;
            if (inp.hol[d]) cost += 200;
          }
        });
      }
      // 開店 10:30 盡量 2 人
      for (d = 0; d < D; d++) {
        var early = 0, any = 0;
        for (e = 0; e < E; e++) {
          var f3 = fixed[e][d], st3 = f3 ? (f3.kind === 'shift' && f3.pos !== '工作室' ? f3.st : null) : (s[e][d] === 1 ? plan[e][d].st : null);
          if (st3) { any++; if (st3 <= T_A[0]) early++; }
        }
        if (any && early < 2) { cost += BIG * (2 - early); issues.push({ d: d, kind: '開店', n: early }); }
      }
      // 工作室：每週一次
      for (var h = 0; h < 2; h++) {
        if (wCount[h] === 0) { cost += 300; issues.push({ half: h, kind: '工作室' }); }
        if (wCount[h] > 1) cost += 500 * (wCount[h] - 1);
      }
      // 工作室：兩次至少隔 5 天
      wDays.sort(function (a, b) { return a - b; });
      for (h = 1; h < wDays.length; h++) {
        var gap = wDays[h] - wDays[h - 1];
        if (gap > 0 && gap < 5) { cost += 300; issues.push({ kind: '工作室間隔', d1: wDays[h - 1], d2: wDays[h] }); }
      }
      // 每個人
      for (e = 0; e < E; e++) {
        var em = emps[e], run = em.prevRun || 0, maxRun = 0, tot = 0, rest = 0, wk = [0, 0];
        for (d = 0; d < D; d++) {
          if (works[e][d]) { run++; if (run > maxRun) maxRun = run; } else run = 0;
          tot += workMin[e][d]; wk[inp.half[d]] += workMin[e][d];
          var f2 = fixed[e][d];
          if (em.ft && em.holWork && em.holWork[d] && !works[e][d] && !f2) cost += 150;   // 選了國定假日補休：優先排上班
          if (!works[e][d] && ((!f2 && !(em.holOff && em.holOff[d])) || (f2 && f2.kind === 'leave' && (f2.lt === '例假' || f2.lt === '休息日')))) rest++;
        }
        if (em.ft) {
          if (rest !== 4) { cost += BIG * Math.abs(rest - 4); issues.push({ e: e, kind: '休假天數', n: rest }); }
          if (maxRun > 12) { cost += BIG * (maxRun - 12); issues.push({ e: e, kind: '連續上班', n: maxRun }); }
          var cyc = (em.prevCycleMin || 0) + tot;
          if (cyc > 9600) { cost += 50 * Math.ceil((cyc - 9600) / 60); issues.push({ e: e, kind: '工時', n: Math.round(cyc / 6) / 10 }); }
        } else {
          if (maxRun > 6) { cost += BIG * (maxRun - 6); issues.push({ e: e, kind: '連續上班', n: maxRun }); }
          for (h = 0; h < 2; h++) if (wk[h] > 2400) { cost += BIG; issues.push({ e: e, kind: '週工時', n: Math.round(wk[h] / 6) / 10 }); }
        }
      }
      return { cost: cost, issues: issues, plan: plan, works: works };
    }
    function pick(list, k) {
      var b = null;
      list.forEach(function (x) { var r = emps[x.e][k]; if (r != null && (!b || r < emps[b.e][k])) b = x; });
      return b;
    }
    function finish(s, r) { return { state: s, plan: r.plan, works: r.works, issues: r.issues, cost: r.cost, iterations: it }; }
  }

  function mins(a, b) { if (!a || !b) return 0; var x = a.split(':'), y = b.split(':'); var m = (y[0] * 60 + +y[1]) - (x[0] * 60 + +x[1]); return m > 240 ? m - 30 : m; }
  function copy(s) { return s.map(function (r) { return r.slice(); }); }
  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  return { solve: solve, mins: mins };
})();
if (typeof module !== 'undefined') module.exports = PRE;
