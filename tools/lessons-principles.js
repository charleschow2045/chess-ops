/*
 * 技巧課「原則」單元（第 9 階段）：產生同驗證「三選一」局面題。
 *   用法：node tools/lessons-principles.js <課 id：value｜kingsafety｜develop｜nohang> <cache.json> <輸出.json> [數量，預設 16]
 * 每題都經過：
 *   1. chess.js：局面合法；選項都係合法步；題目類型嘅條件（見下面各課）。
 *   2. Stockfish 19（depth 14，tools/lib-sf.js）：三個選項各自走完之後，用引擎評估（玩家角度勝率）；
 *      預期答案必須係三個選項之中最好，而且比次好嘅勝率高至少 0.05（ReviewLogic.winChance，同全站一致）。唔合格就換題。
 * 各課：
 *   value     子力價值：三個吃子選擇，用 chess.js 嘅交換計算（兵 1、馬象 3、車 5、后 9；最少價值嘅子先吃回）算出每個選擇嘅淨得失；答案＝淨得失最高（唯一）。
 *   kingsafety 王的安全：對方（你）嘅王面對「走錯一步就被一步將死」嘅局面（Lichess 一步殺謎題之前一步）；兩個選項走完之後對方有一步將死，一個冇。
 *             另外有「易位」題：開局路線入面可以易位嘅局面，選項係易位／兩個其他步。
 *   develop   出動所有棋子：開局局面；一個選項出動未動嘅馬／象（或者易位），另外兩個係浪費時間嘅步（邊路兵、再走已經出動嘅子、太早出后、王亂走）。
 *   nohang    唔好送子：Lichess「送子」謎題（hangingPiece）之前一步；兩個選項走完之後對方可以白吃一枚子（交換後淨賺 >= 2），一個冇。
 * 輸出：{ items:[…], stats:{ tried, passed, … } }；每題 { fen, side, q, options:[{uci,san,label,note}], answer, why, ev:{ depth, wc:[…], cp:[…], margin }, src }
 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const RV = require(path.join(ROOT, "js/review-logic.js"));
const OP = require(path.join(ROOT, "data/openings.js"));
const { Stockfish } = require("./lib-sf.js");
const { mulberry32 } = require("./lessons-pick.js");

const DEPTH = 14, MARGIN = 0.05;
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME = { p: "兵", n: "馬", b: "象", r: "車", q: "后", k: "王" };
const uciOf = m => m.from + m.to + (m.promotion || "");
const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const other = c => (c === "w" ? "b" : "w");

const [LESSON, CACHE, OUT, COUNT] = [process.argv[2], process.argv[3], process.argv[4], Number(process.argv[5] || 16)];
if (!LESSON || !CACHE || !OUT) { console.error("用法：node tools/lessons-principles.js <value|kingsafety|develop|nohang> <cache.json> <out.json> [n]"); process.exit(1); }
const seedOf = { value: 11, kingsafety: 22, castle: 55, develop: 33, nohang: 44 }[LESSON];
const rng = mulberry32(seedOf);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- 交換計算（chess.js，用上面嘅子力價值） ---------- */
/* 輪到走棋方可以喺 sq 吃子：最少價值嘅子先吃；只有有得益（> 0）先繼續。回傳 { net, line:[{ side, piece, captured, from, to }] } */
function seeBest(g, sq) {
  const caps = g.moves({ verbose: true }).filter(m => m.to === sq && m.captured);
  if (!caps.length) return { net: 0, line: [] };
  caps.sort((a, b) => VAL[a.piece] - VAL[b.piece]);
  const m = caps[0];
  g.move(m);
  const r = seeBest(g, sq);
  g.undo();
  const v = VAL[m.captured] - r.net;
  if (v <= 0) return { net: 0, line: [] };
  return { net: v, line: [{ side: m.color, piece: m.piece, captured: m.captured, from: m.from, to: m.to }].concat(r.line) };
}
/* 走咗一個吃子步 mv（已經喺 g 入面走咗）之後，對方喺同一格嘅交換：回傳 { net（走子方角度）, line } */
function exchange(fen, uci) {
  const g = new Chess(fen), mv = g.move(parse(uci));
  if (!mv.captured) return null;
  const r = seeBest(g, mv.to);
  return { net: VAL[mv.captured] - r.net, line: [{ side: mv.color, piece: mv.piece, captured: mv.captured, from: mv.from, to: mv.to }].concat(r.line), mv };
}
function lineText(line, me) {
  const who = s => (s === me ? "你" : "對方");
  const parts = line.map(s => who(s.side) + "用" + NAME[s.piece] + "（" + VAL[s.piece] + "）吃" + (s.side === me ? "對方" : "你") + "的" + NAME[s.captured] + "（" + VAL[s.captured] + "）");
  let gain = 0, loss = 0;
  line.forEach(s => { if (s.side === me) gain += VAL[s.captured]; else loss += VAL[s.captured]; });
  return { text: parts.join("，然後") + "。", gain, loss, net: gain - loss };
}

/* ---------- 引擎評估 ---------- */
const sf = new Stockfish();
const evalCache = new Map();
/* 玩家喺 fen 走 uci 之後，玩家角度嘅 { wc, cp, mate } */
async function afterEval(fen, uci) {
  const key = fen + " " + uci;
  if (evalCache.has(key)) return evalCache.get(key);
  const g = new Chess(fen), side = g.turn();
  g.move(parse(uci));
  let r;
  if (g.isCheckmate()) r = { cp: RV.scoreToCp({ cp: null, mate: 1 }), wc: RV.winChance(1000), mate: 0 };
  else if (g.isGameOver()) r = { cp: 0, wc: RV.winChance(0), mate: null };
  else {
    const e = await sf.evalFen(g.fen(), DEPTH);
    const cp = -RV.scoreToCp({ cp: e.cp, mate: e.mate });
    r = { cp, wc: RV.winChance(cp), mate: e.mate };
  }
  evalCache.set(key, r);
  return r;
}
/* 驗證：三個選項（uci 陣列），預期答案 index；回傳 { ok, ev } */
async function verify(fen, ucis, answer) {
  const evs = [];
  for (const u of ucis) evs.push(await afterEval(fen, u));
  const wcs = evs.map(e => e.wc);
  const others = wcs.filter((_, i) => i !== answer);
  const margin = wcs[answer] - Math.max(...others);
  const round = x => Math.round(x * 1000) / 1000;
  return { ok: margin >= MARGIN, ev: { depth: DEPTH, wc: wcs.map(round), cp: evs.map(e => e.cp), margin: round(margin) } };
}

/* ---------- 工具 ---------- */
const sanOf = (fen, uci) => new Chess(fen).move(parse(uci)).san;
const labelOf = (fen, uci) => { const m = new Chess(fen).move(parse(uci)); return NAME[m.piece] + " " + m.from + " → " + m.to; };
const sideName = c => (c === "w" ? "白方" : "黑方");
function finish(fen, opts, answerUci, extra) {
  // opts: [{uci, note}] 順序隨機
  const order = shuffle(opts);
  return { fen, side: new Chess(fen).turn(), options: order.map(o => ({ uci: o.uci, san: sanOf(fen, o.uci), label: labelOf(fen, o.uci), note: o.note })), answer: order.findIndex(o => o.uci === answerUci) };
}

/* ---------- 各課嘅候選產生 ---------- */
const rows = (LESSON === "develop" || LESSON === "castle") ? [] : JSON.parse(fs.readFileSync(CACHE, "utf8")).rows;
const hasTheme = (r, t) => r.themes.split(" ").includes(t);

/* value：子力價值 */
async function* genValue() {
  const pool = shuffle(rows.filter(r => hasTheme(r, "hangingPiece") || hasTheme(r, "advantage") || hasTheme(r, "sacrifice")));
  for (const r of pool) {
    let g;
    try { g = new Chess(r.fen); g.move(parse(r.moves.split(" ")[0])); } catch (e) { continue; }
    if (g.isGameOver()) continue;
    const fen = g.fen();
    const caps = g.moves({ verbose: true }).filter(m => m.captured && m.piece !== "k");
    if (caps.length < 3) continue;
    const list = caps.map(m => ({ uci: uciOf(m), x: exchange(fen, uciOf(m)) })).filter(c => c.x);
    const byNet = list.slice().sort((a, b) => b.x.net - a.x.net);
    const best = byNet[0], worst = byNet[byNet.length - 1];
    if (best.x.net < 1 || best.x.net - byNet[1].x.net < 1) continue;                       // 最好嘅要唯一（至少好 1 分）而且有得益
    const mids = byNet.filter(c => c.x.net < best.x.net && c.uci !== worst.uci && c.x.net > worst.x.net);
    const mid = mids.length ? mids[Math.floor(rng() * mids.length)] : byNet[1];
    const picks = [best, mid, worst];
    if (new Set(picks.map(p => p.uci)).size < 3 || worst.x.net >= best.x.net - 1) continue;
    if (worst.x.net > 0 && best.x.net - worst.x.net < 3) continue;                           // 差別太細就唔用
    const me = g.turn();
    const opts = picks.map(p => { const t = lineText(p.x.line, me); return { uci: p.uci, note: t.text + "你共得 " + t.gain + " 分、失去 " + t.loss + " 分，淨" + (t.net >= 0 ? "賺 " : "虧 ") + Math.abs(t.net) + " 分。", net: t.net }; });
    const it = finish(fen, opts, best.uci);
    it.q = "你是" + sideName(me) + "。下面三個吃子，哪一個最划算？（兵 1、馬象 3、車 5、后 9）";
    it.why = "答案是 " + it.options[it.answer].san + "：淨" + (best.x.net >= 0 ? "賺 " : "虧 ") + Math.abs(best.x.net) + " 分，是三個之中最划算的。";
    it.net = it.options.map(o => opts.find(x => x.uci === o.uci).net);        // 同選項（已洗牌）次序一致
    it.src = { kind: "lichess", id: r.id };
    yield { item: it, answerUci: best.uci };
  }
}

/* kingsafety：王的安全（對方一步將死） */
function mateInOneOf(g) {                                   // 輪到走棋方：有冇一步將死？回傳 SAN 或 null
  for (const m of g.moves({ verbose: true })) { g.move(m); const mate = g.isCheckmate(); g.undo(); if (mate) return m.san; }
  return null;
}
async function* genKing() {
  const pool = shuffle(rows.filter(r => hasTheme(r, "mateIn1") && r.moves.split(" ").length === 2));
  for (const r of pool) {
    let g;
    try { g = new Chess(r.fen); } catch (e) { continue; }
    const m0 = r.moves.split(" ")[0], fen = g.fen(), me = g.turn();
    const unsafe = [], safe = [];
    for (const m of g.moves({ verbose: true })) {
      g.move(m); const mate = g.isGameOver() ? null : mateInOneOf(g); g.undo();
      (mate ? unsafe : safe).push({ uci: uciOf(m), san: m.san, mate, piece: m.piece, cap: !!m.captured });
    }
    const u0 = unsafe.find(x => x.uci === m0);
    if (!u0 || safe.length < 1 || unsafe.length < 2 || g.inCheck()) continue;
    const u1all = unsafe.filter(x => x.uci !== m0 && !x.cap);
    if (!u1all.length) continue;
    const u1p = u1all.filter(x => x.piece === "p");             // 優先用「推王前面嘅兵」呢類走法做錯誤選項
    const u1c = u1p.length ? u1p : u1all;
    const u1 = u1c[Math.floor(rng() * u1c.length)];
    const e = await sf.evalFen(fen, DEPTH);
    const best = safe.find(x => x.uci === e.best);
    if (!best) continue;                                                       // 引擎最佳步要係安全嗰種
    const opts = [
      { uci: u0.uci, note: "走這步之後，對方可以走 " + u0.mate + " 將死你。" },
      { uci: u1.uci, note: "走這步之後，對方可以走 " + u1.mate + " 將死你。" },
      { uci: best.uci, note: "走這步之後，對方沒有一步將死的走法，你的王比較安全。" }];
    const it = finish(fen, opts, best.uci);
    it.q = "你是" + sideName(me) + "。哪一步最能保護你的王，不讓對方一步將死？";
    it.why = "答案是 " + it.options[it.answer].san + "。每走一步之前，先檢查對方有沒有一步將死；另外兩步都讓對方將死。";
    it.src = { kind: "lichess", id: r.id };
    yield { item: it, answerUci: best.uci };
  }
}

/* nohang：唔好送子 */
function maxGainAfter(g) {                                  // 輪到走棋方（對方）：可以白吃（淨賺最多）嘅一步 { net, san, captured, to, from }
  let best = { net: 0 };
  for (const m of g.moves({ verbose: true })) {
    if (!m.captured) continue;
    g.move(m);
    const r = seeBest(g, m.to);
    g.undo();
    const net = VAL[m.captured] - r.net;
    if (net > best.net) best = { net, san: m.san, captured: m.captured, to: m.to, from: m.from, piece: m.piece };
  }
  return best;
}
async function* genHang() {
  const pool = shuffle(rows.filter(r => hasTheme(r, "hangingPiece") && r.moves.split(" ").length >= 2));
  for (const r of pool) {
    let g;
    try { g = new Chess(r.fen); } catch (e) { continue; }
    const m0 = r.moves.split(" ")[0], fen = g.fen(), me = g.turn();
    if (g.inCheck()) continue;
    const unsafe = [], safe = [];
    for (const m of g.moves({ verbose: true })) {
      g.move(m);
      const gain = g.isGameOver() ? { net: 0 } : maxGainAfter(g);
      g.undo();
      if (gain.net >= 2) unsafe.push({ uci: uciOf(m), san: m.san, gain }); else if (gain.net <= 0) safe.push({ uci: uciOf(m), san: m.san });
    }
    const u0 = unsafe.find(x => x.uci === m0);
    if (!u0 || unsafe.length < 2 || safe.length < 1) continue;
    const u1c = unsafe.filter(x => x.uci !== m0);
    const u1 = u1c[Math.floor(rng() * u1c.length)];
    const e = await sf.evalFen(fen, DEPTH);
    const best = safe.find(x => x.uci === e.best);
    if (!best) continue;
    const note = u => "走這步之後，對方可以走 " + u.gain.san + " 吃掉你的" + NAME[u.gain.captured] + "（" + u.gain.to + "），算清楚之後你淨虧 " + u.gain.net + " 分。";
    const opts = [{ uci: u0.uci, note: note(u0) }, { uci: u1.uci, note: note(u1) }, { uci: best.uci, note: "走這步之後，對方沒有可以白吃的棋子。" }];
    const it = finish(fen, opts, best.uci);
    it.q = "你是" + sideName(me) + "。哪一步不會送子（讓對方白吃棋子）？";
    it.why = "答案是 " + it.options[it.answer].san + "。走棋之前先問自己：我走完之後，對方可以吃我什麼？另外兩步都會送子。";
    it.src = { kind: "lichess", id: r.id };
    yield { item: it, answerUci: best.uci };
  }
}

/* develop：出動所有棋子 */
const HOME = { w: { n: ["b1", "g1"], b: ["c1", "f1"] }, b: { n: ["b8", "g8"], b: ["c8", "f8"] } };
function* routePositions() {
  const routes = shuffle(OP.ROUTES);
  for (const R of routes) {
    const g = new Chess();
    const plies = [];
    for (let i = 0; i < R.moves.length; i++) { g.move(R.moves[i]); plies.push(g.fen()); }
    for (const k of shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter(k => k < plies.length))) yield { fen: plies[k - 1], src: R.id + "@" + k };
  }
}
async function* genDevelop() {
  for (const pos of routePositions()) {
    const g = new Chess(pos.fen), me = g.turn();
    if (g.inCheck() || g.isGameOver()) continue;
    const home = HOME[me];
    const undeveloped = [];
    for (const t of ["n", "b"]) home[t].forEach(sq => { const p = g.get(sq); if (p && p.type === t && p.color === me) undeveloped.push(sq); });
    if (undeveloped.length < 2) continue;                                            // 仲有最少 2 枚未出動嘅馬／象
    const backRank = me === "w" ? "1" : "8";
    const moves = g.moves({ verbose: true });
    const dev = moves.filter(m => !m.captured && ((m.flags.includes("k") || m.flags.includes("q")) || (undeveloped.includes(m.from) && (m.piece === "n" || m.piece === "b") && m.to[1] !== backRank)));
    const rim = moves.filter(m => m.piece === "p" && !m.captured && (m.from[0] === "a" || m.from[0] === "h"));
    const repeat = moves.filter(m => !m.captured && (m.piece === "n" || m.piece === "b") && !undeveloped.includes(m.from));
    const queen = moves.filter(m => m.piece === "q" && !m.captured);
    const king = moves.filter(m => m.piece === "k" && !m.flags.includes("k") && !m.flags.includes("q"));
    const wasteful = [].concat(rim.map(m => ({ m, kind: "rim" })), repeat.map(m => ({ m, kind: "repeat" })), queen.map(m => ({ m, kind: "queen" })), king.map(m => ({ m, kind: "king" })));
    if (!dev.length || wasteful.length < 2) continue;
    const fen = pos.fen;
    // 粗篩：depth 14 評估所有「出動」同「浪費」候選（數量有限）
    const devEv = []; for (const m of dev) devEv.push({ m, wc: (await afterEval(fen, uciOf(m))).wc });
    devEv.sort((a, b) => b.wc - a.wc);
    const D = devEv[0];
    const wEv = []; for (const w of wasteful) wEv.push({ m: w.m, kind: w.kind, wc: (await afterEval(fen, uciOf(w.m))).wc });
    const okW = wEv.filter(w => D.wc - w.wc >= MARGIN && D.wc - w.wc <= 0.35);
    if (okW.length < 2) continue;
    // 兩個浪費步最好來自唔同類別
    const kinds = [...new Set(okW.map(w => w.kind))];
    let W1, W2;
    if (kinds.length >= 2) { const k = shuffle(kinds); W1 = shuffle(okW.filter(w => w.kind === k[0]))[0]; W2 = shuffle(okW.filter(w => w.kind === k[1]))[0]; }
    else { const s = shuffle(okW); W1 = s[0]; W2 = s[1]; }
    const kindNote = (w, mv) => w.kind === "rim" ? "只是推了邊路的兵，沒有出動任何棋子。"
      : w.kind === "repeat" ? "移動已經出動過的" + NAME[mv.piece] + "，浪費時間，其他棋子還在原位。"
      : w.kind === "queen" ? "太早出動后，馬和象還沒有出來。" : "王亂走，失去了易位的機會。";
    const dm = D.m;
    const devNote = (dm.flags.includes("k") || dm.flags.includes("q")) ? "易位：王走到安全位置，車也出動了。" : "把還在原位的" + NAME[dm.piece] + "出動到 " + dm.to + "，讓更多棋子參與戰鬥。";
    const opts = [{ uci: uciOf(dm), note: devNote }, { uci: uciOf(W1.m), note: kindNote(W1, W1.m) }, { uci: uciOf(W2.m), note: kindNote(W2, W2.m) }];
    const it = finish(fen, opts, uciOf(dm));
    it.q = "你是" + sideName(me) + "。哪一步最能幫助你出動棋子？";
    it.why = "答案是 " + it.options[it.answer].san + "。開局的目標是盡快出動所有棋子，不要浪費時間在邊路兵或同一枚棋子上。";
    it.src = { kind: "opening", id: pos.src };
    yield { item: it, answerUci: uciOf(dm) };
  }
}


/* castle：易位題（王的安全）：開局路線入面可以易位嘅局面；選項＝易位、推王前面嘅兵、其他一步 */
async function* genCastle() {
  for (const pos of routePositions()) {
    const g = new Chess(pos.fen), me = g.turn();
    if (g.inCheck() || g.isGameOver()) continue;
    const moves = g.moves({ verbose: true });
    const castle = moves.filter(m => m.flags.includes("k") || m.flags.includes("q"));
    if (!castle.length) continue;
    const front = moves.filter(m => m.piece === "p" && !m.captured && ["f", "g", "h"].includes(m.from[0]) && (me === "w" ? m.from[1] === "2" : m.from[1] === "7"));
    const rest = moves.filter(m => !castle.includes(m) && !m.captured && m.piece !== "p" && m.piece !== "k");
    if (!front.length || !rest.length) continue;
    const fen = pos.fen, C = castle[0];
    const wcC = (await afterEval(fen, uciOf(C))).wc;
    const frontEv = []; for (const m of front) frontEv.push({ m, wc: (await afterEval(fen, uciOf(m))).wc });
    const restEv = []; for (const m of shuffle(rest).slice(0, 8)) restEv.push({ m, wc: (await afterEval(fen, uciOf(m))).wc });
    const f = shuffle(frontEv.filter(x => wcC - x.wc >= MARGIN))[0], r = shuffle(restEv.filter(x => wcC - x.wc >= MARGIN))[0];
    if (!f || !r) continue;
    const opts = [
      { uci: uciOf(C), note: "易位：王走到靠邊的角落，車也出動了。" },
      { uci: uciOf(f.m), note: "推了王前面的兵，王身邊出現缺口，以後更容易被攻擊，而且王還留在中間。" },
      { uci: uciOf(r.m), note: "走了其他棋子，但王還留在中間，沒有易位。" }];
    const it = finish(fen, opts, uciOf(C));
    it.q = "你是" + sideName(me) + "。哪一步最能讓你的王安全？";
    it.why = "答案是 " + it.options[it.answer].san + "：早點易位，把王放到安全的角落，也讓車出來。";
    it.src = { kind: "opening", id: pos.src };
    yield { item: it, answerUci: uciOf(C) };
  }
}

/* ---------- 主程序 ---------- */
(async () => {
  const gen = { value: genValue, kingsafety: genKing, castle: genCastle, develop: genDevelop, nohang: genHang }[LESSON]();
  const items = [];
  const stats = { tried: 0, passed: 0, failedMargin: 0 };
  const t0 = Date.now();
  const seen = new Set();
  for await (const c of gen) {
    if (seen.has(c.item.fen)) continue;
    seen.add(c.item.fen);
    stats.tried++;
    const v = await verify(c.item.fen, c.item.options.map(o => o.uci), c.item.answer);
    if (!v.ok) { stats.failedMargin++; continue; }
    c.item.ev = v.ev;
    items.push(c.item); stats.passed++;
    if (items.length >= COUNT) break;
    if (stats.tried % 10 === 0) process.stderr.write(LESSON + "：試 " + stats.tried + " 題，合格 " + stats.passed + "（" + Math.round((Date.now() - t0) / 1000) + " 秒）\n");
  }
  fs.writeFileSync(OUT, JSON.stringify({ lesson: LESSON, depth: DEPTH, margin: MARGIN, stats, items }, null, 1));
  console.log(LESSON + "：試 " + stats.tried + " 題，合格 " + stats.passed + "，沒有達到 0.05 差距 " + stats.failedMargin + "；用時 " + Math.round((Date.now() - t0) / 1000) + " 秒");
  sf.quit();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
