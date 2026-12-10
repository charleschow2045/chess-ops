/*
 * 模擬比賽（比賽準備第 4 部分；模仿學界快棋賽一日 7 輪嘅節奏）嘅純邏輯（唔使 DOM；tests/run-all.js 會測試）。
 *  - 設定：時限（預設 15+5，可揀 50+10 或 10+5）、輪數（預設 7，可揀 5）。黑白輪流執，第一輪隨機。
 *  - 對手：每輪一個電腦對手（代號「對手 A」「對手 B」…，用 pickMove 級別）。第一輪用玩家目前嘅電腦級別；之後模仿瑞士制：
 *    贏咗下一輪對手 +1 級，輸咗 −1 級，和棋不變（限 1–8 級）。
 *  - 規則：同計時對局一樣，唔可以悔棋、提示或用教練模式。
 *  - 和棋規則模擬實體比賽（國際棋聯規則第 9 條）：三次重複、50 步唔會自動判和，出現時玩家要自己「申請和棋」（輪到佢走先可以申請）；
 *    五次重複、75 步（雙方各 75 步）自動判和；將死優先。
 *  - 計分：勝 1 分、和 0.5 分、負 0 分。每輪完咗顯示積分表；全部輪數完成後顯示總結（總分、勝和負、執白同執黑成績、每局大錯數目）。
 *  - 狀態：state.tournament = { current: 進行中嘅一場, recent: 最近 5 次紀錄 }；進行中嗰局對局另外用 state.play.current（tn: true）保存同恢復。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./config.js"));
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.TournamentSim = factory(root.ChessOps.Config); }
})(typeof self !== "undefined" ? self : this, function (CFG) {
  "use strict";
  var S = CFG.TOURNAMENT.SIM;
  var NAMES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  var RESULT_TEXT = { win: "勝", draw: "和", loss: "負" };

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function pts(result) { return S.POINTS[result] || 0; }

  /* ---------- 一場比賽 ---------- */
  /* opts：{ clock（時限 id）, rounds（輪數）, startLevel（玩家目前電腦級別）, rng, date } */
  function newEvent(opts) {
    var rng = opts.rng || Math.random;
    var clock = S.CLOCKS.indexOf(opts.clock) >= 0 ? opts.clock : S.DEFAULT_CLOCK;
    var rounds = S.ROUNDS.indexOf(opts.rounds) >= 0 ? opts.rounds : S.DEFAULT_ROUNDS;
    return { clock: clock, rounds: rounds, startLevel: clamp(Math.round(opts.startLevel || 3), S.MIN_LEVEL, S.MAX_LEVEL), firstColor: rng() < 0.5 ? "w" : "b", date: opts.date || "", results: [], finalized: false, levelUpTo: 0, dropFrom: 0 };
  }
  /* 第 r 輪（0 起）玩家執咩色：黑白輪流 */
  function colorOf(ev, r) { return r % 2 === 0 ? ev.firstColor : (ev.firstColor === "w" ? "b" : "w"); }
  /* 第 r 輪對手級別：第一輪 = 玩家目前級別；之後按上一輪結果升降（贏 +1、輸 −1、和不變），限 1–8 */
  function levelOf(ev, r) {
    var lv = ev.startLevel;
    for (var i = 0; i < r; i++) {
      var res = ev.results[i] && ev.results[i].result;
      lv = nextLevel(lv, res);
    }
    return lv;
  }
  function nextLevel(level, result) { return clamp(level + (result === "win" ? 1 : result === "loss" ? -1 : 0), S.MIN_LEVEL, S.MAX_LEVEL); }
  function nameOf(r) { return "對手 " + NAMES[r % NAMES.length]; }
  function isFinished(ev) { return ev.results.length >= ev.rounds; }
  function currentRound(ev) { return ev.results.length; }
  /* 下一輪嘅安排（未完成先有）：{ round（0 起）, no（第幾輪，1 起）, name, level, color } */
  function nextRound(ev) {
    if (isFinished(ev)) return null;
    var r = currentRound(ev);
    return { round: r, no: r + 1, name: nameOf(r), level: levelOf(ev, r), color: colorOf(ev, r) };
  }
  /* 記錄一輪結果（唔改動傳入物件）：res＝{ result: win|draw|loss, reason, pgn, plies } */
  function addResult(ev, res) {
    if (isFinished(ev)) throw new Error("比賽已經完成");
    var r = currentRound(ev);
    var rec = { result: res.result, reason: res.reason || "draw", pgn: res.pgn || "", plies: res.plies || 0, level: levelOf(ev, r), color: colorOf(ev, r), blunders: res.blunders === undefined ? null : res.blunders };
    return Object.assign({}, ev, { results: ev.results.concat([rec]) });
  }
  /*
   * 比賽中嘅升級／降級（第 13 階段）：比賽進行中唔彈對話框，只記低，等總結畫面一併顯示。
   *   applyLevel(ev, playLevel, level 呢局對手級別, prog PlayLogic.applyResult 嘅結果) → { ev, playLevel }（唔改動傳入物件）
   *   - 升級：只會令玩家級別上升（喺較低級別連贏唔會令級別倒退）；ev.levelUpTo 記低升到第幾級
   *   - 降級建議：只喺「降一級」真係低過玩家目前級別時記低 ev.dropFrom；總結畫面先問
   */
  function applyLevel(ev, playLevel, level, prog) {
    var out = Object.assign({}, ev), pl = playLevel;
    if (prog.levelUp && prog.newLevel > pl) { pl = prog.newLevel; out.levelUpTo = prog.newLevel; }
    if (prog.offerDrop && level <= pl) out.dropFrom = level;
    return { ev: out, playLevel: pl };
  }
  /* 總結畫面要顯示嘅級別消息：{ up 升到第幾級（0＝冇）, dropFrom 建議由第幾級降一級（0＝冇） }。之後贏返或和返（連輸中斷）就唔再問 */
  function levelNotice(ev, levels, playLevel, lossesToOfferDrop) {
    var d = ev.dropFrom || 0, rec = d && levels && levels[d];
    if (!(d > S.MIN_LEVEL && d <= playLevel && rec && rec.lstreak >= lossesToOfferDrop)) d = 0;
    return { up: ev.levelUpTo || 0, dropFrom: d };
  }
  function totalScore(ev) { return ev.results.reduce(function (a, r) { return a + pts(r.result); }, 0); }

  /* ---------- 積分表 ---------- */
  /* 每一行：{ round（1 起）, name, level, color, result, total（累積分） } */
  function standings(ev) {
    var total = 0;
    return ev.results.map(function (r, i) {
      total += pts(r.result);
      return { round: i + 1, name: nameOf(i), level: r.level, color: r.color, result: r.result, total: total };
    });
  }
  function scoreText(x) { return (Math.round(x * 2) % 2 === 0 ? String(x) : x.toFixed(1)); }

  /* ---------- 總結 ---------- */
  function summary(ev) {
    var out = { rounds: ev.rounds, played: ev.results.length, total: totalScore(ev), w: 0, d: 0, l: 0, white: { games: 0, score: 0, w: 0, d: 0, l: 0 }, black: { games: 0, score: 0, w: 0, d: 0, l: 0 }, blunders: [] };
    ev.results.forEach(function (r) {
      var k = r.result === "win" ? "w" : r.result === "draw" ? "d" : "l";
      out[k]++;
      var side = r.color === "w" ? out.white : out.black;
      side.games++; side.score += pts(r.result); side[k]++;
      out.blunders.push(r.blunders);
    });
    return out;
  }
  /* 大錯總數（只計已檢討嘅局）同未檢討嘅局數 */
  function blunderTotals(sm) {
    var known = sm.blunders.filter(function (b) { return b !== null && b !== undefined; });
    return { total: known.reduce(function (a, b) { return a + b; }, 0), reviewed: known.length, unreviewed: sm.blunders.length - known.length };
  }
  /* 最近紀錄一項（總結之後保存）：date、clock、rounds、總分、勝和負、執白執黑成績、每局大錯數目 */
  function recentEntry(ev) {
    var sm = summary(ev);
    return { date: ev.date, clock: ev.clock, rounds: ev.rounds, total: sm.total, w: sm.w, d: sm.d, l: sm.l,
      white: { games: sm.white.games, score: sm.white.score }, black: { games: sm.black.games, score: sm.black.score }, blunders: sm.blunders.slice() };
  }
  function pushRecent(recent, entry) { return [entry].concat(recent || []).slice(0, S.RECENT); }
  function recentText(e) { return e.date + "・" + CFG.CLOCK.OPTIONS[e.clock].label.split("（")[0] + "・" + scoreText(e.total) + " / " + e.rounds + "（勝 " + e.w + "・和 " + e.d + "・負 " + e.l + "）"; }

  /* ---------- 和棋規則（模擬實體比賽） ---------- */
  var KEY_FIELDS = 4;                                   // 局面相同：棋子位置、輪到邊方、易位權、吃過路兵格（唔計步數）
  function posKey(fen) { return fen.split(" ").slice(0, KEY_FIELDS).join(" "); }
  /*
   * 由開局局面逐步走 ucis（uci 陣列），回傳 { fen, halfmove（距離上次吃子／走兵嘅半步數）, reps（目前局面出現咗幾多次）, claim, auto }：
   *   claim："threefold"（同一局面第 3 次或以上）｜"fifty"（雙方各 50 步，即 100 個半步，冇吃子冇走兵）｜null——要玩家自己申請，唔會自動和棋；
   *   auto："fivefold"（第 5 次或以上）｜"move75"（雙方各 75 步，即 150 個半步）｜null——自動和棋。將死優先（callers 先判斷將死）。
   */
  function drawState(Chess, ucis, startFen) {
    var g = startFen ? new Chess(startFen) : new Chess();
    var counts = {}, key = posKey(g.fen());
    counts[key] = 1;
    for (var i = 0; i < ucis.length; i++) {
      var u = ucis[i];
      g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      key = posKey(g.fen());
      counts[key] = (counts[key] || 0) + 1;
    }
    var fen = g.fen(), half = Number(fen.split(" ")[4]) || 0, reps = counts[key];
    var auto = reps >= 5 ? "fivefold" : half >= 150 ? "move75" : null;
    var claim = auto ? null : reps >= 3 ? "threefold" : half >= 100 ? "fifty" : null;
    return { fen: fen, halfmove: half, reps: reps, claim: claim, auto: auto };
  }
  var DRAW_TEXT = { fivefold: "五次重複：同一個局面出現了五次，自動和棋", move75: "75 步規則：雙方各連續 75 步沒有吃子，也沒有走兵，自動和棋", threefold: "你申請和棋：同一個局面出現了三次", fifty: "你申請和棋：雙方各連續 50 步沒有吃子，也沒有走兵" };
  /*
   * 模擬比賽嘅結束判斷（取代 PlayLogic.endState）：將死、逼和、子力不足照常；三次重複同 50 步唔會自動判和；五次重複同 75 步自動判和。
   * game＝chess.js 局面；ucis＝全部棋步。回傳同 PlayLogic.endState 一樣嘅 { over, result, reason, text }。
   */
  function endState(Chess, game, ucis, startFen) {
    if (game.isCheckmate()) return { over: true, result: game.turn() === "w" ? "b" : "w", reason: "checkmate", text: "將死 Checkmate" };
    if (game.isStalemate()) return { over: true, result: "draw", reason: "stalemate", text: "逼和 Stalemate：輪到走棋的一方沒有合法步，又沒有被將軍" };
    if (game.isInsufficientMaterial()) return { over: true, result: "draw", reason: "insufficient", text: "子力不足：雙方都沒有足夠的棋子將死對方" };
    var d = drawState(Chess, ucis, startFen);
    if (d.auto) return { over: true, result: "draw", reason: d.auto, text: DRAW_TEXT[d.auto] };
    return { over: false, result: null, reason: null, text: "" };
  }
  /* 「申請和棋」掣：只喺輪到玩家走、而且 claim 有值先出現；回傳 { reason, label, text } 或 null */
  function claimOption(Chess, ucis, turn, playerColor, startFen) {
    if (turn !== playerColor) return null;
    var d = drawState(Chess, ucis, startFen);
    if (!d.claim) return null;
    return { reason: d.claim, label: d.claim === "threefold" ? "申請和棋（三次重複）" : "申請和棋（50 步）", text: DRAW_TEXT[d.claim] };
  }

  return { SETTINGS: S, RESULT_TEXT: RESULT_TEXT, newEvent: newEvent, colorOf: colorOf, levelOf: levelOf, nextLevel: nextLevel, nameOf: nameOf, isFinished: isFinished, currentRound: currentRound,
    nextRound: nextRound, addResult: addResult, applyLevel: applyLevel, levelNotice: levelNotice, totalScore: totalScore, standings: standings, scoreText: scoreText, summary: summary, blunderTotals: blunderTotals,
    recentEntry: recentEntry, pushRecent: pushRecent, recentText: recentText, posKey: posKey, drawState: drawState, endState: endState, claimOption: claimOption, DRAW_TEXT: DRAW_TEXT };
});
