/*
 * 座標訓練（第 10 階段，放喺「規則快測與小遊戲」入面做第 5 個小遊戲）嘅純邏輯（唔使 DOM；tests/run-all.js 會測試）。參考 Lichess「座標」訓練。
 *  - 兩種玩法：find 找格子（畫面顯示格名，玩家撳棋盤上嗰一格）；name 說格名（棋盤高亮一格，玩家喺 4 個選項入面揀啱嘅格名）。
 *  - 視角：w 白方在下、b 黑方在下（玩家成日執黑，兩個都要練）；點擊位置 → 格名要按視角換算（squareAt）。
 *  - 計時：timed 一輪 config.COORDS.SECONDS（30）秒，成績＝答啱幾多題；free 不計時，做 config.COORDS.FREE_COUNT（20）題，成績＝答啱題數（正確率 = 答啱 / 20）。
 *  - 紀錄：每種玩法 × 視角 × 計時／不計時，各有一個最佳成績（state.records 入面嘅 coords-<玩法>-<視角>-<timed|free>）。
 *  - 答錯即時顯示正確嘅格，唔使停（畫面約 REVEAL_MS 毫秒後自動下一題）。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./config.js"));
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.CoordsLogic = factory(root.ChessOps.Config); }
})(typeof self !== "undefined" ? self : this, function (CFG) {
  "use strict";
  var C = CFG.COORDS;
  var FILES = "abcdefgh";
  var MODES = ["find", "name"], COLORS = ["w", "b"], TIMINGS = ["timed", "free"];
  var MODE_NAME = { find: "找格子", name: "說格名" }, COLOR_NAME = { w: "白方在下", b: "黑方在下" }, TIMING_NAME = { timed: "30 秒計時", free: "不計時（20 題）" };

  /* 全部 64 個格名 */
  var SQUARES = [];
  for (var r = 1; r <= 8; r++) for (var f = 0; f < 8; f++) SQUARES.push(FILES[f] + r);

  /* ---------- 視角換算 ---------- */
  /* 畫面上第 col 列、第 row 行（由 0 起，左上角係 0,0）係邊一格？w：左上角 a8；b：左上角 h1 */
  function squareAt(col, row, color) {
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    var file = color === "b" ? 7 - col : col, rank = color === "b" ? row : 7 - row;
    return FILES[file] + (rank + 1);
  }
  /* 反過來：某格喺畫面上嘅 { col, row } */
  function cellOf(sq, color) {
    var file = FILES.indexOf(sq[0]), rank = Number(sq[1]) - 1;
    return { col: color === "b" ? 7 - file : file, row: color === "b" ? rank : 7 - rank };
  }
  /* 點擊位置（相對棋盤左上角嘅 x、y，棋盤邊長 size 像素）→ 格名；棋盤外面回傳 null */
  function squareFromPoint(x, y, size, color) {
    if (!(size > 0) || x < 0 || y < 0 || x >= size || y >= size) return null;
    return squareAt(Math.floor(x / (size / 8)), Math.floor(y / (size / 8)), color);
  }

  /* ---------- 出題 ---------- */
  function pickSquare(rng, exclude) {
    rng = rng || Math.random;
    var list = SQUARES.filter(function (s) { return s !== exclude; });
    return list[Math.floor(rng() * list.length)];
  }
  /*
   * 「說格名」嘅 4 個選項：包括答案；干擾項盡量似（同一直行、同一橫行各一個，其餘隨機），全部唔同。回傳洗牌後嘅 4 個格名。
   */
  function options(target, rng) {
    rng = rng || Math.random;
    var pick = function (list) { return list[Math.floor(rng() * list.length)]; };
    var sameFile = SQUARES.filter(function (s) { return s !== target && s[0] === target[0]; });
    var sameRank = SQUARES.filter(function (s) { return s !== target && s[1] === target[1]; });
    var chosen = [target];
    var a = pick(sameFile); chosen.push(a);
    var b = pick(sameRank.filter(function (s) { return chosen.indexOf(s) < 0; })); chosen.push(b);
    while (chosen.length < C.OPTIONS) { var c = pick(SQUARES.filter(function (s) { return chosen.indexOf(s) < 0; })); chosen.push(c); }
    for (var i = chosen.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = chosen[i]; chosen[i] = chosen[j]; chosen[j] = t; }
    return chosen;
  }

  /* ---------- 判斷 ---------- */
  function judgeFind(target, tapped) { return tapped === target; }
  function judgeName(target, choice) { return choice === target; }

  /* ---------- 一輪 ---------- */
  function recordId(mode, color, timing) {
    if (MODES.indexOf(mode) < 0 || COLORS.indexOf(color) < 0 || TIMINGS.indexOf(timing) < 0) throw new Error("未知的座標訓練設定");
    return "coords-" + mode + "-" + color + "-" + timing;
  }
  var RECORD_IDS = [];
  MODES.forEach(function (m) { COLORS.forEach(function (c) { TIMINGS.forEach(function (t) { RECORD_IDS.push(recordId(m, c, t)); }); }); });

  /* 新一輪：startedAt＝開始時間（毫秒，只喺計時輪用）。asked＝已作答題數；correct＝答啱；wrong＝答錯嘅格名（唔重複） */
  function newRound(mode, color, timing, startedAt) {
    recordId(mode, color, timing);
    return { mode: mode, color: color, timing: timing, startedAt: startedAt || 0, asked: 0, correct: 0, wrong: [] };
  }
  /* 記錄一次作答（唔改動傳入物件）：回傳新嘅 round */
  function answer(round, target, ok) {
    var r = { mode: round.mode, color: round.color, timing: round.timing, startedAt: round.startedAt, asked: round.asked + 1, correct: round.correct + (ok ? 1 : 0), wrong: round.wrong.slice() };
    if (!ok && r.wrong.indexOf(target) < 0) r.wrong.push(target);
    return r;
  }
  /* 計時輪剩低幾多毫秒（夾喺 0 至 SECONDS×1000）；不計時輪回傳 null */
  function remainingMs(round, now) {
    if (round.timing !== "timed") return null;
    return Math.max(0, Math.min(C.SECONDS * 1000, round.startedAt + C.SECONDS * 1000 - now));
  }
  /* 一輪係咪完咗：計時輪＝時間到；不計時輪＝已經答咗 FREE_COUNT 題 */
  function isFinished(round, now) {
    if (round.timing === "timed") return remainingMs(round, now) <= 0;
    return round.asked >= C.FREE_COUNT;
  }
  function percent(correct, asked) { return asked > 0 ? Math.round(correct / asked * 100) : 0; }
  /* 紀錄用嘅成績：答啱題數 */
  function scoreOf(round) { return round.correct; }

  /* ---------- 文字 ---------- */
  /* 最佳成績文字（紀錄 { best, plays }；timing＝timed 或 free） */
  function recText(rec, timing) {
    if (!rec || !rec.plays) return "尚未完成";
    if (timing === "free") return "最佳 " + rec.best + " / " + C.FREE_COUNT + "（正確率 " + percent(rec.best, C.FREE_COUNT) + "%）・完成 " + rec.plays + " 次";
    return "最佳 " + rec.best + " 題・完成 " + rec.plays + " 次";
  }
  /* 首頁／選單用：所有 30 秒計時輪之中嘅最高答對題數（冇就 0） */
  function bestTimed(records) {
    var best = 0;
    RECORD_IDS.forEach(function (id) { if (/-timed$/.test(id) && records && records[id]) best = Math.max(best, records[id].best); });
    return best;
  }
  function totalPlays(records) {
    return RECORD_IDS.reduce(function (a, id) { return a + (records && records[id] ? records[id].plays : 0); }, 0);
  }

  return { FILES: FILES, SQUARES: SQUARES, MODES: MODES, COLORS: COLORS, TIMINGS: TIMINGS, MODE_NAME: MODE_NAME, COLOR_NAME: COLOR_NAME, TIMING_NAME: TIMING_NAME,
    RECORD_IDS: RECORD_IDS, squareAt: squareAt, cellOf: cellOf, squareFromPoint: squareFromPoint, pickSquare: pickSquare, options: options,
    judgeFind: judgeFind, judgeName: judgeName, recordId: recordId, newRound: newRound, answer: answer, remainingMs: remainingMs, isFinished: isFinished,
    percent: percent, scoreOf: scoreOf, recText: recText, bestTimed: bestTimed, totalPlays: totalPlays };
});
