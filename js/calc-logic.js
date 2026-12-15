/*
 * 計算訓練（第 15 階段）嘅純邏輯（唔使 DOM；chess.js 由呼叫者傳入；tests/run-all.js 會測試）。
 *
 * 題目（data/calc.js）一行：[題目 id, 分數, 起始局面 FEN, 列出嘅步（uci，用空格分隔）, 第 7 欄按題型]
 *   where：[id, rating, fen, listed, from]      from＝被問嗰枚棋子喺起始局面嘅格
 *   last ：[id, rating, fen, listed, answer]    answer＝列出嘅步走完之後，解法嘅下一步（uci）
 * 級別 n（1–3）＝想 n 個回合＝列出 2n 步。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.CalcLogic = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var LEVELS = [1, 2, 3];
  var ROUND = 5;
  var COLOR_ZH = { w: "白方", b: "黑方" };
  var PIECE_ZH = { k: "王", q: "后", r: "車", b: "象", n: "馬", p: "兵" };
  var recordId = function (level) { return "calc-" + level; };
  var toMove = function (u) { return { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }; };
  var uciOf = function (m) { return m.from + m.to + (m.promotion || ""); };

  function parse(type, row) {
    var o = { type: type, id: row[0], rating: row[1], fen: row[2], listed: row[3].split(" ") };
    if (type === "where") o.from = row[4]; else o.answer = row[4];
    return o;
  }
  /* 由起始局面走完列出嘅步：回傳 { game, sans, moves }（任何一步不合法就擲錯） */
  function play(Chess, q) {
    var g = new Chess(q.fen), sans = [], moves = [];
    q.listed.forEach(function (u) { var m = g.move(toMove(u)); sans.push(m.san); moves.push(m); });
    return { game: g, sans: sans, moves: moves };
  }
  /* 起始局面嘅某枚棋子，走完列出嘅步之後喺邊（被吃或升變就回傳 null） */
  function trackPiece(moves, from) {
    var sq = from;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (m.from === sq) { if (m.promotion) return null; sq = m.to; continue; }
      if (m.to === sq) return null;                                   // 被吃
      if (m.flags.indexOf("e") >= 0 && m.to[0] + m.from[1] === sq) return null;   // 被吃過路兵
      if (m.flags.indexOf("k") >= 0 || m.flags.indexOf("q") >= 0) {   // 易位：車亦移動
        var rank = m.from[1], rf = (m.flags.indexOf("k") >= 0 ? "h" : "a") + rank, rt = (m.flags.indexOf("k") >= 0 ? "f" : "d") + rank;
        if (sq === rf) sq = rt;
      }
    }
    return sq;
  }
  /*
   * 「棋子在哪裡」嘅問題：回傳 { color, piece, square（正確答案）, text }。
   * 走完之後同色同類棋子只有一枚就問「白方的馬現在在哪一格？」，否則講明原本喺邊格。
   */
  function whereQuestion(Chess, q) {
    var r = play(Chess, q), start = new Chess(q.fen), p = start.get(q.from), square = trackPiece(r.moves, q.from);
    if (!p || !square) return null;
    var same = 0;
    r.game.board().forEach(function (row) { row.forEach(function (x) { if (x && x.color === p.color && x.type === p.type) same++; }); });
    var name = COLOR_ZH[p.color] + "的" + PIECE_ZH[p.type];
    return { color: p.color, piece: p.type, square: square,
      text: same === 1 ? name + "現在在哪一格？" : "原本在 " + q.from + " 的" + COLOR_ZH[p.color] + PIECE_ZH[p.type] + "現在在哪一格？" };
  }
  /* 解法嗰步係咪將死 */
  function answerIsMate(Chess, q) {
    var g = play(Chess, q).game;
    g.move(toMove(q.answer));
    return g.isCheckmate();
  }
  /*
   * 「最後一擊」作答（起點＋終點）：解法係將死題就任何將死步都當啱；否則要同解法嘅起點終點一樣
   * （升變：有得將死就用將死嗰種，否則用解法嗰種）。
   */
  function judgeLast(Chess, q, from, to) {
    var g = play(Chess, q).game;
    var cands = g.moves({ verbose: true }).filter(function (m) { return m.from === from && m.to === to; });
    if (!cands.length) return { correct: false, legal: false };
    var mates = cands.filter(function (m) { var c = new Chess(g.fen()); c.move(m.san); return c.isCheckmate(); });
    if (mates.length) return { correct: true, legal: true, mate: true, san: mates[0].san };
    var hit = cands.filter(function (m) { return uciOf(m).slice(0, 4) === q.answer.slice(0, 4); });
    var right = hit.length > 0 && !answerIsMate(Chess, q);
    return { correct: right, legal: true, mate: false, san: (hit[0] || cands[0]).san };
  }
  function answerSan(Chess, q) { return play(Chess, q).game.move(toMove(q.answer)).san; }

  /* 列出步嘅記譜（由第 1 回合起編號，黑方先走寫 1…） */
  function moveText(Chess, q) {
    var r = play(Chess, q), white = q.fen.split(" ")[1] === "w", num = 1, out = [];
    r.sans.forEach(function (s, i) {
      out.push((white ? num + "." : i === 0 ? num + "…" : "") + s);
      if (!white) num++;
      white = !white;
    });
    return out.join(" ");
  }

  /*
   * 一輪 5 題：兩種題型交替（where、last、where、last、where），同一輪唔重複題目 id。
   * data = data/calc.js 嘅 { where: {1:[…],2:[…],3:[…]}, last: {…} }；seen＝最近做過嘅 id（盡量避開）。
   */
  function buildRound(data, level, rng, seen) {
    rng = rng || Math.random;
    var shuffle = function (list) { var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    var used = {}, old = {};
    (seen || []).forEach(function (id) { old[id] = 1; });
    var pools = {};
    ["where", "last"].forEach(function (type) {
      var list = shuffle(data[type][level]);
      pools[type] = list.filter(function (r) { return !old[r[0]]; }).concat(list.filter(function (r) { return old[r[0]]; }));
    });
    var out = [];
    for (var i = 0; i < ROUND; i++) {
      var type = i % 2 === 0 ? "where" : "last";
      var row = pools[type].filter(function (r) { return !used[r[0]]; })[0];
      if (!row) break;
      used[row[0]] = 1;
      out.push(parse(type, row));
    }
    return out;
  }

  return { LEVELS: LEVELS, ROUND: ROUND, COLOR_ZH: COLOR_ZH, PIECE_ZH: PIECE_ZH, recordId: recordId, parse: parse, play: play, trackPiece: trackPiece,
    whereQuestion: whereQuestion, judgeLast: judgeLast, answerSan: answerSan, answerIsMate: answerIsMate, moveText: moveText, buildRound: buildRound, toMove: toMove };
});
