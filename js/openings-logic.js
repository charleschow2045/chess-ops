/*
 * 開局訓練嘅純邏輯：一次完整練習路線之後更新該路線紀錄。
 *   clean = 整條路線冇走錯 → 連續全對 streak + 1；有走錯 → streak 歸零
 *   連續全對達到 NEED（3）次 → mastered（已掌握；之後再走錯唔會取消「已掌握」，只係連續次數重新計）
 *
 * 綜合練習（第 13 階段）：喺學過（最少完成過一次）嘅路線入面隨機抽，一輪 MIX_SIZE（5）條；對方跟抽中嘅路線走。
 *   學習者走嘅步如果係另一條學過嘅路線（同一方、之前嘅步完全一樣）嘅下一步，一樣算啱，之後跟嗰條路線行。
 *   正確率 = 第一次就走對嘅步數 ÷ 要走嘅步數。路線自己嘅「連續全對」唔受影響。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.OpeningsLogic = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var NEED = 3;
  function applyRun(rec, clean) {
    var r = { streak: rec.streak, mastered: rec.mastered, runs: rec.runs + 1 };
    r.streak = clean ? rec.streak + 1 : 0;
    if (r.streak >= NEED) r.mastered = true;
    return r;
  }
  var MIX_SIZE = 5;
  /* 學過嘅路線（最少完成過一次）。records＝state.openings.routes */
  function learned(routes, records) { return routes.filter(function (r) { return records[r.id] && records[r.id].runs > 0; }); }
  /* 抽一輪：夠 5 條就唔重複；唔夠就洗牌後輪流抽，而且唔會連續兩次同一條（只有 1 條就只可以重複） */
  function pickRound(pool, n, rng) {
    rng = rng || Math.random;
    var out = [], bag = [];
    if (!pool.length) return out;
    while (out.length < n) {
      if (!bag.length) {
        bag = pool.slice();
        for (var i = bag.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
        if (bag.length > 1 && out.length && bag[0] === out[out.length - 1]) bag.push(bag.shift());
      }
      out.push(bag.shift());
    }
    return out;
  }
  /* 另一條學過嘅路線，之前 ply 個半步同目前一樣，而下一步正好係 uci。pool 每項要有 { side, ucis } */
  function switchRoute(pool, current, ply, uci) {
    for (var i = 0; i < pool.length; i++) {
      var r = pool[i];
      if (r === current || r.side !== current.side || r.ucis[ply] !== uci) continue;
      var same = true;
      for (var k = 0; k < ply; k++) if (r.ucis[k] !== current.ucis[k]) { same = false; break; }
      if (same) return r;
    }
    return null;
  }
  function percent(correct, moves) { return moves ? Math.round(correct / moves * 100) : 0; }
  /* 一輪完成後更新綜合練習紀錄（唔改動傳入物件） */
  function applyMix(rec, moves, correct) {
    var p = percent(correct, moves);
    return { rounds: rec.rounds + 1, moves: rec.moves + moves, correct: rec.correct + correct, best: Math.max(rec.best, p), last: p };
  }
  return { NEED: NEED, applyRun: applyRun, MIX_SIZE: MIX_SIZE, learned: learned, pickRound: pickRound, switchRoute: switchRoute, percent: percent, applyMix: applyMix };
});
