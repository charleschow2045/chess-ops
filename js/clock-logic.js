/*
 * 棋鐘嘅純邏輯（唔使 DOM；時間由呼叫者傳入 now（毫秒），所以可以用假時間測試；tests/run-all.js 會測試）
 *
 * 時間設定（config.CLOCK）：無限時（預設）、30 分鐘、15 分鐘 + 每步加 10 秒、10 分鐘 + 每步加 5 秒。
 * 規則：
 *  - 用實際經過時間計，雙方都計（包括電腦思考同出棋前停頓）。
 *  - 每步走完先加秒（move()：先扣除用咗嘅時間，再加秒，再輪到對方）。
 *  - 暫停（離開頁面、熄屏）期間唔計時；返嚟要按「繼續」。
 *  - 超時：玩家超時判負，但如果電腦只剩王，判和；電腦超時判勝，但如果玩家只剩王，判和。
 *    （國際規則係「對方無法用任何合法走法將死就判和」；App 只處理「只剩王」呢個最常見情況，其他少見情況照判超時方輸。）
 *
 * 時鐘物件：{ id, w, b（剩餘毫秒）, inc（每步加幾多毫秒）, turn（"w"｜"b"）, running, last（上次更新嘅 now）}
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./config.js"));
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.ClockLogic = factory(root.ChessOps.Config); }
})(typeof self !== "undefined" ? self : this, function (CFG) {
  "use strict";
  var C = CFG.CLOCK;
  var MAX_MS = 4 * 3600 * 1000;

  function isTimed(id) { return !!C.OPTIONS[id] && C.OPTIONS[id].base > 0; }
  function optionOf(id) { return C.OPTIONS[id] || C.OPTIONS[C.DEFAULT]; }

  /* 開局：雙方都有 base 秒；由白方起計（running）。unlimited 就回傳 null */
  function create(id, now) {
    if (!isTimed(id)) return null;
    var o = C.OPTIONS[id];
    return { id: id, w: o.base * 1000, b: o.base * 1000, inc: o.inc * 1000, turn: "w", running: true, last: now };
  }

  /* 扣除輪到嗰方由 last 到 now 用咗嘅時間（暫停中唔扣） */
  function tick(c, now) {
    if (c.running) {
      var dt = Math.max(0, now - c.last);
      c[c.turn] = Math.max(0, c[c.turn] - dt);
    }
    c.last = now;
    return c;
  }

  /* side 走完一步：先扣時間，再加秒，再輪到對方 */
  function move(c, side, now) {
    tick(c, now);
    if (c[side] > 0) c[side] = Math.min(MAX_MS, c[side] + c.inc);
    c.turn = side === "w" ? "b" : "w";
    return c;
  }
  function pause(c, now) { tick(c, now); c.running = false; return c; }
  function resume(c, now) { c.running = true; c.last = now; return c; }

  /* 邊方用晒時間（剩餘 <= 0）：回傳 "w"｜"b"｜null */
  function flagged(c) { return c.w <= 0 ? "w" : c.b <= 0 ? "b" : null; }

  /* 剩餘時間文字：>= 10 秒 m:ss（向上取整秒）；< 10 秒顯示十分之一秒 m:ss.t */
  function format(ms) {
    ms = Math.max(0, ms);
    if (ms < C.TENTHS_MS) { var t = Math.floor(ms / 100) / 10; return "0:0" + t.toFixed(1); }
    var s = Math.ceil(ms / 1000), m = Math.floor(s / 60);
    return m + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }
  /* 顯示狀態：< 30 秒 low（紅色）；< 10 秒 tenths（顯示十分之一秒） */
  function level(ms) { return ms < C.TENTHS_MS ? "tenths" : ms < C.LOW_MS ? "low" : "normal"; }

  function bareKing(game, color) {
    var n = 0;
    game.board().forEach(function (row) { row.forEach(function (p) { if (p && p.color === color && p.type !== "k") n++; }); });
    return n === 0;
  }

  /*
   * 超時嘅結果：flaggedColor 用晒時間。回傳 { result:"w"｜"b"｜"draw", reason:"timeout", text（書面語）}
   * playerColor＝玩家顏色；game＝目前局面（chess.js）
   */
  function timeoutResult(game, flaggedColor, playerColor) {
    var other = flaggedColor === "w" ? "b" : "w", playerFlagged = flaggedColor === playerColor;
    if (bareKing(game, other)) {
      return { result: "draw", reason: "timeout", text: playerFlagged ? "你的時間用完了，但電腦只剩下王，無法將死你，判和。" : "電腦的時間用完了，但你只剩下王，無法將死電腦，判和。" };
    }
    return { result: other, reason: "timeout", text: playerFlagged ? "你的時間用完了，判負。" : "電腦的時間用完了，你勝出。" };
  }

  /* 儲存／恢復（中途離開再繼續：雙方剩餘時間保存；恢復後先暫停，等玩家按「繼續」） */
  function snapshot(c) { return c ? { id: c.id, w: Math.round(c.w), b: Math.round(c.b) } : null; }
  function restore(snap, turn, now) {
    if (!snap || !isTimed(snap.id)) return null;
    var o = C.OPTIONS[snap.id];
    return { id: snap.id, w: snap.w, b: snap.b, inc: o.inc * 1000, turn: turn, running: false, last: now };
  }

  return { OPTIONS: C.OPTIONS, ORDER: C.ORDER, isTimed: isTimed, optionOf: optionOf, create: create, tick: tick, move: move, pause: pause, resume: resume,
    flagged: flagged, format: format, level: level, bareKing: bareKing, timeoutResult: timeoutResult, snapshot: snapshot, restore: restore };
});
