/*
 * 儲存狀態（localStorage）
 *
 * ⚠️ 規則：
 *  1. 所有 localStorage key 一律以 chessops_ 開頭（見下面 KEYS）。
 *  2. 日後每加一個儲存欄位，必須喺 STATE_FIELDS 登記（預設值 + 檢查函數）。
 *     normalizeState() 只保留 STATE_FIELDS 入面嘅欄位，其他一律刪走；
 *     備份／還原都經過 normalizeState，所以漏登記 = 備份會漏。
 *  3. 唔好喺其他檔案直接用 localStorage，一律經 loadState() / saveState()。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.State = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var KEYS = {
    state: "chessops_state"
  };
  var SCHEMA_VERSION = 2;      // 第 6 階段：新增 daily、mygames 欄位，備份檔帶版本號
  var DAILY_KEEP = 60;         // 每日紀錄保留日數（同 config.DAILY.KEEP_DAYS 一致，tests 會核對）
  var MY_PUZZLES_MAX = 50, MY_RECENT_MAX = 5;
  var CLOCK_IDS = ["none", "30m", "15+10", "10+5", "15+5", "50+10"];
  var TN_CLOCKS = ["15+5", "50+10", "10+5"];                       // 模擬比賽可揀嘅時限（同 config.TOURNAMENT.SIM.CLOCKS 一致，tests 會核對）       // 同 config.CLOCK.ORDER 一致（tests 會核對）

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function int(v, min, max, dflt) {
    v = Math.round(Number(v));
    if (!isFinite(v)) return dflt;
    return Math.min(max, Math.max(min, v));
  }
  function oneOf(list, dflt) { return function (v) { return list.indexOf(v) >= 0 ? v : dflt; }; }
  function dateStr(v) { return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""; }

  /*
   * 成績記錄：每個項目 { best, plays }（最佳成績、完成次數）。項目 id 必須喺 RECORD_IDS 入面，其他一律刪走。
   *   quiz-*   規則快測各組：best = 最高答對題數（0–5）
   *   mate1-N  一步將死第 N 級（15 題一輪）：best = 最高答對題數（0–15）
   *   check-find 找出將軍（5 個局面一輪）：best = 最多完整找齊嘅局面數（0–5）
   *   maze     騎士迷宮：best = 已通關嘅最高關數（0–15）
   *   pawnwar  兵仗：best = 打贏過嘅最高電腦級別（0–4；兩人對戰唔計）
   */
  var RECORD_IDS = ["quiz-castling", "quiz-enpassant", "quiz-promotion", "quiz-mate", "quiz-draw", "quiz-check",
    "mate1-1", "mate1-2", "mate1-3", "mate1-4", "check-find", "maze", "pawnwar"];
  /*
   * 座標訓練（第 10 階段）：coords-<find 找格子｜name 說格名>-<w 白方在下｜b 黑方在下>-<timed 30 秒｜free 不計時 20 題>，best＝答啱題數
   * （計時輪：30 秒內答啱幾多題；不計時輪：20 題答啱幾多題，正確率 = best / 20）。同 js/coords-logic.js 一致（tests 會核對）。
   */
  /* 比賽準備（第 11 階段）：rules-<組>＝規則小測各組最佳答對題數（0–5）；read-<級>＝讀譜每輪第一次就走啱嘅步數（0–10）；
   * write-<choice 選擇｜keys 鍵盤>-<級>＝記譜每輪答啱題數（0–10）。同 data/tournament-rules.js、js/notation-logic.js 一致（tests 會核對）。 */
  ["touch", "clock", "illegal", "score", "draw"].forEach(function (g) { RECORD_IDS.push("rules-" + g); });
  ["read-1", "read-2", "read-3", "write-choice-1", "write-choice-2", "write-choice-3", "write-keys-1", "write-keys-2", "write-keys-3"].forEach(function (id) { RECORD_IDS.push(id); });
  /* 計算訓練（第 15 階段）：calc-<回合數>＝一輪 5 題答對題數（同 js/calc-logic.js 一致） */
  ["calc-1", "calc-2", "calc-3"].forEach(function (id) { RECORD_IDS.push(id); });
  ["find", "name"].forEach(function (m) { ["w", "b"].forEach(function (c) { ["timed", "free"].forEach(function (t) { RECORD_IDS.push("coords-" + m + "-" + c + "-" + t); }); }); });

  var OPENING_ROUTE_IDS = ["w-italian", "w-two-knights", "w-philidor", "b-italian", "b-scholar", "b-bishop",
    "w-alapin-main", "w-alapin-nf6", "w-french-exchange", "w-caro-exchange", "w-scandinavian", "b-qgd", "b-london", "b-d4-nf3", "b-ruy-lopez", "b-scotch"];
  /* 殘局局面 id：課題 id + "-" + 序號（1–8）。課題：后殺王 kqk、車殺王 krk、雙車 k2rk、王兵對王 kpk */
  var ENDGAME_IDS = [];
  ["kqk", "krk", "k2rk", "kpk", "rcut", "rluc", "rphi", "rbeh"].forEach(function (t) { for (var i = 1; i <= 8; i++) ENDGAME_IDS.push(t + "-" + i); });

  /* 技巧課 14 課 id（同 js/lessons-logic.js、config.LESSONS.PASS 一致，tests 會核對） */
  var LESSON_IDS = ["value", "kingsafety", "develop", "nohang", "backrank", "smothered", "arabian", "hook", "fork", "pin", "skewer", "discovered", "capdefender", "deflection"];
  var LESSON_PASS = 4;

  var PUZZLE_THEMES = ["hangingPiece", "mateIn1", "fork", "pin", "mateIn2", "skewer", "discoveredAttack"];

  /* 白名單：欄位名 → { def: 預設值（函數，每次新建）, clean: 檢查／清洗函數 } */
  /* 實體棋局嘅資料欄位（紀錄同草稿共用）；步只做格式檢查，合唔合法由使用時用 chess.js 驗證 */
  var OTB_GAMES_MAX = 30, OTB_SAN = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/;
  function otbText(v, n) { return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) : ""; }
  function otbMeta(g) {
    var list = typeof g.moves === "string" ? g.moves.split(" ").filter(Boolean).slice(0, 600) : [], ok = [];
    for (var i = 0; i < list.length && OTB_SAN.test(list[i]); i++) ok.push(list[i]);
    return { date: dateStr(g.date), event: otbText(g.event, 40), color: g.color === "b" ? "b" : "w", opp: otbText(g.opp, 20),
      result: oneOf(["1-0", "0-1", "1/2-1/2", ""], "")(g.result), clock: oneOf(["15+5", "50+10", "10+5", "15+10", "30m", "other"], "other")(g.clock), moves: ok.join(" ") };
  }

  var STATE_FIELDS = {
    version: {
      def: function () { return SCHEMA_VERSION; },
      clean: function () { return SCHEMA_VERSION; }
    },
    // 稱號：稱號本身由現有數據計出（js/daily.js），唔儲存。index＝最高已經恭喜過嘅稱號（0 入門棋手 … 5 特級大師），用嚟令升稱號嘅恭喜畫面只出一次；xp 保留兼容舊資料
    rank: {
      def: function () { return { index: 0, xp: 0 }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        return { index: int(v.index, 0, 5, 0), xp: int(v.xp, 0, 10000000, 0) };
      }
    },
    // 連續日數
    streak: {
      def: function () { return { count: 0, lastDay: "" }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        return { count: int(v.count, 0, 100000, 0), lastDay: dateStr(v.lastDay) };
      }
    },
    // 設定
    settings: {
      def: function () { return { board: "chessground", design: "A", flipped: false, squareNames: false, threeReminder: true, computerSpeed: "slow" }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        return {
          board: oneOf(["chessground", "custom"], "chessground")(v.board),
          design: oneOf(["A", "B", "C"], "A")(v.design),
          flipped: v.flipped === true,
          squareNames: v.squareNames === true,
          threeReminder: v.threeReminder !== false,
          computerSpeed: oneOf(["slow", "medium", "fast"], "slow")(v.computerSpeed)
        };
      }
    },
    records: {
      def: function () { var r = {}; RECORD_IDS.forEach(function (id) { r[id] = { best: 0, plays: 0 }; }); return r; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var r = {};
        RECORD_IDS.forEach(function (id) {
          var e = isObj(v[id]) ? v[id] : {};
          r[id] = { best: int(e.best, 0, 100000, 0), plays: int(e.plays, 0, 1000000, 0) };
        });
        return r;
      }
    },
    /*
     * 戰術謎題（第 2 階段）：
     *   rating   謎題分（起始 700）；rated 已計分嘅題數（用嚟決定 K 值）
     *   done     做過嘅題目 id（最多保留最近 2000 個）
     *   wrong    錯題本：{ id, r（題目分，用嚟搵檔案）, streak（連續答啱次數，到 2 就移出） }
     *   history  最近 50 題紀錄：{ id, ok, hint, rated, theme, delta }
     *   bestStreak 謎題連勝最高紀錄（第 10 階段；連勝唔影響謎題分）
     */
    puzzles: {
      def: function () { return { rating: 700, rated: 0, done: [], wrong: [], history: [], bestStreak: 0 }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var seen = {};
        function pid(x) { return typeof x === "string" && /^[A-Za-z0-9]{5}$/.test(x); }
        var done = (Array.isArray(v.done) ? v.done : []).filter(function (x) { if (!pid(x) || seen[x]) return false; seen[x] = 1; return true; }).slice(-2000);
        var seenW = {};
        var wrong = (Array.isArray(v.wrong) ? v.wrong : []).filter(function (w) { if (!isObj(w) || !pid(w.id) || seenW[w.id]) return false; seenW[w.id] = 1; return true; })
          .slice(-500).map(function (w) { return { id: w.id, r: int(w.r, 0, 4000, 0), streak: int(w.streak, 0, 1, 0) }; });
        var history = (Array.isArray(v.history) ? v.history : []).filter(function (h) { return isObj(h) && pid(h.id); }).slice(-50).map(function (h) {
          return { id: h.id, ok: h.ok === true, hint: h.hint === true, rated: h.rated === true,
            theme: PUZZLE_THEMES.indexOf(h.theme) >= 0 ? h.theme : "", delta: int(h.delta, -200, 200, 0) };
        });
        return { rating: int(v.rating, 100, 3000, 700), rated: int(v.rated, 0, 1000000, 0), done: done, wrong: wrong, history: history, bestStreak: int(v.bestStreak, 0, 100000, 0) };
      }
    },
    /*
     * 對電腦下棋（第 3 階段）。目前級別用下面嘅 playLevel。
     *   levels   各級紀錄：{ w 勝, d 和, l 負, streak 連贏（唔計用過悔棋／提示嘅勝局）, lstreak 連輸 }
     *   current  進行中嘅對局（中途離開自動保存）：{ level, color, moves（uci 序列）, undos, hints, usedUndo, usedHint }，冇就係 null
     *   recent   最近 20 局（新→舊）：{ date, level, color, result（win/loss/draw）, reason, pgn, blunders（未檢討就係 null）, plies }
     *            只存結果同 PGN，唔存分析過程
     */
    play: {
      def: function () { return { levels: defaultPlayLevels(), current: null, recent: [] }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var levels = {}, lv = isObj(v.levels) ? v.levels : {};
        for (var l = 1; l <= 8; l++) {
          var e = isObj(lv[l]) ? lv[l] : {};
          levels[l] = { w: int(e.w, 0, 100000, 0), d: int(e.d, 0, 100000, 0), l: int(e.l, 0, 100000, 0), streak: int(e.streak, 0, 1000, 0), lstreak: int(e.lstreak, 0, 1000, 0) };
        }
        var current = null, c = v.current;
        if (isObj(c) && Array.isArray(c.moves)) {
          var mv = c.moves.filter(function (m) { return typeof m === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m); }).slice(0, 700);
          current = {
            level: int(c.level, 1, 8, 3), color: c.color === "b" ? "b" : "w", moves: mv,
            undos: int(c.undos, 0, 3, 0), hints: int(c.hints, 0, 3, 0), usedUndo: c.usedUndo === true, usedHint: c.usedHint === true,
            tn: c.tn === true && isObj(c.clock) && oneOf(CLOCK_IDS, "none")(c.clock.id) !== "none",          // 模擬比賽（第 12 階段）嘅一局：一定係計時對局
            coach: c.coach === true && !(isObj(c.clock) && oneOf(CLOCK_IDS, "none")(c.clock.id) !== "none"),
            clock: isObj(c.clock) && oneOf(CLOCK_IDS, "none")(c.clock.id) !== "none" ? { id: c.clock.id, w: int(c.clock.w, 0, 14400000, 0), b: int(c.clock.b, 0, 14400000, 0) } : null
          };
        }
        var recent = (Array.isArray(v.recent) ? v.recent : []).filter(isObj).slice(0, 20).map(function (g) {
          return {
            date: dateStr(g.date), level: int(g.level, 1, 8, 3), color: g.color === "b" ? "b" : "w",
            result: oneOf(["win", "loss", "draw"], "draw")(g.result),
            reason: oneOf(["checkmate", "stalemate", "insufficient", "threefold", "fifty", "fivefold", "move75", "draw", "resign", "timeout"], "draw")(g.reason),
            coach: g.coach === true, clock: oneOf(CLOCK_IDS, "none")(g.clock),
            pgn: typeof g.pgn === "string" ? g.pgn.slice(0, 30000) : "",
            blunders: g.blunders === null || g.blunders === undefined ? null : int(g.blunders, 0, 500, 0),
            plies: int(g.plies, 0, 1000, 0)
          };
        });
        return { levels: levels, current: current, recent: recent };
      }
    },
    /*
     * 走棋前三問（第 4 階段）：plays 完成輪數；asked 累計作答條數；correct 累計答對條數（正確率 = correct / asked）
     */
    three: {
      def: function () { return { plays: 0, asked: 0, correct: 0 }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var asked = int(v.asked, 0, 10000000, 0);
        return { plays: int(v.plays, 0, 10000000, 0), asked: asked, correct: Math.min(asked, int(v.correct, 0, 10000000, 0)) };
      }
    },
    /*
     * 開局訓練（第 4 階段）：
     *   routes  各路線：{ streak 連續全對次數（走錯就歸零）, mastered 已掌握（連續 3 次全對）, runs 完成次數 }
     *   quiz    開局原則小測：{ plays 完成次數, best 最高答對題數（0–10） }
     *   mix     綜合練習（第 13 階段）：{ rounds 完成輪數, moves 累計要走嘅步數, correct 其中第一次就走對嘅步數, best 單輪最高正確率（%）, last 上一輪正確率（%） }
     */
    openings: {
      def: function () { var r = {}; OPENING_ROUTE_IDS.forEach(function (id) { r[id] = { streak: 0, mastered: false, runs: 0 }; }); return { routes: r, quiz: { plays: 0, best: 0 }, mix: { rounds: 0, moves: 0, correct: 0, best: 0, last: 0 } }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var routes = {}, rv = isObj(v.routes) ? v.routes : {};
        OPENING_ROUTE_IDS.forEach(function (id) {
          var e = isObj(rv[id]) ? rv[id] : {};
          routes[id] = { streak: int(e.streak, 0, 1000, 0), mastered: e.mastered === true, runs: int(e.runs, 0, 1000000, 0) };
        });
        var q = isObj(v.quiz) ? v.quiz : {};
        var x = isObj(v.mix) ? v.mix : {}, moves = int(x.moves, 0, 10000000, 0);
        return { routes: routes, quiz: { plays: int(q.plays, 0, 1000000, 0), best: int(q.best, 0, 10, 0) },
          mix: { rounds: int(x.rounds, 0, 1000000, 0), moves: moves, correct: int(x.correct, 0, moves, 0), best: int(x.best, 0, 100, 0), last: int(x.last, 0, 100, 0) } };
      }
    },
    /*
     * 殘局訓練（第 5 階段）：pos 各局面紀錄（只存有紀錄嘅局面；id 必須喺 ENDGAME_IDS 入面，其他刪走）
     *   { stars 最佳星數（0–3）, wins 成功次數, runs 嘗試次數, best 最少步數（0 = 未成功；判斷題冇步數） }
     */
    endgames: {
      def: function () { return { pos: {} }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var src = isObj(v.pos) ? v.pos : {}, pos = {};
        ENDGAME_IDS.forEach(function (id) {
          if (!isObj(src[id])) return;
          var e = src[id];
          var r = { stars: int(e.stars, 0, 3, 0), wins: int(e.wins, 0, 1000000, 0), runs: int(e.runs, 0, 1000000, 0), best: int(e.best, 0, 100000, 0) };
          r.runs = Math.max(r.runs, r.wins);
          pos[id] = r;
        });
        return { pos: pos };
      }
    },
    /*
     * 每日紀錄（第 6 階段）：days = { "YYYY-MM-DD": 當日紀錄 }，只保留最近 60 日。
     *   puz 完成謎題題數、puzOk 第一次就答對、pdelta 謎題分變化合計；mini 小練習次數；w／d／l 對電腦勝和負；eg 殘局新增星數；
     *   sec 練習秒數（只計頁面喺前景而且有操作）；done 當日任務全部完成
     */
    daily: {
      def: function () { return { days: {} }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var src = isObj(v.days) ? v.days : {};
        var keys = Object.keys(src).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && isObj(src[k]); }).sort().slice(-DAILY_KEEP);
        var days = {};
        keys.forEach(function (k) {
          var e = src[k], puz = int(e.puz, 0, 100000, 0);
          days[k] = { puz: puz, puzOk: Math.min(puz, int(e.puzOk, 0, 100000, 0)), pdelta: int(e.pdelta, -3000, 3000, 0), mini: int(e.mini, 0, 100000, 0),
            w: int(e.w, 0, 100000, 0), d: int(e.d, 0, 100000, 0), l: int(e.l, 0, 100000, 0), eg: int(e.eg, 0, 1000, 0), sec: int(e.sec, 0, 86400, 0),
            done: e.done === true };
        });
        return { days: days };
      }
    },
    /*
     * 我的對局（第 6 階段）：
     *   user    chess.com 用戶名（只存喺本機）
     *   puzzles 我的謎題（最多 50 題）：{ id, fen（走錯之前）, best（引擎最佳步 uci）, bestSan, cp（走之前嘅評分，玩家角度）, side（w｜b）, date }
     *   recent  最近分析過嘅 5 局摘要：{ date, opp, color, result, tc（時限類型）, plies, blunders, mistakes, inaccuracies }
     */
    mygames: {
      def: function () { return { user: "", puzzles: [], recent: [] }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var user = typeof v.user === "string" && /^[A-Za-z0-9_-]{3,25}$/.test(v.user) ? v.user : "";
        var seen = {};
        var puzzles = (Array.isArray(v.puzzles) ? v.puzzles : []).filter(function (p) {
          return isObj(p) && typeof p.id === "string" && /^m[0-9a-z]{4,12}$/.test(p.id) && !seen[p.id] && (seen[p.id] = 1) &&
            typeof p.fen === "string" && /^[prnbqkPRNBQK1-8\/]+ [wb] [KQkq-]+ [a-h1-8-]+ \d+ \d+$/.test(p.fen) && typeof p.best === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(p.best);
        }).slice(0, MY_PUZZLES_MAX).map(function (p) {
          return { id: p.id, fen: p.fen, best: p.best, bestSan: typeof p.bestSan === "string" ? p.bestSan.slice(0, 12) : "", cp: int(p.cp, -1000, 1000, 0), side: p.fen.split(" ")[1], date: dateStr(p.date) };
        });
        var recent = (Array.isArray(v.recent) ? v.recent : []).filter(isObj).slice(0, MY_RECENT_MAX).map(function (g) {
          return { date: dateStr(g.date), opp: typeof g.opp === "string" && /^[A-Za-z0-9_-]{1,25}$/.test(g.opp) ? g.opp : "", color: g.color === "b" ? "b" : "w",
            result: oneOf(["win", "loss", "draw"], "draw")(g.result), tc: oneOf(["rapid", "blitz", "other"], "other")(g.tc), plies: int(g.plies, 0, 1000, 0),
            blunders: int(g.blunders, 0, 500, 0), mistakes: int(g.mistakes, 0, 500, 0), inaccuracies: int(g.inaccuracies, 0, 500, 0) };
        });
        return { user: user, puzzles: puzzles, recent: recent };
      }
    },
    /*
     * 實體比賽棋局（第 14 階段，我的對局 → 輸入實體棋局）。對手名稱只存喺本機（同備份檔）。
     *   games 最多 30 局（新→舊）：{ id, added（輸入日期）, date（比賽日期）, event, color（玩家執色）, opp, result, clock, partial（記錄到此為止）,
     *         moves（SAN，用空格分隔）, opening（開局對照結果）, review（null 即未分析；{ blunders, mistakes, inaccuracies, reasons }） }
     *   draft 輸入緊嘅一局（未完成）：同上面嘅資料欄位＋ moves；冇就係 null
     */
    otb: {
      def: function () { return { games: [], draft: null }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var seen = {};
        var games = (Array.isArray(v.games) ? v.games : []).filter(function (g) {
          return isObj(g) && typeof g.id === "string" && /^o[0-9a-z]{4,16}$/.test(g.id) && !seen[g.id] && (seen[g.id] = 1);
        }).slice(0, OTB_GAMES_MAX).map(function (g) {
          var o = otbMeta(g);
          var p = isObj(g.opening) ? g.opening : {};
          var strs = function (a, n) { return (Array.isArray(a) ? a : []).filter(function (s) { return typeof s === "string" && s.length <= 40; }).slice(0, n); };
          var rv = null;
          if (isObj(g.review)) {
            var rs = isObj(g.review.reasons) ? g.review.reasons : {};
            rv = { blunders: int(g.review.blunders, 0, 500, 0), mistakes: int(g.review.mistakes, 0, 500, 0), inaccuracies: int(g.review.inaccuracies, 0, 500, 0),
              reasons: { mated: int(rs.mated, 0, 500, 0), missedMate: int(rs.missedMate, 0, 500, 0), hang: int(rs.hang, 0, 500, 0), missedCapture: int(rs.missedCapture, 0, 500, 0) } };
          }
          return { id: g.id, added: dateStr(g.added), date: o.date, event: o.event, color: o.color, opp: o.opp, result: o.result || "1/2-1/2", clock: o.clock, partial: g.partial === true, moves: o.moves,
            opening: { type: oneOf(["none", "short", "complete", "onroute", "left", "alt", "opp"], "none")(p.type), routes: strs(p.routes, 16), ply: int(p.ply, -1, 600, -1), played: typeof p.played === "string" ? p.played.slice(0, 12) : "", expected: strs(p.expected, 8) },
            review: rv };
        });
        return { games: games, draft: isObj(v.draft) ? otbMeta(v.draft) : null };
      }
    },
    /*
     * 備份提醒（第 7 階段）：last 上次成功匯出／複製備份嘅日期；since 第一次打開首頁嘅日期（未備份過就由呢日起計）；
     * snooze 關閉首頁提示之後，呢個日期之前唔再顯示（YYYY-MM-DD，空字串 = 冇）
     */
    backup: {
      def: function () { return { last: "", since: "", snooze: "" }; },
      clean: function (v) { v = isObj(v) ? v : {}; return { last: dateStr(v.last), since: dateStr(v.since), snooze: dateStr(v.snooze) }; }
    },
    // 第一次使用：歡迎卡撳「開始」之後唔再出現
    onboarding: {
      def: function () { return { welcomed: false }; },
      clean: function (v) { v = isObj(v) ? v : {}; return { welcomed: v.welcomed === true }; }
    },
    /*
     * 對電腦下棋開局設定（第 8 階段，記住上次選擇）：clock＝時間（none 無限時｜30m｜15+10｜10+5）；coach＝教練模式（只限無限時）
     */
    playSetup: {
      def: function () { return { clock: "none", coach: false }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var clock = oneOf(CLOCK_IDS, "none")(v.clock);
        return { clock: clock, coach: v.coach === true && clock === "none" };
      }
    },
    /*
     * 技巧課（第 9 階段）：每課紀錄（只存有紀錄嘅課；id 必須喺 LESSON_IDS 入面，其他刪走）
     *   { best 最佳成績（0–5 題）, done 已完成（best >= 4）, plays 完成練習次數, date 最近完成日期 }
     */
    lessons: {
      def: function () { return {}; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var out = {};
        LESSON_IDS.forEach(function (id) {
          if (!isObj(v[id])) return;
          var e = v[id], best = int(e.best, 0, 5, 0), plays = int(e.plays, 0, 1000000, 0);
          out[id] = { best: best, done: best >= LESSON_PASS, plays: Math.max(plays, best >= LESSON_PASS ? 1 : 0), date: dateStr(e.date) };
        });
        return out;
      }
    },
    /*
     * 模擬比賽（第 12 階段，比賽準備）：
     *   current  進行中嘅一場：{ clock 時限 id, rounds 輪數, startLevel 第一輪對手級別, firstColor 第一輪執咩色, date 開始日期, finalized 總結已記入最近紀錄, levelUpTo 比賽中升到第幾級（0＝冇）, dropFrom 建議由第幾級降一級（0＝冇；總結畫面先問）,
     *              results 已完成嘅各輪：{ result win｜draw｜loss, reason, pgn, plies, level 對手級別, color 玩家執色, blunders（未檢討就係 null） } }；冇就係 null
     *   recent   最近 5 次模擬比賽（新→舊）：{ date, clock, rounds, total 總分, w, d, l, white:{games,score}, black:{games,score}, blunders 每局大錯數目（未檢討 null） }
     */
    tournament: {
      def: function () { return { current: null, recent: [] }; },
      clean: function (v) {
        v = isObj(v) ? v : {};
        var rc = ["checkmate", "stalemate", "insufficient", "threefold", "fifty", "fivefold", "move75", "draw", "resign", "timeout"];
        var current = null, c = v.current;
        if (isObj(c) && TN_CLOCKS.indexOf(c.clock) >= 0) {
          var rounds = int(c.rounds, 1, 9, 7);
          var results = (Array.isArray(c.results) ? c.results : []).filter(isObj).slice(0, rounds).map(function (r) {
            return { result: oneOf(["win", "draw", "loss"], "draw")(r.result), reason: oneOf(rc, "draw")(r.reason), pgn: typeof r.pgn === "string" ? r.pgn.slice(0, 30000) : "", plies: int(r.plies, 0, 1000, 0),
              level: int(r.level, 1, 8, 3), color: r.color === "b" ? "b" : "w", blunders: r.blunders === null || r.blunders === undefined ? null : int(r.blunders, 0, 500, 0) };
          });
          current = { clock: c.clock, rounds: rounds, startLevel: int(c.startLevel, 1, 8, 3), firstColor: c.firstColor === "b" ? "b" : "w", date: dateStr(c.date), finalized: c.finalized === true, results: results, levelUpTo: int(c.levelUpTo, 0, 8, 0), dropFrom: int(c.dropFrom, 0, 8, 0) };
        }
        var half = function (n) { return Math.round(Math.min(20, Math.max(0, Number(n) || 0)) * 2) / 2; };
        var side = function (s) { s = isObj(s) ? s : {}; return { games: int(s.games, 0, 9, 0), score: half(s.score) }; };
        var recent = (Array.isArray(v.recent) ? v.recent : []).filter(isObj).slice(0, 5).map(function (e) {
          return { date: dateStr(e.date), clock: TN_CLOCKS.indexOf(e.clock) >= 0 ? e.clock : "15+5", rounds: int(e.rounds, 1, 9, 7), total: half(e.total), w: int(e.w, 0, 9, 0), d: int(e.d, 0, 9, 0), l: int(e.l, 0, 9, 0),
            white: side(e.white), black: side(e.black),
            blunders: (Array.isArray(e.blunders) ? e.blunders : []).slice(0, 9).map(function (b) { return b === null || b === undefined ? null : int(b, 0, 500, 0); }) };
        });
        return { current: current, recent: recent };
      }
    },
    // 對電腦下棋：目前選擇嘅級別（1–8）
    playLevel: {
      def: function () { return 3; },
      clean: function (v) { return int(v, 1, 8, 3); }
    }
  };

  function defaultPlayLevels() { var o = {}; for (var l = 1; l <= 8; l++) o[l] = { w: 0, d: 0, l: 0, streak: 0, lstreak: 0 }; return o; }

  function defaultState() {
    var s = {};
    Object.keys(STATE_FIELDS).forEach(function (k) { s[k] = STATE_FIELDS[k].def(); });
    return s;
  }

  /* 只保留白名單欄位；缺嘅補預設；型別錯嘅清洗。輸入唔使可信。 */
  function normalizeState(raw) {
    var src = isObj(raw) ? raw : {};
    var out = {};
    Object.keys(STATE_FIELDS).forEach(function (k) {
      var f = STATE_FIELDS[k];
      out[k] = Object.prototype.hasOwnProperty.call(src, k) ? f.clean(src[k]) : f.def();
    });
    return out;
  }

  function storage() {
    try { return typeof localStorage !== "undefined" ? localStorage : null; } catch (e) { return null; }
  }

  function loadState() {
    var ls = storage();
    if (!ls) return defaultState();
    try { return normalizeState(JSON.parse(ls.getItem(KEYS.state))); }
    catch (e) { return defaultState(); }
  }

  function saveState(state) {
    var clean = normalizeState(state);
    var ls = storage();
    if (ls) { try { ls.setItem(KEYS.state, JSON.stringify(clean)); } catch (e) { /* 私隱模式或容量已滿 */ } }
    return clean;
  }

  /* 記錄一次完成嘅成績：plays + 1，best 取較高者。回傳已儲存嘅新狀態。 */
  function recordResult(state, id, score) {
    if (RECORD_IDS.indexOf(id) < 0) throw new Error("未登記的成績項目：" + id);
    var s = normalizeState(state);
    s.records[id].plays += 1;
    s.records[id].best = Math.max(s.records[id].best, int(score, 0, 100000, 0));
    return saveState(s);
  }

  /* 備份：輸出 JSON 字串；還原：解析後再 normalizeState */
  function exportBackup(state, now) {
    return JSON.stringify({ app: "chessops", version: SCHEMA_VERSION, exportedAt: (now || new Date()).toISOString(), state: normalizeState(state) }, null, 2);
  }
  /* 備份檔名：chessops-備份-日期.json（用本機日期） */
  function backupFileName(now) {
    now = now || new Date();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return "chessops-backup-" + now.getFullYear() + "-" + p(now.getMonth() + 1) + "-" + p(now.getDate()) + ".json";
  }
  /* 檢查並解析備份：格式唔啱就拋出清楚講原因嘅錯誤（書面語），唔會寫入任何嘢 */
  function parseBackup(text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("沒有內容可以匯入。請選擇備份檔案，或者貼上備份文字。");
    if (text.length > 3000000) throw new Error("內容太大（超過 3 MB），不是這個 App 的備份。");
    var obj;
    try { obj = JSON.parse(text); } catch (e) { throw new Error("內容不是有效的 JSON，可能複製不完整或者檔案已損壞。"); }
    if (!isObj(obj) || obj.app !== "chessops") throw new Error("這不是「國際象棋 Ops」的備份檔案（缺少 chessops 標記）。");
    if (typeof obj.version !== "number" || Math.floor(obj.version) !== obj.version || obj.version < 1) throw new Error("備份檔案沒有有效的版本號。");
    if (obj.version > SCHEMA_VERSION) throw new Error("這個備份來自較新的版本（版本 " + obj.version + "），請先更新 App 再匯入。");
    if (!isObj(obj.state)) throw new Error("備份檔案內沒有資料。");
    return normalizeState(obj.state);
  }
  /* 目前儲存資料大約佔用幾多位元組（UTF-8） */
  function sizeBytes(str) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str).length;
    var n = 0; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); n += c < 0x80 ? 1 : c < 0x800 ? 2 : 3; } return n;
  }
  function storedBytes() {
    var ls = storage();
    try { var v = ls ? ls.getItem(KEYS.state) : null; return v ? sizeBytes(v) : 0; } catch (e) { return 0; }
  }

  return {
    KEYS: KEYS, SCHEMA_VERSION: SCHEMA_VERSION, STATE_FIELDS: STATE_FIELDS, RECORD_IDS: RECORD_IDS, PUZZLE_THEMES: PUZZLE_THEMES, OPENING_ROUTE_IDS: OPENING_ROUTE_IDS, ENDGAME_IDS: ENDGAME_IDS, LESSON_IDS: LESSON_IDS, recordResult: recordResult,
    defaultState: defaultState, normalizeState: normalizeState,
    loadState: loadState, saveState: saveState, exportBackup: exportBackup, parseBackup: parseBackup, backupFileName: backupFileName, sizeBytes: sizeBytes, storedBytes: storedBytes,
    DAILY_KEEP: DAILY_KEEP, MY_PUZZLES_MAX: MY_PUZZLES_MAX, MY_RECENT_MAX: MY_RECENT_MAX
  };
});
