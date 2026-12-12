/*
 * 實體棋局輸入（第 14 階段）嘅純邏輯（唔使 DOM；chess.js 由呼叫者傳入；tests/run-all.js 會測試）。
 *  - parseNotation：記譜輸入。判斷規則同第 11、12 階段一樣（js/notation-logic.js judge）：接受 e8Q／e8=Q、可以省略 x、+、#。
 *  - compareOpening：同開局路線逐個半步比較（見下面「開局對照」）。
 *  - PGN、紀錄上限、統計。
 *
 * 開局對照（唔估，只做逐步比較）：
 *  1. 只比較同一方（執白／執黑）嘅路線；步以 SAN 比較（忽略 +、#）。唔處理移形換位（transposition）。
 *  2. 對每條路線計「由第一步起連續相同嘅半步數」m；取最大嘅一批路線。
 *  3. 對方嘅第一步（連同之前嘅步）要喺路線入面先算有對應路線：執白要 m ≥ 2，執黑要 m ≥ 1；否則「不在學過的路線之中」。
 *  4. 有路線走到盡（m＝路線長度）→ 跟足整條路線；棋局完咗仲喺路線上 → 到記錄結束為止按照路線；
 *     否則第 m+1 個半步係分岔：輪到玩家＝「你離開了路線」（如果係該步嘅「也可以」走法就照講）；輪到對手＝「對方走了路線以外的走法」。
 *  5. 同時有幾條路線並列（分唔到）就全部列出，唔揀其中一條。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./notation-logic.js"));
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.OtbLogic = factory(root.ChessOps.NotationLogic); }
})(typeof self !== "undefined" ? self : this, function (NL) {
  "use strict";
  var MAX_GAMES = 30, MAX_PLIES = 600;
  var RESULTS = ["1-0", "0-1", "1/2-1/2"];
  var RESULT_LABEL = { "1-0": "1-0（白勝）", "0-1": "0-1（黑勝）", "1/2-1/2": "½-½（和）" };
  var CLOCKS = ["15+5", "50+10", "10+5", "15+10", "30m", "other"];
  var CLOCK_LABEL = { "15+5": "15 分鐘 + 每步加 5 秒", "50+10": "50 分鐘 + 每步加 10 秒", "10+5": "10 分鐘 + 每步加 5 秒", "15+10": "15 分鐘 + 每步加 10 秒", "30m": "30 分鐘", "other": "其他／不清楚" };
  var TIME_CONTROL = { "15+5": "900+5", "50+10": "3000+10", "10+5": "600+5", "15+10": "900+10", "30m": "1800", "other": "?" };
  var REASONS = ["mated", "missedMate", "hang", "missedCapture"];
  var PIECE_NAME = { k: "王", q: "后", r: "車", b: "象", n: "馬", p: "兵" };

  function replay(Chess, sans) {
    var g = new Chess();
    for (var i = 0; i < sans.length; i++) { try { g.move(sans[i]); } catch (e) { return null; } }
    return g;
  }
  function uciList(Chess, sans) {
    var g = new Chess();
    return sans.map(function (s) { var m = g.move(s); return m.from + m.to + (m.promotion || ""); });
  }
  function splitMoves(text) { return String(text || "").split(" ").filter(Boolean); }

  /* ---------- 記譜輸入 ---------- */
  function uniqueFroms(list) { var seen = {}; return list.filter(function (m) { if (seen[m.from]) return false; seen[m.from] = 1; return true; }); }
  /*
   * 回傳 { type:"ok", move, hint } | { type:"ambiguous", reason, candidates:[verbose move] } | { type:"error", reason }
   */
  function parseNotation(Chess, fen, input) {
    var g = new Chess(fen), legal = g.moves({ verbose: true });
    var raw = String(input || "").replace(/\s+/g, "");
    if (!raw) return { type: "error", reason: "沒有輸入。" };
    var checkNote = g.inCheck() ? "現在正在被將軍，要先解除將軍。" : "";
    var core = raw.replace(/e\.?p\.?$/, "").replace(/(\+\+|#|\+)$/, "");
    var judgeOf = function (m) { return NL.judge(raw, NL.describe(m, legal)); };
    var fail = function (reason) { return { type: "error", reason: /[。！？]$/.test(reason) ? reason : reason + "。" }; };

    var castle = /^([O0])-\1(-\1)?$/.exec(core);
    if (castle) {
      var flag = castle[2] ? "q" : "k";
      var cm = legal.filter(function (m) { return m.flags.indexOf(flag) >= 0; })[0];
      if (!cm) return fail("這步不合法：現在不可以" + (flag === "q" ? "長易位。" : "短易位。") + checkNote);
      var cj = judgeOf(cm);
      return cj.ok ? { type: "ok", move: cm, hint: cj.hint } : fail(cj.reason);
    }
    if (/^P/.test(core)) return fail("兵不用寫字母 P，只寫到達的格（兵吃子寫出發的直行）");
    var p = /^([KQRBN])?([a-h]?[1-8]?)x?([a-h][1-8])(=?)([QRBN])?$/.exec(core);
    if (!p) return fail("寫法不符合代數記譜法（例如 e4、Nf3、exd5、O-O）");
    var piece = p[1] ? p[1].toLowerCase() : "p", dis = p[2] || "", to = p[3], promo = p[5] ? p[5].toLowerCase() : "";
    var all = legal.filter(function (m) { return m.piece === piece && m.to === to; });
    if (!all.length) return fail("這步不合法：現在沒有" + PIECE_NAME[piece] + "可以走到 " + to + "。" + checkNote);
    if (all[0].promotion) {
      if (!promo) return fail("兵走到最後一行要升變，請寫出新棋子（例如 " + to + "Q）");
      all = all.filter(function (m) { return m.promotion === promo; });
      if (!all.length) return fail("升變的棋子不對（只可以升變做 Q、R、B、N）");
    }
    var oks = all.filter(function (m) { return judgeOf(m).ok; });
    if (oks.length === 1) return { type: "ok", move: oks[0], hint: judgeOf(oks[0]).hint };
    var froms = uniqueFroms(all);
    if (froms.length >= 2) {
      var fits = froms.filter(function (m) { return !dis || m.from === dis || m.from[0] === dis || m.from[1] === dis; });
      if (fits.length !== 1) {
        var name = PIECE_NAME[piece];
        var head = froms.length === 2 ? "有兩枚" + name : "有 " + froms.length + " 枚" + name;
        var tail = piece === "p" ? "兵吃子要寫出發的直行。" : "請寫清楚是哪一枚。";
        return { type: "ambiguous", reason: (dis && !fits.length ? "寫上的 " + dis + " 對不上。" : "") + head + "可以走到 " + to + "，" + tail, candidates: froms };
      }
      return fail(judgeOf(fits[0]).reason);
    }
    return fail(judgeOf(all[0]).reason);
  }

  /* ---------- 開局對照 ---------- */
  function bare(s) { return String(s).replace(/[+#!?]/g, ""); }
  function compareOpening(sans, color, routes) {
    var list = routes.filter(function (r) { return r.side === color; });
    var lcp = function (r) { var n = 0; while (n < sans.length && n < r.moves.length && bare(sans[n]) === bare(r.moves[n])) n++; return n; };
    var best = 0;
    list.forEach(function (r) { best = Math.max(best, lcp(r)); });
    var need = color === "w" ? 2 : 1;
    var none = function (type) { return { type: type, routes: [], ply: -1, played: "", expected: [] }; };
    if (best < need) return none(best === sans.length && sans.length < need ? "short" : "none");
    var tied = list.filter(function (r) { return lcp(r) === best; });
    var ids = function (a) { return a.map(function (r) { return r.id; }); };
    var complete = tied.filter(function (r) { return r.moves.length === best; });
    if (complete.length) return { type: "complete", routes: ids(complete), ply: -1, played: "", expected: [] };
    if (best === sans.length) return { type: "onroute", routes: ids(tied), ply: -1, played: "", expected: [] };
    var expected = [];
    tied.forEach(function (r) { if (expected.indexOf(r.moves[best]) < 0) expected.push(r.moves[best]); });
    var mine = (best % 2 === 0) === (color === "w"), played = sans[best];
    var isAlt = mine && tied.some(function (r) { return ((r.alts && r.alts[best]) || []).some(function (a) { return bare(a.san) === bare(played); }); });
    return { type: !mine ? "opp" : isAlt ? "alt" : "left", routes: ids(tied), ply: best, played: played, expected: expected };
  }
  function routeNames(ids, routes) {
    return ids.map(function (id) { var r = routes.filter(function (x) { return x.id === id; })[0]; return r ? r.title : id; });
  }
  function openingText(cmp, routes) {
    if (!cmp || cmp.type === "none") return "這局的開局不在你學過的路線之中。";
    if (cmp.type === "short") return "記錄的步數太少，未能分辨開局。";
    var names = routeNames(cmp.routes, routes);
    var head = names.length === 1 ? "這局的開局是：" + names[0] + "。" : "這局開頭符合 " + names.length + " 條路線（" + names.join("、") + "）。";
    var no = Math.floor(cmp.ply / 2) + 1, exp = cmp.expected.join(" 或 ");
    if (cmp.type === "complete") return head + "雙方走完了整條路線。";
    if (cmp.type === "onroute") return head + "到記錄結束為止，雙方都按照路線走。";
    if (cmp.type === "left") return head + "你在第 " + no + " 步離開了路線（你走了 " + cmp.played + "，路線是 " + exp + "）。";
    if (cmp.type === "alt") return head + "你在第 " + no + " 步走了「也可以」的走法 " + cmp.played + "（路線的主線是 " + exp + "）。";
    return head + "對方在第 " + no + " 步走了路線以外的走法（對方走了 " + cmp.played + "）。";
  }

  /* ---------- 棋局 ---------- */
  function outcome(result, color) { return result === "1/2-1/2" ? "draw" : (result === "1-0") === (color === "w") ? "win" : "loss"; }
  /* 可唔可以完成輸入：最少 2 個半步，而且玩家最少走咗一步 */
  function canFinish(sans, color) { return sans.length >= (color === "w" ? 1 : 2) && sans.length >= 2; }
  function newId(now, rng) { return "o" + (now || 0).toString(36) + Math.floor((rng || Math.random)() * 1296).toString(36); }
  /* 加入紀錄（新的排最前）；超過上限就移除最舊嘅。回傳 { list, dropped }（唔改動傳入陣列） */
  function addGame(list, game) {
    var next = [game].concat(list.filter(function (g) { return g.id !== game.id; }));
    return { list: next.slice(0, MAX_GAMES), dropped: next.slice(MAX_GAMES) };
  }
  function removeGame(list, id) { return list.filter(function (g) { return g.id !== id; }); }

  /* 標頭值入面嘅雙引號同反斜線換走：有些程式（包括 chess.js）讀唔到跳脫寫法 */
  function tagValue(s) { return String(s).replace(/\\/g, "/").replace(/"/g, "'"); }
  function buildPgn(game) {
    var sans = splitMoves(game.moves);
    var me = "我", opp = game.opp || "對手";
    var tags = [["Event", game.event || "實體比賽"], ["Site", "?"], ["Date", game.date ? game.date.replace(/-/g, ".") : "????.??.??"], ["Round", "?"],
      ["White", game.color === "w" ? me : opp], ["Black", game.color === "w" ? opp : me], ["Result", game.result], ["TimeControl", TIME_CONTROL[game.clock] || "?"]];
    var head = tags.map(function (t) { return "[" + t[0] + ' "' + tagValue(t[1]) + '"]'; }).join("\n");
    var body = NL.numbered("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", sans).map(function (x) { return (x.label ? x.label + " " : "") + x.san; }).join(" ");
    return head + "\n\n" + [body, game.partial ? "{記錄到此為止}" : "", game.result].filter(Boolean).join(" ") + "\n";
  }

  /* ---------- 檢討摘要同統計 ---------- */
  function emptyReasons() { var o = {}; REASONS.forEach(function (k) { o[k] = 0; }); return o; }
  function reviewSummary(res) {
    var reasons = emptyReasons();
    res.moves.forEach(function (m) { if (m.reason && reasons[m.reason] !== undefined) reasons[m.reason]++; });
    var c = res.summary.counts;
    return { blunders: c.blunder, mistakes: c.mistake, inaccuracies: c.inaccuracy, reasons: reasons };
  }
  /* 出現最多嘅原因（並列就取次序較前嘅）；冇就 "" */
  function topReason(reasons) {
    var best = "", n = 0;
    REASONS.forEach(function (k) { if (reasons && reasons[k] > n) { n = reasons[k]; best = k; } });
    return best;
  }
  function stats(games, routes) {
    var tally = function () { return { games: 0, w: 0, d: 0, l: 0 }; };
    var out = { all: tally(), white: tally(), black: tally(), analyzed: 0, blunders: 0, avgBlunders: null, reasons: emptyReasons(), left: [] };
    var left = {};
    games.forEach(function (g) {
      var k = { win: "w", draw: "d", loss: "l" }[outcome(g.result, g.color)];
      [out.all, g.color === "w" ? out.white : out.black].forEach(function (t) { t.games++; t[k]++; });
      if (g.review) {
        out.analyzed++; out.blunders += g.review.blunders;
        REASONS.forEach(function (r) { out.reasons[r] += g.review.reasons[r] || 0; });
      }
      if (g.opening && g.opening.type === "left") { var name = routeNames(g.opening.routes, routes).join("／"); left[name] = (left[name] || 0) + 1; }
    });
    if (out.analyzed) out.avgBlunders = Math.round(out.blunders / out.analyzed * 10) / 10;
    out.left = Object.keys(left).map(function (n) { return { name: n, count: left[n] }; }).sort(function (a, b) { return b.count - a.count || (a.name < b.name ? -1 : 1); }).slice(0, 3);
    return out;
  }

  return { MAX_GAMES: MAX_GAMES, MAX_PLIES: MAX_PLIES, RESULTS: RESULTS, RESULT_LABEL: RESULT_LABEL, CLOCKS: CLOCKS, CLOCK_LABEL: CLOCK_LABEL, REASONS: REASONS, PIECE_NAME: PIECE_NAME,
    replay: replay, uciList: uciList, splitMoves: splitMoves, parseNotation: parseNotation, compareOpening: compareOpening, openingText: openingText, routeNames: routeNames,
    outcome: outcome, canFinish: canFinish, newId: newId, addGame: addGame, removeGame: removeGame, buildPgn: buildPgn, reviewSummary: reviewSummary, topReason: topReason, stats: stats };
});
