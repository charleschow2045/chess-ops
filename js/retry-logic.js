/*
 * 賽後檢討「自己再想一次」（重試）嘅純邏輯（唔使 DOM、唔直接用引擎；引擎分數由呼叫者傳入；tests/run-all.js 會測試）
 *  - 判斷試走嘅步：同引擎最佳步比較，勝率跌幅 < config.RETRY.ACCEPT_DROP（0.05）就當啱；
 *    如果原本有將死（item.mateBefore：走之前引擎分數真係將死，唔係封頂後嘅大優），要走出將死（或者保持將死）先算啱，唔使用跌幅容許。
 *  - 每個位置最多 config.RETRY.ATTEMPTS（2）次機會；2 次都錯先公佈答案；可以跳過。
 *  - 成績 X / Y。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./config.js"), require("./review-logic.js"));
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.RetryLogic = factory(root.ChessOps.Config, root.ChessOps.ReviewLogic); }
})(typeof self !== "undefined" ? self : this, function (CFG, RV) {
  "use strict";
  var R = CFG.RETRY, MATE = CFG.REVIEW.MATE_CP;

  /* 要重試嘅位置：大錯同錯著（包括漏殺、漏吃、送子、被將死等原因；疑問手唔計） */
  function pickItems(reviewMoves) { return reviewMoves.filter(function (m) { return m.cls === "blunder" || m.cls === "mistake"; }); }

  /*
   * 判斷一步試走。
   *   item      檢討嘅一步（要有 evalBefore＝走之前分數（玩家角度 cp，上限 ±MATE_CP）、mateBefore＝走之前係咪真將死、bestUci）
   *   uci       玩家試走嘅步
   *   checkmate 呢步係咪將死
   *   afterOpp  走完之後嘅引擎分數 { cp, mate }（輪到對手，對手角度）；將死／終局或者引擎唔可用就 null
   * 回傳 { correct, drop, reason }
   */
  function judgeMove(item, uci, checkmate, afterOpp) {
    var mateBefore = item.mateBefore === true;                  // 走之前引擎分數係真將死（mate > 0）；唔可以用封頂後嘅 evalBefore >= MATE_CP 判斷（大優 +15 都會封頂成 1000）
    if (uci === item.bestUci) return { correct: true, drop: 0, reason: "best" };
    if (checkmate) return { correct: true, drop: 0, reason: "mate" };
    if (!afterOpp) return { correct: false, drop: null, reason: "noeval" };
    var evalAfter = -RV.scoreToCp(afterOpp);
    if (mateBefore) {                                          // 原本有將死：要保持將死（走完之後對手被將死：afterOpp.mate < 0）
      var kept = afterOpp.mate !== null && afterOpp.mate !== undefined && afterOpp.mate < 0;
      return { correct: kept, drop: RV.winDrop(item.evalBefore, evalAfter), reason: kept ? "keepmate" : "lostmate" };
    }
    var drop = RV.winDrop(item.evalBefore, evalAfter);
    return { correct: drop < R.ACCEPT_DROP, drop: drop, reason: drop < R.ACCEPT_DROP ? "close" : "worse" };
  }

  /* 一個位置嘅進度：{ tries, done, correct, skipped, revealed } */
  function newRecord() { return { tries: 0, done: false, correct: false, skipped: false, revealed: false }; }
  /* 試走一次之後：回傳新紀錄同 action："correct"｜"retry"（仲有機會）｜"reveal"（用晒機會，公佈答案）。唔改動傳入物件 */
  function step(rec, correct) {
    var r = Object.assign({}, rec); r.tries++;
    if (correct) { r.done = true; r.correct = true; return { rec: r, action: "correct" }; }
    if (r.tries >= R.ATTEMPTS) { r.done = true; r.revealed = true; return { rec: r, action: "reveal" }; }
    return { rec: r, action: "retry" };
  }
  function skip(rec) { var r = Object.assign({}, rec); r.done = true; r.skipped = true; return r; }
  function score(recs) { return { correct: recs.filter(function (r) { return r.correct; }).length, total: recs.length }; }
  function scoreText(recs) { var s = score(recs); return "重試成績：" + s.correct + " / " + s.total; }

  return { pickItems: pickItems, judgeMove: judgeMove, newRecord: newRecord, step: step, skip: skip, score: score, scoreText: scoreText };
});
