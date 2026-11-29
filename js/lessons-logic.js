/*
 * 技巧課（第 9 階段）嘅純邏輯（唔使 DOM；tests/run-all.js 會測試）。
 *  - 14 課嘅清單（單元、標題、題目類型）；課嘅內容（說明卡、示範、題目）喺 data/lessons/<id>.json（由 tools/build-lessons.js 產生）。
 *  - 每課：說明卡 → 示範 → 練習 5 題（答啱 >= config.LESSONS.PASS 題 = 完成，⭐）→ 完成後可以「再練 5 題」（同主題其他題目）。
 *  - 紀錄 state.lessons[id] = { best（最佳成績 0–5）, done（best >= PASS）, plays（完成練習次數）, date（最近完成日期） }。
 *  - 技巧課唔計謎題分。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./config.js"));
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.LessonsLogic = factory(root.ChessOps.Config); }
})(typeof self !== "undefined" ? self : this, function (CFG) {
  "use strict";
  var L = CFG.LESSONS;

  var UNITS = [
    { id: "principles", name: "原則", sub: "下棋的基本想法" },
    { id: "mates", name: "殺法", sub: "常見的將死圖案" },
    { id: "tactics", name: "戰術", sub: "贏得子力的技巧" }
  ];
  /* kind: choice＝三選一局面題（原則單元，答案用 Stockfish depth 14 驗證）；puzzle＝Lichess 謎題（對手先走一步，你找出解法） */
  var LESSONS = [
    { id: "value", unit: "principles", title: "子力價值", en: "Piece Values", kind: "choice" },
    { id: "kingsafety", unit: "principles", title: "王的安全", en: "King Safety", kind: "choice" },
    { id: "develop", unit: "principles", title: "出動所有棋子", en: "Development", kind: "choice" },
    { id: "nohang", unit: "principles", title: "不要送子", en: "Don't Hang Pieces", kind: "choice" },
    { id: "backrank", unit: "mates", title: "底線殺", en: "Back Rank Mate", kind: "puzzle", theme: "backRankMate", mate: true },
    { id: "smothered", unit: "mates", title: "悶殺", en: "Smothered Mate", kind: "puzzle", theme: "smotheredMate", mate: true },
    { id: "arabian", unit: "mates", title: "阿拉伯殺", en: "Arabian Mate", kind: "puzzle", theme: "arabianMate", mate: true },
    { id: "hook", unit: "mates", title: "鉤殺", en: "Hook Mate", kind: "puzzle", theme: "hookMate", mate: true },
    { id: "fork", unit: "tactics", title: "捉雙", en: "Fork", kind: "puzzle", theme: "fork" },
    { id: "pin", unit: "tactics", title: "牽制", en: "Pin", kind: "puzzle", theme: "pin" },
    { id: "skewer", unit: "tactics", title: "串擊", en: "Skewer", kind: "puzzle", theme: "skewer" },
    { id: "discovered", unit: "tactics", title: "閃擊", en: "Discovered Attack", kind: "puzzle", theme: "discoveredAttack" },
    { id: "capdefender", unit: "tactics", title: "消除保護者", en: "Capturing the Defender", kind: "puzzle", theme: "capturingDefender" },
    { id: "deflection", unit: "tactics", title: "引離", en: "Deflection", kind: "puzzle", theme: "deflection" }
  ];
  var IDS = LESSONS.map(function (l) { return l.id; });
  function byId(id) { return LESSONS.filter(function (l) { return l.id === id; })[0] || null; }
  function lessonsOf(unitId) { return LESSONS.filter(function (l) { return l.unit === unitId; }); }

  /* ---------- 紀錄 ---------- */
  function emptyRecord() { return { best: 0, done: false, plays: 0, date: "" }; }
  function recordOf(lessons, id) { return (lessons && lessons[id]) || emptyRecord(); }
  /* 完成嘅課數 */
  function doneCount(lessons) { return IDS.filter(function (id) { return recordOf(lessons, id).done === true; }).length; }
  function isPassed(correct) { return correct >= L.PASS; }
  /*
   * 完成一輪練習（5 題或「再練 5 題」）：correct＝答啱題數。
   * 回傳 { lessons（新紀錄，唔改動傳入物件）, passed（今輪達標）, newlyDone（呢課第一次完成）, newBest }
   */
  function applyRound(lessons, id, correct, date) {
    if (IDS.indexOf(id) < 0) throw new Error("未知的課：" + id);
    var c = Math.max(0, Math.min(L.ROUND, Math.round(correct)));
    var out = {};
    IDS.forEach(function (k) { var r = recordOf(lessons, k); out[k] = { best: r.best, done: r.done, plays: r.plays, date: r.date }; });
    var r = out[id], was = r.done;
    r.plays++;
    var newBest = c > r.best;
    if (newBest) r.best = c;
    var passed = isPassed(c);
    if (passed) { r.done = true; r.date = date; }
    return { lessons: out, passed: passed, newlyDone: passed && !was, newBest: newBest };
  }

  /* ---------- 揀題 ---------- */
  /* 練習 5 題固定（lesson.practice）；「再練 5 題」由 lesson.more 輪流取：round＝第幾次「再練」（0 起），回傳 5 題（唔夠就由頭循環） */
  function moreRound(more, round) {
    var n = L.ROUND, out = [];
    if (!more || !more.length) return out;
    for (var i = 0; i < n; i++) out.push(more[(round * n + i) % more.length]);
    return out;
  }
  /* 「再練」已經用完全部 more 題之後嘅輪次會重複；回傳一輪嘅 id 清單（用於測試不重複） */

  /* 達標後嘅文字 */
  function resultText(correct) {
    if (isPassed(correct)) return correct === L.ROUND ? "全部答對，完成這一課！" : "答對 " + correct + " 題，完成這一課！";
    return "答對 " + correct + " 題。要答對 " + L.PASS + " 題以上才算完成，再試一次吧。";
  }

  return { UNITS: UNITS, LESSONS: LESSONS, IDS: IDS, byId: byId, lessonsOf: lessonsOf, emptyRecord: emptyRecord, recordOf: recordOf, doneCount: doneCount,
    isPassed: isPassed, applyRound: applyRound, moreRound: moreRound, resultText: resultText };
});
