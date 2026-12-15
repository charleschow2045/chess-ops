/* 純邏輯測試：node tests/run-all.js（唔使安裝任何套件） */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const POSITIONS = require(path.join(ROOT, "js/positions.js"));
const State = require(path.join(ROOT, "js/state.js"));
const PM = require(path.join(ROOT, "js/pickmove.js"));

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error((msg || "不相等") + "\n  實際：" + JSON.stringify(actual) + "\n  預期：" + JSON.stringify(expected));
}
function ok(cond, msg) { if (!cond) throw new Error(msg || "條件不成立"); }

function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function perft(game, depth) {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of game.moves({ verbose: true })) {
    game.move({ from: m.from, to: m.to, promotion: m.promotion });
    n += perft(game, depth - 1);
    game.undo();
  }
  return n;
}
function isLegal(game, mv) {
  return !!mv && game.moves({ verbose: true }).some(m => m.from === mv.from && m.to === mv.to && (m.promotion || undefined) === (mv.promotion || undefined));
}
function walk(dir, exts, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.name === "node_modules" || f.name === ".git" || f.name === "vendor") continue;
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, exts, out); else if (exts.includes(path.extname(f.name))) out.push(p);
  }
  return out;
}

/* 假引擎：回傳第一個合法步，並記錄收到嘅 search 參數 */
function fakeEngine(log) {
  return { bestMove(fen, search) { log && log.push(search); const g = new Chess(fen); const m = g.moves({ verbose: true })[0]; return Promise.resolve(m.from + m.to + (m.promotion || "")); } };
}

/* ---------- chess.js ---------- */
test("chess.js 可以載入，開局 20 個合法步", () => {
  const g = new Chess();
  eq(g.moves().length, 20);
});
test("chess.js perft：開局深度 3 = 8902；Kiwipete 深度 2 = 2039", () => {
  eq(perft(new Chess(), 3), 8902);
  eq(perft(new Chess("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"), 2), 2039);
});
test("chess.js：升變、王車易位、吃過路兵、將死", () => {
  const promo = new Chess("8/P7/8/8/8/8/8/k6K w - - 0 1");
  eq(promo.moves().filter(m => m.startsWith("a8")).length, 4);
  const castle = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  ok(castle.moves().includes("O-O") && castle.moves().includes("O-O-O"));
  const ep = new Chess("rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3");
  ok(ep.moves().includes("exf6"));
  const mate = new Chess(); ["f3", "e5", "g4", "Qh4#"].forEach(s => mate.move(s));
  ok(mate.isCheckmate());
});
test("共用局面 FEN 全部有效", () => {
  for (const [k, fen] of Object.entries(POSITIONS)) { try { new Chess(fen); } catch (e) { throw new Error(k + " 無效：" + e.message); } }
});
test("設計預覽用嘅謎題 puzzleFork：Nc7+ 係合法將軍", () => {
  const g = new Chess(POSITIONS.puzzleFork);
  const m = g.move("Nc7+");
  ok(m && m.san === "Nc7+");
});

/* ---------- pickMove ---------- */
const TEST_FENS = Object.values(POSITIONS).concat([
  "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", // 好多合法步
  "8/P7/8/8/8/8/8/k6K w - - 0 1",                                        // 升變
  "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"                                       // 只有一個合法步（Kg8? 實際係被困）
]);

test("pickMove：每個級別（1–8）、每個局面都回傳合法步（假引擎）", async () => {
  for (let level = 1; level <= 8; level++) {
    for (const fen of TEST_FENS) {
      for (let seed = 1; seed <= 12; seed++) {
        const game = new Chess(fen);
        if (game.isGameOver()) continue;
        const r = await PM.pickMove(level, game, { Chess, engine: fakeEngine(), rng: mulberry32(seed * 7919 + level) });
        ok(r && isLegal(game, r.move), `級別 ${level} 回傳非法步 ${JSON.stringify(r)} @ ${fen}`);
        eq(r.level, level);
      }
    }
  }
});
test("pickMove：冇引擎、引擎出錯、引擎回傳非法步，都會 fallback 為合法步", async () => {
  const game = new Chess(POSITIONS.middlegame);
  const bad = [
    undefined,
    { bestMove() { return Promise.reject(new Error("壞咗")); } },
    { bestMove() { return Promise.resolve("a1a1"); } },
    { bestMove() { return Promise.resolve(null); } },
    { bestMove() { throw new Error("同步出錯"); } }
  ];
  for (const engine of bad) for (const level of [4, 5, 6, 7, 8]) {
    const r = await PM.pickMove(level, game, { Chess, engine, rng: () => 0 });
    ok(r && isLegal(game, r.move), "fallback 失敗");
    eq(r.source, "fallback");
  }
});
test("pickMove：將死／和棋局面回傳 null", async () => {
  const mate = new Chess(); ["f3", "e5", "g4", "Qh4#"].forEach(s => mate.move(s));
  eq(await PM.pickMove(5, mate, { Chess, engine: fakeEngine() }), null);
});
test("pickMove：唔會改動傳入嘅 game", async () => {
  const game = new Chess(POSITIONS.middlegame); const before = game.fen();
  await PM.pickMove(2, game, { Chess, engine: fakeEngine(), rng: mulberry32(3) });
  await PM.pickMove(8, game, { Chess, engine: fakeEngine(), rng: mulberry32(3) });
  eq(game.fen(), before);
});
test("pickMove：第 1–3 級見到白食嘅子會食（rng 固定為 0）", async () => {
  for (const level of [1, 2, 3]) {
    const game = new Chess(POSITIONS.hangingPiece);
    const r = await PM.pickMove(level, game, { Chess, engine: fakeEngine(), rng: () => 0 });
    eq(r.source, "free-capture");
    eq(r.move.san, "Nxd4");
  }
});
test("pickMove：第 4 級起唔使「食免費子」規則", async () => {
  const game = new Chess(POSITIONS.hangingPiece);
  const r = await PM.pickMove(4, game, { Chess, engine: fakeEngine(), rng: () => 0 });
  eq(r.source, "engine-best");
});
test("pickMove：食嘅子會俾人食返而且唔抵，就唔當白食", async () => {
  // 白后 d1 食 d5 兵，但 d5 有黑后保護 → 不是白食
  const game = new Chess("4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1");
  ok(PM.findFreeCaptures(game, Chess).length === 1, "d5 兵無人保護，應該算白食");
  const guarded = new Chess("3rk3/8/8/3p4/8/8/8/3QK3 w - - 0 1");
  eq(PM.findFreeCaptures(guarded, Chess).length, 0, "d5 兵有車保護，不應算白食");
});
test("pickMove：第 7 級用 Skill Level 0；第 8 級用 UCI_Elo 最低值", async () => {
  const log = [], game = new Chess(POSITIONS.start);
  await PM.pickMove(7, game, { Chess, engine: fakeEngine(log), rng: () => 0.5 });
  await PM.pickMove(8, game, { Chess, engine: fakeEngine(log), rng: () => 0.5 });
  eq(log[0].skill, 0);
  eq(log[1].elo, 1320);
});
test("pickMove：用 Stockfish 最佳步嘅比例大致符合 P_BEST（1–6 級，每級 1000 次）", async () => {
  const game = new Chess("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"); // 合法步少，跑得快
  for (let level = 1; level <= 6; level++) {
    let calls = 0; const rng = mulberry32(100 + level);
    const engine = { bestMove(fen) { calls++; const m = new Chess(fen).moves({ verbose: true })[0]; return Promise.resolve(m.from + m.to); } };
    for (let i = 0; i < 1000; i++) await PM.pickMove(level, game, { Chess, engine, rng });
    const ratio = calls / 1000;
    ok(Math.abs(ratio - PM.P_BEST[level]) < 0.05, `級別 ${level} 引擎比例 ${ratio} 同預設 ${PM.P_BEST[level]} 差太遠`);
  }
});
test("pickMove：級別越高，P_BEST 單調上升；食子機率單調上升", () => {
  for (let l = 2; l <= 6; l++) ok(PM.P_BEST[l] > PM.P_BEST[l - 1]);
  for (let l = 2; l <= 3; l++) ok(PM.P_TAKE_FREE[l] >= PM.P_TAKE_FREE[l - 1]);
});

/* ---------- normalizeState ---------- */
test("normalizeState：刪走白名單以外嘅欄位（包括巢狀欄位）", () => {
  const dirty = {
    version: 99, hacker: "x", __proto__: { evil: 1 },
    rank: { index: 2, xp: 120, extra: "垃圾" },
    streak: { count: 5, lastDay: "2026-11-13", junk: true },
    settings: { board: "custom", design: "B", flipped: true, sneaky: 1 },
    playLevel: 5,
    unknownTop: { a: 1 }
  };
  const out = State.normalizeState(dirty);
  eq(Object.keys(out).sort(), Object.keys(State.STATE_FIELDS).sort(), "頂層欄位要同白名單完全一樣");
  eq(out.rank, { index: 2, xp: 120 });
  eq(out.streak, { count: 5, lastDay: "2026-11-13" });
  eq(out.settings, { board: "custom", design: "B", flipped: true, squareNames: false, threeReminder: true, computerSpeed: "slow" });
  eq(out.playLevel, 5);
  ok(!("hacker" in out) && !("unknownTop" in out) && !("evil" in out));
});
test("normalizeState：型別錯誤／缺欄位會補預設值或夾返範圍", () => {
  eq(State.normalizeState(null), State.defaultState());
  eq(State.normalizeState("字串"), State.defaultState());
  eq(State.normalizeState([1, 2]), State.defaultState());
  const out = State.normalizeState({ rank: { index: 99, xp: -5 }, streak: { count: "abc", lastDay: "昨天" }, settings: { board: "foo" }, playLevel: 100 });
  eq(out.rank, { index: 5, xp: 0 });
  eq(out.streak, { count: 0, lastDay: "" });
  eq(out.settings.board, "chessground");
  eq(out.playLevel, 8);
});
test("normalizeState：已經乾淨嘅狀態再 normalize 結果不變（冪等）", () => {
  const s = State.defaultState();
  eq(State.normalizeState(s), s);
  eq(State.normalizeState(State.normalizeState(s)), s);
});
test("備份：exportBackup → parseBackup 往返一致；壞檔案會拋錯", () => {
  const s = State.normalizeState({ rank: { index: 3, xp: 900 }, playLevel: 6 });
  eq(State.parseBackup(State.exportBackup(s)), s);
  let threw = false; try { State.parseBackup('{"x":1}'); } catch (e) { threw = true; }
  ok(threw);
});
test("localStorage key 一律以 chessops_ 開頭（原始碼掃描）", () => {
  for (const k of Object.values(State.KEYS)) ok(k.startsWith("chessops_"), k);
  const files = walk(ROOT, [".js", ".html"]).filter(f => !f.includes(path.sep + "tests" + path.sep));
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/(?:localStorage|sessionStorage)\s*\.\s*(?:getItem|setItem|removeItem)\s*\(\s*["'`]([^"'`]+)["'`]/g))
      ok(m[1].startsWith("chessops_"), `${path.relative(ROOT, f)} 用咗唔啱規定嘅 key：${m[1]}`);
  }
});

/* ---------- 規格檢查 ---------- */
test("所有 CSS／內嵌樣式嘅 font-size 都 >= 13px", () => {
  const files = walk(ROOT, [".css", ".html", ".js"]).filter(f => !f.includes(path.sep + "tests" + path.sep));
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/g)) if (parseFloat(m[1]) < 13) bad.push(path.relative(ROOT, f) + " → " + m[0]);
  }
  eq(bad, []);
});
test("唔用 CDN：html／css／js 入面冇 http(s):// 嘅 src／href／import", () => {
  const files = walk(ROOT, [".html", ".css", ".js"]).filter(f => !f.includes(path.sep + "tests" + path.sep));
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+["']|@import\s+url\(["']?https?:|import\s*\(?\s*["']https?:/g)) {
      // index 頁嘅外部連結（例如 GitHub 原始碼連結）用 <a href>，唔算載入資源
      if (/<a\s/.test(src.slice(Math.max(0, m.index - 40), m.index + 5))) continue;
      bad.push(path.relative(ROOT, f) + " → " + m[0]);
    }
  }
  eq(bad, []);
});
test("vendor/ 檔案齊全（只檢查存在同大小，唔讀內容）", () => {
  const need = ["vendor/chess.js/chess.esm.js", "vendor/chess.js/chess.cjs", "vendor/chess.js/LICENSE",
    "vendor/chessground/chessground.min.js", "vendor/chessground/chessground.base.css", "vendor/chessground/chessground.brown.css",
    "vendor/chessground/chessground.cburnett.css", "vendor/chessground/LICENSE",
    "vendor/stockfish/stockfish-19-lite-single.js", "vendor/stockfish/stockfish-19-lite-single.wasm", "vendor/stockfish/LICENSE-Copying.txt"];
  for (const f of need) ok(fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).size > 500, "缺少或太細：" + f);
});

/* ======================= 第 1 階段新增測試 ======================= */
const QV = require(path.join(ROOT, "js/quiz-verify.js"));
const QUIZ = require(path.join(ROOT, "data/rules-quiz.js"));
const MATE1 = require(path.join(ROOT, "data/mate1.js"));
const CHECKFIND = require(path.join(ROOT, "data/check-find.js"));
const MAZE = require(path.join(ROOT, "data/knight-maze.js"));
const KM = require(path.join(ROOT, "js/knight-maze.js"));
const PW = require(path.join(ROOT, "js/pawnwar.js"));
const uciOf = m => m.from + m.to + (m.promotion || "");

/* ---------- 規則快測 ---------- */
test("規則快測：30 題，6 組各 5 題，id 不重複，每題有解釋", () => {
  eq(QUIZ.QUESTIONS.length, 30);
  eq(QUIZ.GROUPS.length, 6);
  for (const g of QUIZ.GROUPS) eq(QUIZ.QUESTIONS.filter(q => q.group === g.id).length, 5, "組別 " + g.id);
  eq(new Set(QUIZ.QUESTIONS.map(q => q.id)).size, 30);
  for (const q of QUIZ.QUESTIONS) ok(q.explain && q.explain.length > 10 && q.prompt, q.id + " 缺解釋或問題");
});
test("規則快測：每一題的標準答案都用 chess.js 重新計算並核對（30 題）", () => {
  for (const q of QUIZ.QUESTIONS) {
    eq(QV.computeAnswer(q, Chess), q.answer, "題目 " + q.id + " 的答案與 chess.js 計算結果不同");
  }
});
test("規則快測：局面有效；選擇題的選項與答案一致；play 題的答案全部是合法步", () => {
  for (const q of QUIZ.QUESTIONS) {
    const g = QV.positionOf(q, Chess);
    ok(!g.isGameOver() || q.verify.kind === "status" || q.verify.kind === "flag", q.id + " 局面已結束");
    if (q.type === "choice") {
      ok(Array.isArray(q.options) && q.options.length >= 2, q.id + " 選項不足");
      eq(new Set(q.options.map(o => o.key)).size, q.options.length, q.id + " 選項 key 重複");
      ok(q.options.some(o => o.key === q.answer), q.id + " 答案不在選項內");
    } else {
      ok(Array.isArray(q.answer) && q.answer.length > 0, q.id + " 答案空");
      const legal = new Set(g.moves({ verbose: true }).map(uciOf));
      for (const u of q.answer) ok(legal.has(u), q.id + " 答案 " + u + " 不是合法步");
    }
  }
});
test("規則快測：三次重複、50 步、子力不足、將死、逼和分別用 chess.js 的對應函數驗證", () => {
  const byId = id => QUIZ.QUESTIONS.find(q => q.id === id);
  ok(QV.positionOf(byId("draw-1"), Chess).isThreefoldRepetition());
  ok(!QV.positionOf(byId("draw-2"), Chess).isThreefoldRepetition());
  ok(QV.positionOf(byId("draw-3"), Chess).isDrawByFiftyMoves());
  eq(new Chess(byId("draw-3").fen).fen().split(" ")[4], "100", "半回合數應為 100");
  ok(QV.positionOf(byId("draw-4"), Chess).isInsufficientMaterial());
  ok(!QV.positionOf(byId("draw-5"), Chess).isInsufficientMaterial());
  ok(QV.positionOf(byId("mate-1"), Chess).isCheckmate());
  ok(QV.positionOf(byId("mate-2"), Chess).isStalemate());
});

/* ---------- 一步將死（Lichess 真實 mateIn1 謎題） ---------- */
test("一步將死：60 題 Lichess 謎題，4 級各 15 題，分數由低至高；每題 FEN 合法、2 步、最後一步是將死", () => {
  eq(MATE1.length, 60);
  for (let lv = 1; lv <= 4; lv++) eq(MATE1.filter(p => p.level === lv).length, 15, "第 " + lv + " 級");
  eq(new Set(MATE1.map(p => p.id)).size, 60, "id 重複");
  for (let i = 1; i < MATE1.length; i++) ok(MATE1[i].rating >= MATE1[i - 1].rating, "分數應由低至高");
  for (let lv = 1; lv < 4; lv++) ok(Math.max(...MATE1.filter(p => p.level === lv).map(p => p.rating)) <= Math.min(...MATE1.filter(p => p.level === lv + 1).map(p => p.rating)), "各級分數不重疊");
  for (const p of MATE1) {
    ok(/^[A-Za-z0-9]{5}$/.test(p.id), p.id);
    ok(p.rating >= 400 && p.rating <= 1400, p.id + " 分數範圍");
    const mv = p.moves.split(" ");
    eq(mv.length, 2, p.id + " mateIn1 應有 2 步（對手 1 步 + 玩家將死 1 步）");
    const g = new Chess(p.fen);
    g.move({ from: mv[0].slice(0, 2), to: mv[0].slice(2, 4), promotion: mv[0][4] });
    const mates = g.moves({ verbose: true }).filter(m => { const c = new Chess(g.fen()); c.move({ from: m.from, to: m.to, promotion: m.promotion }); return c.isCheckmate(); }).map(uciOf);
    ok(mates.includes(mv[1]), p.id + " 答案步 " + mv[1] + " 不是將死");
    ok(mates.length >= 1);
  }
});

/* ---------- 找出將軍 ---------- */
test("找出將軍：20 題，記錄的將軍步與 chess.js 計算完全相同（沒有漏、沒有多）", () => {
  eq(CHECKFIND.length, 20);
  for (const p of CHECKFIND) {
    const g = new Chess(p.fen);
    ok(!g.inCheck() && !g.isGameOver(), p.id + " 局面不應已被將軍或已結束");
    const checks = g.moves({ verbose: true }).filter(m => { const c = new Chess(p.fen); c.move({ from: m.from, to: m.to, promotion: m.promotion }); return c.inCheck(); }).map(uciOf).sort();
    eq(checks, p.checks, p.id + " 將軍步不一致");
    ok(checks.length >= 2 && checks.length <= 6, p.id + " 將軍數不在 2–6");
  }
});

/* ---------- 騎士迷宮 ---------- */
test("騎士迷宮：攻擊範圍計算（黑兵向下、黑棋互相擋住直線、馬走日字）", () => {
  eq(KM.knightMoves("a1").sort(), ["b3", "c2"]);
  eq(KM.knightMoves("e4").length, 8);
  const p = KM.attackedSquares([{ t: "p", sq: "e5" }]);
  ok(p.d4 && p.f4 && !p.e4 && !p.d6, "黑兵 e5 應攻擊 d4、f4，不攻擊 e4、d6");
  const blocked = KM.attackedSquares([{ t: "r", sq: "a1" }, { t: "p", sq: "a4" }]);
  ok(blocked.a2 && blocked.a3 && blocked.a4 && !blocked.a5, "被擋住的車攻擊到 a4 為止");
  const q = KM.attackedSquares([{ t: "q", sq: "d4" }]);
  ok(q.d8 && q.h8 && q.a1 && q.a4 && q.g1 && q.a7 && !q.e6 && !q.b3, "后攻擊直線同斜線，不攻擊日字位");
  const n = KM.attackedSquares([{ t: "n", sq: "d4" }]);
  eq(Object.keys(n).length, 8);
});
test("騎士迷宮：15 關，最少步數用 BFS 重新計算並核對；起點與星都在安全格；路徑合法", () => {
  eq(MAZE.length, 15);
  for (const lv of MAZE) {
    const unsafe = KM.unsafeSquares(lv);
    ok(!unsafe[lv.knight], lv.id + " 馬的起點不安全");
    lv.stars.forEach(s => ok(!unsafe[s], lv.id + " 星 " + s + " 在危險格"));
    ok(lv.stars.length >= 2 && lv.stars.length <= 4, lv.id + " 星數");
    const sol = KM.solve(lv);
    ok(sol, lv.id + " 無解");
    eq(sol.par, lv.par, lv.id + " 最少步數與記錄不同");
    let pos = lv.knight; const got = new Set(lv.stars.includes(pos) ? [pos] : []);
    for (const nx of sol.path.slice(1)) { ok(KM.isLegalMove(lv, pos, nx), lv.id + " 路徑含非法步 " + pos + nx); pos = nx; if (lv.stars.includes(pos)) got.add(pos); }
    eq(got.size, lv.stars.length, lv.id + " 路徑沒有吃晒所有星");
  }
  const pars = MAZE.map(l => l.par);
  ok(pars[0] <= 4 && pars[pars.length - 1] >= 10, "難度應由淺入深：" + pars.join(","));
  for (let i = 1; i < pars.length; i++) ok(pars[i] >= pars[i - 1] - 2, "難度不應大幅倒退：" + pars.join(","));
});
test("騎士迷宮：BFS 最少步數的手作例子", () => {
  eq(KM.solve({ knight: "a1", stars: ["b3"], black: [] }).par, 1);
  eq(KM.solve({ knight: "a1", stars: ["b3", "c2"], black: [] }).par, 3);
  eq(KM.solve({ knight: "a1", stars: ["b3"], black: [{ t: "r", sq: "b8" }] }), null, "b3 被 b8 的車攻擊，星不可達");
  eq(KM.solve({ knight: "a1", stars: ["h8"], black: [{ t: "p", sq: "c3" }] }) !== null, true);
});

/* ---------- 兵仗 ---------- */
test("兵仗：兵走到對方底線即勝（白、黑各一次）", () => {
  const w = new Chess("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  const mw = w.move({ from: "a7", to: "a8", promotion: "q" });
  eq(PW.status(w, mw), { over: true, winner: "w", reason: "reach" });
  const b = new Chess("4k3/8/8/8/8/8/p7/4K3 b - - 0 1");
  const mb = b.move({ from: "a2", to: "a1", promotion: "q" });
  eq(PW.status(b, mb), { over: true, winner: "b", reason: "reach" });
});
test("兵仗：起始局面進行中；將死、逼和、子力不足判斷正確", () => {
  const start = new Chess(PW.START_FEN);
  eq(start.moves().length, 16 + 2, "起始位置：16 個兵步加王 2 步（d1、f1）");
  eq(PW.status(start, null).over, false);
  eq(PW.status(new Chess("R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1"), null), { over: true, winner: "w", reason: "mate" });
  eq(PW.status(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), null), { over: true, winner: null, reason: "stalemate" });
  eq(PW.status(new Chess("4k3/8/8/8/8/8/8/4K3 w - - 0 1"), null).winner, null);
});
test("兵仗：起始局面雙方各有王和 8 隻兵；一步走兩格、吃過路兵仍可用", () => {
  const g = new Chess(PW.START_FEN);
  eq(g.board().flat().filter(p => p && p.type === "p" && p.color === "w").length, 8);
  eq(g.board().flat().filter(p => p && p.type === "p" && p.color === "b").length, 8);
  eq(g.board().flat().filter(p => p && p.type === "k").length, 2);
  ok(g.moves().includes("e4") && g.moves().includes("e3"));
  ["e4", "a6", "e5", "d5"].forEach(s => g.move(s));
  ok(g.moves().includes("exd6"), "吃過路兵應可用");
});
test("兵仗：電腦第 1–4 級（pickMove）每一步都回傳合法步，對局能在 200 步內完結（16 局模擬）", async () => {
  for (let level = 1; level <= 4; level++) {
    for (let i = 0; i < 4; i++) {
      const g = new Chess(PW.START_FEN), rng = mulberry32(level * 100 + i);
      let last = null, n = 0, st = { over: false };
      while (!st.over && n < 200) {
        const r = await PM.pickMove(level, g, { Chess, engine: fakeEngine(), rng });
        ok(r && isLegal(g, r.move), "級別 " + level + " 回傳非法步");
        last = g.move({ from: r.move.from, to: r.move.to, promotion: r.move.promotion });
        st = PW.status(g, last); n++;
      }
      ok(st.over, "級別 " + level + " 對局應在 200 步內完結");
    }
  }
});

/* ---------- 成績記錄（state） ---------- */
test("成績記錄：項目 id 涵蓋全部規則快測組別、小遊戲；不乾淨的資料會被清洗", () => {
  for (const g of QUIZ.GROUPS) ok(State.RECORD_IDS.includes("quiz-" + g.id), "缺 quiz-" + g.id);
  for (const id of ["mate1-1", "mate1-2", "mate1-3", "mate1-4", "check-find", "maze", "pawnwar"]) ok(State.RECORD_IDS.includes(id), "缺 " + id);
  const out = State.normalizeState({ records: { "quiz-castling": { best: 9, plays: -3, extra: 1 }, hacker: { best: 1 }, maze: "x" } });
  eq(out.records["quiz-castling"], { best: 9, plays: 0 });
  eq(out.records.maze, { best: 0, plays: 0 });
  ok(!("hacker" in out.records));
  eq(Object.keys(out.records).sort(), State.RECORD_IDS.slice().sort());
});
test("成績記錄：recordResult 累計完成次數、保留最佳；備份往返一致；未登記 id 會拋錯", () => {
  const store = {};
  global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  try {
    let s = State.loadState();
    s = State.recordResult(s, "quiz-mate", 3);
    s = State.recordResult(s, "quiz-mate", 5);
    s = State.recordResult(s, "quiz-mate", 4);
    eq(s.records["quiz-mate"], { best: 5, plays: 3 });
    eq(State.loadState().records["quiz-mate"], { best: 5, plays: 3 }, "應已寫入 localStorage");
    ok("chessops_state" in store);
    eq(State.parseBackup(State.exportBackup(s)), s);
    let threw = false; try { State.recordResult(s, "nope", 1); } catch (e) { threw = true; }
    ok(threw);
  } finally { delete global.localStorage; }
});
test("只有 js/state.js 直接使用 localStorage", () => {
  const files = walk(ROOT, [".js", ".html"]).filter(f => !/[\\/](tests|tools)[\\/]/.test(f) && !f.endsWith("state.js"));
  for (const f of files) ok(!/localStorage|sessionStorage/.test(fs.readFileSync(f, "utf8")), path.relative(ROOT, f) + " 直接使用了 localStorage");
});

/* ---------- App 文字：書面語（不可有廣東話用字） ---------- */
function stripComments(src, kind) {
  if (kind === "html") src = src.replace(/<!--[\s\S]*?-->/g, "");
  src = src.replace(/\/\*[\s\S]*?\*\//g, "");
  return src.split(/\r?\n/).map(line => line.replace(/(^|[^:"'\\])\/\/.*$/, "$1")).join("\n");
}
const CANTONESE = /[嘅咗唔佢喺俾啲嘢冇哋嚟嗰咁乜咩啱睇揀攞嘥畀係諗仲晒呢哩囉喇喎撳搵揸咀隻]|點樣|點解|邊個|而家/;
test("App 顯示文字一律用書面語：首頁、規則快測、小遊戲、設計預覽、題庫、js 內沒有廣東話用字", () => {
  const files = walk(ROOT, [".html", ".js", ".css"]).filter(f => {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    return !rel.startsWith("tests/") && !rel.startsWith("tools/") && !rel.startsWith("docs/") && !/^test-.*\.html$/.test(rel);
  });
  const bad = [];
  for (const f of files) {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    const kind = f.endsWith(".html") ? "html" : "js";
    const text = stripComments(fs.readFileSync(f, "utf8"), kind);
    text.split(/\r?\n/).forEach((line, i) => { const m = line.match(CANTONESE); if (m) bad.push(`${rel}:${i + 1} 「${m[0]}」 ${line.trim().slice(0, 50)}`); });
  }
  eq(bad, []);
});
test("廣東話掃描本身有效：會抓到「找出最好嘅一步」，不會誤判書面語「找出最好的一步」", () => {
  ok(CANTONESE.test("找出最好嘅一步"));
  ok(!CANTONESE.test("找出最好的一步"));
  for (const w of ["箭咀", "一隻馬", "冇", "係", "揀", "晒", "啱", "嚟", "咁", "睇", "撳", "畀", "嘢"]) ok(CANTONESE.test(w), "應抓到 " + w);
  for (const w of ["箭頭", "一枚馬", "這枚棋子", "只有", "是", "選擇", "完", "正確"]) ok(!CANTONESE.test(w), "不應誤判 " + w);
  eq(stripComments("var a = 1; // 嘅註解\n/* 唔 */ var b = 'http://x';", "js").includes("嘅"), false);
  ok(stripComments("var b = 'http://x';", "js").includes("http://x"));
});

/* ---------- 檔案與參照 ---------- */
test("所有頁面引用的本地檔案（script／link／連結）都存在", () => {
  const pages = walk(ROOT, [".html"]).filter(f => !f.includes(path.sep + "tests" + path.sep));
  const missing = [];
  for (const f of pages) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/(?:src|href)\s*=\s*"([^"#?]+)(?:[?#][^"]*)?"/g)) {
      const u = m[1];
      if (/^(https?:|data:|mailto:|#|\/\/)/.test(u)) continue;
      const target = path.resolve(path.dirname(f), u);
      const exists = fs.existsSync(target) || (u.endsWith("/") && fs.existsSync(path.join(target, "index.html")));
      if (!exists) missing.push(path.relative(ROOT, f) + " → " + u);
    }
  }
  eq(missing, []);
});
test("已刪除「自己寫」棋盤；Stockfish 已升級到 19（18 檔案不存在，程式沒有殘留引用）", () => {
  for (const f of ["js/board-custom.js", "css/board-custom.css", "test-board-custom.html", "vendor/stockfish/stockfish-18-lite-single.js", "vendor/stockfish/stockfish-18-lite-single.wasm"])
    ok(!fs.existsSync(path.join(ROOT, f)), f + " 應已刪除");
  const wasm = fs.statSync(path.join(ROOT, "vendor/stockfish/stockfish-19-lite-single.wasm")).size;
  ok(wasm > 1.5e6 && wasm < 2.5e6, "19 lite wasm 大小應約 1.8 MB，實際 " + wasm);
  for (const f of walk(ROOT, [".js", ".html", ".css"]).filter(f => !f.includes(path.sep + "tests" + path.sep))) {
    const src = fs.readFileSync(f, "utf8");
    ok(!/board-custom|CustomBoard|stockfish-18/.test(src), path.relative(ROOT, f) + " 仍有舊引用");
  }
});
test("首頁：10 個模組，全部有連結（規則快測、走棋前三問、技巧課、戰術謎題、對電腦下棋、開局、殘局、計算訓練、比賽準備、我的對局）；首頁沒有假數字（稱號／任務／連續日數）", () => {
  const mods = require(path.join(ROOT, "js/modules.js"));
  eq(mods.length, 10);
  eq(mods.filter(m => m.href).map(m => m.name), ["規則快測與小遊戲", "走棋前三問", "技巧課 Lessons", "戰術謎題 Tactics", "對電腦下棋", "開局 Openings", "殘局 Endgames", "計算訓練 Calculation", "比賽準備 Tournament", "我的對局 My Games"]);
  eq(new Set(mods.map(m => m.icon)).size, 10, "10 個模組要用 10 個不同圖示");
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8") + fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(!/經驗/.test(html) && html.includes("Daily.titleInfo") && html.includes("Daily.status"), "首頁嘅稱號、任務、連續日數全部由 js/daily.js 用真實數據計出（第 6 階段起）；冇「經驗值」");
});

/* ======================= 第 2 階段新增測試 ======================= */
const PL = require(path.join(ROOT, "js/puzzle-logic.js"));
const PUZ_DIR = path.join(ROOT, "data/puzzles");
const PUZ_INDEX = JSON.parse(fs.readFileSync(path.join(PUZ_DIR, "index.json"), "utf8"));
const PUZ_FILES = fs.readdirSync(PUZ_DIR).filter(f => /^r\d{4}\.json$/.test(f)).sort();
const PUZZLES = [].concat(...PUZ_FILES.map(f => JSON.parse(fs.readFileSync(path.join(PUZ_DIR, f), "utf8")).map(PL.fromRow)));
const THEMES7 = ["hangingPiece", "mateIn1", "fork", "pin", "mateIn2", "skewer", "discoveredAttack"];

/* ---------- A. 修正第 1 階段 ---------- */
test("check-5 新局面：白王同時被 2 隻棋子（車和馬）將軍，所有合法步都是王的步，答案「只能走王」", () => {
  const q = QUIZ.QUESTIONS.find(x => x.id === "check-5");
  eq(q.fen, "4r1k1/8/8/8/8/3n4/8/4K3 w - - 0 1");
  ok(q.prompt.includes("e8 的車") && q.prompt.includes("d3 的馬") && q.prompt.includes("雙將"));
  eq(q.answer, "only");
  ok(q.explain.includes("d1、d2 或 f1"));
  const g = new Chess(q.fen);
  ok(g.inCheck());
  // 逐隻黑棋單獨測試：只有車和馬各自會將軍（共 2 隻）
  const checkers = [];
  g.board().flat().filter(p => p && p.color === "b" && p.type !== "k").forEach(p => {
    const solo = new Chess("6k1/8/8/8/8/8/8/4K3 w - - 0 1");
    solo.put({ type: p.type, color: "b" }, p.square);
    if (solo.inCheck()) checkers.push(p.type + p.square);
  });
  eq(checkers.sort(), ["ne3".replace("e3", "d3"), "re8"].sort(), "將軍的棋子");
  const moves = g.moves({ verbose: true });
  ok(moves.length > 0 && moves.every(m => m.piece === "k"), "所有合法步都應是王的步");
  eq(moves.map(m => m.to).sort(), ["d1", "d2", "f1"]);
  eq(QV.computeAnswer(q, Chess), "only");
});

/* ---------- 座標設定 ---------- */
test("座標：設定「顯示格名」預設關閉、屬白名單、非布林值會被清洗、備份往返一致", () => {
  eq(State.defaultState().settings.squareNames, false);
  eq(State.normalizeState({ settings: { squareNames: true } }).settings.squareNames, true);
  eq(State.normalizeState({ settings: { squareNames: "yes" } }).settings.squareNames, false);
  eq(State.normalizeState({ settings: { squareNames: 1, evil: 1 } }).settings, { board: "chessground", design: "A", flipped: false, squareNames: false, threeReminder: true, computerSpeed: "slow" });
  const s = State.normalizeState({ settings: { squareNames: true } });
  eq(State.parseBackup(State.exportBackup(s)).settings.squareNames, true);
});
test("座標：棋盤邊座標（小寫 a–h、1–8，14px）；格名只在設定開啟時顯示且為小寫", () => {
  const js = fs.readFileSync(path.join(ROOT, "js/board.js"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8");
  ok(js.includes("coordinates: showNames") && js.includes("coordinatesOnSquares: showNames"), "每格格名應由設定控制");
  ok(js.includes('"abcdefgh"') && /\[8, 7, 6, 5, 4, 3, 2, 1\]/.test(js), "邊座標內容：a–h 同 1–8");
  ok(!/coordinates:\s*true/.test(js), "不應預設每格顯示格名");
  const m = css.match(/\.bf-ranks span, \.bf-files span \{[^}]*font-size:\s*(\d+)px/);
  ok(m && Number(m[1]) >= 13, "邊座標字體不細過 13px");
  ok(/coords\.squares \{ text-transform: lowercase !important/.test(css), "每格格名要用小寫");
  ok(fs.readFileSync(path.join(ROOT, "settings.html"), "utf8").includes("顯示格名"));
  ok(fs.readFileSync(path.join(ROOT, "index.html"), "utf8").includes("settings.html"), "首頁底部要有設定連結");
});

/* ---------- 謎題資料 ---------- */
test("謎題資料：檔案合共 < 1.5 MB；index.json 與檔案一致；總數約 2,500；按 100 分一段", () => {
  let bytes = 0, count = 0;
  for (const f of PUZ_FILES) bytes += fs.statSync(path.join(PUZ_DIR, f)).size;
  bytes += fs.statSync(path.join(PUZ_DIR, "index.json")).size + fs.statSync(path.join(ROOT, "data/mate1.js")).size;
  ok(bytes < 1.5 * 1048576, "資料檔案太大：" + bytes);
  eq(PUZ_FILES.length, 10);
  PUZ_INDEX.bands.forEach(b => {
    const rows = JSON.parse(fs.readFileSync(path.join(PUZ_DIR, b.file), "utf8"));
    eq(rows.length, b.count, b.file + " 題數");
    rows.forEach(r => { const p = PL.fromRow(r); ok(p.rating >= b.min && p.rating <= b.max + 1, p.id + " 不在 " + b.file + " 分數段"); });
    count += b.count;
  });
  eq(count, PUZ_INDEX.total); eq(PUZZLES.length, PUZ_INDEX.total);
  ok(PUZ_INDEX.total >= 2300 && PUZ_INDEX.total <= 2700, "總數應約 2,500：" + PUZ_INDEX.total);
  eq(new Set(PUZZLES.map(p => p.id)).size, PUZZLES.length, "id 重複");
});
test("謎題資料：7 個主題各約 300–400 題（主要主題），只含指定的 7 個主題；篩選條件已記錄", () => {
  const primary = {};
  THEMES7.forEach(t => { primary[t] = 0; });
  PUZZLES.forEach(p => { p.themes.forEach(t => ok(THEMES7.includes(t), p.id + " 含未允許主題 " + t)); });
  const PRIORITY = ["skewer", "discoveredAttack", "pin", "fork", "hangingPiece", "mateIn2", "mateIn1"];
  PUZZLES.forEach(p => { primary[PRIORITY.find(t => p.themes.includes(t))]++; });
  for (const t of THEMES7) ok(primary[t] >= 300 && primary[t] <= 400, `主題 ${t} 題數 ${primary[t]} 不在 300–400`);
  eq(PUZ_INDEX.filter, { minRating: 400, maxRating: 1400, maxDeviation: 90, minPopularity: 85, minPlays: 300 });
  for (const t of THEMES7) ok(PUZZLES.filter(p => p.themes.includes(t)).length >= 300, t + " 含該主題的題數不足 300");
});
test("謎題資料：每一題 FEN 合法、moves 每一步都合法；mateIn1／mateIn2 的最後一步確實是將死（2,450 題）", () => {
  let checkedMates = 0;
  for (const p of PUZZLES) {
    let g;
    try { g = new Chess(p.fen); } catch (e) { throw new Error(p.id + " FEN 不合法：" + e.message); }
    ok(p.moves.length >= 2, p.id + " moves 太短");
    let last = null;
    p.moves.forEach((u, i) => {
      try { last = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); }
      catch (e) { throw new Error(p.id + " 第 " + (i + 1) + " 步 " + u + " 不合法"); }
    });
    if (p.themes.includes("mateIn1") || p.themes.includes("mateIn2")) {
      ok(g.isCheckmate(), p.id + " 是 mateIn 題，最後一步應為將死");
      checkedMates++;
    }
    if (p.themes.includes("mateIn1")) eq(p.moves.length, 2, p.id + " mateIn1 應只有 2 步");
    if (p.themes.includes("mateIn2")) eq(p.moves.length, 4, p.id + " mateIn2 應有 4 步");
    ok(p.moves.length % 2 === 0, p.id + " moves 應為雙數（對手先走、玩家最後走）");
  }
  ok(checkedMates > 800, "應檢查超過 800 題將死題：" + checkedMates);
});

/* ---------- 謎題邏輯 ---------- */
test("謎題分：Elo 預期值同升降（頭 30 題 K=40、之後 K=24；贏 +、輸 −；提示不計分）", () => {
  ok(Math.abs(PL.expectedScore(700, 700) - 0.5) < 1e-12);
  ok(Math.abs(PL.expectedScore(1100, 700) - 1 / (1 + Math.pow(10, -1))) < 1e-12, "高 400 分預期約 0.909");
  eq(PL.kFactor(0), 40); eq(PL.kFactor(29), 40); eq(PL.kFactor(30), 24); eq(PL.kFactor(500), 24);
  const base = { rating: 700, rated: 0, done: [], wrong: [], history: [] };
  eq(PL.applyResult(base, 700, true, false).delta, 20);
  eq(PL.applyResult(base, 700, false, false).delta, -20);
  eq(PL.applyResult(base, 1100, true, false).delta, Math.round(40 * (1 - 1 / (1 + Math.pow(10, 1)))));   // 打贏高分題，加得多
  ok(PL.applyResult(base, 1100, true, false).delta > PL.applyResult(base, 300, true, false).delta, "贏高分題比贏低分題加得多");
  eq(PL.applyResult(Object.assign({}, base, { rated: 30 }), 700, true, false).delta, 12);
  eq(PL.applyResult(Object.assign({}, base, { rated: 30 }), 700, false, false).delta, -12);
  const h = PL.applyResult(base, 900, true, true);
  eq(h.delta, 0); eq(h.puzzles.rating, 700); eq(h.puzzles.rated, 0, "用提示不計入已計分題數"); eq(h.rated, false);
  const w = PL.applyResult(base, 900, false, false);
  eq(w.puzzles.rated, 1); ok(w.puzzles.rating < 700);
  eq(PL.applyResult({ rating: 100, rated: 0, done: [], wrong: [], history: [] }, 1400, false, false).puzzles.rating >= 100, true, "分數有下限");
  eq(base.rating, 700, "不可改動傳入物件");
});
test("選題：只揀分數 ±150 內、未做過、符合主題；搵唔到會擴闊；最後先容許重複", () => {
  const mk = (id, rating, themes) => ({ id, fen: "x", moves: ["a1a2", "a2a3"], rating, themes });
  const pool = [mk("aaaaa", 700, ["fork"]), mk("bbbbb", 840, ["fork"]), mk("ccccc", 860, ["fork"]), mk("ddddd", 700, ["pin"]), mk("eeeee", 1000, ["fork"])];
  const rng = mulberry32(5);
  for (let i = 0; i < 50; i++) {
    const p = PL.selectPuzzle(pool, { rating: 700, themes: ["fork"], done: ["aaaaa"], exclude: [], rng });
    ok(p && Math.abs(p.rating - 700) <= 150 && p.id !== "aaaaa" && p.themes.includes("fork"), "揀到範圍外／做過／錯主題：" + (p && p.id));
  }
  eq(PL.selectPuzzle(pool, { rating: 700, themes: ["fork"], done: ["aaaaa", "bbbbb"], exclude: [], rng, maxWindow: 150 }), null, "範圍內冇題時，限制 150 就應該揀唔到");
  eq(PL.selectPuzzle(pool, { rating: 700, themes: ["fork"], done: ["aaaaa", "bbbbb"], exclude: [], rng }).id, "ccccc", "擴闊範圍後揀最近嘅可用題（860 在 ±160）");
  eq(PL.selectPuzzle(pool, { rating: 700, themes: ["fork"], done: ["aaaaa", "bbbbb", "ccccc", "eeeee"], exclude: [], rng }), null, "全部做過就揀唔到");
  ok(PL.selectPuzzle(pool, { rating: 700, themes: ["fork"], done: ["aaaaa", "bbbbb", "ccccc", "eeeee"], exclude: [], rng, allowDone: true }), "容許重複時應揀到");
  eq(PL.selectPuzzle(pool, { rating: 700, themes: ["pin"], done: [], exclude: ["ddddd"], rng }), null, "本輪已揀過嘅唔會再揀");
  eq(PL.selectPuzzle(pool, { rating: 700, themes: ["skewer"], done: [], exclude: [], rng }), null, "冇該主題");
});
test("選題：用真實資料，分數 700 揀題都在 ±150 內；每個主題都揀到題；一輪 5 題主題安排正確", () => {
  const rng = mulberry32(11);
  for (const t of THEMES7) {
    for (let i = 0; i < 20; i++) {
      const p = PL.selectPuzzle(PUZZLES, { rating: 700, themes: [t], done: [], exclude: [], rng, maxWindow: 150 });
      ok(p, t + " 在 700±150 應有題目");
      ok(Math.abs(p.rating - 700) <= 150 && p.themes.includes(t));
    }
  }
  const plan = PL.planThemes("recommended", null, 5, mulberry32(3));
  eq(plan.length, 5);
  eq(new Set(plan.slice(0, 4)).size, 4, "頭 4 題應涵蓋推薦嘅 4 個主題");
  plan.forEach(t => ok(PL.RECOMMENDED.includes(t)));
  eq(PL.planThemes("theme", "pin", 5), ["pin", "pin", "pin", "pin", "pin"]);
  eq(PL.RECOMMENDED, ["hangingPiece", "mateIn1", "fork", "pin"]);
  eq(PL.bandsFor(700, 150), [500, 600, 700, 800]);
  eq(PL.bandFile(400), "r0400.json"); eq(PL.bandStart(1399), 1300); eq(PL.bandStart(200), 400);
  for (const t of THEMES7) ok(PL.THEME_NAMES[t], "缺少主題名稱 " + t);
  ok(PL.THEME_NAMES.fork.includes("捉雙") && PL.THEME_NAMES.fork.includes("Fork"), "主題名稱中英對照");
});
test("錯題本：答錯加入；連續答對 2 次移出；中間答錯會重新計算；不在本內答對不會加入", () => {
  let w = [];
  w = PL.updateWrongBook(w, "aaaaa", 800, false);
  eq(w, [{ id: "aaaaa", r: 800, streak: 0 }]);
  w = PL.updateWrongBook(w, "aaaaa", 800, true); eq(w[0].streak, 1);
  w = PL.updateWrongBook(w, "aaaaa", 800, false); eq(w[0].streak, 0, "中間答錯，連勝歸零");
  w = PL.updateWrongBook(w, "aaaaa", 800, true);
  w = PL.updateWrongBook(w, "aaaaa", 800, true);
  eq(w, [], "連續答對 2 次就移出");
  eq(PL.updateWrongBook([], "bbbbb", 900, true), [], "不在錯題本內答對，不會加入");
  const orig = [{ id: "ccccc", r: 700, streak: 0 }];
  PL.updateWrongBook(orig, "ccccc", 700, true); eq(orig[0].streak, 0, "不可改動傳入陣列");
  eq(PL.updateWrongBook([{ id: "ccccc", r: 700, streak: 0 }], "ddddd", 600, false).length, 2);
});
test("謎題儲存：done 最多 2,000（保留最近）、history 最多 50、錯題本去重；備份往返一致", () => {
  let done = [];
  for (let i = 0; i < 2105; i++) done = PL.markDone(done, "i" + String(i).padStart(4, "0"));
  eq(done.length, 2000); eq(done[done.length - 1], "i2104"); ok(!done.includes("i0000"));
  eq(PL.markDone(["aaaaa", "bbbbb"], "aaaaa"), ["bbbbb", "aaaaa"], "重複 id 移到最後");
  let hist = [];
  for (let i = 0; i < 60; i++) hist = PL.pushHistory(hist, { id: "h" + String(i).padStart(4, "0"), ok: true, hint: false, rated: true, theme: "fork", delta: 5 });
  eq(hist.length, 50); eq(hist[0].id, "h0010");
  const dirty = { puzzles: { rating: 99999, rated: -4, done: done.concat(["bad", "bad2"]), wrong: [{ id: "aaaaa", r: 800, streak: 9, extra: 1 }, { id: "aaaaa", r: 1, streak: 0 }, { id: "xx", r: 1 }], history: hist.concat([{ id: "zzzzz", ok: true, theme: "notATheme", delta: 5000, extra: 1 }]), junk: 1 } };
  const n = State.normalizeState(dirty).puzzles;
  eq(Object.keys(n).sort(), ["bestStreak", "done", "history", "rated", "rating", "wrong"]);
  eq(n.rating, 3000); eq(n.rated, 0); eq(n.done.length, 2000); eq(n.history.length, 50);
  eq(n.wrong, [{ id: "aaaaa", r: 800, streak: 1 }]);
  eq(n.history[49].theme, ""); eq(n.history[49].delta, 200);
  const s = State.normalizeState({ puzzles: { rating: 815, rated: 12, done: ["aaaaa", "bbbbb"], wrong: [{ id: "ccccc", r: 1000, streak: 1 }], history: [{ id: "aaaaa", ok: true, hint: true, rated: false, theme: "pin", delta: 0 }] } });
  eq(State.parseBackup(State.exportBackup(s)), s, "備份往返");
  eq(State.defaultState().puzzles, { rating: 700, rated: 0, done: [], wrong: [], history: [], bestStreak: 0 });
  eq(Object.keys(State.STATE_FIELDS).sort(), ["backup", "daily", "endgames", "lessons", "mygames", "onboarding", "openings", "otb", "play", "playLevel", "playSetup", "puzzles", "rank", "records", "settings", "streak", "three", "tournament", "version"]);
});
test("首頁：「戰術謎題」入口已開放並顯示真實謎題分；puzzles.html 引用嘅檔案齊全", () => {
  const mods = require(path.join(ROOT, "js/modules.js"));
  eq(mods.filter(m => m.href).map(m => m.href), ["rules.html", "three.html", "lessons.html", "puzzles.html", "play.html", "openings.html", "endgames.html", "calc.html", "tournament.html", "mygames.html"]);
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(home.includes("homeState.puzzles.rating"), "首頁要用儲存嘅謎題分");
  ok(!/經驗/.test(home) && home.includes("Daily.titleInfo"));
  const html = fs.readFileSync(path.join(ROOT, "puzzles.html"), "utf8");
  for (const f of ["js/puzzle-logic.js", "js/puzzles.js", "js/state.js"]) ok(html.includes(f), "puzzles.html 應引用 " + f);
});

/* ======================= 第 3 階段新增測試 ======================= */
const CFG = require(path.join(ROOT, "js/config.js"));

test("設定集中（js/config.js）：數字合理；pickMove 用嘅就係 config 嘅同一份", () => {
  const P = CFG.PICKMOVE;
  for (let l = 1; l <= 6; l++) ok(P.P_BEST[l] > 0 && P.P_BEST[l] < 1, "P_BEST " + l);
  for (let l = 2; l <= 6; l++) ok(P.P_BEST[l] > P.P_BEST[l - 1], "P_BEST 應隨級別上升");
  eq(P.P_BEST, { 1: 0.10, 2: 0.20, 3: 0.30, 4: 0.45, 5: 0.60, 6: 0.75 }, "沿用第 0 階段數值");
  eq(P.P_TAKE_FREE, { 1: 0.85, 2: 0.90, 3: 0.95 });
  eq(P.LOWEST[7].skill, 0); eq(P.LOWEST[8].elo, 1320);
  ok(P.BEST_SEARCH.depth >= 4 && P.BEST_SEARCH.depth <= 20);
  ok(PM.P_BEST === P.P_BEST && PM.P_TAKE_FREE === P.P_TAKE_FREE && PM.BEST_SEARCH === P.BEST_SEARCH && PM.LOWEST === P.LOWEST, "pickmove 應直接用 config");
  ok(CFG.THINK_PAUSE.minMs >= 400 && CFG.THINK_PAUSE.maxMs <= 800 && CFG.THINK_PAUSE.minMs < CFG.THINK_PAUSE.maxMs, "出棋前停頓 0.4–0.8 秒");
  ok(CFG.HINT.depth >= 4);
  const R = CFG.REVIEW, T = R.WIN_CHANCE.THRESHOLDS;
  ok(R.maxMsPerMove > 0 && R.maxDepth > 0 && R.MATE_CP >= 500);
  ok(T.inaccuracy > 0 && T.inaccuracy < T.mistake && T.mistake < T.blunder, "疑問手 < 錯著 < 大錯");
});
test("設定檔案有註解說明（未有 iPad 實測數據，要按實測再調）", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/config.js"), "utf8");
  ok(src.includes("iPad 實測") && src.includes("PICKMOVE") && src.includes("THINK_PAUSE") && src.includes("HINT") && src.includes("REVIEW"));
});

/* ---------- 第 2 階段修正：錯題本與提示 ---------- */
test("錯題本：用咗提示嘅題目，無論答啱定答錯都入錯題本（唔計連勝）；錯題本練習用提示答啱唔計連勝", () => {
  eq(PL.countsAsCorrect(true, false), true);
  eq(PL.countsAsCorrect(true, true), false);
  eq(PL.countsAsCorrect(false, false), false);
  eq(PL.countsAsCorrect(false, true), false);
  // 用提示答啱：入錯題本
  eq(PL.updateWrongBook([], "aaaaa", 800, PL.countsAsCorrect(true, true)), [{ id: "aaaaa", r: 800, streak: 0 }]);
  // 不用提示答啱：唔入
  eq(PL.updateWrongBook([], "aaaaa", 800, PL.countsAsCorrect(true, false)), []);
  // 錯題本練習中用提示答啱：連勝歸零、仍在本內
  eq(PL.updateWrongBook([{ id: "aaaaa", r: 800, streak: 1 }], "aaaaa", 800, PL.countsAsCorrect(true, true)), [{ id: "aaaaa", r: 800, streak: 0 }]);
  // 用提示答啱：仍然唔計謎題分
  eq(PL.applyResult({ rating: 700, rated: 0, done: [], wrong: [], history: [] }, 800, true, true).delta, 0);
});
test("書面語修正：「箭咀」改為「箭頭」、「隻」改為「枚」；App 文字有「箭頭」「這枚棋子」", () => {
  const files = ["js/puzzles.js", "js/quiz.js", "js/game-mate1.js", "js/game-check.js"].map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
  ok(files.includes("綠色箭頭是正確的走法") && files.includes("提示 2：箭頭是答案") && files.includes("要走這枚棋子"));
  ok(!/箭咀/.test(files));
  const quiz = fs.readFileSync(path.join(ROOT, "data/rules-quiz.js"), "utf8");
  ok(!/隻/.test(quiz) && quiz.includes("一枚馬"));
});
test("主題標籤：「推薦」模式答完先顯示；「按主題練習」及錯題本照舊一開始顯示（原始碼檢查，流程見 tools/shots2.js）", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/puzzles.js"), "utf8");
  ok(/ctx\.cfg\.mode === "recommended" \? " invisible"/.test(src), "推薦模式標籤初始隱藏（保留位置，避免棋盤移位）");
  ok((src.match(/tagsEl\.classList\.remove\("invisible"\)/g) || []).length >= 2, "答對同答錯後都要顯示標籤");
});

/* ======================= 第 3 階段（對電腦下棋、賽後檢討）新增測試 ======================= */
const PLG = require(path.join(ROOT, "js/play-logic.js"));
const RV = require(path.join(ROOT, "js/review-logic.js"));
const vm = require("vm");
const playMoves = (g, sans) => { sans.forEach(s => g.move(s)); return g; };

/* ---------- 結束原因 ---------- */
test("對局結束原因：將死、逼和、三次重複、50 步、子力不足都正確判斷並有原因文字", () => {
  const mate = playMoves(new Chess(), ["f3", "e5", "g4", "Qh4#"]);
  eq(PLG.endState(mate), { over: true, result: "b", reason: "checkmate", text: "將死 Checkmate" });
  const stale = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
  const st = PLG.endState(stale);
  eq([st.over, st.result, st.reason], [true, "draw", "stalemate"]); ok(st.text.includes("逼和"));
  const trip = playMoves(new Chess(), ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"]);
  const tr = PLG.endState(trip);
  eq([tr.over, tr.result, tr.reason], [true, "draw", "threefold"]); ok(tr.text.includes("三次重複"));
  const fifty = PLG.endState(new Chess("4k3/8/8/8/8/8/R7/4K3 w - - 100 80"));
  eq([fifty.over, fifty.result, fifty.reason], [true, "draw", "fifty"]); ok(fifty.text.includes("50 步"));
  const insuf = PLG.endState(new Chess("8/8/4k3/8/8/4K3/8/6N1 w - - 0 1"));
  eq([insuf.over, insuf.result, insuf.reason], [true, "draw", "insufficient"]); ok(insuf.text.includes("子力不足"));
  eq(PLG.endState(new Chess()).over, false);
  const white = playMoves(new Chess(), ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"]);
  eq(PLG.endState(white).result, "w", "白方將死 → 白勝");
  ok(PLG.REASON_TEXT.resign.includes("認輸"));
  eq(PLG.outcomeFor("w", "w"), "win"); eq(PLG.outcomeFor("w", "b"), "loss"); eq(PLG.outcomeFor("draw", "b"), "draw");
});

/* ---------- 被吃棋子同子力差 ---------- */
test("被吃的棋子同子力差：e4 d5 exd5 → 白吃一兵，+1；互換后之後差為 0；排序由大到小", () => {
  const g = playMoves(new Chess(), ["e4", "d5", "exd5"]);
  eq(PLG.materialInfo(g), { capturedByWhite: ["p"], capturedByBlack: [], diff: 1 });
  const h = playMoves(new Chess(), ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qxg2"]);
  const mi = PLG.materialInfo(h);
  eq(mi.capturedByWhite, ["p"], "白吃咗黑兵一隻");
  eq(mi.capturedByBlack, ["p", "p"], "黑方吃咗 d5、g2 兩隻白兵");
  eq(mi.diff, -1);
  const big = PLG.materialInfo(playMoves(new Chess("4k3/8/8/8/8/8/8/R3K1q1 w - - 0 1"), ["Rxg1"].slice(0, 0)));
  eq(big.diff, 5 - 9);
  eq(PLG.materialInfo(new Chess()).diff, 0);
});

/* ---------- 悔棋、提示次數 ---------- */
test("悔棋：每局最多 3 次，一次退返雙方各一步；輪到電腦或玩家未走過就唔可以悔", () => {
  const g = new Chess();
  eq(PLG.undoPlies(g, "w"), 0, "未走棋");
  g.move("e4"); eq(PLG.undoPlies(g, "w"), 0, "輪到電腦");
  g.move("e5"); eq(PLG.undoPlies(g, "w"), 2, "玩家（白）走過一步，輪到玩家 → 退 2 個半步");
  eq(PLG.canUndo(g, "w", 0), true); eq(PLG.canUndo(g, "w", 2), true); eq(PLG.canUndo(g, "w", 3), false, "已用 3 次");
  // 玩家執黑：電腦先走
  const b = new Chess();
  b.move("e4"); eq(PLG.undoPlies(b, "b"), 0, "黑方未走過");
  b.move("e5"); b.move("Nf3"); eq(PLG.undoPlies(b, "b"), 2);
  b.undo(); b.undo(); eq(b.history().length, 1, "退 2 個半步後剩電腦首步");
  eq(PLG.undoPlies(b, "b"), 0, "退到只剩電腦首步，唔可以再退");
  eq(CFG.PLAY.undoLimit, 3);
});
test("提示：每局最多 3 次，只喺輪到玩家時可用；對局完結後唔可用", () => {
  const g = new Chess();
  eq(PLG.canHint(g, "w", 0), true); eq(PLG.canHint(g, "w", 2), true); eq(PLG.canHint(g, "w", 3), false);
  eq(PLG.canHint(g, "b", 0), false, "輪到白方，黑方玩家唔可以要提示");
  eq(PLG.canHint(playMoves(new Chess(), ["f3", "e5", "g4", "Qh4#"]), "w", 0), false, "已完結");
  eq(CFG.PLAY.hintLimit, 3);
});

/* ---------- 升級、降級 ---------- */
test("升級：同一級連贏 3 局自動升一級；用過悔棋／提示嘅勝局照計勝負，但唔計入連贏（亦唔中斷）", () => {
  let lv = PLG.emptyLevels();
  let r = PLG.applyResult(lv, 3, "win", true); lv = r.levels; eq([r.levelUp, lv[3].streak, lv[3].w], [false, 1, 1]);
  r = PLG.applyResult(lv, 3, "win", false); lv = r.levels;
  eq([r.levelUp, lv[3].streak, lv[3].w], [false, 1, 2], "用過悔棋／提示嘅勝局：勝場 +1，連贏不變");
  r = PLG.applyResult(lv, 3, "win", true); lv = r.levels; eq([r.levelUp, lv[3].streak], [false, 2]);
  r = PLG.applyResult(lv, 3, "win", true); lv = r.levels;
  eq([r.levelUp, r.newLevel, lv[3].streak, lv[3].w], [true, 4, 0, 4], "第 3 個乾淨勝局 → 升到第 4 級，連贏歸零");
  // 和棋同敗局會中斷連贏
  lv = PLG.emptyLevels();
  lv = PLG.applyResult(lv, 2, "win", true).levels; lv = PLG.applyResult(lv, 2, "win", true).levels;
  lv = PLG.applyResult(lv, 2, "draw", true).levels; eq(lv[2].streak, 0, "和棋中斷連贏");
  lv = PLG.applyResult(lv, 2, "win", true).levels; lv = PLG.applyResult(lv, 2, "win", true).levels;
  r = PLG.applyResult(lv, 2, "loss", true); eq([r.levels[2].streak, r.levelUp], [0, false], "敗局中斷連贏");
  // 最高級唔再升
  let top = PLG.emptyLevels();
  for (let i = 0; i < 3; i++) { r = PLG.applyResult(top, 8, "win", true); top = r.levels; }
  eq([r.levelUp, r.newLevel], [false, 8]);
  // 其他級別唔受影響；輸入唔被改動
  const before = PLG.emptyLevels(); const snap = JSON.stringify(before);
  PLG.applyResult(before, 5, "win", true); eq(JSON.stringify(before), snap, "不可改動傳入物件");
  eq(CFG.PLAY.winsToLevelUp, 3);
});
test("降級提示：同一級連輸 3 局先問「要不要降一級」（第 1 級唔問）；勝／和會中斷連輸；揀保持就歸零", () => {
  let lv = PLG.emptyLevels(), r;
  r = PLG.applyResult(lv, 4, "loss", true); lv = r.levels; eq([r.offerDrop, lv[4].lstreak, lv[4].l], [false, 1, 1]);
  r = PLG.applyResult(lv, 4, "loss", true); lv = r.levels; eq(r.offerDrop, false);
  r = PLG.applyResult(lv, 4, "loss", true); lv = r.levels; eq([r.offerDrop, r.newLevel], [true, 4], "提示唔會自動降級，newLevel 仍然係 4");
  lv = PLG.declineDrop(lv, 4); eq(lv[4].lstreak, 0, "揀保持：連輸歸零");
  r = PLG.applyResult(lv, 4, "loss", true); eq(r.offerDrop, false, "要再連輸 3 局先再問");
  // 勝／和中斷連輸
  lv = PLG.emptyLevels();
  lv = PLG.applyResult(lv, 6, "loss", true).levels; lv = PLG.applyResult(lv, 6, "loss", true).levels;
  r = PLG.applyResult(lv, 6, "draw", true); eq(r.levels[6].lstreak, 0);
  r = PLG.applyResult(lv, 6, "win", false); eq(r.levels[6].lstreak, 0, "用過悔棋嘅勝局仍然中斷連輸");
  // 第 1 級唔問
  lv = PLG.emptyLevels();
  for (let i = 0; i < 4; i++) { r = PLG.applyResult(lv, 1, "loss", true); lv = r.levels; eq(r.offerDrop, false); }
  eq(CFG.PLAY.lossesToOfferDrop, 3);
});

/* ---------- PGN ---------- */
test("PGN：可以用 chess.js 重新載入，步序、結果、級別、日期一致（勝／負／和、認輸、升變）", () => {
  const ucis = ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "h5f7"];
  const pgn = PLG.buildPgn(Chess, ucis, { playerColor: "w", level: 4, result: "w", date: "2026-11-14", reason: "checkmate" });
  const g = new Chess(); g.loadPgn(pgn);
  eq(g.history({ verbose: true }).map(uciOf), ucis);
  eq(g.header().Result, "1-0"); eq(g.header().Date, "2026.11.14"); ok(g.header().Black.includes("Level 4")); eq(g.header().White, "Player");
  ok(g.isCheckmate());
  const draw = PLG.buildPgn(Chess, ["e2e4", "e7e5"], { playerColor: "b", level: 2, result: "draw", date: "2026-11-14" });
  const d = new Chess(); d.loadPgn(draw); eq(d.header().Result, "1/2-1/2"); eq(d.header().Black, "Player");
  const res = PLG.buildPgn(Chess, ["e2e4"], { playerColor: "w", level: 1, result: "b", date: "2026-11-14", reason: "resign" });
  const r = new Chess(); r.loadPgn(res); eq(r.header().Result, "0-1"); eq(r.header().Termination, "resign");
  const promo = ["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "c8b7", "a6b7", "b8c6", "b7a8q"];
  const pp = PLG.buildPgn(Chess, promo, { playerColor: "w", level: 1, result: null, date: "2026-11-14" });
  const p2 = new Chess(); p2.loadPgn(pp); eq(p2.history({ verbose: true }).map(uciOf), promo); eq(p2.header().Result, "*");
  let threw = false; try { PLG.buildPgn(Chess, ["e2e5"], { playerColor: "w", level: 1, result: null, date: "2026-11-14" }); } catch (e) { threw = true; }
  ok(threw, "不合法步序列要拋錯");
  eq(PLG.replay(Chess, ["e2e4", "e7e5"]).fen(), new Chess("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2").fen());
  eq(PLG.replay(Chess, ["e2e5"]), null);
});

/* ---------- 賽後檢討：分數損失、分類、原因、小結 ---------- */
const TAC = require(path.join(ROOT, "js/tactics.js"));
test("檢討：引擎分數換算（將死 ±MATE_CP、cp 上限）、終局分數", () => {
  const M = CFG.REVIEW.MATE_CP;
  eq(RV.scoreToCp({ cp: 35, mate: null }), 35); eq(RV.scoreToCp({ cp: 5000, mate: null }), M); eq(RV.scoreToCp({ cp: -5000, mate: null }), -M);
  eq(RV.scoreToCp({ cp: null, mate: 3 }), M); eq(RV.scoreToCp({ cp: null, mate: -2 }), -M); eq(RV.scoreToCp({ cp: null, mate: 0 }), -M);
  eq(RV.terminalScore(playMoves(new Chess(), ["f3", "e5", "g4", "Qh4#"])), -M, "被將死");
  eq(RV.terminalScore(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")), 0, "逼和 = 0");
  eq(RV.terminalScore(new Chess()), null);
  eq(RV.lossCp(50, -50), 0); eq(RV.lossCp(50, 100), 150); eq(RV.lossCp(-30, 10), 0); eq(RV.lossCp(0, M), M);
});
test("檢討（勝率）：Lichess 勝率公式 wc(cp) = 2/(1+exp(−0.00368208×cp)) − 1；跌幅同分類（0.1／0.2／0.3）；已輸局面唔會再標大錯", () => {
  const W = CFG.REVIEW.WIN_CHANCE;
  eq(W.K, 0.00368208); eq(W.THRESHOLDS, { inaccuracy: 0.1, mistake: 0.2, blunder: 0.3 });
  ok(CFG.REVIEW.THRESHOLDS_CP === undefined, "舊 THRESHOLDS_CP 要刪走");
  const wc = cp => 2 / (1 + Math.exp(-0.00368208 * cp)) - 1;
  for (const cp of [0, 50, 100, 300, -300, 800, -1000, 1000]) ok(Math.abs(RV.winChance(cp) - wc(cp)) < 1e-12, "wc(" + cp + ")");
  eq(RV.winChance(0), 0);
  ok(Math.abs(RV.winChance(100) - 0.18207) < 1e-4, "wc(100) ≈ 0.182");
  ok(RV.winChance(-300) === -RV.winChance(300), "對稱");
  ok(RV.winChance(100) > RV.winChance(50) && RV.winChance(1000) < 1 && RV.winChance(-1000) > -1, "單調而且喺 −1 至 1 之間");
  eq(RV.winChance(5000), RV.winChance(CFG.REVIEW.MATE_CP), "超過上限會被夾住");
  eq(RV.winDrop(0, 0), 0); eq(RV.winDrop(100, 300), 0, "變好唔係跌幅");
  ok(Math.abs(RV.winDrop(0, -300) - 0.5 + 0) > 0 && RV.winDrop(0, -300) > 0.3, "0 → −300 跌幅 > 0.3");
  ok(Math.abs(RV.winDrop(300, -300) - 1.0) < 0.01, "+300 → −300：跌幅約 1.0");
  // 已輸局面：−1000 → −1000 以及 −800 → −1000 都唔係大錯
  eq(RV.winDrop(-1000, -1000), 0); eq(RV.classify(RV.winDrop(-1000, -1000)), null);
  eq(RV.classify(RV.winDrop(-800, -1000)), null, "已輸局面再多輸少少唔會標大錯");
  eq(RV.classify(RV.winDrop(-1000, -1000)), null);
  // 已經大勝：+1000 → +700 唔係錯
  eq(RV.classify(RV.winDrop(1000, 700)), null);
  // 邊界值（跌幅）
  eq(RV.classify(0), null); eq(RV.classify(0.0999), null); eq(RV.classify(0.1), "inaccuracy"); eq(RV.classify(0.1999), "inaccuracy");
  eq(RV.classify(0.2), "mistake"); eq(RV.classify(0.2999), "mistake"); eq(RV.classify(0.3), "blunder"); eq(RV.classify(1.5), "blunder");
  // 實際數例：均勢送兵（0 → −100）約 0.18 → 疑問手；送馬（0 → −300）→ 大錯；將死（0 → −1000）→ 大錯
  eq(RV.classify(RV.winDrop(0, -100)), "inaccuracy"); eq(RV.classify(RV.winDrop(0, -300)), "blunder"); eq(RV.classify(RV.winDrop(0, -1000)), "blunder");
  eq(RV.classify(RV.winDrop(0, -150)), "mistake");
  ok(RV.CLASS_NAME.blunder.includes("大錯") && RV.CLASS_NAME.mistake.includes("錯著") && RV.CLASS_NAME.inaccuracy.includes("疑問手"));
});
test("白吃計算：淨得益 = 被吃子價值 −（吃完會被吃返 ? 自己價值 : 0）；吃過路兵；排序；將死步；交換走棋方", () => {
  const free = fen => TAC.freeCaptures(Chess, new Chess(fen), 1);
  // 無保護嘅兵：淨得益 1
  eq(free("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1").map(c => [c.move.san, c.gain]), [["exd5", 1]]);
  // 有保護嘅兵（被兵保護）：兵吃兵 1 − 1 = 0 → 唔算
  eq(free("4k3/8/2p5/3p4/4P3/8/8/4K3 w - - 0 1").length, 0);
  // 后吃有保護嘅兵：1 − 9 = −8 → 唔算
  eq(free("4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1").length, 0);
  // 兵吃有保護嘅馬：3 − 1 = 2
  const pn = free("4k3/8/2p5/3n4/4P3/8/8/4K3 w - - 0 1"); eq(pn.map(c => [c.move.san, c.gain]), [["exd5", 2]]);
  // 車吃無保護嘅馬：3；吃有保護嘅馬：3 − 5 = −2
  eq(free("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1").map(c => c.gain), [3]);
  eq(free("4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1").length, 0, "馬被 c7 兵保護，車換馬唔白吃");
  // 吃過路兵算一個吃子（吃嘅係兵）
  const ep = free("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1"); eq(ep.map(c => [c.move.san, c.gain]), [["exd6", 1]]);
  // 排序：得益大嘅排前面
  const two = free("4k3/8/8/3n1p2/4P3/8/8/3RK3 w - - 0 1"); ok(two.length >= 2 && two[0].gain >= two[1].gain, "按得益排序");
  eq(TAC.captureGain(Chess, new Chess("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1"), new Chess("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1").moves({ verbose: true }).find(m => m.san === "e5")), 0, "非吃子 = 0");
  // 將死步
  eq(TAC.mateMoves(Chess, new Chess("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1")).map(m => m.san), ["Ra8#"]);
  eq(TAC.mateMoves(Chess, new Chess()).length, 0);
  // 交換走棋方
  const sw = TAC.swapTurn(Chess, "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  eq(sw, "4k3/8/8/3pP3/8/8/8/4K3 b - - 0 1", "走棋方改為黑，吃過路兵格清走");
  eq(TAC.swapTurn(Chess, "4k3/8/8/8/8/8/4r3/4K3 w - - 0 1"), null, "走棋方被將軍 → 交換後唔合法 → null");
  eq(TAC.swapTurn(Chess, "garbage"), null);
  const swg = new Chess(sw); eq(swg.turn(), "b");
  ok(TAC.swapTurn(Chess, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1") !== null);
});
test("檢討（原因）：四種原因按次序判斷，只標第一個符合嘅：被將死 > 漏殺 > 送子 > 漏吃；判斷唔到就 null", () => {
  const rf = (fenBefore, uci, before, after) => RV.reasonFor(Chess, { fenBefore, uci, before, after, playerColor: new Chess(fenBefore).turn() });
  const hangFen = "r3k3/8/8/8/8/8/4Q3/4K3 w - - 0 1";       // 白后走去 a6 會被車白吃
  eq(rf(hangFen, "e2a6", { cp: 0, best: "e2e5" }, { cp: 900, best: "a8a6" }), "hang", "送子");
  // 1. 被將死 優先於 其他
  eq(rf(hangFen, "e2a6", { cp: 0, mate: 1, best: "e2e5" }, { mate: 2, best: "a8a6" }), "mated", "對手有將死 → 被將死（即使同時送子、漏殺）");
  // 2. 漏殺（3 步內有將死而玩家冇將死）優先於送子
  eq(rf(hangFen, "e2a6", { mate: 2, best: "e2e8" }, { cp: 900, best: "a8a6" }), "missedMate");
  eq(rf(hangFen, "e2a6", { mate: 3, best: "e2e8" }, { cp: 900, best: "a8a6" }), "missedMate", "3 步內都算");
  eq(rf(hangFen, "e2a6", { mate: 4, best: "e2e8" }, { cp: 900, best: "a8a6" }), "hang", "4 步將死唔算漏殺");
  eq(rf(hangFen, "e2a6", { mate: -2, best: "e2e8" }, { cp: 900, best: "a8a6" }), "hang", "走之前係被將死（負數）唔係漏殺");
  const mateFen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";   // 白方 Ra8# 一步殺
  eq(rf(mateFen, "g2g3", { mate: 1, best: "a1a8" }, { cp: 50, best: "g8f8" }), "missedMate", "冇走將死嘅步");
  eq(rf(mateFen, "a1a8", { mate: 1, best: "a1a8" }, { cp: -1000, mate: 0, best: null }), null, "走咗將死嘅步 → 唔係漏殺（亦冇其他原因）");
  // 3. 送子 優先於 漏吃：后被車攻擊，玩家走王（唔吃車），之後對手可以吃后（王回吃，淨得益 9 − 5 = 4）
  const bothFen = "4k3/8/8/3n4/8/8/r3Q3/4K3 w - - 0 1";
  eq(rf(bothFen, "e1d1", { cp: 500, best: "e2a2" }, { cp: 400, best: "a2e2" }), "hang", "送子（同時漏吃 Qxa2）→ 標送子");
  // 4. 漏吃：最佳步係白吃（淨得益 >= 2），玩家走咗安全嘅閒著
  const missFen = "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1";       // Rxd5 白吃馬（3 分）
  eq(rf(missFen, "e1e2", { cp: 300, best: "d1d5" }, { cp: -300, best: "e8e7" }), "missedCapture");
  eq(rf("4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1", "e1e2", { cp: 100, best: "d1d5" }, { cp: -100, best: "e8e7" }), null, "最佳吃子淨得益只有 1 → 唔算漏吃");
  eq(rf(missFen, "d1d5", { cp: 300, best: "d1d5" }, { cp: -300, best: "e8e7" }), null, "玩家走咗最佳吃子 → 冇原因");
  // 判斷唔到：安全閒著、最佳步唔係吃子
  eq(rf("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "e1e2", { cp: 0, best: "a1a7" }, { cp: 0, best: "e8e7" }), null);
  eq(rf(missFen, "e1e2", { cp: 300, best: null }, { cp: 0, best: null }), null);
  eq(RV.REASON_TEXT, { mated: "沒有注意到對方可以將死", missedMate: "錯過了將死的機會", hang: "沒有注意到對方可以吃子", missedCapture: "錯過了白吃對方棋子的機會" });
});
test("檢討：小結文字（簡單書面語）；分辨唔到原因只講數目，唔亂作原因；四種原因都有書面語文字", () => {
  const mk = (cls, reason) => ({ cls, reason: reason || null });
  eq(RV.summarize([mk("blunder", "hang"), mk("blunder", "hang")]).text, "這局有 2 步大錯，都是沒有注意到對方可以吃子。");
  eq(RV.summarize([mk("blunder", "hang")]).text, "這局有 1 步大錯，是沒有注意到對方可以吃子。");
  eq(RV.summarize([mk("blunder"), mk("blunder")]).text, "這局有 2 步大錯。", "原因不明 → 只講數目");
  eq(RV.summarize([mk("blunder", "hang"), mk("blunder")]).text, "這局有 2 步大錯，其中 1 步是沒有注意到對方可以吃子。");
  eq(RV.summarize([mk("blunder", "hang"), mk("blunder", "mated")]).text, "這局有 2 步大錯。", "原因不一致 → 只講數目");
  eq(RV.summarize([mk("blunder", "mated")]).text, "這局有 1 步大錯，是沒有注意到對方可以將死。");
  eq(RV.summarize([mk("blunder", "missedMate"), mk("blunder", "missedMate")]).text, "這局有 2 步大錯，都是錯過了將死的機會。");
  eq(RV.summarize([mk("mistake", "missedCapture")]).text, "這局有 1 步錯著，是錯過了白吃對方棋子的機會。");
  eq(RV.summarize([mk("blunder"), mk("mistake"), mk("mistake"), mk("inaccuracy")]).text, "這局有 1 步大錯。另有 2 步錯著。還有 1 步疑問手。");
  eq(RV.summarize([mk("inaccuracy"), mk("inaccuracy")]).text, "這局沒有大錯和錯著。這局有 2 步疑問手。");
  eq(RV.summarize([mk(null), mk(null)]).text, "這局沒有大錯、錯著或疑問手。");
  eq(RV.summarize([mk("blunder", "hang"), mk("blunder", "hang")]).counts, { blunder: 2, mistake: 0, inaccuracy: 0 });
});


/* 假分析器：2 步貪心（子力 + 對手最佳吃子），輪到走棋方角度；足夠令「送后」變成大錯 */
function fakeAnalyze(Chess) {
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const mat = g => { let s = 0; g.board().forEach(r => r.forEach(p => { if (p) s += (p.color === "w" ? 1 : -1) * V[p.type]; })); return s; };
  return async fen => {
    const g = new Chess(fen), side = g.turn() === "w" ? 1 : -1;
    let best = null, bestScore = -1e9;
    for (const m of g.moves({ verbose: true })) {
      const c = new Chess(fen); c.move({ from: m.from, to: m.to, promotion: m.promotion });
      let oppGain = 0;
      for (const o of c.moves({ verbose: true })) if (o.captured) oppGain = Math.max(oppGain, V[o.captured]);
      const score = side * mat(c) - oppGain;
      if (c.isCheckmate()) { best = m.from + m.to + (m.promotion || ""); bestScore = 100; break; }
      if (score > bestScore) { bestScore = score; best = m.from + m.to + (m.promotion || ""); }
    }
    return { cp: Math.round(bestScore * 100), mate: null, best };
  };
}
test("檢討整局（假分析器，勝率分類）：送后被標為大錯並寫明原因；最佳步跌幅 0；進度回報同取消", async () => {
  const ucis = ["e2e4", "e7e5", "d1h5", "b8c6", "h5e5", "c6e5"];       // 白方 3.Qxe5+?? 送后
  const prog = [];
  const res = await RV.reviewGame(Chess, ucis, "w", fakeAnalyze(Chess), { onProgress: (d, t) => prog.push([d, t]) });
  eq(res.cancelled, false);
  eq(res.moves.length, 3, "只分析玩家（白方）自己嘅步");
  eq(prog, [[1, 3], [2, 3], [3, 3]]);
  const last = res.moves[2];
  eq([last.san, last.cls, last.reason, last.moveNo], ["Qxe5+", "blunder", "hang", 3]);
  ok(last.drop >= 0.3 && last.lossCp >= 300, "勝率跌幅 " + last.drop.toFixed(2) + "、損失 " + last.lossCp + " cp");
  ok(last.bestUci && last.bestSan && last.bestUci !== last.uci, "有較好走法：" + last.bestSan);
  eq(res.moves[0].cls, null); eq(res.moves[0].drop, 0);
  eq(res.summary.text, "這局有 1 步大錯，是沒有注意到對方可以吃子。");
  const asBlack = await RV.reviewGame(Chess, ["e2e4", "e7e5"], "b", fakeAnalyze(Chess));
  eq(asBlack.moves.length, 1); eq(asBlack.moves[0].san, "e5");
  let calls = 0;
  const cancelled = await RV.reviewGame(Chess, ucis, "w", async f => { calls++; return fakeAnalyze(Chess)(f); }, { shouldCancel: () => calls >= 2 });
  eq(cancelled.cancelled, true); eq(cancelled.summary, null);
  const mate = await RV.reviewGame(Chess, ["f2f3", "e7e5", "g2g4", "d8h4"], "b", fakeAnalyze(Chess));
  eq(mate.moves[mate.moves.length - 1].san, "Qh4#"); eq(mate.moves[mate.moves.length - 1].drop, 0);
  let n = 0;
  await RV.reviewGame(Chess, ["e2e4", "e7e5", "g1f3", "b8c6"], "w", async f => { n++; return fakeAnalyze(Chess)(f); });
  ok(n <= 4, "分析次數 " + n);
});
test("檢討整局：走出將死劣勢 → 大錯（被將死）；錯過一步殺 → 大錯（漏殺）；已輸局面再走錯唔再標大錯", async () => {
  const analyzeMated = async fen => {
    if (fen.startsWith("rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b")) return { cp: null, mate: 1, best: "e7e5" };   // 1.f3 之後，黑方有將死（假設）
    return { cp: 0, mate: null, best: "e2e4" };
  };
  const res = await RV.reviewGame(Chess, ["f2f3", "e7e5"], "w", analyzeMated);
  eq([res.moves[0].cls, res.moves[0].reason, res.moves[0].lossCp], ["blunder", "mated", 1000]);
  ok(res.summary.text.includes("可以將死") && res.moves[0].drop > 0.9);
  // 漏殺：黑方喺 1.f3 e5 2.g4 之後有 Qh4# 但走咗 Nc6
  const analyzeMiss = async fen => {
    if (fen.startsWith("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b")) return { cp: null, mate: 1, best: "d8h4" };
    if (fen.startsWith("r1bqkbnr/pppp1ppp/2n5/4p3/6P1/5P2/PPPPP2P/RNBQKBNR w")) return { cp: 100, mate: null, best: "d2d4" };
    return { cp: 0, mate: null, best: null };
  };
  const miss = await RV.reviewGame(Chess, ["f2f3", "e7e5", "g2g4", "b8c6"], "b", analyzeMiss);
  const m2 = miss.moves[miss.moves.length - 1];
  eq([m2.san, m2.cls, m2.reason], ["Nc6", "blunder", "missedMate"]);
  eq(miss.summary.text, "這局有 1 步大錯，是錯過了將死的機會。");
  // 已輸局面：之前已經 −1000，之後仍然 −1000 → 唔標
  const lost = await RV.reviewGame(Chess, ["e2e4", "e7e5"], "w", async f => ({ cp: -1000, mate: null, best: "a2a3" }));
  eq(lost.moves[0].cls, null); eq(lost.moves[0].drop, 0);
  eq(lost.summary.text, "這局沒有大錯、錯著或疑問手。");
});

/* ---------- 儲存：對局狀態 ---------- */
test("儲存（play 欄位）：白名單清洗、最近 20 局、不存分析過程、進行中對局保存／恢復、備份往返", () => {
  eq(State.defaultState().play.current, null); eq(State.defaultState().play.recent, []);
  eq(Object.keys(State.defaultState().play.levels).length, 8);
  const dirty = {
    play: {
      levels: { 3: { w: 2, d: 1, l: 4, streak: 1, lstreak: 2, extra: 9 }, 9: { w: 1 } },
      current: { level: 99, color: "x", moves: ["e2e4", "ZZ", "e7e5", "a1a9"], undos: 9, hints: -1, usedUndo: 1, usedHint: true, analysis: [1, 2, 3] },
      recent: Array.from({ length: 25 }, (_, i) => ({ date: "2026-11-14", level: 3, color: "w", result: "win", reason: "weird", pgn: "1. e4 e5", blunders: i === 0 ? null : 2, plies: 2, analysis: { moves: [1] } })),
      junk: 1
    }
  };
  const n = State.normalizeState(dirty).play;
  eq(Object.keys(n).sort(), ["current", "levels", "recent"]);
  eq(n.levels[3], { w: 2, d: 1, l: 4, streak: 1, lstreak: 2 });
  eq(Object.keys(n.levels).length, 8, "只有 1–8 級");
  eq(n.current, { level: 8, color: "w", moves: ["e2e4", "e7e5"], undos: 3, hints: 0, usedUndo: false, usedHint: true, tn: false, coach: false, clock: null });
  eq(n.recent.length, 20);
  eq(Object.keys(n.recent[0]).sort(), ["blunders", "clock", "coach", "color", "date", "level", "pgn", "plies", "reason", "result"], "recent 只有指定欄位（冇分析過程）");
  eq(n.recent[0].blunders, null); eq(n.recent[1].blunders, 2); eq(n.recent[1].reason, "draw", "不明原因會被清洗");
  const s = State.normalizeState({ playLevel: 5, play: { levels: { 5: { w: 3, d: 0, l: 1, streak: 2, lstreak: 0 } }, current: { level: 5, color: "b", moves: ["e2e4"], undos: 1, hints: 2, usedUndo: true, usedHint: true }, recent: [{ date: "2026-11-14", level: 5, color: "b", result: "loss", reason: "resign", pgn: "1. e4 *", blunders: 3, plies: 1 }] } });
  eq(State.parseBackup(State.exportBackup(s)), s, "備份往返");
  eq(Object.keys(State.STATE_FIELDS).sort(), ["backup", "daily", "endgames", "lessons", "mygames", "onboarding", "openings", "otb", "play", "playLevel", "playSetup", "puzzles", "rank", "records", "settings", "streak", "three", "tournament", "version"]);
});
test("進行中對局：保存（localStorage）→ 恢復 → 重播出同一個局面；中途離開後可以繼續", () => {
  const store = {};
  global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  try {
    const g = playMoves(new Chess(), ["e4", "e5", "Nf3", "Nc6", "Bb5"]);
    const s = State.loadState();
    s.play.current = { level: 6, color: "b", moves: g.history({ verbose: true }).map(uciOf), undos: 1, hints: 2, usedUndo: true, usedHint: true };
    State.saveState(s);
    ok("chessops_state" in store);
    const back = State.loadState().play.current;
    eq(back.level, 6); eq(back.color, "b"); eq(back.hints, 2); eq(back.usedUndo, true);
    eq(PLG.replay(Chess, back.moves).fen(), g.fen(), "重播後局面一致");
    // 損壞嘅儲存內容：恢復時重播失敗要能偵測（回傳 null），唔會當機
    store.chessops_state = JSON.stringify({ play: { current: { level: 3, color: "w", moves: ["e2e4", "e2e4"] } } });
    eq(PLG.replay(Chess, State.loadState().play.current.moves), null);
  } finally { delete global.localStorage; }
});

/* ---------- 引擎穩定（EngineManager）：載入失敗、無回應、重新載入、冷卻、退回 ---------- */
function loadManager(fakeEngineFactory) {
  const sandbox = { setTimeout, clearTimeout, Date, Promise, performance, console };
  sandbox.self = sandbox;
  sandbox.ChessOps = { Config: CFG, Engine: fakeEngineFactory };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "js/engine-manager.js"), "utf8"), sandbox);
  return sandbox.ChessOps.EngineManager;
}
test("引擎穩定：正常載入有進度狀態；搜尋出錯會自動重新載入並由同一局面重試；全部失敗拋錯並進入冷卻（唔會卡死）", async () => {
  const created = []; let plan = [];     // plan：每個新引擎嘅行為
  function FakeEngine() { this.behaviour = plan.shift() || { init: "ok", move: "ok" }; this.id = created.length; created.push(this); this.terminated = false; this.lastInfo = { depth: 1, cp: 10, mate: null, pv: [] }; }
  FakeEngine.prototype.init = function () { return this.behaviour.init === "ok" ? Promise.resolve({}) : this.behaviour.init === "hang" ? new Promise(() => {}) : Promise.reject(new Error("init 失敗")); };
  FakeEngine.prototype.bestMove = function (fen) { return this.behaviour.move === "ok" ? Promise.resolve("e2e4") : this.behaviour.move === "hang" ? new Promise(() => {}) : Promise.reject(new Error("worker 出錯")); };
  FakeEngine.prototype.terminate = function () { this.terminated = true; };
  FakeEngine.prototype.stop = function () {};
  const EM = loadManager(FakeEngine);
  const cfgBackup = JSON.stringify(CFG.ENGINE);
  CFG.ENGINE.initTimeoutMs = 60; CFG.ENGINE.moveTimeoutMs = 60; CFG.ENGINE.coolDownMs = 150;
  try {
    // (a) 正常：loading → ready
    let st = []; let mgr = new EM("x.js", s => st.push(s));
    plan = [{ init: "ok", move: "ok" }];
    eq((await mgr.run("fen", {})).uci, "e2e4"); eq(st, ["loading", "ready"]); eq(created.length, 1);
    // (b) 搜尋出錯：自動重新載入新引擎並重試成功
    st = []; created.length = 0; mgr = new EM("x.js", s => st.push(s));
    plan = [{ init: "ok", move: "error" }, { init: "ok", move: "ok" }];
    eq((await mgr.run("fen", {})).uci, "e2e4");
    eq(created.length, 2, "重新載入咗一個新引擎"); ok(created[0].terminated, "舊引擎已終止"); ok(st.includes("recovering"));
    // (c) 搜尋無回應（逾時）：同樣重新載入並成功
    created.length = 0; mgr = new EM("x.js", () => {});
    plan = [{ init: "ok", move: "hang" }, { init: "ok", move: "ok" }];
    eq((await mgr.run("fen", {})).uci, "e2e4"); eq(created.length, 2);
    // (d) 載入無回應（逾時）：重新載入成功
    created.length = 0; mgr = new EM("x.js", () => {});
    plan = [{ init: "hang" }, { init: "ok", move: "ok" }];
    eq((await mgr.run("fen", {})).uci, "e2e4"); eq(created.length, 2);
    // (e) 全部失敗：拋錯、狀態 failed、冷卻期內即刻拋錯（唔再建立引擎）
    created.length = 0; st = []; mgr = new EM("x.js", s => st.push(s));
    plan = [{ init: "fail" }, { init: "fail" }];
    let threw = null; try { await mgr.run("fen", {}); } catch (e) { threw = e; }
    ok(threw, "全部失敗要拋錯"); ok(st.includes("failed")); eq(created.length, 2);
    const t0 = Date.now(); let threw2 = false;
    try { await mgr.run("fen", {}); } catch (e) { threw2 = true; }
    ok(threw2 && created.length === 2 && Date.now() - t0 < 50, "冷卻期內即刻拋錯，唔再等");
    // pickMove 配合：引擎不可用 → 退回隨機合法步（唔卡死）
    const game = new Chess(POSITIONS.middlegame);
    const r = await PM.pickMove(8, game, { Chess, engine: mgr, rng: mulberry32(3) });
    ok(r && isLegal(game, r.move) && r.source === "fallback", "退回隨機合法步");
    // 冷卻期過後（或 reset）可以恢復
    plan = [{ init: "ok", move: "ok" }];
    mgr.reset();
    eq((await mgr.run("fen", {})).uci, "e2e4");
    // (f) 排隊：同時兩個呼叫按次序完成
    created.length = 0; mgr = new EM("x.js", () => {});
    plan = [{ init: "ok", move: "ok" }];
    const order = [];
    await Promise.all([mgr.run("a", {}).then(() => order.push(1)), mgr.run("b", {}).then(() => order.push(2))]);
    eq(order, [1, 2]); eq(created.length, 1, "兩次搜尋共用同一個引擎");
  } finally { Object.assign(CFG.ENGINE, JSON.parse(cfgBackup)); }
});

/* ---------- 原始碼規範 ---------- */
test("對電腦下棋：用 App 內對話框（唔用 alert／confirm／prompt）；提示用 Stockfish 全力設定；引擎設定唔含弱化參數", () => {
  for (const f of walk(path.join(ROOT, "js"), [".js"])) {
    const src = stripComments(fs.readFileSync(f, "utf8"), "js");
    ok(!/\b(alert|confirm|prompt)\s*\(/.test(src), path.relative(ROOT, f) + " 唔應該用瀏覽器對話框");
  }
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(play.includes("mgr.run(board.game.fen(), CFG.HINT)"), "提示用 config.HINT");
  ok(!("skill" in CFG.HINT) && !("elo" in CFG.HINT), "提示唔可以用弱化設定（Skill Level／UCI_Elo）");
  ok(CFG.HINT.depth >= CFG.PICKMOVE.BEST_SEARCH.depth, "提示深度 >= 電腦「最佳步」深度");
  ok(play.includes("CFG.REVIEW.maxMsPerMove") && play.includes("CO.Speed.pauseMs"), "檢討時間同出棋停頓來自 config（出棋停頓由 js/speed.js 按「電腦出棋速度」設定讀取）");
  ok(fs.readFileSync(path.join(ROOT, "css/theme.css"), "utf8").includes(".invisible"));
});
test("首頁：「對電腦下棋」已開放，顯示目前級別（真實數字）；play.html 引用檔案齊全", () => {
  const mods = require(path.join(ROOT, "js/modules.js"));
  eq(mods.filter(m => m.href).map(m => m.href), ["rules.html", "three.html", "lessons.html", "puzzles.html", "play.html", "openings.html", "endgames.html", "calc.html", "tournament.html", "mygames.html"]);
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(home.includes("homeState.playLevel") && home.includes("目前第 "));
  const html = fs.readFileSync(path.join(ROOT, "play.html"), "utf8");
  for (const f of ["js/config.js", "js/pickmove.js", "js/engine.js", "js/engine-manager.js", "js/play-logic.js", "js/review-logic.js", "js/dialog.js", "js/play.js"]) ok(html.includes(f), "play.html 應引用 " + f);
  ok(html.indexOf("js/config.js") < html.indexOf("js/pickmove.js"), "config.js 要喺 pickmove.js 之前");
});

/* ======================= 第 4 階段（走棋前三問、開局訓練、檢討改良）新增測試 ======================= */
const TL = require(path.join(ROOT, "js/three-logic.js"));
const THREE = require(path.join(ROOT, "data/three.js"));
const OPEN = require(path.join(ROOT, "data/openings.js"));
const OL = require(path.join(ROOT, "js/openings-logic.js"));

/* ---------- 走棋前三問：答案計算 ---------- */
test("三問：Q1（假如輪到對方走）要交換走棋方：吃過路兵格清走、走棋方被將軍就不用；Q2 同 Q3 嘅答案計算", () => {
  // Q1 威脅：白方走棋，黑車可以白吃白馬（假如輪到黑方）
  const r = TL.analyzeQ12(Chess, "4k3/8/8/3p4/8/8/8/R3K3 w - - 0 1");
  eq(r.q2.kind, "none", "車 a1 吃唔到任何子");
  eq(r.q1.kind, "none");
  // 對方可以白吃我嘅馬：黑方象 b4 攻擊白馬 e1？ 用明確局面：白馬 d4 無保護，黑后 d8 對住
  const t1 = TL.analyzeQ12(Chess, "3qk3/8/8/8/3N4/8/8/4K3 w - - 0 1");
  eq([t1.q1.kind, t1.q1.squares], ["squares", ["d4"]], "假如輪到黑方，黑后可以白吃 d4 的馬");
  ok(t1.q1.text.includes("對方的后可以吃掉你沒有保護的 d4 馬"), t1.q1.text);
  eq(t1.q2.kind, "none", "白馬吃唔到任何子，亦冇一步將死");
});
test("三問：交換走棋方後仍然唔合法嘅局面唔用（走棋方被將軍）；同時有將死同白吃嘅局面（答案有歧義）唔用", () => {
  eq(TL.analyzeQ12(Chess, "4k3/8/8/8/8/8/4r3/4K3 w - - 0 1"), null, "白王被將軍");
  eq(TL.analyzeQ12(Chess, "garbage"), null);
  // 白方有 Ra8#（將死），同時有可以白吃嘅子 → 歧義 → null
  eq(TL.analyzeQ12(Chess, "6k1/5ppp/8/8/3n4/8/5PPP/R2R2K1 w - - 0 1"), null);
  // 吃過路兵格：Q1 用嘅交換 FEN 唔含 ep
  const swapped = TAC.swapTurn(Chess, "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3");
  ok(swapped && swapped.split(" ")[3] === "-" && swapped.split(" ")[1] === "b");
});
test("三問：Q3 候選步——1 個不安全（送子或被將死）、2 個安全；不用被排除嘅步；候選步都係「自然」嘅步", () => {
  const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3";
  let got = 0;
  for (let seed = 1; seed <= 30 && got < 5; seed++) {
    const q3 = TL.pickQ3(Chess, fen, mulberry32(seed), ["g8f6"]);
    if (!q3) continue;
    got++;
    eq(q3.options.length, 3); ok(q3.options.some(o => o.uci === q3.answer));
    ok(TL.checkQ3(Chess, fen, q3), "checkQ3");
    ok(!q3.options.some(o => o.uci === "g8f6"), "排除嘅步唔會出現");
    const g = new Chess(fen);
    q3.options.forEach(o => ok(TL.natural(g.moves({ verbose: true }).find(m => uciOf(m) === o.uci)), o.san + " 係自然嘅步"));
    ok(q3.text.includes("另外兩步是安全的"));
  }
  ok(got >= 3, "應該揀到候選步");
  // 懲罰細節：走 Qh5?? 之類
  const g = new Chess("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  eq(TL.punishment(Chess, g, g.moves({ verbose: true }).find(m => m.san === "e4")), null, "e4 安全");
  const g2 = new Chess("r3k3/8/8/8/8/8/4Q3/4K3 w - - 0 1");
  const bad = TL.punishment(Chess, g2, g2.moves({ verbose: true }).find(m => m.san === "Qa6"));
  eq(bad.kind, "capture"); ok(bad.text.includes("對方的車可以吃掉") && bad.text.includes("Qa6"));
  const g3 = new Chess("6k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1");
  const mt = TL.punishment(Chess, g3, g3.moves({ verbose: true }).find(m => m.san === "h6"));
  eq(mt, null, "h6 後 Ra8+ Kh7 唔係將死 → 安全");
});

/* ---------- 走棋前三問：題庫（60 題）逐題重新計算 ---------- */
test("三問題庫：60 題原有主題（四個主題各 15 題）、分數 400–1100、Lichess id；局面係「對手第一步走完」之後（另外 10 題「對方威脅將死」見第 5 階段測試）", () => {
  const T60 = THREE.filter(q => q.theme !== "mateThreat");
  eq(T60.length, 60);
  const themes = {}; T60.forEach(q => { themes[q.theme] = (themes[q.theme] || 0) + 1; });
  eq([themes.hangingPiece, themes.fork, themes.pin, themes.mateIn1], [15, 15, 15, 15]); eq(Object.keys(themes).length, 4);
  eq(new Set(THREE.map(q => q.id)).size, THREE.length);
  const byId = {}; PUZZLES.forEach(p => { byId[p.id] = p; });
  for (const q of T60) {
    const p = byId[q.id];
    ok(p, q.id + " 應該係 data/puzzles 內嘅 Lichess 謎題");
    ok(q.rating === p.rating && q.rating >= 400 && q.rating <= 1100, q.id + " 分數");
    ok(p.themes.includes(q.theme), q.id + " 主題");
    const g = new Chess(p.fen); g.move({ from: p.moves[0].slice(0, 2), to: p.moves[0].slice(2, 4), promotion: p.moves[0][4] });
    eq(q.fen, g.fen(), q.id + " 局面應該係對手第一步走完之後");
  }
});
test("三問題庫：每一題 Q1／Q2／Q3 答案都用程式重新計算並核對（唔合法交換局面、歧義局面已排除）；答案類型有變化", () => {
  const kinds = { q1: {}, q2: {} };
  for (const q of THREE) {
    const r = TL.analyzeQ12(Chess, q.fen);
    ok(r, q.id + " 局面應該適用");
    eq([q.q1.kind, q.q1.squares, q.q1.text], [r.q1.kind, r.q1.squares, r.q1.text], q.id + " Q1");
    eq([q.q2.kind, q.q2.squares, q.q2.text], [r.q2.kind, r.q2.squares, r.q2.text], q.id + " Q2");
    ok(TL.checkQ3(Chess, q.fen, q.q3), q.id + " Q3：恰好 1 個不安全、2 個安全");
    ok(q.q3.text.length > 10 && q.q1.text.length > 10 && q.q2.text.length > 10, q.id + " 有解釋");
    // 獨立核對：Q1／Q2 嘅 squares 係正確一方嘅棋子；mate 類有將死步；Q3 候選步唔含謎題答案
    const side = q.fen.split(" ")[1];
    const g = new Chess(q.fen);
    q.q2.squares.forEach(s => ok(g.get(s) && g.get(s).color !== side, q.id + " Q2 格 " + s + " 應該係對方棋子"));
    q.q1.squares.forEach(s => ok(g.get(s) && g.get(s).color === side, q.id + " Q1 格 " + s + " 應該係己方棋子"));
    if (q.q2.kind === "mate") ok(TAC.mateMoves(Chess, g).length >= 1, q.id + " Q2 要有一步將死");
    const p = PUZZLES.find(x => x.id === q.id);
    if (q.theme !== "mateThreat") ok(!q.q3.options.some(o => o.uci === p.moves[1]), q.id + " Q3 候選步唔含謎題答案");
    eq(new Set(q.q3.options.map(o => o.uci)).size, 3);
    kinds.q1[q.q1.kind] = (kinds.q1[q.q1.kind] || 0) + 1; kinds.q2[q.q2.kind] = (kinds.q2[q.q2.kind] || 0) + 1;
  }
  ok(kinds.q1.squares >= 20 && kinds.q1.none >= 10, "Q1 答案類型有變化：" + JSON.stringify(kinds.q1));
  ok(kinds.q2.squares >= 10 && kinds.q2.mate >= 10 && kinds.q2.none >= 5, "Q2 答案類型有變化：" + JSON.stringify(kinds.q2));
});

/* ---------- 開局訓練 ---------- */
test("開局路線：16 條路線，id 同儲存白名單一致；每步都用 chess.js 驗證合法；每步有一句解釋；路線同要求一致", () => {
  eq(OPEN.ROUTES.map(r => r.id).sort(), State.OPENING_ROUTE_IDS.slice().sort());
  const spec = {
    "w-italian": "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O",
    "w-two-knights": "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O",
    "w-philidor": "e4 e5 Nf3 d6 d4",
    "b-italian": "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O",
    "b-scholar": "e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6",
    "b-bishop": "e4 e5 Bc4 Nf6"
  };
  Object.assign(spec, { "w-alapin-main": "e4 c5 c3 d5", "w-alapin-nf6": "e4 c5 c3 Nf6", "w-french-exchange": "e4 e6 d4 d5", "w-caro-exchange": "e4 c6 d4 d5", "w-scandinavian": "e4 d5 exd5 Qxd5",
    "b-qgd": "d4 d5 c4 e6", "b-london": "d4 d5 Bf4 Nf6", "b-d4-nf3": "d4 d5 Nf3 Nf6", "b-ruy-lopez": "e4 e5 Nf3 Nc6 Bb5", "b-scotch": "e4 e5 Nf3 Nc6 d4" });
  for (const r of OPEN.ROUTES) {
    ok(r.moves.join(" ").startsWith(spec[r.id]), r.id + " 要包含指定嘅走法：" + spec[r.id]);
    const g = new Chess();
    r.moves.forEach((s, i) => { try { g.move(s); } catch (e) { throw new Error(r.id + " 第 " + (i + 1) + " 步 " + s + " 不合法"); } });
    eq(r.notes.length, r.moves.length, r.id + " 解釋數目");
    r.notes.forEach(n => ok(typeof n === "string" && n.length > 8 && n.endsWith("。"), r.id + " 解釋要係一句完整嘅話：" + n));
    ok(r.side === "w" || r.side === "b"); ok(r.title && r.desc);
  }
  eq(OPEN.ROUTES.filter(r => r.side === "w").length, 8); eq(OPEN.ROUTES.filter(r => r.side === "b").length, 8);
});
test("開局路線：學習者一方每一步已用 Stockfish 驗證勝率跌幅 < 0.1（儲存嘅驗證結果）；deph 14", () => {
  for (const r of OPEN.ROUTES) {
    eq(r.verify.depth, 14);
    ok(r.verify.maxDrop < 0.1, r.id + " 最大跌幅 " + r.verify.maxDrop);
    const learner = r.moves.length ? r.moves.filter((_, i) => (i % 2 === 0) === (r.side === "w")).length : 0;
    eq(r.verify.moves.length, learner, r.id + " 每個學習者步都有驗證紀錄");
    r.verify.moves.forEach(m => ok(m.drop < 0.1, r.id + " " + m.san + " 跌幅 " + m.drop));
  }
});
test("開局原則小測：10 題、每題 3 個合法選項；正確答案係 Stockfish 評價最好，而且比次好嘅勝率高至少 0.05（儲存嘅驗證數字，勝率同 cp 一致）", () => {
  eq(OPEN.QUIZ.length, 10);
  eq(new Set(OPEN.QUIZ.map(q => q.id)).size, 10);
  for (const q of OPEN.QUIZ) {
    const g = new Chess(q.fen);
    eq(g.turn(), q.turn);
    eq(q.options.length, 3);
    const legal = new Set(g.moves({ verbose: true }).map(uciOf));
    q.options.forEach(o => ok(legal.has(o.uci), q.id + " 選項 " + o.san + " 要合法"));
    ok(q.options.some(o => o.uci === q.answer), q.id + " 答案要喺選項內");
    q.options.forEach(o => ok(Math.abs(RV.winChance(o.cp) - o.wc) < 0.002, q.id + " " + o.san + " 勝率同 cp 要一致"));
    const sorted = q.options.slice().sort((a, b) => b.wc - a.wc);
    eq(sorted[0].uci, q.answer, q.id + " 正確答案要係 3 個選項之中最好");
    ok(sorted[0].wc - sorted[1].wc >= 0.05 - 1e-9, q.id + " 比次好至少 0.05：" + (sorted[0].wc - sorted[1].wc).toFixed(3));
    ok(q.explain && q.explain.length > 15, q.id + " 有解釋");
    // 局面由開局步序走出
    const g2 = new Chess(); q.prefix.forEach(s => g2.move(s)); eq(g2.fen(), q.fen);
  }
});
test("開局路線紀錄：連續 3 次全對 = 已掌握；走錯歸零；已掌握之後再走錯仍然已掌握", () => {
  let r = { streak: 0, mastered: false, runs: 0 };
  r = OL.applyRun(r, true); eq(r, { streak: 1, mastered: false, runs: 1 });
  r = OL.applyRun(r, true); eq(r, { streak: 2, mastered: false, runs: 2 });
  r = OL.applyRun(r, false); eq(r, { streak: 0, mastered: false, runs: 3 }, "走錯：連續歸零");
  r = OL.applyRun(r, true); r = OL.applyRun(r, true);
  eq(r.mastered, false); r = OL.applyRun(r, true); eq([r.streak, r.mastered, r.runs], [3, true, 6], "連續 3 次全對 → 已掌握");
  r = OL.applyRun(r, false); eq([r.streak, r.mastered], [0, true], "已掌握之後走錯：連續歸零但仍然已掌握");
  eq(OL.NEED, 3);
});

/* ---------- 三問提醒設定、儲存 ---------- */
test("設定「對局中顯示三問提醒」：預設開；false 會保留；非布林值當預設（開）；屬白名單；備份往返", () => {
  eq(State.defaultState().settings.threeReminder, true);
  eq(State.normalizeState({ settings: { threeReminder: false } }).settings.threeReminder, false);
  eq(State.normalizeState({ settings: { threeReminder: true } }).settings.threeReminder, true);
  eq(State.normalizeState({ settings: { squareNames: true } }).settings.threeReminder, true, "冇設定 → 預設開");
  eq(State.normalizeState({ settings: { threeReminder: "no" } }).settings.threeReminder, true);
  const s = State.normalizeState({ settings: { threeReminder: false, squareNames: true } });
  eq(State.parseBackup(State.exportBackup(s)).settings, { board: "chessground", design: "A", flipped: false, squareNames: true, threeReminder: false, computerSpeed: "slow" });
  const src = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(src.includes("先想三問：對方想做甚麼？我有機會嗎？這步安全嗎？") && src.includes("settings.threeReminder") && src.includes("收起"), "對局中提醒文字、設定同「收起」");
  ok(fs.readFileSync(path.join(ROOT, "settings.html"), "utf8").includes("對局中顯示三問提醒"));
});
test("儲存（three、openings 欄位）：白名單清洗、備份往返；首頁顯示真數字", () => {
  eq(State.defaultState().three, { plays: 0, asked: 0, correct: 0 });
  eq(State.normalizeState({ three: { plays: 2, asked: 30, correct: 99, x: 1 } }).three, { plays: 2, asked: 30, correct: 30 }, "答對不可以多過作答");
  const o = State.normalizeState({ openings: { routes: { "w-italian": { streak: 2, mastered: true, runs: 5, x: 1 }, nope: { streak: 1 } }, quiz: { plays: 3, best: 99, y: 1 } } }).openings;
  eq(Object.keys(o).sort(), ["mix", "quiz", "routes"]); eq(Object.keys(o.routes).sort(), State.OPENING_ROUTE_IDS.slice().sort());
  eq(o.routes["w-italian"], { streak: 2, mastered: true, runs: 5 }); eq(o.quiz, { plays: 3, best: 10 });
  const s = State.normalizeState({ three: { plays: 4, asked: 60, correct: 51 }, openings: { routes: { "b-scholar": { streak: 1, mastered: false, runs: 2 } }, quiz: { plays: 1, best: 8 } } });
  eq(State.parseBackup(State.exportBackup(s)), s, "備份往返");
  eq(Object.keys(State.STATE_FIELDS).sort(), ["backup", "daily", "endgames", "lessons", "mygames", "onboarding", "openings", "otb", "play", "playLevel", "playSetup", "puzzles", "rank", "records", "settings", "streak", "three", "tournament", "version"]);
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(home.includes("homeState.three.plays") && home.includes("homeState.openings.routes"), "首頁用儲存嘅真數字");
  const mods = require(path.join(ROOT, "js/modules.js"));
  eq(mods.filter(m => m.href).map(m => m.href), ["rules.html", "three.html", "lessons.html", "puzzles.html", "play.html", "openings.html", "endgames.html", "calc.html", "tournament.html", "mygames.html"]);
});
test("頁面：three.html／openings.html 引用嘅檔案齊全；play.html 有載入 tactics.js", () => {
  const th = fs.readFileSync(path.join(ROOT, "three.html"), "utf8"), oh = fs.readFileSync(path.join(ROOT, "openings.html"), "utf8");
  for (const f of ["data/three.js", "js/three.js", "js/state.js"]) ok(th.includes(f), "three.html 應引用 " + f);
  for (const f of ["data/openings.js", "js/openings.js", "js/openings-logic.js"]) ok(oh.includes(f), "openings.html 應引用 " + f);
  ok(fs.readFileSync(path.join(ROOT, "play.html"), "utf8").indexOf("js/tactics.js") < fs.readFileSync(path.join(ROOT, "play.html"), "utf8").indexOf("js/review-logic.js"), "tactics.js 要喺 review-logic.js 之前");
});

/* ======================= 第 5 階段（修正第 4 階段＋殘局訓練）新增測試 ======================= */
const EG = require(path.join(ROOT, "js/endgames-logic.js"));
const EGD = require(path.join(ROOT, "data/endgames.js"));
const EG_TOPICS = EGD.TOPICS;
const THREE_CHANGES = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/stage5-three-changes.json"), "utf8"));

/* ---------- A1：「白吃」要檢查吃返係咪合法 ---------- */
test("白吃（淨得益）：王唔可以吃返有後援保護嘅棋子（Qxf7+ 有 Bc4 保護，黑王吃唔返，得益 = 1）", () => {
  const g = new Chess("4k3/5p2/8/8/2B5/5Q2/8/4K3 w - - 0 1");
  const m = g.moves({ verbose: true }).find(x => x.san === "Qxf7+");
  eq(TAC.captureGain(Chess, g, m), 1, "黑王吃返 f7 唔合法（f7 有象保護）");
  // 對比：冇象保護，黑王吃得返 → 淨得益 = 1 − 9
  const g2 = new Chess("4k3/5p2/8/8/8/5Q2/8/4K3 w - - 0 1");
  eq(TAC.captureGain(Chess, g2, g2.moves({ verbose: true }).find(x => x.san === "Qxf7+")), 1 - 9, "冇保護：黑王可以吃返后");
});
test("白吃（淨得益）：被牽制嘅棋子唔可以吃返（Bd6 被 Rd1 牽制住 Kd8，Nxe5 之後 Bxe5 唔合法，得益 = 1）", () => {
  const g = new Chess("3k4/8/3b4/4p3/8/5N2/8/3R2K1 w - - 0 1");
  const m = g.moves({ verbose: true }).find(x => x.san === "Nxe5");
  eq(TAC.captureGain(Chess, g, m), 1, "象被牽制，吃返不合法");
  const g2 = new Chess("4k3/8/3b4/4p3/8/5N2/8/3R2K1 w - - 0 1");       // 黑王唔喺 d8，象冇被牽制
  eq(TAC.captureGain(Chess, g2, g2.moves({ verbose: true }).find(x => x.san === "Nxe5")), 1 - 3, "冇牽制：象吃得返");
});
test("白吃：真實謎題 WSU09、CxYbj（修正前判斷錯誤）重新計算：WSU09 Q1 包括 f7 兵；吃返不合法嘅吃子步淨得益正確", () => {
  const byId = {}; PUZZLES.forEach(p => { byId[p.id] = p; });
  const pos = id => { const p = byId[id], g = new Chess(p.fen), u = p.moves[0]; g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return g.fen(); };
  const w = TL.analyzeQ12(Chess, pos("WSU09"));
  eq(w.q1.kind, "squares"); eq(w.q1.squares, ["b8", "f7"], "對方嘅后可以白吃 b8 車同 f7 兵（黑王吃返 f7 唔合法，因為 f1 嘅車保護）");
  eq(w.q2.kind, "mate");
  const c = TL.analyzeQ12(Chess, pos("CxYbj"));
  eq([c.q1.kind, c.q1.squares], ["squares", ["c5"]]); eq([c.q2.kind, c.q2.squares], ["squares", ["a4"]]);
  // 受影響嘅題目已經從題庫換走
  ["SB6PX", "EGXZl", "FYJaI", "QlYYC", "CxYbj", "WSU09", "0VOtI", "22FAH", "2cpHp"].forEach(id => ok(THREE_CHANGES.changed.some(x => x.id === id), id + " 應記錄為已更換"));
  THREE_CHANGES.changed.forEach(x => ok(!THREE.some(q => q.id === x.id), x.id + " 已從題庫換走"));
  eq(THREE_CHANGES.total, 70);
  eq(THREE_CHANGES.changed.length, THREE_CHANGES.replacedBy.length, "換走多少題就補返多少題");
});

/* ---------- A2：門檻放 config ---------- */
test("白吃門檻：三問用 1、賽後檢討嘅「送子」「漏吃」用 2，兩個數字都喺 config.js，程式冇寫死", () => {
  eq(CFG.TACTICS, { THREE_MIN_GAIN: 1, REVIEW_MIN_GAIN: 2 });
  const three = fs.readFileSync(path.join(ROOT, "js/three-logic.js"), "utf8"), rv = fs.readFileSync(path.join(ROOT, "js/review-logic.js"), "utf8");
  ok(three.includes("CFG.TACTICS.THREE_MIN_GAIN") && rv.includes("CFG.TACTICS.REVIEW_MIN_GAIN"));
  // 行為：白吃一隻兵（得益 1）：三問當有威脅；檢討唔當「送子」
  const g = new Chess("4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1");            // 黑方可以吃 e4 兵？e4 兵有冇保護：冇 → 得益 1
  ok(TAC.freeCaptures(Chess, g, CFG.TACTICS.THREE_MIN_GAIN).length === 1, "門檻 1：吃兵算白吃");
  eq(TAC.freeCaptures(Chess, g, CFG.TACTICS.REVIEW_MIN_GAIN).length, 0, "門檻 2：吃兵唔算「送子」");
  const q = TL.analyzeQ12(Chess, "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1");
  eq(q.q1.kind, "squares", "三問：對方可以白吃我嘅兵");
});

/* ---------- A5：三問 70 題 ---------- */
test("三問題庫：70 題＝60 題原有主題（送子、捉雙、牽制、一步殺各 15）＋10 題「對方威脅將死」（謎題 FEN 本身）；條件全部重新驗證", () => {
  eq(THREE.length, 70);
  const themes = {}; THREE.forEach(q => { themes[q.theme] = (themes[q.theme] || 0) + 1; });
  eq([themes.hangingPiece, themes.fork, themes.pin, themes.mateIn1, themes.mateThreat], [15, 15, 15, 15, 10]);
  eq(new Set(THREE.map(q => q.id)).size, 70);
  const byId = {}; PUZZLES.forEach(p => { byId[p.id] = p; });
  for (const q of THREE.filter(x => x.theme === "mateThreat")) {
    const p = byId[q.id];
    ok(p && p.themes.includes("mateIn1"), q.id + " 應該係 Lichess mateIn1 謎題");
    eq(q.fen, p.fen, q.id + " 用謎題 FEN 本身（對手第一步之前）");
    const g = new Chess(q.fen);
    ok(!g.inCheck(), q.id + " 走棋方冇被將軍");
    const sw = TAC.swapTurn(Chess, q.fen);
    ok(sw, q.id + " 交換走棋方之後局面合法");
    ok(TAC.mateMoves(Chess, new Chess(sw)).length >= 1, q.id + " 交換走棋方之後有一步將死");
    eq(q.q1.kind, "mate", q.id + " Q1 答案係「對方威脅將死」");
    ok(q.q1.text.includes("將死你"), q.id + " Q1 解釋");
    ok(TL.checkQ3(Chess, q.fen, q.q3), q.id + " Q3 成立");
  }
  for (const q of THREE.filter(x => x.theme !== "mateThreat")) {
    const p = byId[q.id], g = new Chess(p.fen); g.move({ from: p.moves[0].slice(0, 2), to: p.moves[0].slice(2, 4), promotion: p.moves[0][4] });
    eq(q.fen, g.fen(), q.id + " 局面係對手第一步走完之後");
  }
});

/* ---------- A3：開局措辭修正 ---------- */
test("開局措辭修正：指定嘅句子已改，舊句子唔再出現（路線解釋同小測）", () => {
  const all = JSON.stringify(OPEN);
  for (const s of ["保護 e5 兵，但這樣會限制自己 f8 的象", "出馬擋住白后對 f7 的攻擊，同時出子，防守完成", "為日後推進 d4 做準備，爭取更多中心空間", "用馬吃回兵，馬同時佔據中心", "用馬吃回 d4 的兵，馬同時佔據中心", "急著"]) ok(all.includes(s), "應有：" + s);
  for (const s of ["限制自己 c8 的象", "出馬保護 f7，同時出子", "準備下一步 d4", "出子的同時奪回兵", "出子並奪回兵", "急着"]) ok(!all.includes(s), "不應再有：" + s);
  const italian = OPEN.ROUTES.filter(r => r.id.endsWith("italian"));
  eq(italian.length, 2);
  italian.forEach(r => ok(r.notes[r.moves.indexOf("c3")].includes("為日後推進 d4 做準備，爭取更多中心空間"), r.id + " 4.c3 句子"));
});

/* ---------- A4：「也可以」走法 ---------- */
test("開局「也可以」走法：每步最多 2 個；合法、唔係主線、係學習者嗰一步；Stockfish depth 14 勝率跌幅 < 0.03（儲存嘅驗證數字）", () => {
  let total = 0;
  for (const r of OPEN.ROUTES) {
    for (const k of Object.keys(r.alts || {})) {
      const ply = Number(k), list = r.alts[k];
      ok(ply < r.moves.length && (ply % 2 === 0) === (r.side === "w"), r.id + " 第 " + (ply + 1) + " 個半步要係學習者嘅一步");
      ok(list.length >= 1 && list.length <= 2, r.id + " 每步最多 2 個「也可以」");
      const g = new Chess(); r.moves.slice(0, ply).forEach(s => g.move(s));
      const main = uciOf(new Chess(g.fen()).move(r.moves[ply])), legal = new Set(g.moves({ verbose: true }).map(uciOf));
      list.forEach(a => {
        ok(legal.has(a.uci) && a.uci !== main, r.id + " 第 " + (ply + 1) + " 步 " + a.san + " 要合法而且唔係主線");
        eq(new Chess(g.fen()).move(a.uci.length === 5 ? { from: a.uci.slice(0, 2), to: a.uci.slice(2, 4), promotion: a.uci[4] } : { from: a.uci.slice(0, 2), to: a.uci.slice(2, 4) }).san, a.san);
        ok(a.drop < 0.03 && a.drop >= 0, r.id + " " + a.san + " 跌幅 " + a.drop);
        total++;
      });
    }
  }
  ok(total >= 20, "「也可以」走法總數：" + total);
  const src = fs.readFileSync(path.join(ROOT, "js/openings.js"), "utf8");
  ok(src.includes("也可以！") && src.includes("不過這條路線練習的是 ") && src.includes("請再走一次。"), "提示文字");
  const a0 = src.indexOf("else if (((route.alts"), a1 = src.indexOf("} else {", a0);
  ok(a0 > 0 && a1 > a0 && !src.slice(a0, a1).includes("mistakes++") && src.slice(a1).includes("mistakes++"), "「也可以」分支喺「走錯」之前判斷，內裡冇 mistakes++");
});

/* ---------- B：殘局資料 ---------- */
const blackToMove = fen => fen.replace(" w ", " b ");
function hangsAtStart(fen) {
  const gb = new Chess(blackToMove(fen));
  return gb.moves({ verbose: true }).some(m => { if (!(m.captured && m.piece === "k")) return false; const g2 = new Chess(blackToMove(fen)); g2.move(m); return !g2.isAttacked(m.to, "w"); });
}
function mateWithin(g, n) {
  for (const m of g.moves({ verbose: true })) {
    const c = new Chess(g.fen()); c.move(m);
    if (c.isCheckmate()) return true;
    if (n > 1 && !c.isGameOver() && c.moves({ verbose: true }).every(r => { const d = new Chess(c.fen()); d.move(r); return mateWithin(d, n - 1); })) return true;
  }
  return false;
}
test("殘局資料：4 個課題（后殺王、車殺王、雙車梯形殺、王兵對王），每個課題 6–8 題，3–5 步說明（書面語、完整句子），id 在儲存白名單內", () => {
  eq(EG_TOPICS.map(t => t.id), ["kqk", "krk", "k2rk", "kpk"]);
  eq(EG_TOPICS.map(t => t.title), ["后殺王", "車殺王", "雙車梯形殺", "王兵對王"]);
  for (const t of EG_TOPICS) {
    ok(t.positions.length >= 6 && t.positions.length <= 8, t.id + " 題數 " + t.positions.length);
    ok(t.steps.length >= 3 && t.steps.length <= 5, t.id + " 說明步數 " + t.steps.length);
    t.steps.forEach(s => ok(s.length > 10 && /[。？]$/.test(s), t.id + " 說明要係完整句子：" + s));
    t.positions.forEach((p, i) => { eq(p.id, t.id + "-" + (i + 1)); ok(State.ENDGAME_IDS.includes(p.id), p.id + " 要喺白名單"); });
  }
  eq(State.ENDGAME_IDS.length, 64);
});
test("殘局資料：每個局面合法、白先走、黑王冇被將軍、黑方有棋走（唔係一開始就逼和）、冇白子一開始就俾黑王白吃", () => {
  for (const t of EG_TOPICS) for (const p of t.positions) {
    const g = new Chess(p.fen);
    eq(g.turn(), "w", p.id + " 白先走");
    const bk = g.board().flat().find(x => x && x.type === "k" && x.color === "b");
    ok(!g.isAttacked(bk.square, "w"), p.id + " 黑王冇被將軍");
    ok(new Chess(blackToMove(p.fen)).moves().length > 0, p.id + " 黑方有棋走（冇一開始就逼和）");
    ok(!hangsAtStart(p.fen), p.id + " 冇白子一開始就俾黑王白吃");
    ok(g.moves().length > 0 && !g.isGameOver());
    const wp = g.board().flat().filter(x => x && x.color === "w" && x.type !== "k").map(x => x.type).sort().join("");
    const bp = g.board().flat().filter(x => x && x.color === "b" && x.type !== "k").length;
    eq(bp, 0, p.id + " 黑方只有王");
    eq(wp, t.id === "kqk" ? "q" : t.id === "krk" ? "r" : t.id === "k2rk" ? "rr" : "p", p.id + " 白方子力");
  }
});
test("殘局資料：殺王課題 shortest = 殘局庫將死步數 = Stockfish 將死步數；上限 = 2N + 5（最多 50）；由易到難（N 不減）；N ≤ 2 用 chess.js 窮舉重新驗證", () => {
  for (const t of EG_TOPICS.filter(x => x.task === "mate")) {
    let prev = 0;
    for (const p of t.positions) {
      eq(p.task, "mate"); eq(p.expect, "mate");
      eq(p.tb.category, "win"); eq(Math.ceil(p.tb.dtm / 2), p.shortest, p.id + " 殘局庫 DTM 同 N 一致");
      eq(p.sf.mate, p.shortest, p.id + " Stockfish 將死步數同 N 一致"); ok(p.sf.depth >= 20 || p.sf.ms >= 3000, p.id + " Stockfish 深度／時間 " + p.sf.depth + "／" + p.sf.ms);
      eq(p.cap, Math.min(50, p.shortest * 2 + 5), p.id + " 上限");
      ok(p.shortest >= prev, p.id + " 由易到難"); prev = p.shortest;
      ok(p.selfPlayMoves <= p.cap, p.id + " 自我對弈（提示線）步數 " + p.selfPlayMoves + " 喺上限內");
      if (p.shortest <= 2) {
        const g = new Chess(p.fen);
        ok(mateWithin(g, p.shortest), p.id + " 用 chess.js 窮舉：" + p.shortest + " 步內有將死");
        if (p.shortest === 2) ok(!mateWithin(g, 1), p.id + " 唔會一步將死");
      }
    }
  }
});
test("殘局資料：王兵對王——「贏」課題同「判斷」課題；預期結果同殘局庫、Stockfish 一致；兩種答案（能贏／和棋）都有", () => {
  const t = EG_TOPICS.find(x => x.id === "kpk");
  const kinds = {};
  for (const p of t.positions) {
    ok(["promote", "judge"].includes(p.task), p.id + " 課題");
    ok(["win", "draw"].includes(p.expect));
    eq(p.tb.category, p.expect, p.id + " 殘局庫結果同預期一致");
    if (p.expect === "win") ok(p.sf.mate > 0 || p.sf.cp >= CFG.ENDGAME.WIN_CP, p.id + " Stockfish 判斷白方贏：" + JSON.stringify(p.sf));
    else ok(p.sf.mate === null && Math.abs(p.sf.cp) <= 50, p.id + " Stockfish 判斷和棋：" + JSON.stringify(p.sf));
    if (p.task === "promote") { eq(p.expect, "win"); ok(p.shortest >= 1 && p.cap === Math.min(50, p.shortest * 2 + 5) && p.tip, p.id + " 升變步數／上限／提示"); }
    else ok(p.explain && p.explain.length > 10, p.id + " 判斷題要有解釋");
    kinds[p.task + ":" + p.expect] = (kinds[p.task + ":" + p.expect] || 0) + 1;
  }
  ok(kinds["promote:win"] >= 3 && kinds["judge:win"] >= 1 && kinds["judge:draw"] >= 1, "題型：" + JSON.stringify(kinds));
});

/* ---------- B：完成／失敗判斷、星星 ---------- */
const egCtx = (over) => Object.assign({ task: "mate", moves: 1, cap: 7, startMaterial: 1, sideJustMoved: "w", promoted: false }, over);
test("殘局判斷：將死＝成功；逼和＝失敗並顯示「逼和了！對方沒有棋可走，變成和棋。」；棋子被吃＝失敗；重複局面＝失敗", () => {
  const mate = new Chess("7k/6Q1/5K2/8/8/8/8/8 b - - 0 1");
  eq(mate.isCheckmate(), true); eq(EG.judge(mate, egCtx()).status, "success");
  const stale = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
  eq(stale.isStalemate(), true);
  eq(EG.judge(stale, egCtx()), { status: "fail", reason: "stalemate", text: "逼和了！對方沒有棋可走，變成和棋。" });
  const lost = new Chess("8/8/8/8/8/8/8/K1k5 w - - 0 1");
  const j = EG.judge(lost, egCtx({ sideJustMoved: "b" }));
  eq([j.status, j.reason, j.text], ["fail", "lost", "棋子被對方的王吃掉了，變成和棋。"]);
  eq(EG.judge(lost, egCtx({ sideJustMoved: "b", task: "promote" })).text, "兵被對方的王吃掉了，變成和棋。");
  const rep = new Chess("7k/8/5K2/8/8/8/8/6Q1 w - - 0 1");
  ["Qg2", "Kh7", "Qg1", "Kh8", "Qg2", "Kh7", "Qg1", "Kh8"].forEach(s => rep.move(s));
  eq(EG.judge(rep, egCtx({ sideJustMoved: "b" })).reason, "repeat");
});
test("殘局判斷：步數上限（超過就失敗，顯示步數）；未到上限繼續；升變交俾引擎判斷", () => {
  const g = new Chess("7k/8/5K2/8/8/8/8/6Q1 b - - 0 1");
  eq(EG.judge(g, egCtx({ moves: 7, cap: 7, sideJustMoved: "b" })), { status: "fail", reason: "cap", text: "超過步數上限（7 步），這次沒有成功。" });
  eq(EG.judge(g, egCtx({ moves: 6, cap: 7, sideJustMoved: "b" })).status, "continue");
  eq(EG.judge(g, egCtx({ moves: 7, cap: 7, sideJustMoved: "w" })).status, "continue", "白方剛走完第 7 步，要等黑方回應先判斷（可能剛好將死）");
  eq(EG.judge(g, egCtx({ task: "promote", promoted: true })).status, "promoted");
});
test("王兵對王升變判斷：升變後仍然贏＝成功；后即刻俾吃＝失敗（說明原因）；仍然和棋＝失敗", () => {
  const safe = new Chess("8/3Q4/8/3K4/8/8/8/k7 b - - 0 1");                     // 后有保護，黑王遠
  eq(EG.promotionVerdict(safe, { cp: -900, mate: null }), { win: true });
  eq(EG.promotionVerdict(safe, { cp: null, mate: -5 }), { win: true });
  eq(EG.promotionVerdict(safe, { cp: -299, mate: null }).win, false, "門檻 300");
  eq(EG.promotionVerdict(safe, { cp: -300, mate: null }).win, true);
  const hang = new Chess("1k6/1Q6/8/8/8/8/8/K7 b - - 0 1");                       // 后喺 b7，黑王 b8 可以吃，冇保護
  eq(EG.promotionVerdict(hang, { cp: 0, mate: null }), { win: false, text: "升變之後，后馬上被對方的王吃掉了，變成和棋。" });
  eq(EG.promotionVerdict(safe, { cp: 0, mate: null }), { win: false, text: "升變之後，局面仍然只是和棋。" });
  eq(EG.promotionVerdict(safe, { cp: null, mate: 3 }).win, false);
});
test("殘局星星：3 星＝冇用提示而且步數 <= 最短 + 3；2 星＝冇用提示、喺上限內完成；1 星＝用過提示完成；失敗 0 星", () => {
  const s = (hints, moves, shortest) => EG.stars({ success: true, hints, moves, shortest });
  eq(s(0, 2, 2), 3); eq(s(0, 5, 2), 3, "最短 + 3 仍然 3 星"); eq(s(0, 6, 2), 2); eq(s(1, 2, 2), 1); eq(s(3, 20, 2), 1);
  eq(EG.stars({ success: false, hints: 0, moves: 3, shortest: 3 }), 0);
  eq(EG.moveCap(1), 7); eq(EG.moveCap(10), 25); eq(EG.moveCap(15), 35); eq(EG.moveCap(24), 50); eq(EG.moveCap(40), 50, "上限最多 50");
  eq(CFG.ENDGAME, { CAP_MULT: 2, CAP_ADD: 5, CAP_MAX: 50, STAR3_EXTRA: 3, HINT_LIMIT: 3, DEFENDER: { depth: 14 }, HINT: { depth: 14 }, HOLD_LOSS_CP: 400, ROOK_DRAW_CP: 50, WIN_CP: 300 });
  ok(!("skill" in CFG.ENDGAME.DEFENDER) && !("elo" in CFG.ENDGAME.DEFENDER), "黑方用 Stockfish 全力（唔降低強度）");
});
test("殘局紀錄：applyRun 記錄嘗試／成功次數、最佳星數、最少步數；失敗唔會洗走最佳；totals 計星數", () => {
  let e = EG.applyRun(undefined, { success: true, stars: 2, moves: 9 });
  eq(e, { stars: 2, wins: 1, runs: 1, best: 9 });
  e = EG.applyRun(e, { success: false, stars: 0, moves: 0 }); eq(e, { stars: 2, wins: 1, runs: 2, best: 9 });
  e = EG.applyRun(e, { success: true, stars: 3, moves: 6 }); eq(e, { stars: 3, wins: 2, runs: 3, best: 6 });
  e = EG.applyRun(e, { success: true, stars: 1, moves: 12 }); eq(e, { stars: 3, wins: 3, runs: 4, best: 6 }, "較差成績唔會降低最佳");
  const t = EG.totals(EG_TOPICS, { pos: { "kqk-1": { stars: 3 }, "krk-2": { stars: 1 }, "kpk-1": { stars: 2 } } });
  eq(t.got, 6); eq(t.all, EG_TOPICS.reduce((a, x) => a + x.positions.length * 3, 0));
  eq(EG.totals(EG_TOPICS, { pos: {} }).got, 0);
});

/* ---------- C：儲存 ---------- */
test("儲存（endgames 欄位）：預設、白名單清洗（未知 id、多餘欄位刪走、夾範圍）、備份往返、冪等", () => {
  eq(State.defaultState().endgames, { pos: {} });
  const n = State.normalizeState({ endgames: { pos: { "kqk-1": { stars: 9, wins: 3, runs: 1, best: 12, junk: 1 }, "kqk-9": { stars: 1 }, "xxx-1": { stars: 3 }, "kpk-2": { stars: -2, wins: "a", runs: 5, best: 7 } }, extra: 1 }, evil: 1 }).endgames;
  eq(Object.keys(n), ["pos"]);
  eq(n.pos["kqk-1"], { stars: 3, wins: 3, runs: 3, best: 12 }, "星數夾到 3；runs 不少於 wins");
  eq(n.pos["kpk-2"], { stars: 0, wins: 0, runs: 5, best: 7 });
  ok(!("kqk-9" in n.pos) && !("xxx-1" in n.pos), "未登記 id 刪走");
  eq(State.normalizeState({ endgames: "x" }).endgames, { pos: {} });
  eq(State.normalizeState({ endgames: { pos: [] } }).endgames, { pos: {} });
  const s = State.normalizeState({ endgames: { pos: { "k2rk-3": { stars: 2, wins: 4, runs: 6, best: 5 }, "kpk-1": { stars: 3, wins: 1, runs: 1, best: 0 } } } });
  eq(State.parseBackup(State.exportBackup(s)), s, "備份往返");
  eq(State.normalizeState(s), s, "冪等");
  eq(Object.keys(State.STATE_FIELDS).sort(), ["backup", "daily", "endgames", "lessons", "mygames", "onboarding", "openings", "otb", "play", "playLevel", "playSetup", "puzzles", "rank", "records", "settings", "streak", "three", "tournament", "version"]);
});
test("殘局頁面：endgames.html 引用檔案齊全（config、logic、data 次序正確）；首頁「殘局」入口顯示真實星數；殘局資料 id 全部可儲存", () => {
  const h = fs.readFileSync(path.join(ROOT, "endgames.html"), "utf8");
  for (const f of ["js/config.js", "js/engine.js", "js/engine-manager.js", "js/endgames-logic.js", "data/endgames.js", "js/endgames.js", "js/state.js"]) ok(h.includes(f), "endgames.html 應引用 " + f);
  ok(h.indexOf("js/config.js") < h.indexOf("js/endgames-logic.js"), "config.js 要喺 endgames-logic.js 之前");
  const idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  for (const f of ["js/config.js", "data/endgames.js", "js/endgames-logic.js"]) ok(idx.includes(f), "index.html 應引用 " + f);
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(home.includes("EndgamesLogic.totals") && home.includes("已取得 ") && home.includes(" 星"), "首頁用真實星數");
  const mods = require(path.join(ROOT, "js/modules.js"));
  eq(mods.find(m => m.name.startsWith("殘局")).href, "endgames.html");
  const js = fs.readFileSync(path.join(ROOT, "js/endgames.js"), "utf8");
  ok(js.includes("CFG.HINT_LIMIT") && js.includes("CFG.DEFENDER") && js.includes("CFG.HINT"), "引擎設定來自 config.ENDGAME");
  ok(js.includes("白方能贏") && js.includes("只能和棋") && js.includes("判斷：這局面能贏嗎？") && js.includes("白方贏：把兵升變為后"), "王兵對王兩種課題文字");
});

/* ======================= 第 6 階段（稱號、每日任務、週報、備份、我的對局）新增測試 ======================= */
const DAILY = require(path.join(ROOT, "js/daily.js"));
const RPT = require(path.join(ROOT, "js/report-logic.js"));
const MGL = require(path.join(ROOT, "js/mygames-logic.js"));
const EGD6 = require(path.join(ROOT, "data/endgames.js"));
const dt = (y, m, d, h, mi) => new Date(y, m - 1, d, h || 12, mi || 0);

/* ---------- A：車殺王說明卡 ---------- */
test("車殺王說明卡第 3 點已改為新句子，舊句子不再出現；其他說明卡不變（5 點）", () => {
  const krk = EGD6.TOPICS.find(t => t.id === "krk");
  eq(krk.steps.length, 5);
  eq(krk.steps[2], "兩個王面對面（中間隔一格，叫做「對王」）時，輪到你走就用車將軍，對方的王只能後退一行。");
  ok(!JSON.stringify(EGD6).includes("輪到對方走棋時，對方的王只能後退或讓開"), "舊句子不應再出現");
});

/* ---------- B：稱號 ---------- */
function mkState(o) {
  const s = State.defaultState();
  s.puzzles.rating = o.puzzle === undefined ? 700 : o.puzzle; s.playLevel = o.play === undefined ? 3 : o.play;
  const ids = State.OPENING_ROUTE_IDS;
  ids.forEach((id, i) => { s.openings.routes[id].mastered = i < (o.routes || 0); });
  if (o.rank !== undefined) s.rank.index = o.rank;
  return s;
}
const titleOf = (o) => DAILY.titleInfo(mkState(o), { stars: o.stars || 0 }).index;
test("稱號條件（config.TITLES）同指令完全一致：6 個稱號、各級數字", () => {
  eq(CFG.TITLES.NAMES, ["入門棋手", "俱樂部棋手", "候選大師", "國際棋聯大師", "國際大師", "特級大師"]);
  eq(CFG.TITLES.REQ[1], { mode: "any", conds: { puzzle: 800, play: 4 } });
  eq(CFG.TITLES.REQ[2], { mode: "all", conds: { puzzle: 950, play: 5 } });
  eq(CFG.TITLES.REQ[3], { mode: "all", conds: { puzzle: 1100, play: 6, stars: 75 } });
  eq(CFG.TITLES.REQ[4], { mode: "all", conds: { puzzle: 1250, play: 7, routes: 8 } });
  eq(CFG.TITLES.REQ[5], { mode: "all", conds: { puzzle: 1400, play: 8, stars: 125 } });
});
test("稱號計算：每個門檻上下（俱樂部：謎題分 800 或電腦第 4 級；其餘要全部達成；逐級取得）", () => {
  eq(titleOf({}), 0);
  eq(titleOf({ puzzle: 799, play: 3 }), 0); eq(titleOf({ puzzle: 800 }), 1); eq(titleOf({ puzzle: 700, play: 4 }), 1, "電腦第 4 級也可以");
  eq(titleOf({ puzzle: 949, play: 5 }), 1); eq(titleOf({ puzzle: 950, play: 4 }), 1); eq(titleOf({ puzzle: 950, play: 5 }), 2);
  eq(titleOf({ puzzle: 1100, play: 6, stars: 74 }), 2); eq(titleOf({ puzzle: 1099, play: 6, stars: 75 }), 2); eq(titleOf({ puzzle: 1100, play: 5, stars: 75 }), 2);
  eq(titleOf({ puzzle: 1100, play: 6, stars: 75 }), 3);
  eq(titleOf({ puzzle: 1250, play: 7, routes: 7, stars: 75 }), 3); eq(titleOf({ puzzle: 1249, play: 7, routes: 8, stars: 75 }), 3); eq(titleOf({ puzzle: 1250, play: 6, routes: 8, stars: 75 }), 3);
  eq(titleOf({ puzzle: 1250, play: 7, routes: 8, stars: 75 }), 4);
  eq(titleOf({ puzzle: 1400, play: 8, routes: 8, stars: 124 }), 4); eq(titleOf({ puzzle: 1399, play: 8, routes: 8, stars: 125 }), 4); eq(titleOf({ puzzle: 1400, play: 7, routes: 8, stars: 125 }), 4);
  eq(titleOf({ puzzle: 1400, play: 8, routes: 8, stars: 125 }), 5);
  eq(titleOf({ puzzle: 1400, play: 8, routes: 7, stars: 125 }), 3, "要逐級取得：未達國際大師（路線不足），特級大師唔會跳級");
  eq(DAILY.titleInfo(mkState({ puzzle: 1400, play: 8, routes: 9, stars: 153 }), { stars: 153 }).next, null, "最高級冇下一級");
});
test("稱號卡進度：每個條件有「現值 / 目標」（例如謎題分 812 / 950）；俱樂部條件係任一項", () => {
  const s = mkState({ puzzle: 812, play: 5, rank: 1 });
  const i = DAILY.titleInfo(s, { stars: 12 });
  eq(i.index, 1); eq(i.name, "俱樂部棋手"); eq(i.next.name, "候選大師"); eq(i.next.mode, "all");
  eq(i.next.conds.map(c => c.label + " " + c.have + " / " + c.need), ["謎題分 812 / 950", "電腦級別 5 / 5"]);
  eq(i.next.conds.map(c => c.ok), [false, true]);
  const i0 = DAILY.titleInfo(mkState({}), { stars: 0 });
  eq(i0.next.mode, "any"); eq(i0.next.conds.map(c => c.label + " " + c.have + " / " + c.need), ["謎題分 700 / 800", "電腦級別 3 / 4"]);
  const i3 = DAILY.titleInfo(mkState({ puzzle: 1100, play: 6, stars: 75 }), { stars: 75 });
  eq(i3.next.conds.map(c => c.label + " " + c.have + " / " + c.need), ["謎題分 1100 / 1250", "電腦級別 6 / 7", "已掌握開局路線 0 / 8"]);
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8"), idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  ok(home.includes("App 內稱號，與國際棋聯正式稱號無關") && home.includes('class: "muted fine"'), "稱號卡有註明");
  ok(/\.fine \{[^}]*font-size:\s*13px/.test(fs.readFileSync(path.join(ROOT, "css/theme.css"), "utf8")), "註明字體 13px（不細過 13px）");
  ok(idx.includes('id="title-card"') && idx.includes('id="daily-card"'));
});
test("升稱號恭喜只出一次：高過「最高已恭喜稱號」先恭喜；標記後唔再出；唔會降低；rank 欄位係唯一新增嘅稱號儲存", () => {
  const s = mkState({ puzzle: 950, play: 5 });                       // 候選大師（2）
  eq(DAILY.titleCongrats(s, { stars: 0 }), 2);
  DAILY.markCongratulated(s, 2);
  eq(DAILY.titleCongrats(s, { stars: 0 }), null, "已恭喜過");
  DAILY.markCongratulated(s, 1); eq(s.rank.index, 2, "唔會降低");
  const s2 = State.normalizeState(JSON.parse(JSON.stringify(s)));
  eq(DAILY.titleCongrats(s2, { stars: 0 }), null, "儲存再載入之後都唔會再恭喜");
  s2.puzzles.rating = 1100; s2.playLevel = 6;
  eq(DAILY.titleCongrats(s2, { stars: 75 }), 3, "再升級先再恭喜");
  eq(DAILY.titleCongrats(mkState({}), { stars: 0 }), null, "入門棋手冇恭喜");
  eq(State.defaultState().rank, { index: 0, xp: 0 });
});

/* ---------- C：每日任務、連續日數 ---------- */
test("每日任務：謎題 5 題 + 1 個小練習；星期一、三、五、日加「對電腦下一局」；其他日子唔顯示", () => {
  eq(CFG.DAILY, { PUZZLES: 5, PLAY_DAYS: [0, 1, 3, 5], KEEP_DAYS: 60, IDLE_MS: 120000 });
  const names = { 23: "一", 24: "二", 25: "三", 26: "四", 27: "五", 28: "六", 29: "日" };
  for (let d = 23; d <= 29; d++) {
    const st = DAILY.status(State.defaultState(), dt(2026, 11, d));
    const needPlay = [23, 25, 27, 29].includes(d);
    eq(st.items.map(i => i.id), needPlay ? ["puzzles", "mini", "play"] : ["puzzles", "mini"], "星期" + names[d]);
  }
  const s = State.defaultState(), tue = dt(2026, 11, 24);
  for (let i = 0; i < 4; i++) DAILY.apply(s, "puzzle", { ok: i % 2 === 0, delta: 3 }, tue);
  eq(DAILY.status(s, tue).items.find(i => i.id === "puzzles").have, 4);
  eq(DAILY.status(s, tue).done, false);
  DAILY.apply(s, "mini", {}, tue); eq(DAILY.status(s, tue).done, false, "謎題未夠 5 題");
  const r = DAILY.apply(s, "puzzle", { ok: true, delta: 3 }, tue);
  eq([r.done, r.newlyDone], [true, true], "星期二：5 題 + 小練習就完成（唔使對局）");
  ok(DAILY.status(s, tue).items.every(i => i.ok));
  const mon = dt(2026, 11, 23), s2 = State.defaultState();
  for (let i = 0; i < 5; i++) DAILY.apply(s2, "puzzle", { ok: true, delta: 0 }, mon);
  DAILY.apply(s2, "mini", {}, mon);
  eq(DAILY.status(s2, mon).done, false, "星期一要對局先完成");
  eq(DAILY.apply(s2, "play", { result: "loss" }, mon).newlyDone, true, "輸咗都算下咗一局");
});
test("每日任務：任何一種小練習都計（三問、小遊戲、殘局、開局）；每日紀錄記錄勝和負、謎題分變化、殘局新增星數", () => {
  const d = dt(2026, 11, 24), s = State.defaultState();
  DAILY.apply(s, "mini", {}, d);                                       // 例如三問一輪／小遊戲／殘局一題／開局路線一次，全部經同一個 "mini"
  DAILY.apply(s, "eg", { gain: 2 }, d); DAILY.apply(s, "eg", { gain: -5 }, d);
  DAILY.apply(s, "play", { result: "win" }, d); DAILY.apply(s, "play", { result: "draw" }, d); DAILY.apply(s, "play", { result: "loss" }, d);
  DAILY.apply(s, "puzzle", { ok: true, delta: 8 }, d); DAILY.apply(s, "puzzle", { ok: false, delta: -6 }, d);
  eq(s.daily.days["2026-11-24"], { puz: 2, puzOk: 1, pdelta: 2, mini: 1, w: 1, d: 1, l: 1, eg: 2, sec: 0, done: false });
  let threw = false; try { DAILY.apply(s, "nope", {}, d); } catch (e) { threw = true; } ok(threw, "未登記活動會拋錯");
  for (const f of ["js/game-check.js", "js/game-mate1.js", "js/game-maze.js", "js/game-pawnwar.js", "js/three.js", "js/openings.js", "js/endgames.js"]) ok(fs.readFileSync(path.join(ROOT, f), "utf8").includes('CO.Activity.log("mini")'), f + " 要記錄小練習");
  ok(fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8").includes('CO.Activity.log("play"') && fs.readFileSync(path.join(ROOT, "js/puzzles.js"), "utf8").includes('CO.Activity.log("puzzle"'));
});
test("每日任務跨午夜：23:59 同 00:01 係兩個日子，各自計算；日期用本機時間", () => {
  const s = State.defaultState();
  DAILY.apply(s, "puzzle", { ok: true, delta: 0 }, dt(2026, 11, 24, 23, 59));
  DAILY.apply(s, "puzzle", { ok: true, delta: 0 }, dt(2026, 11, 25, 0, 1));
  eq(Object.keys(s.daily.days).sort(), ["2026-11-24", "2026-11-25"]);
  eq(DAILY.status(s, dt(2026, 11, 25, 0, 30)).items[0].have, 1, "新一日重新由 0 計（只有 00:01 嗰題）");
  eq(DAILY.status(s, dt(2026, 11, 24, 23, 59)).items[0].have, 1);
  eq(DAILY.dateKey(new Date(2026, 0, 5, 0, 0, 1)), "2026-01-05"); eq(DAILY.dateKey(new Date(2026, 11, 31, 23, 59, 59)), "2026-12-31");
  eq(DAILY.dateKey(DAILY.addDays(dt(2026, 12, 31), 1)), "2027-01-01"); eq(DAILY.dateKey(DAILY.addDays(dt(2026, 3, 1), -1)), "2026-02-28");
});
test("連續日數：連續完成 +1；隔一日冇完成重新計；同日重複完成唔重複計；顯示用「今日或昨日」先算", () => {
  const s = State.defaultState();
  const finish = d => { for (let i = 0; i < 5; i++) DAILY.apply(s, "puzzle", { ok: true, delta: 0 }, d); return DAILY.apply(s, "mini", {}, d); };
  const tue = dt(2026, 11, 24), wed = dt(2026, 11, 25), thu = dt(2026, 11, 26);
  // 避開要求對局嘅日子：星期二、四（星期三要對局）
  eq(finish(tue).newlyDone, true); eq(s.streak, { count: 1, lastDay: "2026-11-24" });
  DAILY.apply(s, "mini", {}, tue); eq(s.streak.count, 1, "同日再做唔會重複計");
  for (let i = 0; i < 5; i++) DAILY.apply(s, "puzzle", { ok: true, delta: 0 }, wed); DAILY.apply(s, "mini", {}, wed);
  eq(DAILY.status(s, wed).done, false, "星期三未對局");
  DAILY.apply(s, "play", { result: "win" }, wed); eq(s.streak, { count: 2, lastDay: "2026-11-25" }, "連續第二日");
  eq(DAILY.streakNow(s, thu), 2, "昨日完成，今日未做：仍然顯示 2");
  eq(DAILY.streakNow(s, dt(2026, 11, 27)), 0, "隔咗一日（星期四冇完成）：顯示 0");
  finish(dt(2026, 11, 28));                                            // 星期六完成（唔使對局）
  eq(s.streak, { count: 1, lastDay: "2026-11-28" }, "中斷之後重新計");
  eq(DAILY.streakNow(State.defaultState(), tue), 0);
});
test("每日紀錄只保留最近 60 日（apply 同儲存清洗都會裁剪；60 同 config 一致）", () => {
  eq(State.DAILY_KEEP, CFG.DAILY.KEEP_DAYS); eq(CFG.DAILY.KEEP_DAYS, 60);
  const s = State.defaultState();
  for (let i = 0; i < 75; i++) DAILY.apply(s, "mini", {}, DAILY.addDays(dt(2026, 9, 1), i));
  const keys = Object.keys(s.daily.days).sort();
  eq(keys.length, 60); eq(keys[59], DAILY.dateKey(DAILY.addDays(dt(2026, 9, 1), 74))); eq(keys[0], DAILY.dateKey(DAILY.addDays(dt(2026, 9, 1), 15)));
  const raw = { daily: { days: {} } };
  for (let i = 0; i < 90; i++) raw.daily.days[DAILY.dateKey(DAILY.addDays(dt(2026, 6, 1), i))] = { puz: 1 };
  const n = State.normalizeState(raw).daily.days;
  eq(Object.keys(n).length, 60); ok(!("2026-06-01" in n) && ("2026-08-29" in n));
  eq(Object.keys(State.normalizeState({ daily: { days: { "bad": { puz: 1 }, "2026-13": { puz: 1 }, "2026-11-01": { puz: 2, puzOk: 9, sec: 999999, junk: 1 } } } }).daily.days), ["2026-11-01"]);
  eq(State.normalizeState({ daily: { days: { "2026-11-01": { puz: 2, puzOk: 9, sec: 999999, junk: 1 } } } }).daily.days["2026-11-01"], { puz: 2, puzOk: 2, pdelta: 0, mini: 0, w: 0, d: 0, l: 0, eg: 0, sec: 86400, done: false });
});

/* ---------- D：練習時間 ---------- */
test("練習時間：只計前景而且有操作；停 2 分鐘冇操作就停止計；背景唔計；回到前景要再有操作", () => {
  const tr = DAILY.createTracker(120000);
  tr.activity(0);
  for (let t = 10000; t <= 300000; t += 10000) tr.tick(t);
  eq(tr.takeSeconds(), 120, "只計操作後 2 分鐘");
  tr.activity(300000);
  for (let t = 310000; t <= 360000; t += 10000) tr.tick(t);
  eq(tr.takeSeconds(), 60);
  tr.activity(360000); tr.visibility(380000, false);                   // 20 秒後切去背景
  for (let t = 390000; t <= 600000; t += 10000) tr.tick(t);
  eq(tr.takeSeconds(), 20, "背景時間唔計（之前 20 秒前景有計）");
  tr.visibility(600000, true); tr.activity(600000);
  for (let t = 610000; t <= 640000; t += 10000) tr.tick(t);
  eq(tr.takeSeconds(), 40);
  const t2 = DAILY.createTracker(120000);
  for (let t = 0; t <= 100000; t += 10000) t2.tick(t);
  eq(t2.takeSeconds(), 0, "完全冇操作就唔計");
  t2.activity(100000); t2.activity(150000); t2.activity(200000);
  for (let t = 210000; t <= 400000; t += 10000) t2.tick(t);
  eq(t2.takeSeconds(), 200 - 100 + 120, "持續操作期間全部計，最後一次操作後再計 2 分鐘");
  ok(CFG.DAILY.IDLE_MS === 120000);
  const act = fs.readFileSync(path.join(ROOT, "js/activity.js"), "utf8");
  ok(act.includes("visibilitychange") && act.includes("pagehide") && act.includes("IDLE_MS") && act.includes("pointerdown") && act.includes("keydown"), "瀏覽器端有監聽前景／離開／操作");
});

/* ---------- 週報 ---------- */
test("家長週報：任務完成格仔、連續日數、練習分鐘、謎題題數／正確率／謎題分變化、大錯比較、殘局／開局／錯題本；總結只講數字", () => {
  const s = State.defaultState(), today = dt(2026, 11, 29);   // 星期日
  const put = (k, o) => { s.daily.days[k] = Object.assign(DAILY.emptyDay(), o); };
  put("2026-11-22", { puz: 5, puzOk: 3, pdelta: 10, mini: 1, w: 1, sec: 600, done: true });       // 7 日之前（唔計，第 8 日）
  put("2026-11-23", { puz: 5, puzOk: 4, pdelta: 12, mini: 1, w: 1, sec: 1200, done: true });
  put("2026-11-24", { puz: 6, puzOk: 3, pdelta: -4, mini: 1, sec: 590, done: true, eg: 3 });
  put("2026-11-26", { puz: 2, puzOk: 1, pdelta: 0, sec: 30 });
  put("2026-11-27", { puz: 5, puzOk: 5, pdelta: 28, mini: 2, d: 1, l: 1, sec: 1800, done: true, eg: 2 });
  s.streak = { count: 3, lastDay: "2026-11-28" };
  s.puzzles.rating = 746; s.playLevel = 4;
  s.openings.routes["w-italian"].mastered = true; s.openings.routes["b-scholar"].mastered = true;
  s.puzzles.wrong = [{ id: "aaaaa", r: 700, streak: 0 }, { id: "bbbbb", r: 800, streak: 1 }];
  s.play.recent = [{ date: "2026-11-28", level: 3, color: "w", result: "loss", reason: "resign", pgn: "", blunders: 4, plies: 30 }, { date: "2026-11-25", level: 3, color: "w", result: "win", reason: "checkmate", pgn: "", blunders: 1, plies: 30 },
    { date: "2026-11-24", level: 3, color: "w", result: "win", reason: "checkmate", pgn: "", blunders: null, plies: 30 }, { date: "2026-11-20", level: 3, color: "w", result: "win", reason: "checkmate", pgn: "", blunders: 6, plies: 30 },
    { date: "2026-11-10", level: 3, color: "w", result: "win", reason: "checkmate", pgn: "", blunders: 9, plies: 30 }];
  const r = RPT.build(s, today, { stars: 12, starsAll: 84 });
  eq(r.days.map(d => d.key), ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]);
  eq(r.days.map(d => d.done), [true, true, false, false, true, false, false]); eq(r.doneDays, 3);
  eq(r.days.map(d => d.minutes), [20, 10, 0, 1, 30, 0, 0]); eq(r.minutesTotal, Math.round((1200 + 590 + 30 + 1800) / 60));
  eq(r.days[6].today, true); eq(r.days[0].weekday, "一"); eq(r.days[6].weekday, "日");
  eq(r.streak, 3);
  eq([r.puzzles.count, r.puzzles.ok, r.puzzles.accuracy, r.puzzles.change, r.puzzles.ratingNow, r.puzzles.ratingBefore], [18, 13, 72, 36, 746, 710], "11/22 唔計；pdelta 12 − 4 + 0 + 28 = 36");
  eq([r.play.w, r.play.d, r.play.l, r.play.level], [1, 1, 1, 4]);
  eq(r.play.avgBlunders, { avg: 2.5, games: 2 }, "本週只計已檢討（blunders 不是 null）嘅 11/23–11/29 對局"); eq(r.play.prevAvgBlunders, { avg: 6, games: 1 }, "上一個 7 日 11/16–11/22");
  eq([r.endgames.gained, r.endgames.stars, r.endgames.starsAll], [5, 12, 84]); eq([r.openings.mastered, r.openings.total], [2, 16]); eq(r.wrongBook, 2);
  eq(r.summary, "本週完成任務 3 天，練習 60 分鐘，做了 18 題謎題（正確率 72%），謎題分上升 36 分。");
  ok(!/很好|加油|不錯|可惜|希望|建議|應該|太少|太多/.test(r.summary), "總結只講數字事實，唔作評語");
  eq(RPT.build(State.defaultState(), today, {}).summary, "本週完成任務 0 天。", "冇資料：只講 0 天，唔作評語");
  const down = State.defaultState(); down.daily.days["2026-11-29"] = Object.assign(DAILY.emptyDay(), { puz: 3, puzOk: 1, pdelta: -9, sec: 120 });
  eq(RPT.build(down, today, {}).summary, "本週完成任務 0 天，練習 2 分鐘，做了 3 題謎題（正確率 33%），謎題分下降 9 分。");
  const html = fs.readFileSync(path.join(ROOT, "report.html"), "utf8") + fs.readFileSync(path.join(ROOT, "js/report.js"), "utf8");
  for (const f of ["js/report-logic.js", "js/report.js", "js/daily.js"]) ok(html.includes(f), "report.html 引用 " + f);
  ok(fs.readFileSync(path.join(ROOT, "index.html"), "utf8").includes('href="report.html"'), "首頁頁底有「家長週報」入口");
});

/* ---------- E：備份與還原 ---------- */
test("備份：匯出帶版本號、用 normalizeState 處理；匯入往返一致（包括 daily、mygames、endgames）；檔名帶日期", () => {
  const s = State.normalizeState({ puzzles: { rating: 888 }, playLevel: 5, daily: { days: { "2026-11-24": { puz: 5, sec: 300, done: true } } }, rank: { index: 2, xp: 0 },
    endgames: { pos: { "kqk-1": { stars: 3, wins: 1, runs: 1, best: 2 } } }, mygames: { user: "someone", puzzles: [{ id: "mabc123", fen: "8/8/8/8/8/8/8/K1k5 w - - 0 1", best: "a1a2", bestSan: "Ka2", cp: 50, side: "w", date: "2026-11-20" }], recent: [] } });
  const text = State.exportBackup(s, new Date(2026, 10, 27, 10, 0));
  const obj = JSON.parse(text);
  eq([obj.app, obj.version, typeof obj.exportedAt], ["chessops", State.SCHEMA_VERSION, "string"]); eq(State.SCHEMA_VERSION, 2);
  eq(State.parseBackup(text), s, "往返一致");
  eq(State.parseBackup(State.exportBackup({ puzzles: { rating: 99999 }, evil: 1 })).puzzles.rating, 3000, "匯出經過 normalizeState");
  eq(State.backupFileName(new Date(2026, 10, 5)), "chessops-backup-2026-11-05.json"); eq(State.backupFileName(new Date(2027, 0, 31)), "chessops-backup-2027-01-31.json");
  eq(State.sizeBytes("abc"), 3); eq(State.sizeBytes("棋"), 3, "UTF-8：中文 3 位元組");
  const kb = State.sizeBytes(JSON.stringify(State.defaultState()));
  ok(kb > 200 && kb < 4000, "預設資料大小 " + kb);
});
test("匯入備份：格式或版本不對會拋出清楚原因（書面語）而且唔會寫入；舊／缺欄位資料補預設值", () => {
  const good = JSON.parse(State.exportBackup(State.defaultState()));
  const bad = (v, re) => { let msg = ""; try { State.parseBackup(typeof v === "string" ? v : JSON.stringify(v)); } catch (e) { msg = e.message; } ok(re.test(msg), "應拒絕並說明：" + re + " 得到：" + msg); };
  bad("", /沒有內容/); bad("   ", /沒有內容/); bad("{不是 json", /不是有效的 JSON/);
  bad({ version: 2, state: {} }, /不是「國際象棋 Ops」的備份/); bad(Object.assign({}, good, { app: "other" }), /不是「國際象棋 Ops」的備份/); bad([1, 2], /不是「國際象棋 Ops」的備份/);
  bad(Object.assign({}, good, { version: undefined }), /沒有有效的版本號/); bad(Object.assign({}, good, { version: "2" }), /沒有有效的版本號/); bad(Object.assign({}, good, { version: 1.5 }), /沒有有效的版本號/); bad(Object.assign({}, good, { version: 0 }), /沒有有效的版本號/);
  bad(Object.assign({}, good, { version: 99 }), /較新的版本（版本 99）/);
  bad(Object.assign({}, good, { state: null }), /沒有資料/); bad(Object.assign({}, good, { state: [] }), /沒有資料/);
  bad("x".repeat(3000001), /太大/);
  const old = State.parseBackup(JSON.stringify({ app: "chessops", version: 1, state: { puzzles: { rating: 900 } } }));
  eq(old.puzzles.rating, 900); eq(old.daily, { days: {} }); eq(old.mygames, { user: "", puzzles: [], recent: [] }, "版本 1 備份：新欄位補預設值");
  eq(State.parseBackup(JSON.stringify({ app: "chessops", version: 2, state: { junk: 1, playLevel: 99 } })).playLevel, 8, "經 normalizeState 清洗");
  const src = fs.readFileSync(path.join(ROOT, "js/settings.js"), "utf8");
  const iParse = src.indexOf("State.parseBackup"), iDlg = src.indexOf("Dialog.show", iParse), iSave = src.indexOf("State.saveState(parsed)");
  ok(iParse > 0 && iDlg > iParse && iSave > iDlg, "先檢查格式 → App 內對話框確認 → 先寫入");
  ok(src.includes("會覆蓋這部裝置上的現有紀錄") && src.includes('catch (e) { say("無法匯入：" + e.message') && !/\balert\(|\bconfirm\(/.test(src), "確認文字、錯誤顯示原因、唔用 alert／confirm");
  ok(src.includes("navigator.clipboard") && src.includes("State.backupFileName") && src.includes("a.download") && src.includes("State.storedBytes"), "匯出下載、複製後備、顯示資料大小");
  const html = fs.readFileSync(path.join(ROOT, "settings.html"), "utf8");
  for (const id of ["export", "copy-backup", "import-file", "import-text", "import-go", "data-size"]) ok(html.includes('id="' + id + '"'), "settings.html 有 #" + id);
});

/* ---------- F：我的對局 ---------- */
const mkGame = (o) => Object.assign({ url: "https://www.chess.com/game/live/1", pgn: '[Event "Live Chess"]\n\n1. e4 e5 1-0', time_class: "rapid", rules: "chess", end_time: Math.floor(Date.UTC(2026, 10, 20) / 1000), uuid: "u1",
  white: { username: "Kid_User", result: "win" }, black: { username: "Other", result: "resigned" } }, o);
test("我的對局：篩選（最近 30 日、只取中速棋同快棋、標準規則、有 PGN、最多 20 局、最新優先）；顏色同結果判斷", () => {
  eq(CFG.MYGAMES, { MAX_GAMES: 20, DAYS: 30, TIME_CLASSES: ["rapid", "blitz"], MAX_PUZZLES: 50, ACCEPT_DROP: 0.05, RECENT: 5 });
  const now = Date.UTC(2026, 10, 27), day = 86400;
  const games = [
    mkGame({ uuid: "a", end_time: now / 1000 - 1 * day }),                                  // 合格（執白，贏）
    mkGame({ uuid: "b", time_class: "blitz", end_time: now / 1000 - 2 * day, white: { username: "Other", result: "checkmated" }, black: { username: "kid_user", result: "win" } }),   // 執黑，贏（用戶名大細楷唔同）
    mkGame({ uuid: "c", time_class: "bullet" }), mkGame({ uuid: "d", time_class: "daily" }),      // 唔取
    mkGame({ uuid: "e", rules: "chess960" }), mkGame({ uuid: "f", pgn: undefined }),              // 唔取
    mkGame({ uuid: "g", end_time: now / 1000 - 31 * day }),                                       // 超過 30 日
    mkGame({ uuid: "h", white: { username: "A", result: "win" }, black: { username: "B", result: "x" } }),   // 唔係呢個用戶
    mkGame({ uuid: "i", end_time: now / 1000 - 3 * day, white: { username: "Kid_User", result: "timeout" }, black: { username: "Other", result: "win" } }),   // 輸（超時）
    mkGame({ uuid: "j", end_time: now / 1000 - 4 * day, white: { username: "Kid_User", result: "agreed" }, black: { username: "Other", result: "agreed" } })   // 和
  ];
  const out = MGL.filterGames(games, "Kid_User", now);
  eq(out.map(g => g.id), ["a", "b", "i", "j"], "最新優先，其他全部過濾");
  eq(out.map(g => g.color), ["w", "b", "w", "w"]); eq(out.map(g => g.result), ["win", "win", "loss", "draw"]); eq(out[1].opp, "Other"); eq(out[0].tc, "rapid");
  const many = []; for (let i = 0; i < 30; i++) many.push(mkGame({ uuid: "m" + i, end_time: now / 1000 - i * 3600 }));
  const lim = MGL.filterGames(many, "Kid_User", now); eq(lim.length, 20); eq(lim[0].id, "m0");
  eq(MGL.cleanUser(" Kid_User "), "Kid_User"); eq(MGL.cleanUser("ab"), ""); eq(MGL.cleanUser("a b c"), ""); eq(MGL.cleanUser("x".repeat(26)), "");
  eq(MGL.archivesUrl("Kid_User"), "https://api.chess.com/pub/player/kid_user/games/archives");
});
test("我的對局：PGN 解析（chess.com 格式含標籤同時間註解）、判斷執邊方；特殊局面／變體／太短會拒絕；貼上多局可以切開", () => {
  const g = new Chess(); ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"].forEach(s => g.move(s));
  g.setHeader("White", "Kid_User"); g.setHeader("Black", "Rival"); g.setHeader("Result", "0-1"); g.setHeader("UTCDate", "2026.11.20");
  const pgn = g.pgn().replace("1. e4", "1. e4 {[%clk 0:09:58.9]}");
  const r = MGL.parsePgn(Chess, pgn, "kid_user");
  eq(r.ucis, ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"]); eq([r.color, r.result, r.date, r.white, r.black], ["w", "loss", "2026-11-20", "Kid_User", "Rival"]);
  eq(MGL.parsePgn(Chess, pgn, "rival").color, "b"); eq(MGL.parsePgn(Chess, pgn, "rival").result, "win"); eq(MGL.parsePgn(Chess, pgn, "").color, null, "對唔到用戶名：由用戶揀");
  const rejects = (p, re) => { let m = ""; try { MGL.parsePgn(Chess, p, "x"); } catch (e) { m = e.message; } ok(re.test(m), "應拒絕：" + m); };
  rejects('[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"]\n\n1. Ka2 Kd2', /特殊局面/); rejects('[Variant "Chess960"]\n\n1. e4 e5', /變體/); rejects("1. e4", /步數太少|PGN 格式/); rejects("垃圾文字", /PGN/);
  const two = pgn + "\n\n" + pgn.replace("Rival", "Second");
  eq(MGL.splitPgns(two).length, 2); eq(MGL.splitPgns("").length, 0);
});
test("我的謎題：由大錯產生（局面＝走錯之前、答案＝引擎最佳步）；最多 50 題；重複唔加；移除；其他走法勝率跌幅 < 0.05 當啱", async () => {
  // 假分析器：黑方 2…Nf6?? 錯過 Qh4#
  const ucis = ["f2f3", "e7e5", "g2g4", "g8f6"];
  const analyze = async fen => fen.startsWith("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b") ? { cp: null, mate: 1, best: "d8h4" } : { cp: 0, mate: null, best: "a2a3" };
  const res = await RV.reviewGame(Chess, ucis, "b", analyze, {});
  const bl = res.moves.find(m => m.cls === "blunder");
  ok(bl, "有大錯"); eq(bl.reason, "missedMate");
  const p = MGL.puzzleFromMove(bl, "b", "2026-11-20");
  ok(/^m[0-9a-z]{4,12}$/.test(p.id), "id 格式 " + p.id);
  eq([p.fen, p.best, p.bestSan, p.cp, p.side, p.date], [bl.fenBefore, "d8h4", "Qh4#", 1000, "b", "2026-11-20"]);
  eq(MGL.puzzleFromMove(bl, "b", "x").id, p.id, "同一局面同答案 → 同一個 id");
  eq(MGL.puzzleFromMove({ fenBefore: "x", bestUci: null }, "b", ""), null, "冇引擎建議就唔產生");
  let list = [];
  let r = MGL.addPuzzle(list, p); eq(r.status, "added"); list = r.list; eq(list.length, 1);
  eq(MGL.addPuzzle(list, p).status, "dup"); eq(MGL.addPuzzle(list, p).list.length, 1);
  let full = []; for (let i = 0; i < 50; i++) full = MGL.addPuzzle(full, Object.assign({}, p, { id: "m" + String(100000 + i) })).list;
  eq(full.length, 50); eq(MGL.addPuzzle(full, p).status, "full"); eq(MGL.addPuzzle(full, p).list.length, 50, "最多 50 題");
  eq(MGL.removePuzzle(full, "m100000").length, 49); eq(list.length, 1, "不改動傳入陣列");
  // 其他走法：勝率跌幅 < 0.05 當啱
  ok(MGL.isAcceptable(100, 90), "差 10 cp 當啱"); ok(MGL.isAcceptable(100, 100)); ok(MGL.isAcceptable(300, 300));
  ok(!MGL.isAcceptable(100, -100), "差 200 cp 唔啱"); ok(!MGL.isAcceptable(1000, 0), "將死變 0 唔啱");
  ok(MGL.isAcceptable(0, -20), "約 20 cp 內當啱（勝率跌幅約 0.04）"); ok(!MGL.isAcceptable(0, -40), "40 cp 唔啱（勝率跌幅約 0.07）");
  const e = MGL.summaryEntry({ date: "2026-11-20", opp: "Rival", color: "b", result: "loss", tc: "rapid", plies: 40 }, { blunder: 2, mistake: 1, inaccuracy: 4 });
  eq(e, { date: "2026-11-20", opp: "Rival", color: "b", result: "loss", tc: "rapid", plies: 40, blunders: 2, mistakes: 1, inaccuracies: 4 });
});
test("儲存（mygames 欄位）：用戶名、我的謎題（最多 50、id／FEN／答案要有效、重複刪走）、最近 5 局摘要；白名單清洗；備份往返", () => {
  eq(State.defaultState().mygames, { user: "", puzzles: [], recent: [] });
  const mk = i => ({ id: "m" + String(100000 + i), fen: "8/8/8/8/8/8/8/K1k5 w - - 0 1", best: "a1a2", bestSan: "Ka2", cp: 5000, side: "b", date: "2026-11-20", junk: 1 });
  const raw = { mygames: { user: "Kid_User", puzzles: [].concat(Array.from({ length: 60 }, (_, i) => mk(i)), [{ id: "bad", fen: "x", best: "zz" }, mk(0)]), recent: Array.from({ length: 9 }, (_, i) => ({ date: "2026-11-2" + (i % 10), opp: "Rival", color: "b", result: "win", tc: "blitz", plies: 30 + i, blunders: 1, mistakes: 2, inaccuracies: 3, junk: 1 })), junk: 1 } };
  const n = State.normalizeState(raw).mygames;
  eq(Object.keys(n).sort(), ["puzzles", "recent", "user"]); eq(n.user, "Kid_User"); eq(n.puzzles.length, 50, "最多 50 題"); eq(n.recent.length, 5, "最多 5 局摘要");
  eq(n.puzzles[0], { id: "m100000", fen: "8/8/8/8/8/8/8/K1k5 w - - 0 1", best: "a1a2", bestSan: "Ka2", cp: 1000, side: "w", date: "2026-11-20" }, "cp 夾範圍、side 由 FEN 決定、多餘欄位刪走");
  eq(new Set(n.puzzles.map(p => p.id)).size, 50); ok(!n.puzzles.some(p => p.id === "bad"));
  eq(State.normalizeState({ mygames: { user: "a b" } }).mygames.user, "", "無效用戶名清走"); eq(State.normalizeState({ mygames: "x" }).mygames, { user: "", puzzles: [], recent: [] });
  eq(State.normalizeState(State.normalizeState(raw)), State.normalizeState(raw), "冪等"); eq(State.parseBackup(State.exportBackup(State.normalizeState(raw))), State.normalizeState(raw), "備份往返");
  eq(Object.keys(State.STATE_FIELDS).sort(), ["backup", "daily", "endgames", "lessons", "mygames", "onboarding", "openings", "otb", "play", "playLevel", "playSetup", "puzzles", "rank", "records", "settings", "streak", "three", "tournament", "version"]);
});
test("我的對局頁面：引用檔案齊全；用同一套檢討（RV.reviewGame）；只分析自己嘅步；大錯先可加入我的謎題；謎題頁有「我的謎題」；首頁入口開放", () => {
  const h = fs.readFileSync(path.join(ROOT, "mygames.html"), "utf8");
  for (const f of ["js/mygames-logic.js", "js/mygames.js", "js/review-logic.js", "js/tactics.js", "js/engine-manager.js", "js/config.js", "js/activity.js"]) ok(h.includes(f), "mygames.html 引用 " + f);
  ok(h.indexOf("js/tactics.js") < h.indexOf("js/review-logic.js") && h.indexOf("js/config.js") < h.indexOf("js/review-logic.js"));
  const js = fs.readFileSync(path.join(ROOT, "js/mygames.js"), "utf8");
  ok(js.includes("RV.reviewGame(Chess, ucis, g.color") && js.includes("不分析對手的步"), "用同一套檢討，只分析自己嘅步");
  ok(js.includes('m.cls === "blunder"') && js.includes("加入我的謎題") && js.includes("貼上 PGN") && js.includes("api.chess.com") === false, "大錯加入我的謎題、PGN 後備；網址集中喺 mygames-logic");
  ok(fs.readFileSync(path.join(ROOT, "js/mygames-logic.js"), "utf8").includes("https://api.chess.com/pub/player/"));
  const pz = fs.readFileSync(path.join(ROOT, "js/puzzles.js"), "utf8") + fs.readFileSync(path.join(ROOT, "puzzles.html"), "utf8");
  ok(pz.includes("我的謎題") && pz.includes("MG.isAcceptable") && pz.includes('mode: "mine"') && pz.includes("js/mygames-logic.js") && pz.includes("不計謎題分"));
  const mods = require(path.join(ROOT, "js/modules.js"));
  eq(mods.find(m => m.name.startsWith("我的對局")).href, "mygames.html"); eq(mods.filter(m => !m.href).length, 0, "9 個模組全部開放");
});
test("頁面引用：所有練習頁面載入 config → daily → activity；對話框樣式喺 theme.css（首頁、設定頁都用到）", () => {
  for (const p of ["quiz", "game-check", "game-mate1", "game-maze", "game-pawnwar", "puzzles", "play", "three", "openings", "endgames", "mygames"]) {
    const h = fs.readFileSync(path.join(ROOT, p + ".html"), "utf8");
    const a = h.indexOf("js/config.js"), b = h.indexOf("js/daily.js"), c = h.indexOf("js/activity.js");
    ok(a > 0 && a < b && b < c, p + ".html 要按次序載入 config、daily、activity");
  }
  const theme = fs.readFileSync(path.join(ROOT, "css/theme.css"), "utf8"), board = fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8");
  ok(theme.includes(".dlg-overlay") && !board.includes(".dlg-overlay"));
  const idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  ok(idx.indexOf("js/config.js") < idx.indexOf("js/daily.js") && idx.includes("js/dialog.js"));
});


/* ======================= 修正：棋盤唔可以移位（第 6 階段之後嘅緊急修正） ======================= */
test("棋盤唔移位（原始碼檢查；真正量度見 tools/layout-check.js）：提醒行永遠佔位只係變淡、狀態行固定單行、引擎提示浮動、題目文字固定高度", () => {
  const css = fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8"), play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(/\.status-line \{[^}]*height: 28px[^}]*white-space: nowrap[^}]*text-overflow: ellipsis/.test(css), "狀態行：固定高度、單行、省略號");
  ok(/\.reminder \{[^}]*height: 58px/.test(css) && /\.reminder\.dim \{ opacity: \.4/.test(css), "提醒行：固定高度；電腦思考時只係變淡（opacity .4）");
  ok(/\.player-row \{[^}]*height: 40px/.test(css), "玩家列：固定高度");
  const capRule = (css.match(/\.cap-row \{[^}]*\}/) || [""])[0];
  ok(capRule.includes("height: 26px") && capRule.includes("flex-wrap: nowrap") && capRule.includes("overflow: hidden"), "被吃棋子列：固定高度、唔換行");
  for (const p of ["play", "endgames", "mygames"]) { const h = fs.readFileSync(path.join(ROOT, p + ".html"), "utf8"); ok(h.indexOf('id="stage"') < h.indexOf('id="engine-box"'), p + ".html：引擎提示放喺內容下面，唔推動棋盤"); }
  ok(!/reminder\.classList\.toggle\("hidden"/.test(play) && play.includes('reminder.classList.toggle("dim"') && play.includes("useReminder"), "play.js：唔再用 hidden 收起提醒；設定關閉就由開局起唔出現");
  ok(!/class: "reminder hidden"/.test(play));
  for (const f2 of ["js/three.js", "js/quiz.js"]) ok(fs.readFileSync(path.join(ROOT, f2), "utf8").includes("CO.Util.fixTextHeight("), f2 + " 用固定題目文字高度");
  const util = require(path.join(ROOT, "js/util.js")); ok(typeof util.fixTextHeight === "function");
  const lc = fs.readFileSync(path.join(ROOT, "tools/layout-check.js"), "utf8");
  ok(lc.includes("820x1180") && lc.includes("1180x820") && lc.includes("const TOL = 1;") && lc.includes("requestAnimationFrame"), "量度工具：兩個視窗大細、容許 1px、連續取樣");
});


/* ======================= 電腦出棋速度（慢／中／快）＋「電腦走了…」文字 ======================= */
const SPD = require(path.join(ROOT, "js/speed.js"));
test("電腦出棋速度：三檔數值（慢 1.2–1.8 秒＋500ms；中 0.8–1.2 秒＋350ms；快 0.4–0.8 秒＋180ms）、預設「慢」、玩家自己走棋動畫 180ms；「快」＝原本速度", () => {
  const S = CFG.COMPUTER_SPEED;
  eq(S.DEFAULT, "slow"); eq(S.PLAYER_ANIM_MS, 180);
  eq(S.LEVELS.slow, { label: "慢", pauseMin: 1200, pauseMax: 1800, anim: 500 });
  eq(S.LEVELS.medium, { label: "中", pauseMin: 800, pauseMax: 1200, anim: 350 });
  eq(S.LEVELS.fast, { label: "快", pauseMin: 400, pauseMax: 800, anim: 180 });
  eq([S.LEVELS.fast.pauseMin, S.LEVELS.fast.pauseMax], [CFG.THINK_PAUSE.minMs, CFG.THINK_PAUSE.maxMs], "快 = 原本 THINK_PAUSE");
  ok(S.LEVELS.slow.pauseMin > S.LEVELS.medium.pauseMin && S.LEVELS.medium.pauseMin > S.LEVELS.fast.pauseMin && S.LEVELS.slow.anim > S.LEVELS.medium.anim && S.LEVELS.medium.anim > S.LEVELS.fast.anim, "慢 > 中 > 快");
  const board = fs.readFileSync(path.join(ROOT, "js/board.js"), "utf8");
  ok(board.includes("const DEFAULT_ANIM = 180") && board.includes("duration: DEFAULT_ANIM") && board.includes("play(m, o)") && board.includes("o.duration"), "board.js：玩家動畫預設 180ms；play(m, {duration}) 只改呢一步（電腦步）嘅動畫");
  for (const k of ["slow", "medium", "fast"]) { const L = SPD.levelOf(k); for (const r of [0, 0.5, 0.999999]) { const p = SPD.pauseMs(L, () => r); ok(p >= L.pauseMin && p <= L.pauseMax, k + " 停頓範圍"); } }
  eq(SPD.levelOf("nonsense").key, "slow"); eq(SPD.levelOf(undefined).key, "slow"); eq(SPD.current().key, "slow", "冇儲存（Node）時用預設「慢」");
  for (const k of ["slow", "medium", "fast"]) { const c = SPD.current(State.normalizeState({ settings: { computerSpeed: k } })); eq([c.key, c.pauseMin, c.pauseMax, c.anim], [k, CFG.COMPUTER_SPEED.LEVELS[k].pauseMin, CFG.COMPUTER_SPEED.LEVELS[k].pauseMax, CFG.COMPUTER_SPEED.LEVELS[k].anim], "按設定讀取 " + k); }
  eq(SPD.current(State.defaultState()).key, "slow", "新用戶預設「慢」");
});
test("電腦出棋速度設定：預設「慢」；白名單（只接受 slow／medium／fast，其他當預設）；備份往返；其他設定唔受影響", () => {
  eq(State.defaultState().settings.computerSpeed, "slow");
  for (const k of ["slow", "medium", "fast"]) eq(State.normalizeState({ settings: { computerSpeed: k } }).settings.computerSpeed, k);
  for (const bad of ["Slow", "turbo", 3, null, true, {}]) eq(State.normalizeState({ settings: { computerSpeed: bad } }).settings.computerSpeed, "slow", "無效值：" + JSON.stringify(bad));
  eq(State.normalizeState({ settings: { squareNames: true } }).settings.computerSpeed, "slow", "舊資料冇呢個欄位 → 慢");
  const s = State.normalizeState({ settings: { computerSpeed: "medium", squareNames: true, threeReminder: false } });
  eq(State.parseBackup(State.exportBackup(s)).settings, { board: "chessground", design: "A", flipped: false, squareNames: true, threeReminder: false, computerSpeed: "medium" }, "備份往返");
  eq(State.normalizeState(s), s, "冪等");
  const html = fs.readFileSync(path.join(ROOT, "settings.html"), "utf8"), js = fs.readFileSync(path.join(ROOT, "js/settings.js"), "utf8");
  ok(html.includes("電腦出棋速度") && ["slow", "medium", "fast"].every(k => html.includes('data-speed="' + k + '"')), "設定頁有「電腦出棋速度」慢／中／快");
  ok(js.includes("computerSpeed") && js.includes("State.saveState"), "設定頁儲存");
});
test("「電腦走了…」文字：普通步、吃子、將軍、將死、升變、易位（王側／后側）、吃過路兵；書面語、格式「電腦走了 Nf6（g8 → f6）」", () => {
  const say = (fen, san, actor) => SPD.describeMove(new Chess(fen).move(san), actor);
  eq(say("rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1", "Nf6"), "電腦走了 Nf6（g8 → f6）");
  eq(say("r1bqkbnr/ppp2ppp/2n5/1B1pp3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4", "Bxc6+"), "電腦走了 Bxc6（b5 → c6），吃掉你的馬，將軍！");
  eq(say("r1bqkbnr/ppp2ppp/2n5/1B1pp3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4", "Nxe5", "對手"), "對手走了 Nxe5（f3 → e5），吃掉你的兵");
  eq(say("rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 2", "Qh5"), "電腦走了 Qh5（d1 → h5）");
  eq(say("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", "Ra8#"), "電腦走了 Ra8（a1 → a8），將死！");
  eq(say("4k3/3P4/8/8/8/8/8/4K3 w - - 0 1", "d8=Q+"), "電腦走了 d8=Q（d7 → d8），升變為后，將軍！");
  eq(say("3r3k/4P3/8/8/8/8/8/4K3 w - - 0 1", "exd8=N"), "電腦走了 exd8=N（e7 → d8），升變為馬，吃掉你的車");
  eq(say("r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "O-O"), "電腦走了 O-O（e1 → g1），王側易位");
  eq(say("r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1", "O-O-O"), "電腦走了 O-O-O（e8 → c8），后側易位");
  eq(say("rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3", "dxe3"), "電腦走了 dxe3（d4 → e3），吃掉你的兵", "吃過路兵");
  const CANTO = /[嘅咗唔佢喺俾啲嘢冇哋嚟嗰咁乜咩啱睇揀攞嘥畀係諗仲晒呢哩囉喇喎撳搵揸咀隻]/;
  for (const t of ["電腦走了 Bxc6（b5 → c6），吃掉你的馬，將軍！", "電腦走了 O-O（e1 → g1），王側易位"]) ok(!CANTO.test(t));
});
test("電腦出棋速度：所有有電腦／自動對手步嘅頁面都用設定（停頓＋動畫），狀態行顯示對手上一步直到玩家走下一步；謎題第一步先停一陣", () => {
  const rd = f2 => fs.readFileSync(path.join(ROOT, f2), "utf8");
  for (const [file, html] of [["js/play.js", "play.html"], ["js/endgames.js", "endgames.html"], ["js/puzzles.js", "puzzles.html"], ["js/openings.js", "openings.html"], ["js/game-pawnwar.js", "game-pawnwar.html"], ["js/game-mate1.js", "game-mate1.html"]]) {
    const js = rd(file), h = rd(html);
    ok(js.includes("CO.Speed.pauseMs(") && js.includes("duration: spd.anim") && js.includes("CO.Speed.describeMove("), file + " 用速度設定同「走了…」文字");
    ok(h.indexOf("js/config.js") < h.indexOf("js/speed.js") && h.includes("js/speed.js"), html + " 載入 speed.js（config 之後）");
    ok(js.includes('dataset.turn'), file + " 狀態行有 data-turn（自動測試用）");
    ok(!/THINK_PAUSE/.test(js), file + " 唔再直接用寫死嘅 THINK_PAUSE（改用速度設定）");
  }
  const pz = rd("js/puzzles.js");
  ok(pz.includes("先停一陣") && pz.indexOf("CO.Speed.pauseMs(spd)") > pz.indexOf("對手先走一步…"), "謎題：棋盤顯示咗原本局面，停一陣（跟速度設定）先走對手第一步");
  ok(rd("js/play.js").includes("G.lastText = move && move.color !== G.color"), "對電腦下棋：電腦上一步文字");
  const css = rd("css/board.css");
  ok(/cg-board square\.last-move \{[^}]*rgba\(250, 196, 20, \.72\)[^}]*box-shadow: inset 0 0 0 4px/.test(css), "最後一步高亮：較深黃底＋橙褐色內框（淺色同深色格都睇得清）");
  ok(/\.status-line \{[^}]*height: 28px[^}]*white-space: nowrap/.test(css), "狀態行仍然固定高度單行（文字變長唔會推動棋盤）");
});


/* ======================= 第 7 階段（整體修飾：小練習、PWA、離線、備份提示、歡迎卡） ======================= */
const BUILD_SW = require(path.join(ROOT, "tools/build-sw.js"));
const APP_VERSION = require(path.join(ROOT, "js/version.js"));
const pngSize = file => { const b = fs.readFileSync(path.join(ROOT, file)); eq(b.slice(1, 4).toString(), "PNG", file + " 係 PNG"); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test("規則快測完成一組（5 題）計入每日任務「小練習」；每日紀錄正確累計", () => {
  const q = fs.readFileSync(path.join(ROOT, "js/quiz.js"), "utf8"), i = q.indexOf("function showResult()");
  ok(i > 0 && q.indexOf('CO.Activity.log("mini")', i) > i && q.indexOf('CO.Activity.log("mini")', i) < q.indexOf("document.getElementById(\"bar\")", i), "quiz.js 喺完成一組（showResult）時記錄「小練習」");
  ok(fs.readFileSync(path.join(ROOT, "quiz.html"), "utf8").includes("js/activity.js"), "quiz.html 載入 activity.js");
  const st = State.defaultState(), tue = new Date(2026, 10, 24, 12);
  for (let k = 0; k < 5; k++) DAILY.apply(st, "puzzle", { ok: true, delta: 0 }, tue);
  eq(DAILY.status(st, tue).done, false);
  eq(DAILY.apply(st, "mini", {}, tue).newlyDone, true, "謎題 5 題 + 規則快測一組（星期二）= 當日完成");
  ok(fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8").includes("規則快測一組"), "首頁任務說明包括規則快測");
});

test("備份提示：「上次備份：X 日前」；超過 7 日冇備份先提示；關閉後 3 日內唔再顯示；重新備份就清走", () => {
  eq(CFG.APP, { BACKUP_WARN_DAYS: 7, BACKUP_SNOOZE_DAYS: 3 });
  const d = n => new Date(2026, 10, 10 + n, 12), key = DAILY.dateKey;
  const mk = o => State.normalizeState({ backup: o });
  // 上次備份文字
  eq(DAILY.backupLabel(mk({}), d(0)), "上次備份：尚未備份"); eq(DAILY.backupLabel(mk({ last: key(d(0)) }), d(0)), "上次備份：今日");
  eq(DAILY.backupLabel(mk({ last: key(d(0)) }), d(3)), "上次備份：3 日前"); eq(DAILY.backupLabel(mk({ last: key(d(0)) }), d(40)), "上次備份：40 日前");
  // 7 日門檻（有備份：由上次備份起計；未備份：由第一次打開首頁起計）
  eq(DAILY.backupNotice(mk({ last: key(d(0)) }), d(6)), null, "6 日：未到"); eq(DAILY.backupNotice(mk({ last: key(d(0)) }), d(7)), { days: 7 }, "7 日：提示"); eq(DAILY.backupNotice(mk({ last: key(d(0)) }), d(12)), { days: 12 });
  eq(DAILY.backupNotice(mk({ since: key(d(0)) }), d(6)), null); eq(DAILY.backupNotice(mk({ since: key(d(0)) }), d(9)), { days: 9 }, "從未備份：由第一次使用起計");
  eq(DAILY.backupNotice(mk({}), d(30)), null, "冇任何日期（未有 since）：唔提示");
  eq(DAILY.backupNotice(mk({ last: key(d(0)), since: key(d(-50)) }), d(5)), null, "有備份就唔睇 since");
  // 關閉後 3 日內唔再顯示
  const st = mk({ last: key(d(0)) });
  DAILY.snoozeBackup(st, d(8));
  eq(st.backup.snooze, key(d(11)));
  eq(DAILY.backupNotice(st, d(8)), null, "當日關閉"); eq(DAILY.backupNotice(st, d(9)), null); eq(DAILY.backupNotice(st, d(10)), null, "關閉後第 2 日仍然唔顯示");
  eq(DAILY.backupNotice(st, d(11)), { days: 11 }, "滿 3 日再顯示");
  // 重新備份：清走提示同關閉紀錄
  DAILY.markBackup(st, d(12)); eq([st.backup.last, st.backup.snooze], [key(d(12)), ""]); eq(DAILY.backupNotice(st, d(15)), null); eq(DAILY.backupLabel(st, d(14)), "上次備份：2 日前");
  // since 只設一次
  const s0 = State.defaultState(); eq(DAILY.touchSince(s0, d(0)), true); eq(DAILY.touchSince(s0, d(5)), false); eq(s0.backup.since, key(d(0)));
  // 儲存白名單
  eq(State.defaultState().backup, { last: "", since: "", snooze: "" });
  eq(State.normalizeState({ backup: { last: "2026-11-01", since: "壞", snooze: "2026-13", junk: 1 } }).backup, { last: "2026-11-01", since: "", snooze: "" });
  eq(State.normalizeState({ backup: "x" }).backup, { last: "", since: "", snooze: "" });
  const b = State.normalizeState({ backup: { last: "2026-11-01", since: "2026-10-01", snooze: "2026-11-20" }, onboarding: { welcomed: true } });
  eq(State.parseBackup(State.exportBackup(b)), b, "備份往返（backup、onboarding）");
  // 首頁提示唔令內容跳動：固定高度，關閉時保留位置
  const css = fs.readFileSync(path.join(ROOT, "css/theme.css"), "utf8"), home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(/\.notice \{[^}]*height: 44px/.test(css) && home.includes('visibility = "hidden"') && !/backup-notice[\s\S]{0,400}\.remove\(\)/.test(home), "備份提示：固定高度 44px；關閉只係隱藏，位置保留");
  ok(home.includes("已經 ") && home.includes(" 天沒有備份，建議到設定頁匯出備份"), "提示文字");
  const set = fs.readFileSync(path.join(ROOT, "js/settings.js"), "utf8") + fs.readFileSync(path.join(ROOT, "settings.html"), "utf8");
  ok(set.includes("backupLabel") && set.includes("markBackedUp()") && set.includes('id="last-backup"'), "設定頁顯示上次備份，匯出／複製成功後更新");
});

test("第一次使用歡迎卡：預設未歡迎；撳「開始」後記低，唔再出現（備份往返、白名單）；3 點內容", () => {
  eq(State.defaultState().onboarding, { welcomed: false });
  eq(State.normalizeState({ onboarding: { welcomed: "yes" } }).onboarding, { welcomed: false }, "只接受 true");
  eq(State.normalizeState({ onboarding: { welcomed: true, x: 1 } }).onboarding, { welcomed: true });
  eq(State.parseBackup(State.exportBackup(State.normalizeState({ onboarding: { welcomed: true } }))).onboarding, { welcomed: true });
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(home.includes("if (!homeState.onboarding.welcomed)") && home.includes("s.onboarding.welcomed = true") && home.includes('id: "welcome-start"') && home.includes('text: "開始"'), "歡迎卡只喺未歡迎時出現；撳「開始」寫入並移除");
  for (const t of ["每日任務：", "稱號：", "從哪裡開始："]) ok(home.includes(t), "歡迎卡要點：" + t);
  eq((home.match(/class: "welcome-list"/g) || []).length, 1);
});

test("manifest：名稱、短名、standalone、直向、主題色用設計 A；圖示 180／192／512；所有頁面有 PWA meta（含 safe-area）", () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  eq([m.name, m.short_name, m.display, m.orientation, m.lang], ["國際象棋 Ops", "棋 Ops", "standalone", "portrait", "zh-Hant"]);
  const theme = fs.readFileSync(path.join(ROOT, "css/theme.css"), "utf8"), bg = theme.match(/--bg:\s*(#[0-9a-f]{6})/i)[1].toLowerCase();
  eq([m.theme_color.toLowerCase(), m.background_color.toLowerCase()], [bg, bg], "主題色＝設計 A 背景 " + bg);
  const sizes = m.icons.map(i => i.sizes).sort(); eq(sizes, ["192x192", "512x512"]);
  for (const i of m.icons) { const [w, h] = pngSize(i.src); eq(i.sizes, w + "x" + h, i.src + " 實際尺寸"); }
  eq(pngSize("icons/apple-touch-icon.png"), [180, 180]);
  ok(fs.readFileSync(path.join(ROOT, "icons/icon.svg"), "utf8").includes("原創圖示"), "原創圖示（冇用品牌圖案）");
  ok(fs.existsSync(path.join(ROOT, m.start_url.replace("./", ""))), "start_url 存在");
  for (const p of BUILD_SW.userPages()) {
    const h = fs.readFileSync(path.join(ROOT, p), "utf8");
    for (const need of ['rel="manifest" href="manifest.webmanifest"', 'rel="apple-touch-icon" href="icons/apple-touch-icon.png"', 'name="apple-mobile-web-app-capable" content="yes"', 'name="apple-mobile-web-app-status-bar-style" content="black-translucent"', 'name="apple-mobile-web-app-title" content="棋 Ops"', 'name="theme-color" content="' + bg + '"', "viewport-fit=cover", 'src="js/version.js"', 'src="js/pwa.js"']) ok(h.includes(need), p + " 有 " + need);
  }
  ok(/body \{ padding: env\(safe-area-inset-top\) env\(safe-area-inset-right\) env\(safe-area-inset-bottom\) env\(safe-area-inset-left\)/.test(theme), "全螢幕：safe-area 內邊距（頂部唔被狀態列遮住）");
});

test("service worker 檔案清單：掃描所有頁面引用嘅檔案（script／link／連結／模組 import／Stockfish／資料）全部喺清單入面；清單檔案都存在；雜湊同 sw.js 一致", () => {
  const list = BUILD_SW.precacheList(), set = new Set(list), need = new Map();
  const addNeed = (f, why) => { if (!need.has(f)) need.set(f, why); };
  const local = u => u && !/^(https?:|data:|mailto:|#|\/\/)/.test(u);
  const pages = BUILD_SW.userPages();
  ok(pages.length >= 15, "使用者頁面數目 " + pages.length);
  for (const p of pages) {
    addNeed(p, "頁面");
    const h = fs.readFileSync(path.join(ROOT, p), "utf8");
    for (const m of h.matchAll(/(?:src|href)="([^"]+)"/g)) { const u = m[1].split("#")[0].split("?")[0]; if (local(m[1]) && u && !/^(dev.html|test-|design-preview)/.test(u)) addNeed(u, p + " 引用"); }   // 開發者頁面（dev.html、測試頁、設計預覽）只係有網絡時用，唔快取
  }
  // 模組 import（遞歸）
  const seen = new Set();
  (function walk(f) {
    if (seen.has(f) || !f.endsWith(".js") || !fs.existsSync(path.join(ROOT, f))) return; seen.add(f);
    const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of src.matchAll(/import\s+(?:[^"']*?from\s+)?["'](\.[^"']+)["']/g)) { const t = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])); addNeed(t, f + " import"); walk(t); }
    for (const m of src.matchAll(/["']((?:vendor|data)\/[A-Za-z0-9_\/.\-]+\.(?:js|json|wasm|css))["']/g)) addNeed(m[1], f + " 字串引用");
  })("js/__root__");
  for (const f of [...need.keys()].filter(k => k.endsWith(".js"))) if (!seen.has(f)) { seen.add(f); const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of src.matchAll(/import\s+(?:[^"']*?from\s+)?["'](\.[^"']+)["']/g)) addNeed(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])), f + " import");
    for (const m of src.matchAll(/["']((?:vendor|data)\/[A-Za-z0-9_\/.\-]+\.(?:js|json|wasm|css))["']/g)) addNeed(m[1], f + " 字串引用"); }
  for (const [f, why] of need) { ok(fs.existsSync(path.join(ROOT, f)), f + " 存在（" + why + "）"); ok(set.has(f), f + " 喺 precache 清單（" + why + "）"); }
  // 動態載入：謎題分段檔、Stockfish、資料
  for (const f of fs.readdirSync(path.join(ROOT, "data/puzzles"))) ok(set.has("data/puzzles/" + f), "data/puzzles/" + f);
  ok(set.has("vendor/stockfish/stockfish-19-lite-single.js") && set.has("vendor/stockfish/stockfish-19-lite-single.wasm"), "Stockfish .js 同 .wasm");
  for (const f of ["./", "manifest.webmanifest", "favicon.svg", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "data/endgames.js", "data/three.js", "data/openings.js", "data/rules-quiz.js", "vendor/chessground/chessground.min.js", "vendor/chess.js/chess.esm.js"]) ok(set.has(f), f + " 喺清單");
  for (const f of list) if (f !== "./") ok(fs.existsSync(path.join(ROOT, f)), "清單檔案存在：" + f);
  ok(!list.some(f => /^(test-|dev\.html|design-preview|docs|tools|tests)/.test(f)), "開發用檔案唔放入清單");
  // sw.js：清單、雜湊、版本一致
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const listInSw = JSON.parse(sw.match(/var PRECACHE = (\[[\s\S]*?\n\]);/)[1].replace(/\n\s*/g, ""));
  eq(listInSw, list, "sw.js 內嘅清單同目前檔案一致（改過檔案要重新跑 node tools/build-sw.js）");
  eq(sw.match(/var HASH = "([0-9a-f]{8})"/)[1], BUILD_SW.contentHash(list), "sw.js 內容雜湊同目前檔案一致（改過檔案要重新跑 node tools/build-sw.js）");
  ok(sw.includes('importScripts("js/version.js")') && sw.includes('var CACHE = "chessops-v" + VERSION + "-" + HASH;'), "快取名稱用 App 版本號");
  ok(/^\d+\.\d+\.\d+$/.test(APP_VERSION), "App 版本號 " + APP_VERSION);
});

test("service worker 內容雜湊同平台（換行）無關：每個快取檔案，CRLF 同 LF 版本算出嘅位元組一樣；二進位檔案（.wasm、.png）原樣計；以前漏咗嘅 .cjs／LICENSE／.txt 都統一換行", () => {
  const list = BUILD_SW.precacheList().filter(x => x !== "./");
  let texts = 0, bins = 0;
  for (const f2 of list) {
    const buf = fs.readFileSync(path.join(ROOT, f2));
    const isBin = BUILD_SW.BINARY.has(path.extname(f2).toLowerCase());
    if (isBin) { bins++; ok(BUILD_SW.normalize(f2, buf).equals(buf), f2 + " 二進位：原樣"); continue; }
    texts++;
    const lf = Buffer.from(buf.toString("utf8").replace(/\r\n/g, "\n"), "utf8"), crlf = Buffer.from(lf.toString("utf8").replace(/\n/g, "\r\n"), "utf8");
    ok(BUILD_SW.normalize(f2, crlf).equals(BUILD_SW.normalize(f2, lf)), f2 + "：CRLF／LF 一致");
  }
  ok(texts > 80 && bins >= 4, "文字檔 " + texts + "、二進位 " + bins);
  for (const f2 of ["vendor/chess.js/chess.cjs", "vendor/chess.js/LICENSE", "vendor/chessground/LICENSE", "vendor/stockfish/LICENSE-Copying.txt"]) ok(!BUILD_SW.BINARY.has(path.extname(f2).toLowerCase()), f2 + " 當文字檔處理");
  ok(BUILD_SW.BINARY.has(".wasm") && BUILD_SW.BINARY.has(".png"), "wasm／png 當二進位");
});
test("service worker／更新機制：新版本安裝後唔自動刷新，要用戶撳「有新版本，按此更新」；第一次安裝即刻啟用；舊快取會刪走；外部網絡（chess.com）唔經快取", () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), pwa = fs.readFileSync(path.join(ROOT, "js/pwa.js"), "utf8");
  ok(/if \(!self\.registration\.active\) return self\.skipWaiting\(\)/.test(sw), "只有第一次安裝先自動 skipWaiting");
  eq((sw.match(/skipWaiting\(\)/g) || []).length, 2, "skipWaiting 只出現喺「第一次安裝」同「收到 SKIP_WAITING 訊息」");
  ok(sw.includes('d.type === "SKIP_WAITING"') && sw.includes("caches.delete(k)") && sw.includes("clients.claim()"), "訊息啟用、刪舊快取、claim");
  ok(sw.includes("url.origin !== self.location.origin") && sw.includes("ignoreSearch: true") && sw.includes("{ cache: \"reload\" }"), "只快取同源；ignoreSearch；安裝時繞過 HTTP 快取");
  ok(pwa.includes("有新版本，按此更新") && pwa.includes('postMessage({ type: "SKIP_WAITING" })') && pwa.includes("if (asked) location.reload()"), "用戶撳咗先重新載入");
  ok(!/controllerchange[\s\S]{0,80}location\.reload\(\)/.test(pwa.replace(/if \(asked\) location\.reload\(\)/, "")), "唔會自動強制刷新");
  ok(fs.readFileSync(path.join(ROOT, "index.html"), "utf8").includes('id="update-bar"') && /\.update-bar \{[^}]*position: fixed/.test(fs.readFileSync(path.join(ROOT, "css/theme.css"), "utf8")), "首頁頁底更新列（固定位置，唔推動內容）");
});

test("設定頁：顯示 App 版本號、離線狀態、「如何加到主畫面」說明（Safari 分享掣 → 加入主畫面）；我的對局離線訊息", () => {
  const h = fs.readFileSync(path.join(ROOT, "settings.html"), "utf8"), js = fs.readFileSync(path.join(ROOT, "js/settings.js"), "utf8");
  ok(h.includes('id="app-version"') && js.includes("CHESSOPS_VERSION") && h.includes("js/version.js"), "版本號");
  for (const t of ["如何加到主畫面", "Safari", "分享", "加入主畫面"]) ok(h.includes(t), "說明包括 " + t);
  ok(h.indexOf("js/config.js") < h.indexOf("js/daily.js") && h.indexOf("js/daily.js") < h.indexOf("js/settings.js"), "settings.html 載入次序");
  ok(fs.readFileSync(path.join(ROOT, "js/mygames.js"), "utf8").includes("需要網絡才能讀取對局，可以改用貼上 PGN。"), "離線時讀取對局：顯示指定訊息");
});

test("對比度（程式計算）：主要文字／背景顏色組合 >= 4.5:1（細字）；危險色文字用 --danger-fg；字體同觸控範圍 CSS", () => {
  const css = fs.readFileSync(path.join(ROOT, "css/theme.css"), "utf8"), v = n => css.match(new RegExp("--" + n + ":\\s*(#[0-9a-fA-F]{6})"))[1];
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const pairs = [["text", "bg"], ["text", "surface"], ["text", "surface2"], ["muted", "bg"], ["muted", "surface"], ["muted", "surface2"], ["accent", "bg"], ["accent", "surface"], ["accent-fg", "accent"], ["gold", "bg"], ["gold", "surface"], ["danger-fg", "bg"], ["danger-fg", "surface"], ["danger-fg", "surface2"]];
  for (const [a, b] of pairs) { const r = ratio(v(a), v(b)); ok(r >= 4.5, "--" + a + " 對 --" + b + " 對比度 " + r.toFixed(2) + " >= 4.5"); }
  ok(/\.btn \{[^}]*min-height: 4[4-9]px|\.btn \{[^}]*min-height: [5-9]\d px/.test(css) || /\.btn \{[^}]*min-height:\s*(4[4-9]|[5-9]\d)px/.test(css), ".btn 觸控高度 >= 44px");
  ok(/\.btn-back \{[^}]*(min-)?(height|width):\s*(4[4-9]|[5-9]\d)px/.test(css), "返回掣 >= 44px");
});

/* ======================= 第 8 階段（棋鐘、教練模式、檢討重試） ======================= */
const CKL = require(path.join(ROOT, "js/clock-logic.js"));
const RTL = require(path.join(ROOT, "js/retry-logic.js"));
const FENW = "4k3/8/8/8/8/8/8/R3K3 w - - 0 1";               // 白方有車，黑方只剩王

test("棋鐘設定（config.CLOCK）：四種時間（無限時預設、30 分鐘、15+10、10+5）；數字同指令一致；同儲存白名單一致", () => {
  const C = CFG.CLOCK;
  eq(C.DEFAULT, "none"); eq(C.ORDER, ["none", "30m", "15+10", "10+5", "15+5", "50+10"]);
  eq(C.OPTIONS["none"], { label: "無限時", base: 0, inc: 0 }); eq(C.OPTIONS["30m"], { label: "30 分鐘", base: 1800, inc: 0 });
  eq(C.OPTIONS["15+10"], { label: "15 分鐘 + 每步加 10 秒", base: 900, inc: 10 }); eq(C.OPTIONS["10+5"], { label: "10 分鐘 + 每步加 5 秒", base: 600, inc: 5 });
  eq(C.OPTIONS["15+5"], { label: "15 分鐘 + 每步加 5 秒（全港校際快棋賽）", base: 900, inc: 5 }); eq(C.OPTIONS["50+10"], { label: "50 分鐘 + 每步加 10 秒（香港青少年錦標賽）", base: 3000, inc: 10 });
  eq([C.LOW_MS, C.TENTHS_MS], [30000, 10000], "少過 30 秒變紅、少過 10 秒顯示十分之一秒");
  for (const id of C.ORDER) eq(State.normalizeState({ playSetup: { clock: id } }).playSetup.clock, id, id + " 喺白名單");
  eq(State.normalizeState({ playSetup: { clock: "5m" } }).playSetup.clock, "none", "未登記時間 → 無限時");
  eq(CFG.COACH, { EVAL_MS: 300, EVAL_DEPTH: 12, BLUNDER_DROP: 0.3, SKIP_MS: 1000 }); eq(CFG.RETRY, { ATTEMPTS: 2, ACCEPT_DROP: 0.05 });
  eq(CKL.create("none", 0), null, "無限時冇鐘"); eq(CKL.isTimed("none"), false); eq(CKL.isTimed("10+5"), true);
});
test("棋鐘計時：實際經過時間雙方都計；每步走完先加秒；30 分鐘冇加秒；暫停唔計時", () => {
  const c = CKL.create("15+10", 1000);
  eq([c.w, c.b, c.inc, c.turn, c.running], [900000, 900000, 10000, "w", true]);
  CKL.tick(c, 4000); eq([c.w, c.b], [897000, 900000], "輪到白方：只扣白方");
  CKL.move(c, "w", 4000); eq([c.w, c.b, c.turn], [907000, 900000, "b"], "白方走完：先扣（已扣 3 秒）再加 10 秒，輪到黑方");
  CKL.tick(c, 9000); eq([c.w, c.b], [907000, 895000], "黑方（電腦）思考同停頓都計時");
  CKL.move(c, "b", 9000); eq([c.w, c.b, c.turn], [907000, 905000, "w"]);
  const d = CKL.create("30m", 0); CKL.move(d, "w", 5000); eq(d.w, 1800000 - 5000, "30 分鐘：冇加秒");
  // 暫停：期間唔計時；繼續之後再計
  const p = CKL.create("10+5", 0); CKL.pause(p, 5000); eq(p.w, 595000);
  CKL.tick(p, 60000); eq(p.w, 595000, "暫停 55 秒：唔扣"); CKL.resume(p, 60000); CKL.tick(p, 61000); eq(p.w, 594000, "繼續之後再計");
  // 走完加秒唔會超過上限、時間 0 唔加
  const z = CKL.create("10+5", 0); CKL.tick(z, 700000); eq([z.w, CKL.flagged(z)], [0, "w"], "用晒時間 → 超時"); CKL.move(z, "w", 700000); eq(z.w, 0, "已經超時就唔加秒");
  eq(CKL.flagged(CKL.create("10+5", 0)), null);
});
test("棋鐘顯示：m:ss；少過 30 秒變紅（low）；少過 10 秒顯示十分之一秒（tenths）", () => {
  eq(CKL.format(600000), "10:00"); eq(CKL.format(599001), "10:00", "向上取整秒"); eq(CKL.format(61000), "1:01"); eq(CKL.format(30000), "0:30"); eq(CKL.format(10000), "0:10"); eq(CKL.format(9999), "0:09.9");
  eq(CKL.format(9400), "0:09.4"); eq(CKL.format(500), "0:00.5"); eq(CKL.format(0), "0:00.0"); eq(CKL.format(-50), "0:00.0");
  eq(CKL.level(30000), "normal"); eq(CKL.level(29999), "low"); eq(CKL.level(10000), "low"); eq(CKL.level(9999), "tenths"); eq(CKL.level(0), "tenths");
});
test("超時判勝負：玩家超時判負（電腦只剩王則判和）；電腦超時判勝（玩家只剩王則判和）；其他情況照判超時方輸；原因文字書面語", () => {
  const withRook = new Chess(FENW), bare = new Chess("4k3/8/8/8/8/8/8/4K3 w - - 0 1"), flip = new Chess("r3k3/8/8/8/8/8/8/4K3 b - - 0 1");
  // 玩家執白，白方有車，黑方（電腦）只剩王
  eq(CKL.timeoutResult(withRook, "w", "w"), { result: "draw", reason: "timeout", text: "你的時間用完了，但電腦只剩下王，無法將死你，判和。" }, "玩家超時 + 電腦只剩王 → 和");
  eq(CKL.timeoutResult(withRook, "b", "w"), { result: "w", reason: "timeout", text: "電腦的時間用完了，你勝出。" }, "電腦超時，玩家有車 → 玩家勝");
  // 電腦（黑）有車，玩家（白）只剩王
  eq(CKL.timeoutResult(flip, "b", "w"), { result: "draw", reason: "timeout", text: "電腦的時間用完了，但你只剩下王，無法將死電腦，判和。" }, "電腦超時 + 玩家只剩王 → 和");
  eq(CKL.timeoutResult(flip, "w", "w"), { result: "b", reason: "timeout", text: "你的時間用完了，判負。" }, "玩家超時，電腦有車 → 玩家負");
  eq(CKL.timeoutResult(new Chess(), "w", "w").result, "b"); eq(CKL.timeoutResult(new Chess(), "b", "w").result, "w"); eq(CKL.timeoutResult(new Chess(), "b", "b").result, "w", "玩家執黑：黑方超時 → 白方（電腦）勝");
  eq(CKL.timeoutResult(bare, "w", "w").result, "draw", "雙方只剩王：超時都係和"); eq(CKL.timeoutResult(bare, "b", "w").result, "draw");
  ok(CKL.bareKing(withRook, "b") && !CKL.bareKing(withRook, "w"));
  const CANTO = /[嘅咗唔佢喺俾啲嘢冇哋嚟嗰咁乜咩啱睇揀攞嘥畀係諗仲晒呢哩囉喇喎撳搵揸咀隻]/;
  for (const r of [CKL.timeoutResult(withRook, "w", "w"), CKL.timeoutResult(flip, "w", "w"), CKL.timeoutResult(withRook, "b", "w")]) ok(!CANTO.test(r.text));
  ok(PLG.REASON_TEXT.timeout.startsWith("超時"), "結束原因「超時」");
});
test("計時對局：保存／恢復剩餘時間（雙方）；恢復後先暫停；進行中對局同最近對局嘅欄位白名單；計時對局禁用悔棋、提示、教練模式", () => {
  const c = CKL.create("10+5", 0); CKL.tick(c, 12345); CKL.move(c, "w", 12345);
  const snap = CKL.snapshot(c); eq(snap, { id: "10+5", w: 592655, b: 600000 });
  const r = CKL.restore(snap, "b", 99999); eq([r.w, r.b, r.turn, r.running, r.inc], [592655, 600000, "b", false, 5000], "恢復：剩餘時間一樣，輪到黑方，暫停中");
  CKL.tick(r, 200000); eq([r.w, r.b], [592655, 600000], "暫停中：唔扣時間"); eq(CKL.restore({ id: "none", w: 1, b: 1 }, "w", 0), null); eq(CKL.restore(null, "w", 0), null);
  const n = State.normalizeState({ play: { current: { level: 2, color: "b", moves: ["e2e4"], clock: { id: "15+10", w: 123456, b: 999999999, junk: 1 }, coach: true } } }).play.current;
  eq(n.clock, { id: "15+10", w: 123456, b: 14400000 }, "計時對局保存雙方剩餘時間（夾範圍）"); eq(n.coach, false, "計時對局唔可以有教練模式");
  eq(State.normalizeState({ play: { current: { level: 2, color: "b", moves: ["e2e4"], clock: { id: "xx", w: 1, b: 1 }, coach: true } } }).play.current, { level: 2, color: "b", moves: ["e2e4"], undos: 0, hints: 0, usedUndo: false, usedHint: false, tn: false, coach: true, clock: null }, "無效時間 → 無限時（教練模式保留）");
  const rec = State.normalizeState({ play: { recent: [{ date: "2026-11-20", level: 3, color: "w", result: "loss", reason: "timeout", pgn: "", blunders: null, plies: 10, clock: "10+5", coach: true, x: 1 }] } }).play.recent[0];
  eq([rec.reason, rec.clock, rec.coach], ["timeout", "10+5", true]);
  eq(State.parseBackup(State.exportBackup(State.normalizeState({ playSetup: { clock: "15+10" }, play: { current: { level: 1, color: "w", moves: ["e2e4"], clock: { id: "15+10", w: 5000, b: 6000 } } } }))).play.current.clock, { id: "15+10", w: 5000, b: 6000 }, "備份往返");
  eq(State.normalizeState({ playSetup: { clock: "10+5", coach: true } }).playSetup, { clock: "10+5", coach: false }, "計時 + 教練 → 教練關閉"); eq(State.defaultState().playSetup, { clock: "none", coach: false });
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(play.includes("G.coach = !G.timed && G.coach === true") && play.includes("undoBtn.disabled = G.timed ||") && play.includes("hintBtn.disabled = G.timed ||") && play.includes("coachInput.disabled = timed"), "計時對局：悔棋、提示、教練模式全部停用");
  ok(play.includes("計時對局：不能悔棋、不能使用提示、不能使用教練模式（和正式對局一樣）"), "設定畫面寫明");
  ok(play.includes("visibilitychange") && play.includes("pagehide") && play.includes("已暫停") && play.includes("繼續上一局（計時對局）：顯示「已暫停」"), "離開頁面自動暫停；繼續上一局先暫停");
  ok(/while \(G\.paused && !G\.over/.test(play), "暫停期間電腦唔出棋");
  ok(play.includes("CK.move(G.ck, move.color, Date.now())") && play.includes("CK.timeoutResult(board.game, f, G.color)") && play.includes("CK.snapshot(G.ck)"), "走完加秒、超時結果、保存時間");
  const css = fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8");
  ok(/\.clock \{[^}]*height: 34px/.test(css) && /\.clock\.low \{ color: var\(--danger-fg\)/.test(css) && /\.clock\.active \{/.test(css), "鐘：固定高度、紅色、高亮");
  eq(fs.readFileSync(path.join(ROOT, "play.html"), "utf8").includes("js/clock-logic.js"), true);
});
test("教練模式：觸發門檻（勝率跌幅 >= 0.3）、原因文字、「再想想」唔扣悔棋次數、教練對局唔計連贏、1 秒跳過、評估時間喺 config", () => {
  const before = { cp: 50, mate: null, best: "g1f3" };
  eq(PLG.coachCheck(RV, before, { cp: -50, mate: null }, "g1f3"), { drop: 0, blunder: false }, "走引擎最佳步：跌幅 0");
  // 找到剛剛過／未過 0.3 嘅分數（玩家角度由 +50 跌到 x）
  let lo = null, hi = null;
  for (let x = 50; x >= -1000; x--) { const c = PLG.coachCheck(RV, before, { cp: -x, mate: null }, "e2e4"); if (c.blunder) { hi = x; break; } lo = x; }
  ok(hi !== null && lo !== null, "有門檻"); ok(RV.winChance(50) - RV.winChance(hi) >= 0.3 && RV.winChance(50) - RV.winChance(lo) < 0.3, "門檻：勝率跌幅 0.3（" + lo + " 未算、" + hi + " 算大錯）");
  eq(PLG.coachCheck(RV, { cp: 0, mate: null, best: null }, { cp: 200, mate: null }, "a2a3").blunder, true, "平手變 −200：大錯"); eq(PLG.coachCheck(RV, { cp: 0, mate: null, best: null }, { cp: 40, mate: null }, "a2a3").blunder, false, "細跌幅：唔提醒");
  eq(PLG.coachCheck(RV, { cp: null, mate: 2, best: "d1h5" }, { cp: 0, mate: null }, "a2a3").blunder, true, "有將死但冇走：大錯");
  // 原因：Qxe5?? 之後 Nxe5 → 送子
  const fb = "r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3";
  eq(RV.reasonFor(Chess, { fenBefore: fb, uci: "h5e5", before: { cp: 50, mate: null, best: "g1f3" }, after: { cp: 900, mate: null, best: "c6e5" }, playerColor: "w" }), "hang");
  eq(RV.REASON_TEXT.hang, "沒有注意到對方可以吃子"); eq(RV.reasonFor(Chess, { fenBefore: fb, uci: "g1f3", before: { cp: 50, mate: null, best: "g1f3" }, after: { cp: -10, mate: null, best: "d7d6" }, playerColor: "w" }), null, "冇問題嘅步：冇原因");
  eq(CFG.COACH.SKIP_MS, 1000);
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8"), i0 = play.indexOf("async function coachThenComputer"), i1 = play.indexOf("/* ---------- 棋鐘", i0), body = play.slice(i0, i1);
  ok(body.includes("Promise.race") && body.includes("CFG.COACH.SKIP_MS"), "超過 SKIP_MS 就跳過檢查");
  ok(body.includes('title: "這步可能是大錯。"') && body.includes('label: "再想想"') && body.includes('label: "照走"') && body.includes("RV.REASON_TEXT[verdict.reason]"), "對話框：標題、原因、按鈕「再想想」「照走」");
  ok(body.includes("board.undo()") && !/undos\+\+|usedUndo/.test(body), "「再想想」：用 board.undo 還原，唔扣悔棋次數、唔標記用過悔棋");
  ok(!/答案|較好|正確/.test(body.slice(body.indexOf("Dialog.show"), body.indexOf("Dialog.show") + 300)), "對話框唔顯示答案");
  ok(/const clean = !G\.usedUndo && !G\.usedHint && !G\.coach;/.test(play) && play.includes("coach: G.coach"), "教練對局：clean = false，唔計連贏；記錄 coach");
  const lv = { 3: { w: 2, d: 0, l: 0, streak: 2, lstreak: 0 } }; const win = PLG.applyResult(Object.assign(PLG.emptyLevels(), lv), 3, "win", false);
  eq([win.levelUp, win.levels[3].w, win.levels[3].streak], [false, 3, 2], "教練（clean=false）勝局：照計勝，唔增加連贏、唔升級");
  eq(PLG.applyResult(Object.assign(PLG.emptyLevels(), lv), 3, "win", true).levelUp, true, "對照：clean 勝局第 3 局升級");
  ok(play.includes("教練模式對局：勝負照常記錄，但不計入「連贏 3 局升級」。") && play.includes("教練檢查中…") && play.includes("startPre"), "結果寫明教練模式；評估時狀態行提示；預先計走之前分數");
  ok(play.includes("教練模式") && play.includes('"coach-toggle"') && play.includes("coachOn"), "設定：教練模式開關");
});
test("檢討重試：判斷（勝率跌幅 < 0.05 當啱、原本有將死要走出將死）、2 次機會、跳過、成績；只重試大錯同錯著", () => {
  const item = { evalBefore: 50, bestUci: "g1f3" };
  eq(RTL.judgeMove(item, "g1f3", false, null), { correct: true, drop: 0, reason: "best" }, "引擎最佳步");
  // 找剛好 <0.05／>=0.05 嘅分數
  let ok1 = null, bad1 = null;
  for (let x = 50; x >= -300; x--) { const j = RTL.judgeMove(item, "e2e4", false, { cp: -x, mate: null }); if (!j.correct) { bad1 = x; break; } ok1 = x; }
  ok(RV.winChance(50) - RV.winChance(ok1) < 0.05 && RV.winChance(50) - RV.winChance(bad1) >= 0.05, "門檻 0.05：" + ok1 + " 當啱、" + bad1 + " 唔啱");
  eq(RTL.judgeMove(item, "e2e4", false, { cp: -30, mate: null }).correct, true, "差少少：當啱"); eq(RTL.judgeMove(item, "e2e4", false, { cp: 150, mate: null }).correct, false, "差好遠：唔啱");
  eq(RTL.judgeMove(item, "e2e4", false, null), { correct: false, drop: null, reason: "noeval" }, "引擎唔可用：只接受最佳步");
  // 原本有將死
  const mi = { evalBefore: CFG.REVIEW.MATE_CP, mateBefore: true, bestUci: "d8h4" };
  eq(RTL.judgeMove(mi, "d8h4", true, null).correct, true, "走出將死：啱"); eq(RTL.judgeMove(mi, "a7a6", true, null).correct, true, "另一步將死：都啱");
  eq(RTL.judgeMove(mi, "g8f6", false, { cp: 0, mate: null }).correct, false, "有將死但冇將死：唔啱");
  eq(RTL.judgeMove(mi, "g8f6", false, { cp: 800, mate: null }).correct, false, "即使仍然大優，冇保持將死：唔啱（唔使用 0.05 容許）");
  eq(RTL.judgeMove(mi, "g8f6", false, { cp: null, mate: -3 }).correct, true, "保持將死（對手被將死）：啱");
  // 2 次機會
  let r = RTL.newRecord(); eq(r, { tries: 0, done: false, correct: false, skipped: false, revealed: false });
  let s1 = RTL.step(r, false); eq([s1.action, s1.rec.tries, s1.rec.done], ["retry", 1, false], "第 1 次錯：仲有機會，唔公佈答案");
  let s2 = RTL.step(s1.rec, false); eq([s2.action, s2.rec.tries, s2.rec.done, s2.rec.revealed], ["reveal", 2, true, true], "2 次都錯：公佈答案");
  let s3 = RTL.step(s1.rec, true); eq([s3.action, s3.rec.correct, s3.rec.tries], ["correct", true, 2], "第 2 次啱");
  eq(RTL.step(r, true).action, "correct", "第 1 次啱"); eq(r.tries, 0, "唔改動傳入物件"); eq(CFG.RETRY.ATTEMPTS, 2);
  const sk = RTL.skip(r); eq([sk.done, sk.skipped, sk.correct], [true, true, false]);
  eq(RTL.score([s3.rec, s2.rec, sk, RTL.step(r, true).rec]), { correct: 2, total: 4 }); eq(RTL.scoreText([s3.rec, s2.rec, sk, RTL.step(r, true).rec]), "重試成績：2 / 4"); eq(RTL.scoreText([]), "重試成績：0 / 0");
  // 只重試大錯同錯著（包括漏殺、漏吃、送子、被將死）
  const mv = [{ cls: "blunder", reason: "missedMate" }, { cls: "inaccuracy" }, { cls: "mistake", reason: "missedCapture" }, { cls: null }, { cls: "blunder", reason: "hang" }];
  eq(RTL.pickItems(mv).map(m => m.reason), ["missedMate", "missedCapture", "hang"]);
  // 用真 reviewGame：黑方錯過 Qh4#
  const ucis = ["f2f3", "e7e5", "g2g4", "g8f6"];
  const analyze = async fen => fen.startsWith("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b") ? { cp: null, mate: 1, best: "d8h4" } : { cp: 0, mate: null, best: "a2a3" };
  return RV.reviewGame(Chess, ucis, "b", analyze, {}).then(res => {
    const items = RTL.pickItems(res.moves); eq(items.length, 1); eq(items[0].reason, "missedMate"); ok(items[0].evalBefore >= CFG.REVIEW.MATE_CP && items[0].mateBefore === true, "走之前有將死（旗號 mateBefore）");
    eq(RTL.judgeMove(items[0], "d8h4", true, null).correct, true, "走出將死（Qh4#）答對"); eq(RTL.judgeMove(items[0], "g8f6", false, { cp: 0, mate: null }).correct, false);
  });
});
test("檢討重試：UI 檢查（對電腦檢討同「我的對局」共用）：先重試再完整檢討、跳過、成績、加入我的謎題（上限 50）、「正在檢查…」固定狀態行", () => {
  const rr = fs.readFileSync(path.join(ROOT, "js/review-retry.js"), "utf8"), play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8"), mg = fs.readFileSync(path.join(ROOT, "js/mygames.js"), "utf8");
  ok(play.includes("RT.pickItems(res.moves)") && play.includes("runRetry({ stage, mgr, items, color: info.color") && play.includes("onDone: () => showReviewResult(info, res, back)"), "對電腦檢討：先重試，完成先去完整檢討清單");
  ok(mg.includes("runRetry({ stage, mgr, items, color: info.color") && mg.includes("onDone: () => result(info, res)"), "「我的對局」分析：同一套重試");
  ok(rr.includes("RT.judgeMove(m, uci, mate, afterOpp)") && rr.includes("RT.step(recs[i], j.correct)") && rr.includes("RT.skip(recs[i])") && rr.includes("RT.scoreText(recs)"), "用純邏輯判斷、機會、跳過、成績");
  ok(rr.includes('text: "跳過"') && rr.includes("自己再想一次") && rr.includes("略過重試，直接看檢討") && rr.includes("查看完整檢討") && rr.includes("加入我的謎題"), "按鈕：跳過、略過重試、查看完整檢討、加入我的謎題");
  ok(rr.includes("正在檢查…") && /id: "rt-status"/.test(rr) && /class: "status-line"/.test(rr.slice(rr.indexOf("rt-status") - 40, rr.indexOf("rt-status") + 60)), "「正在檢查…」放喺固定高度狀態行（唔推動棋盤）");
  ok(rr.includes("MG.addPuzzle(s.mygames.puzzles, puz)") && rr.includes("MG.puzzleFromMove(m, color, date)") && rr.includes("CFG.MYGAMES.MAX_PUZZLES"), "加入我的謎題沿用「我的對局」做法（上限 50）");
  ok(rr.includes("CFG.RETRY.ATTEMPTS") && rr.includes("還有一次機會，再想想。") && rr.includes("兩次機會都用完了"), "2 次機會；用晒先公佈");
  for (const f of ["play.html", "mygames.html"]) ok(fs.readFileSync(path.join(ROOT, f), "utf8").includes("js/retry-logic.js"), f + " 載入 retry-logic.js");
  eq(MGL.addPuzzle(Array.from({ length: 50 }, (_, i) => ({ id: "m" + String(100000 + i) })), { id: "mzzzzzz" }).status, "full", "已滿 50 題：唔再加");
});

/* ======================= 第 9 階段 A：修正重試判斷（封頂 1000 ≠ 將死） ======================= */
test("重試判斷（第 9 階段 A）：大優（+15，封頂 1000 但唔係將死）試走 +9 → 判啱；真將死試走保持將死 → 判啱；真將死試走冇將死 → 判錯", () => {
  const M = CFG.REVIEW.MATE_CP;
  // 1. evalBefore 被封頂成 1000，但唔係將死（引擎 +15）：試走 +9（勝率只跌 ~0.02）→ 啱，唔可以當成 lostmate
  const big = { evalBefore: M, mateBefore: false, bestUci: "g1f3" };
  const j1 = RTL.judgeMove(big, "e2e4", false, { cp: -900, mate: null });          // 對手角度 −900 ＝ 玩家 +9
  eq([j1.correct, j1.reason], [true, "close"], "+9 同 +15 都係大優：判啱（原因 close）");
  ok(RV.winDrop(M, 900) < 0.05 && RV.winDrop(M, 900) > 0, "勝率跌幅 < 0.05：" + RV.winDrop(M, 900));
  eq(RTL.judgeMove(big, "e2e4", false, { cp: 0, mate: null }).correct, false, "大優變和棋：照樣判錯（reason worse）");
  eq(RTL.judgeMove(big, "e2e4", false, { cp: 0, mate: null }).reason, "worse");
  eq(RTL.judgeMove({ evalBefore: M, bestUci: "g1f3" }, "e2e4", false, { cp: -900, mate: null }).correct, true, "冇旗號（舊資料）：當唔係將死");
  // 2. 真將死（mate > 0），試走保持將死（對手被將死 mate < 0）→ 啱
  const mate = { evalBefore: M, mateBefore: true, bestUci: "d8h4" };
  const j2 = RTL.judgeMove(mate, "g8f6", false, { cp: null, mate: -2 });
  eq([j2.correct, j2.reason], [true, "keepmate"]);
  // 3. 真將死，試走冇將死（即使仍然 +9）→ 判錯 lostmate
  const j3 = RTL.judgeMove(mate, "g8f6", false, { cp: -900, mate: null });
  eq([j3.correct, j3.reason], [false, "lostmate"], "有將死但走咗 +9：唔啱");
  eq(RTL.judgeMove(mate, "g8f6", false, { cp: 0, mate: null }).reason, "lostmate");
  // 4. reviewGame 記錄旗號：引擎話將死 → true；引擎話 cp +1500 → false，evalBefore 同樣封頂 1000
  const ucis = ["f2f3", "e7e5", "g2g4", "g8f6"];
  const mk = before => async fen => fen.startsWith("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b") ? before : { cp: 0, mate: null, best: "a2a3" };
  return Promise.all([RV.reviewGame(Chess, ucis, "b", mk({ cp: null, mate: 1, best: "d8h4" }), {}), RV.reviewGame(Chess, ucis, "b", mk({ cp: 1500, mate: null, best: "d8h4" }), {})]).then(([a, b]) => {
    const ia = a.moves.find(m => m.uci === "g8f6"), ib = b.moves.find(m => m.uci === "g8f6");
    eq([ia.mateBefore, ia.evalBefore], [true, M]); eq([ib.mateBefore, ib.evalBefore], [false, M], "+15 同將死一樣封頂 1000，但旗號唔同");
    eq(a.moves.every(m => typeof m.mateBefore === "boolean") && b.moves.every(m => typeof m.mateBefore === "boolean"), true);
  });
});


/* ======================= 第 9 階段（技巧課） ======================= */
const LLG = require(path.join(ROOT, "js/lessons-logic.js"));
const LESSON_DIR = path.join(ROOT, "data/lessons");
const readLesson = id => JSON.parse(fs.readFileSync(path.join(LESSON_DIR, id + ".json"), "utf8"));
const LESSON_IDS14 = ["value", "kingsafety", "develop", "nohang", "backrank", "smothered", "arabian", "hook", "fork", "pin", "skewer", "discovered", "capdefender", "deflection"];
const CANTO9 = /[嘅咗唔佢喺俾啲嘢冇哋嚟嗰咁乜咩啱睇揀攞畀係諗仲晒呢哩囉喇喎撳搵揸咀隻]/;
const VAL9 = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const parse9 = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
/* 交換計算（同 tools/lessons-principles.js 一樣做法，獨立寫一次核對）：最少價值嘅子先吃，有得益先繼續 */
function see9(g, sq) {
  const caps = g.moves({ verbose: true }).filter(m => m.to === sq && m.captured).sort((a, b) => VAL9[a.piece] - VAL9[b.piece]);
  if (!caps.length) return 0;
  g.move(caps[0]); const v = VAL9[caps[0].captured] - see9(g, sq); g.undo();
  return Math.max(0, v);
}
function netOfCapture(fen, uci) { const g = new Chess(fen), m = g.move(parse9(uci)); return VAL9[m.captured] - see9(g, m.to); }
function mateIn1San(g) { for (const m of g.moves({ verbose: true })) { g.move(m); const mt = g.isCheckmate(); g.undo(); if (mt) return m.san; } return null; }

test("技巧課設定（config.LESSONS）：每輪 5 題、答對 4 題完成；14 課清單、單元、id 同儲存白名單一致", () => {
  eq(CFG.LESSONS.ROUND, 5); eq(CFG.LESSONS.PASS, 4); eq(CFG.LESSONS.CHOICE_DEPTH, 14); eq(CFG.LESSONS.CHOICE_MARGIN, 0.05); eq(CFG.LESSONS.MAX_BYTES, 400 * 1024);
  eq(LLG.IDS, LESSON_IDS14); eq(State.LESSON_IDS, LESSON_IDS14, "狀態白名單 id 同課程清單一致");
  eq(LLG.UNITS.map(u => u.id), ["principles", "mates", "tactics"]);
  eq(LLG.lessonsOf("principles").map(l => l.title), ["子力價值", "王的安全", "出動所有棋子", "不要送子"]);
  eq(LLG.lessonsOf("mates").map(l => l.title), ["底線殺", "悶殺", "阿拉伯殺", "鉤殺"]);
  eq(LLG.lessonsOf("tactics").map(l => l.title), ["捉雙", "牽制", "串擊", "閃擊", "消除保護者", "引離"]);
  eq(LLG.LESSONS.length, 14); eq(LLG.byId("fork").theme, "fork"); eq(LLG.byId("nope"), null);
  eq(LLG.LESSONS.filter(l => l.kind === "choice").map(l => l.id), ["value", "kingsafety", "develop", "nohang"]);
  eq(LLG.LESSONS.filter(l => l.mate).map(l => l.theme), ["backRankMate", "smotheredMate", "arabianMate", "hookMate"], "殺法課主題：Lichess 主題名");
  eq(LLG.LESSONS.filter(l => l.unit === "tactics").map(l => l.theme), ["fork", "pin", "skewer", "discoveredAttack", "capturingDefender", "deflection"]);
});
test("技巧課資料：14 課每課一個檔；說明卡 3–5 點、有示意棋盤同說明；示範有逐步解釋；練習 5 題；再練題目夠；總大小 <= 400 KB；全部用書面語", () => {
  const files = fs.readdirSync(LESSON_DIR).filter(f => /\.json$/.test(f)).sort();
  eq(files, LESSON_IDS14.concat(["index"]).sort().map(f => f + ".json"), "14 課各一個檔＋index.json");
  let total = 0;
  for (const f of files) total += fs.statSync(path.join(LESSON_DIR, f)).size;
  ok(total <= CFG.LESSONS.MAX_BYTES, "data/lessons 合共 " + total + " B <= " + CFG.LESSONS.MAX_BYTES);
  for (const id of LESSON_IDS14) {
    const L = readLesson(id), meta = LLG.byId(id);
    eq([L.id, L.unit, L.title, L.kind], [id, meta.unit, meta.title, meta.kind], id + " 同清單一致");
    ok(L.card.points.length >= 3 && L.card.points.length <= 5, id + "：說明卡 " + L.card.points.length + " 點（3–5）");
    ok(L.goal.length > 4 && L.card.board.caption.length > 4, id + "：有目標句同棋盤說明");
    ok(Array.isArray(L.card.board.shapes) && L.card.board.shapes.length >= 2, id + "：示意棋盤有箭頭／圈（" + L.card.board.shapes.length + " 個）");
    new Chess(L.card.board.fen);                                                           // FEN 合法（否則拋錯）
    ok(L.card.board.orientation === "white" || L.card.board.orientation === "black");
    const steps = L.demo.steps;
    ok(steps.length >= 2 && steps.every(s => typeof s.text === "string" && s.text.length > 6), id + "：示範 " + steps.length + " 步，每步有解釋");
    eq(L.practice.length, 5, id + "：練習 5 題");
    ok(L.more.length >= (meta.kind === "puzzle" ? 24 : 10), id + "：再練題目 " + L.more.length + " 題");
    const text = JSON.stringify(L);
    ok(!CANTO9.test(text), id + "：資料內沒有廣東話用字");
  }
  const noComments = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");     // 畫面文字（字串）要用書面語；註解唔計
  ok(!CANTO9.test(fs.readFileSync(path.join(ROOT, "lessons.html"), "utf8") + noComments(fs.readFileSync(path.join(ROOT, "js/lessons.js"), "utf8")) + noComments(fs.readFileSync(path.join(ROOT, "js/lessons-logic.js"), "utf8"))), "技巧課頁面同程式（畫面文字）沒有廣東話用字");
});
test("技巧課題目（殺法、戰術）：Lichess 謎題，用 chess.js 驗證 FEN 合法、每步合法；殺法題最後一步將死；各課不重複；分數 400–1200；示範解釋同局面一致", () => {
  const index = readLesson("index");
  ok(index.filter && index.filter.minRating === 400 && index.filter.maxRating === 1200 && index.filter.maxDeviation === 90 && index.filter.minPopularity === 85 && index.filter.minPlays === 300, "篩選：分數 400–1200、RatingDeviation <= 90、Popularity >= 85、NbPlays >= 300");
  const seenId = new Set(), seenFen = new Set();
  let nPuzzles = 0;
  for (const meta of LLG.LESSONS.filter(l => l.kind === "puzzle")) {
    const L = readLesson(meta.id);
    ok(index.themeStats[meta.theme] >= 15, meta.id + "（" + meta.theme + "）喺 400–1200 分合格題目 " + index.themeStats[meta.theme] + " 題 >= 15，不需要換主題");
    const rows = [[L.demo.id, L.demo.fen, L.demo.moves, L.demo.rating]].concat(L.practice, L.more);
    eq(rows.length, 30, meta.id + "：示範 1＋練習 5＋再練 24 = 30 題");
    for (const [id, fen, moves, rating] of rows) {
      ok(!seenId.has(id) && !seenFen.has(fen), meta.id + " " + id + "：各課之間唔重複"); seenId.add(id); seenFen.add(fen);
      ok(rating >= 400 && rating <= 1200, id + " 分數 " + rating);
      const g = new Chess(fen), us = moves.split(" ");
      ok(us.length >= 2, id + " 有答案");
      for (const u of us) { const m = g.move(parse9(u)); if (!m) throw new Error(id + " 不合法步 " + u); }
      if (meta.mate) ok(g.isCheckmate(), meta.id + " " + id + "：最後一步將死");
      else ok(us.length >= 2 && us.length <= 6 && us.length % 2 === 0, id + "：戰術題 " + us.length + " 個半步");
      nPuzzles++;
    }
    // 示範：每一步嘅 uci 同謎題一致、SAN 同重算一致；關鍵步有解釋
    const g = new Chess(L.demo.fen), us = L.demo.moves.split(" ");
    eq(L.demo.steps.length, us.length, meta.id + "：示範步數同答案一致");
    L.demo.steps.forEach((s, i) => { const m = g.move(parse9(us[i])); eq([s.uci, s.san], [us[i], m.san], meta.id + " 示範第 " + (i + 1) + " 步"); });
    if (meta.mate) { ok(g.isCheckmate() && L.demo.steps.length === 2, meta.id + "：殺法示範係一步將死"); ok(L.demo.steps[1].text.includes("將死") || L.demo.steps[1].text.includes("殺"), meta.id + "：將死步有說明"); }
    else eq(L.demo.steps.length, 4, meta.id + "：戰術示範 4 步");
  }
  eq(nPuzzles, 300, "10 課 × 30 題 = 300 題");
  // 殺法課：優先 mateIn1、mateIn2（練習題至少 3 題 mateIn1 風格：答案只有 2 個半步）
  for (const id of ["backrank", "smothered", "arabian", "hook"]) {
    const L = readLesson(id);
    const lens = L.practice.map(r => r[2].split(" ").length);
    ok(lens.every(n => n === 2 || n === 4), id + "：練習題係一步殺（2 個半步）或兩步殺（4 個半步）：" + lens.join("/"));
    ok(lens.filter(n => n === 2).length >= 3, id + "：練習至少 3 題一步殺");
  }
});
test("技巧課原則題（三選一）：每題有 Stockfish depth 14 驗證紀錄，答案係三個選項之中最好、比次好高 >= 0.05 勝率；選項合法", () => {
  let n = 0;
  for (const id of ["value", "kingsafety", "develop", "nohang"]) {
    const L = readLesson(id), items = [L.demo.item].concat(L.practice, L.more);
    eq(items.length, 16, id + "：示範 1＋練習 5＋再練 10 = 16 題");
    const idx = readLesson("index").lessons[id];
    eq(idx.engineDepth, 14); ok(idx.minMargin >= 0.05, id + "：最小差距 " + idx.minMargin); eq(idx.verification.length, 16, id + "：index 有 16 條驗證紀錄");
    const fens = new Set();
    for (const it of items) {
      n++;
      ok(!fens.has(it.fen), id + "：局面不重複"); fens.add(it.fen);
      const g = new Chess(it.fen);
      eq(g.turn(), it.side);
      eq(it.options.length, 3); eq(new Set(it.options.map(o => o.uci)).size, 3, "三個不同選項");
      for (const o of it.options) { const m = g.move(parse9(o.uci)); ok(m && m.san === o.san, id + " 選項 " + o.uci + " 合法"); g.undo(); ok(o.note.length > 6 && o.label.length > 3); }
      ok(it.answer >= 0 && it.answer <= 2);
      eq(it.ev.depth, CFG.LESSONS.CHOICE_DEPTH, "引擎深度 14");
      eq(it.ev.wc.length, 3);
      const best = Math.max(...it.ev.wc), second = Math.max(...it.ev.wc.filter((_, i) => i !== it.answer));
      ok(it.ev.wc[it.answer] === best, id + " " + it.fen + "：答案係三個選項之中引擎最好");
      ok(best - second >= CFG.LESSONS.CHOICE_MARGIN - 1e-9, id + "：答案比次好高 " + (best - second).toFixed(3) + " >= 0.05");
      ok(Math.abs(it.ev.margin - (best - second)) < 0.002, "紀錄嘅 margin 同勝率一致");
      ok(it.q.length > 8 && it.why.length > 6);
    }
  }
  eq(n, 64, "4 課 × 16 題 = 64 題");
});
test("技巧課原則題：用 chess.js 獨立核對各課嘅答案（子力價值交換、對方一步將死、白吃棋子、出動棋子／易位）", () => {
  // 子力價值：吃子選項嘅淨得失用 chess.js 同 1/3/3/5/9 計；答案嘅淨值係唯一最高，而且 > 0
  for (const it of [readLesson("value").demo.item].concat(readLesson("value").practice, readLesson("value").more)) {
    const nets = it.options.map(o => netOfCapture(it.fen, o.uci));
    eq(nets, it.net, "記錄嘅淨得失同重新計算一致");
    const best = Math.max(...nets);
    eq(nets[it.answer], best); eq(nets.filter(x => x === best).length, 1, "最高淨值唯一"); ok(best >= 1, "答案淨賺 " + best);
    ok(it.options.every(o => new Chess(it.fen).get(o.uci.slice(2, 4))), "三個都係吃子");
  }
  // 王的安全：「對方一步將死」題：兩個錯誤選項走完對方有一步將死，答案冇；「易位」題：答案係易位，其他唔係
  let nm = 0, nc = 0;
  for (const it of [readLesson("kingsafety").demo.item].concat(readLesson("kingsafety").practice, readLesson("kingsafety").more)) {
    const isCastle = it.options.some(o => /^O-O/.test(o.san));
    if (isCastle) {
      nc++; ok(/^O-O/.test(it.options[it.answer].san), "易位題：答案係易位"); ok(it.options.filter(o => /^O-O/.test(o.san)).length === 1);
      const other = it.options.filter((_, i) => i !== it.answer); ok(other.some(o => new Chess(it.fen).get(o.uci.slice(0, 2)).type === "p"), "其中一個錯誤選項係推兵");
    } else {
      nm++;
      it.options.forEach((o, i) => { const g = new Chess(it.fen); g.move(parse9(o.uci)); const mate = g.isGameOver() ? null : mateIn1San(g); if (i === it.answer) ok(mate === null, "答案走完對方冇一步將死"); else ok(mate !== null && o.note.includes(mate), "錯誤選項走完對方有一步將死（" + mate + "）"); });
    }
  }
  ok(nc >= 6 && nm >= 6, "王的安全：易位題 " + nc + " 題、一步將死題 " + nm + " 題");
  // 不要送子：錯誤選項走完對方可以白吃（淨賺 >= 2），答案走完冇得白吃
  for (const it of [readLesson("nohang").demo.item].concat(readLesson("nohang").practice, readLesson("nohang").more)) {
    it.options.forEach((o, i) => {
      const g = new Chess(it.fen); g.move(parse9(o.uci));
      let gain = 0;
      for (const m of g.moves({ verbose: true })) { if (!m.captured) continue; g.move(m); const net = VAL9[m.captured] - see9(g, m.to); g.undo(); gain = Math.max(gain, net); }
      if (i === it.answer) ok(gain <= 0, "答案：對方冇白吃（淨賺 " + gain + "）"); else ok(gain >= 2, "錯誤選項：對方可以白吃，淨賺 " + gain);
    });
  }
  // 出動棋子：答案係出動未動嘅馬／象或者易位，其他兩個唔係
  for (const it of [readLesson("develop").demo.item].concat(readLesson("develop").practice, readLesson("develop").more)) {
    const g = new Chess(it.fen), me = g.turn(), homeSq = me === "w" ? ["b1", "g1", "c1", "f1"] : ["b8", "g8", "c8", "f8"], back = me === "w" ? "1" : "8";
    const isDev = o => { const m = new Chess(it.fen).move(parse9(o.uci)); return m.flags.includes("k") || m.flags.includes("q") || ((m.piece === "n" || m.piece === "b") && homeSq.includes(m.from) && m.to[1] !== back); };
    it.options.forEach((o, i) => ok(isDev(o) === (i === it.answer), "出動題：只有答案出動棋子（" + o.san + "）"));
  }
});
test("技巧課完成門檻：5 題答對 4 題或以上 = 完成（⭐）；最佳成績、次數、日期；唔改動傳入物件；再練 5 題由其他題目輪流", () => {
  const L0 = State.defaultState().lessons;
  eq(L0, {}); eq(LLG.doneCount(L0), 0);
  eq(LLG.isPassed(4), true); eq(LLG.isPassed(5), true); eq(LLG.isPassed(3), false); eq(LLG.isPassed(0), false);
  const r3 = LLG.applyRound(L0, "fork", 3, "2026-11-29");
  eq(r3.passed, false); eq(r3.newlyDone, false); eq(r3.newBest, true); eq(r3.lessons.fork, { best: 3, done: false, plays: 1, date: "" }, "3 題：未完成");
  eq(L0, {}, "唔改動傳入物件");
  const r4 = LLG.applyRound(r3.lessons, "fork", 4, "2026-11-30");
  eq(r4.passed, true); eq(r4.newlyDone, true); eq(r4.lessons.fork, { best: 4, done: true, plays: 2, date: "2026-11-30" }, "4 題：完成");
  const r2 = LLG.applyRound(r4.lessons, "fork", 2, "2026-12-01");
  eq(r2.lessons.fork, { best: 4, done: true, plays: 3, date: "2026-11-30" }, "之後答得差：已完成唔會取消，最佳成績保留，日期唔變");
  eq(r2.newlyDone, false); eq(r2.newBest, false);
  const r5 = LLG.applyRound(r4.lessons, "fork", 5, "2026-12-02");
  eq([r5.newBest, r5.newlyDone, r5.lessons.fork.best], [true, false, 5]);
  eq(LLG.applyRound({}, "pin", 9, "2026-11-29").lessons.pin.best, 5, "夾住 0–5"); eq(LLG.applyRound({}, "pin", -3, "2026-11-29").lessons.pin.best, 0);
  let thrown = false; try { LLG.applyRound({}, "nope", 3, "2026-11-29"); } catch (e) { thrown = true; } ok(thrown, "未知嘅課拋錯");
  eq(LLG.doneCount(r4.lessons), 1); eq(LLG.doneCount(LLG.applyRound(r4.lessons, "pin", 5, "2026-11-30").lessons), 2);
  ok(LLG.resultText(5).includes("全部答對") && LLG.resultText(4).includes("完成") && LLG.resultText(3).includes("要答對 4 題以上"));
  // 再練：每輪 5 題，連續 4 輪（24 題）完全不同；超出就由頭循環
  const more = readLesson("fork").more, practiceIds = new Set(readLesson("fork").practice.map(r => r[0]));
  const rounds = [0, 1, 2, 3].map(k => LLG.moreRound(more, k).map(r => r[0]));
  eq(new Set([].concat(...rounds)).size, 20, "4 輪 20 題不重複"); ok(![].concat(...rounds).some(id => practiceIds.has(id)), "再練唔係練習嗰 5 題");
  eq(LLG.moreRound(more, 5).length, 5, "超出一圈就由頭循環，唔報錯"); eq(LLG.moreRound(more, 5)[0][0], more[(5 * 5) % 24][0]);
  eq(LLG.moreRound([], 0), []);
});
test("技巧課儲存：lessons 欄位白名單（未知 id 刪走、夾範圍、done 由最佳成績推出）、備份往返；首頁入口用真數字", () => {
  ok("lessons" in State.STATE_FIELDS);
  eq(State.defaultState().lessons, {});
  const dirty = { lessons: { fork: { best: 4, done: false, plays: 0, date: "2026-11-29", extra: 1 }, pin: { best: 99, plays: -5, date: "壞" }, skewer: { best: 2, done: true, plays: 3 }, zzz: { best: 5, done: true }, discovered: "x" } };
  const s = State.normalizeState(dirty);
  eq(s.lessons.fork, { best: 4, done: true, plays: 1, date: "2026-11-29" }, "最佳 4 → done；plays 至少 1");
  eq(s.lessons.pin, { best: 5, done: true, plays: 1, date: "" }, "夾範圍；壞日期清空");
  eq(s.lessons.skewer, { best: 2, done: false, plays: 3, date: "" }, "best < 4：done 一定係 false（唔信外來嘅 done）");
  eq(Object.keys(s.lessons).sort(), ["fork", "pin", "skewer"], "未知 id 同非物件刪走");
  eq(State.normalizeState(s), s, "冪等");
  const back = State.parseBackup(State.exportBackup(s));
  eq(back.lessons, s.lessons, "備份往返一致");
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8"), mods = require(path.join(ROOT, "js/modules.js")), idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const m = mods.find(x => x.href === "lessons.html");
  ok(m && m.name.startsWith("技巧課") && m.dynamicSub === "lessons", "首頁有「技巧課」入口");
  ok(home.includes('CO.LessonsLogic.doneCount(homeState.lessons)') && home.includes("已完成 ") && idx.includes("js/lessons-logic.js"), "入口顯示「已完成 X / 14 課」：數字由紀錄計出");
  ok(!/技巧課[^\n]*(0|1|2) \/ 14/.test(home), "首頁程式冇寫死數字");
});
test("技巧課頁面（js/lessons.js）：先說明、再示範、後練習；謎題規則同戰術謎題一樣；5 題計分；唔計謎題分；完成一輪計入小練習", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/lessons.js"), "utf8"), html = fs.readFileSync(path.join(ROOT, "lessons.html"), "utf8");
  ok(src.indexOf("function showCard") < src.indexOf("function showDemo") && src.indexOf("function showDemo") < src.indexOf("async function runPractice"), "次序：說明卡 → 示範 → 練習");
  ok(src.includes("showDemo(lesson)") && src.includes("runPractice(lesson, lesson.practice, \"practice\")"), "說明卡之後去示範，示範之後去練習 5 題");
  ok(src.includes("moves[0]") && src.includes("uci === moves[idx] || mate") && src.includes("brush: \"green\"") && src.includes("答錯了"), "謎題規則：對手第一步自動走、走錯顯示箭頭、最後一步其他將死都算答對");
  ok(src.includes("LL.applyRound(s.lessons, lesson.id, correct, todayStr())") && src.includes('CO.Activity.log("mini")'), "每輪完成：計分並計入每日任務「小練習」");
  ok(!/applyResult|puzzles\.rating|updateWrongBook|markDone/.test(src), "技巧課唔計謎題分、唔入錯題本");
  ok(src.includes("再練 5 題") && src.includes("LL.moreRound(lesson.more"), "「再練 5 題」取同主題其他題目");
  ok(src.includes("clearStage()") && src.includes("currentBoard.destroy()"), "離開步驟先銷毀棋盤");
  ok(/class: "lesson-head"/.test(src) && /class: "status-line"/.test(src), "頂部固定高度（標題行、狀態行）");
  ok(html.includes("js/lessons-logic.js") && html.includes("js/lessons.js") && html.includes("js/activity.js") && html.includes("js/speed.js"), "lessons.html 載入需要嘅檔案");
  const css = fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8");
  ok(/\.lesson-head \{[^}]*height: 40px/.test(css) && /\.opt-btn \{[^}]*min-height: 56px/.test(css), "標題行固定高度；選項按鈕觸控範圍 >= 44px");
  const sizes = (css.match(/\.(?:pts|opt-btn|opt-notes p) ?\{[^}]*font-size: (\d+)px/g) || []).map(x => Number(/font-size: (\d+)px/.exec(x)[1]));
  ok(sizes.length >= 3 && sizes.every(x => x >= 13), "技巧課文字 >= 13px：" + sizes.join("/"));
  // 小練習計數（js/daily.js）：log("mini") → 當日 mini +1；任務「小練習」打勾
  const st = State.defaultState();
  const dd = new Date(2026, 10, 29, 12, 0, 0);
  DAILY.apply(st, "mini", {}, dd);
  eq(DAILY.status(st, dd).items.find(i => i.id === "mini").ok, true, "完成一輪技巧課練習 → 小練習打勾");
});

/* ======================= 第 10 階段（技巧課微調、座標訓練、謎題連勝） ======================= */
const CRD = require(path.join(ROOT, "js/coords-logic.js"));
const noComments10 = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
const CANTO10 = /[嘅咗唔佢喺俾啲嘢冇哋嚟嗰咁乜咩啱睇揀攞畀係諗仲晒呢哩囉喇喎撳搵揸咀隻]|點樣|點解|邊個|而家/;
const PIECE10 = { p: "兵", n: "馬", b: "象", r: "車", q: "后" };

test("技巧課微調 A1：殺法、戰術課練習 5 題＝該課最易嘅 5 題（由易到難），再練 24 題＝其餘（由易到難）；示範題同原則課唔變", () => {
  for (const meta of LLG.LESSONS.filter(l => l.kind === "puzzle")) {
    const L = readLesson(meta.id), cmp = (a, b) => a[3] - b[3] || a[2].split(" ").length - b[2].split(" ").length || a[0].localeCompare(b[0]);
    eq(L.practice.length, 5); eq(L.more.length, 24);
    const all = L.practice.concat(L.more);
    eq(new Set(all.map(r => r[0])).size, 29, meta.id + "：29 題不重複");
    eq(all.map(r => r[0]), all.slice().sort(cmp).map(r => r[0]), meta.id + "：練習＋再練 整體由易到難（分數、步數、id）");
    ok(Math.max(...L.practice.map(r => r[3])) <= Math.min(...L.more.map(r => r[3])), meta.id + "：練習最難（" + Math.max(...L.practice.map(r => r[3])) + "）<= 再練最易（" + Math.min(...L.more.map(r => r[3])) + "）");
    ok(L.practice.every((r, i) => i === 0 || L.practice[i - 1][3] <= r[3]) && L.more.every((r, i) => i === 0 || L.more[i - 1][3] <= r[3]), meta.id + "：兩組各自由易到難");
    ok(!all.some(r => r[0] === L.demo.id), "示範題唔喺練習／再練入面");
    const idx = readLesson("index").lessons[meta.id];
    eq(idx.practice.concat(idx.more), all.map(r => r[0]), "index 紀錄同資料一致");
    eq(LLG.moreRound(L.more, 0).map(r => r[0]), L.more.slice(0, 5).map(r => r[0]), "「再練 5 題」第 1 輪＝再練題之中最易嘅 5 題");
    ok(LLG.moreRound(L.more, 1)[0][3] >= LLG.moreRound(L.more, 0)[4][3], "第 2 輪比第 1 輪難");
  }
  for (const id of ["value", "kingsafety", "develop", "nohang"]) { const L = readLesson(id); eq([L.practice.length, L.more.length], [5, 10], id + "：原則課題數唔變"); eq(readLesson("index").lessons[id].items, 16); }
});
test("技巧課微調 A2：示範入面有吃子嘅步驟，文字講明吃咗咩（你嘅關鍵步、對手第一步、對方回應、你嘅最後一步）；冇吃子嘅步驟唔提吃子", () => {
  let nCap = 0, nPlain = 0;
  for (const meta of LLG.LESSONS.filter(l => l.kind === "puzzle")) {
    const L = readLesson(meta.id), g = new Chess(L.demo.fen);
    L.demo.steps.forEach((s, i) => {
      const m = g.move(parse9(s.uci)), name = m.captured ? PIECE10[m.captured] : null;
      if (m.captured) {
        nCap++;
        ok(/吃/.test(s.text) && s.text.includes(name), meta.id + " 第 " + (i + 1) + " 步 " + s.san + "：講明吃咗" + name + "（" + s.text.slice(0, 40) + "…）");
        if (s.who === "me" && i === 1) ok(s.text.includes(m.to), meta.id + "：關鍵步講明吃喺 " + m.to);
        if (i === 0) ok(s.text.includes("吃掉了你的" + name), meta.id + "：對手第一步吃子：「吃掉了你的" + name + "」");
      } else { nPlain++; if (i >= 1) ok(!/吃掉 [a-h][1-8] 的/.test(s.text), meta.id + " 第 " + (i + 1) + " 步冇吃子：唔提「吃掉 x 的」"); }
    });
  }
  ok(nCap >= 10 && nPlain >= 5, "有吃子步 " + nCap + " 個、冇吃子步 " + nPlain + " 個");
  // 引離課（題目要求嘅例子）：車吃掉 d4 的象並將軍，引誘對方的王（d3）離開崗位去吃它
  const d = readLesson("deflection").demo.steps[1].text;
  ok(d.startsWith("你的車吃掉 d4 的象並將軍，引誘對方的王（d3）離開崗位去吃它"), "引離課：" + d);
  // 冇吃子嘅示範步驟（捉雙課）仍然係原來嘅講法
  ok(readLesson("fork").demo.steps[1].text.startsWith("你的馬走到 "), "捉雙課關鍵步（冇吃子）：" + readLesson("fork").demo.steps[1].text.slice(0, 20));
  // 模板原始碼：吃子版本用「吃掉」，冇吃子版本保持原句
  const dem = fs.readFileSync(path.join(ROOT, "tools/lessons-demo.js"), "utf8");
  ok(dem.includes("capVerb") && dem.includes("capNote") && dem.includes("吃掉了你的"), "模板有處理吃子步");
});
test("座標訓練設定同紀錄：config.COORDS、8 個最佳成績項目（玩法 × 視角 × 計時）入白名單、備份往返、頁面資料", () => {
  eq(CFG.COORDS, { SECONDS: 30, FREE_COUNT: 20, OPTIONS: 4, REVEAL_MS: 700 });
  eq(CRD.RECORD_IDS.length, 8); eq(CRD.RECORD_IDS, State.RECORD_IDS.filter(i => i.startsWith("coords-")), "同 state.js 嘅項目一致");
  eq(CRD.recordId("find", "w", "timed"), "coords-find-w-timed"); eq(CRD.recordId("name", "b", "free"), "coords-name-b-free");
  let thrown = false; try { CRD.recordId("find", "x", "timed"); } catch (e) { thrown = true; } ok(thrown);
  const s0 = State.defaultState();
  for (const id of CRD.RECORD_IDS) eq(s0.records[id], { best: 0, plays: 0 }, id + " 預設");
  let s = s0;
  s = State.recordResult(s, "coords-find-b-timed", 12); s = State.recordResult(s, "coords-find-b-timed", 9); s = State.recordResult(s, "coords-find-b-timed", 15);
  eq(s.records["coords-find-b-timed"], { best: 15, plays: 3 }, "最佳成績取最高、次數累計");
  eq(s.records["coords-find-w-timed"], { best: 0, plays: 0 }, "其他設定唔受影響");
  const dirty = State.normalizeState({ records: { "coords-name-w-free": { best: 18.4, plays: "3" }, "coords-find-x-free": { best: 5, plays: 1 }, "coords-find-w-free": { best: -4, plays: 2 } } });
  eq(dirty.records["coords-name-w-free"], { best: 18, plays: 3 }); eq(dirty.records["coords-find-w-free"], { best: 0, plays: 2 }); ok(!("coords-find-x-free" in dirty.records), "未登記項目刪走");
  eq(State.parseBackup(State.exportBackup(s)).records["coords-find-b-timed"], { best: 15, plays: 3 }, "備份往返");
  eq(State.normalizeState(State.normalizeState(s)), State.normalizeState(s), "冪等");
  const hub = fs.readFileSync(path.join(ROOT, "js/rules-hub.js"), "utf8"), html = fs.readFileSync(path.join(ROOT, "rules.html"), "utf8"), page = fs.readFileSync(path.join(ROOT, "game-coords.html"), "utf8");
  ok(hub.includes("game-coords.html") && html.includes("js/coords-logic.js") && html.includes("js/config.js"), "選單有座標訓練（第 5 個小遊戲）");
  ok(["js/coords-logic.js", "js/game-coords.js", "js/activity.js", "js/config.js", "js/state.js"].every(f => page.includes(f)), "game-coords.html 引用檔案齊全");
});
test("座標訓練判斷：兩種玩法（找格子、說格名）、4 個選項、白方／黑方視角座標換算（點擊位置 ↔ 格名）", () => {
  eq(CRD.SQUARES.length, 64); eq(new Set(CRD.SQUARES).size, 64);
  // 白方在下：左上角 a8、右上角 h8、左下角 a1、右下角 h1；黑方在下：左上角 h1、右上角 a1、左下角 h8、右下角 a8
  eq([CRD.squareAt(0, 0, "w"), CRD.squareAt(7, 0, "w"), CRD.squareAt(0, 7, "w"), CRD.squareAt(7, 7, "w")], ["a8", "h8", "a1", "h1"], "白方視角四角");
  eq([CRD.squareAt(0, 0, "b"), CRD.squareAt(7, 0, "b"), CRD.squareAt(0, 7, "b"), CRD.squareAt(7, 7, "b")], ["h1", "a1", "h8", "a8"], "黑方視角四角");
  eq(CRD.squareAt(4, 4, "w"), "e4", "白方：第 5 列第 5 行 = e4"); eq(CRD.squareAt(3, 3, "b"), "e4", "黑方：第 4 列第 4 行 = e4（e4 喺黑方視角嘅位置唔同）");
  eq(CRD.squareAt(-1, 0, "w"), null); eq(CRD.squareAt(8, 0, "b"), null); eq(CRD.squareAt(0, 8, "w"), null);
  for (const c of ["w", "b"]) for (const sq of CRD.SQUARES) { const { col, row } = CRD.cellOf(sq, c); eq(CRD.squareAt(col, row, c), sq, c + " " + sq + " 往返"); }
  const seenW = new Set(), seenB = new Set();
  for (let col = 0; col < 8; col++) for (let row = 0; row < 8; row++) { seenW.add(CRD.squareAt(col, row, "w")); seenB.add(CRD.squareAt(col, row, "b")); }
  eq([seenW.size, seenB.size], [64, 64], "兩個視角都覆蓋 64 格，唔重複");
  // 點擊位置：棋盤 800px，每格 100px
  eq(CRD.squareFromPoint(50, 50, 800, "w"), "a8"); eq(CRD.squareFromPoint(50, 50, 800, "b"), "h1");
  eq(CRD.squareFromPoint(450, 450, 800, "w"), "e4"); eq(CRD.squareFromPoint(350, 350, 800, "b"), "e4");
  eq(CRD.squareFromPoint(799, 799, 800, "w"), "h1"); eq(CRD.squareFromPoint(799, 799, 800, "b"), "a8");
  eq(CRD.squareFromPoint(-1, 10, 800, "w"), null); eq(CRD.squareFromPoint(800, 10, 800, "w"), null); eq(CRD.squareFromPoint(10, 10, 0, "w"), null);
  eq(CRD.squareFromPoint(155, 5, 600, "w"), "c8", "棋盤 600px（每格 75px）：x=155 → 第 3 列（c）"); eq(CRD.squareFromPoint(155, 5, 600, "b"), "f1", "黑方視角：x=155 → 第 3 列（f）、最上面一行（第 1 行）");
  // 找格子／說格名判斷
  eq([CRD.judgeFind("e4", "e4"), CRD.judgeFind("e4", "e5"), CRD.judgeName("g7", "g7"), CRD.judgeName("g7", "g8")], [true, false, true, false]);
  // 出題：唔會連續同一格；選項 4 個不同、包括答案、有同一直行同橫行嘅干擾項；足夠隨機
  let seed = 1; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let prev = null;
  for (let i = 0; i < 300; i++) { const t = CRD.pickSquare(rng, prev); ok(CRD.SQUARES.includes(t) && t !== prev); prev = t; }
  const hit = new Set(); for (let i = 0; i < 600; i++) hit.add(CRD.pickSquare(rng)); ok(hit.size >= 60, "隨機出題覆蓋 " + hit.size + " 格");
  for (const t of ["a1", "h8", "e4", "d5", "b7"]) for (let i = 0; i < 50; i++) {
    const o = CRD.options(t, rng);
    ok(o.length === 4 && new Set(o).size === 4 && o.includes(t) && o.every(x => CRD.SQUARES.includes(x)), "選項 " + o.join(","));
    ok(o.some(x => x !== t && x[0] === t[0]) && o.some(x => x !== t && x[1] === t[1]), "有同直行、同橫行嘅干擾項");
  }
  eq(new Set(Array.from({ length: 200 }, () => CRD.options("e4", rng).indexOf("e4"))).size, 4, "答案位置隨機（4 個位置都出現過）");
});
test("座標訓練計時：30 秒一輪（剩餘時間、結束）；不計時 20 題；答對題數；放棄唔記錄；最佳成績文字；首頁／選單用嘅最佳數字", () => {
  const t = CRD.newRound("find", "b", "timed", 1000);
  eq(CRD.remainingMs(t, 1000), 30000); eq(CRD.remainingMs(t, 16000), 15000); eq(CRD.remainingMs(t, 30999), 1); eq(CRD.remainingMs(t, 31000), 0); eq(CRD.remainingMs(t, 99999), 0, "夾住 0"); eq(CRD.remainingMs(t, 0), 30000, "夾住 30 秒");
  eq([CRD.isFinished(t, 30999), CRD.isFinished(t, 31000)], [false, true], "30 秒到先結束");
  let r = t; for (let i = 0; i < 25; i++) r = CRD.answer(r, "a1", true);
  eq(CRD.isFinished(r, 5000), false, "計時輪：答咗幾多題都要等時間到"); eq([r.asked, r.correct], [25, 25]);
  const f = CRD.newRound("name", "w", "free", 0);
  eq(CRD.remainingMs(f, 5), null, "不計時：冇剩餘時間");
  let q = f; for (let i = 0; i < 19; i++) q = CRD.answer(q, "e4", i % 5 !== 0);
  eq([q.asked, CRD.isFinished(q, 1e9)], [19, false], "不計時：答 19 題未完");
  q = CRD.answer(q, "e4", true); eq([q.asked, CRD.isFinished(q, 0)], [20, true], "答第 20 題就完");
  eq(q.correct, 16, "19 題之中 i = 0、5、10、15 答錯 → 15 題對；第 20 題對 → 16"); eq(CRD.scoreOf(q), 16);
  eq(CRD.percent(q.correct, 20), 80); eq(CRD.percent(0, 0), 0); eq(CRD.percent(1, 3), 33);
  const w = CRD.answer(CRD.answer(CRD.newRound("find", "w", "free", 0), "e4", false), "e4", false);
  eq(w.wrong, ["e4"], "答錯嘅格唔重複"); eq(CRD.answer(w, "d5", false).wrong, ["e4", "d5"]);
  const base = CRD.newRound("find", "w", "free", 0); CRD.answer(base, "e4", false); eq(base.asked, 0, "唔改動傳入物件");
  eq(CRD.recText({ best: 0, plays: 0 }, "timed"), "尚未完成"); eq(CRD.recText({ best: 23, plays: 2 }, "timed"), "最佳 23 題・完成 2 次");
  eq(CRD.recText({ best: 18, plays: 1 }, "free"), "最佳 18 / 20（正確率 90%）・完成 1 次");
  const recs = State.defaultState().records;
  eq([CRD.bestTimed(recs), CRD.totalPlays(recs)], [0, 0]);
  recs["coords-find-w-timed"] = { best: 23, plays: 2 }; recs["coords-name-b-timed"] = { best: 31, plays: 1 }; recs["coords-find-b-free"] = { best: 20, plays: 4 };
  eq([CRD.bestTimed(recs), CRD.totalPlays(recs)], [31, 7], "首頁嘅「30 秒最佳」只計計時輪；完成次數全部加埋");
});
test("座標訓練頁面（js/game-coords.js）：隱藏座標同格名（完成後恢復）、答錯即時顯示正確格並自動下一題、點擊按視角換算、完成計入小練習、放棄唔記錄", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/game-coords.js"), "utf8"), board = fs.readFileSync(path.join(ROOT, "js/board.js"), "utf8"), css = fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8");
  ok(src.includes("coords: false") && src.includes("createRawBoard(wrap, { fen: EMPTY, orientation: orientationOf(round.color), viewOnly: true })"), "訓練棋盤 coords:false；結果棋盤用預設（座標恢復）");
  ok(board.includes("coords === false") && board.includes("coordinatesOnSquares: false") && board.includes('"coords-off"'), "board.js：coords:false 關閉格內格名同邊座標");
  ok(/\.coords-off \.bf-ranks, \.coords-off \.bf-files \{ visibility: hidden; \}/.test(css), "邊座標用 visibility 隱藏（棋盤位置唔變）");
  ok(src.includes("CL.squareFromPoint(e.clientX - r.left, e.clientY - r.top, r.width, color)"), "點擊位置按視角換算");
  ok(src.includes("C.REVEAL_MS") && src.includes("正確的格是 ") && src.includes("setTimeout(() => { if (CL.isFinished(round, Date.now())) finish(); else ask(); }, C.REVEAL_MS)"), "答錯：顯示正確的格，REVEAL_MS 後自動下一題");
  ok(!/id: "next"/.test(src), "遊戲進行中冇「下一題」掣（唔使停）");
  ok(src.includes('CO.Activity.log("mini")') && src.includes("ST.recordResult(ST.loadState(), id, CL.scoreOf(round))"), "完成一輪：記錄最佳成績並計入小練習");
  ok(/if \(round\.asked > 0\)/.test(src) && src.includes('id: "stop", text: "放棄這一輪", onclick: setup'), "放棄一輪：返回設定，唔記錄");
  ok(src.includes("CL.remainingMs(round, Date.now())") && src.includes("setInterval") && src.includes("CL.isFinished"), "計時輪用 remainingMs；不計時用 isFinished");
  ok(/\.coord-prompt \{[^}]*height: 64px/.test(css) && /\.lesson-head \{[^}]*height: 40px/.test(css), "題目區同標題行固定高度");
  const sizes = (css.match(/\.(?:coord-prompt\.small|coord-opts \.btn|seg-row \.btn) ?\{[^}]*font-size: (\d+)px/g) || []).map(x => Number(/font-size: (\d+)px/.exec(x)[1]));
  ok(sizes.every(x => x >= 13), "文字 >= 13px：" + sizes.join("/"));
  ok(!CANTO10.test(fs.readFileSync(path.join(ROOT, "game-coords.html"), "utf8") + noComments10(src) + noComments10(fs.readFileSync(path.join(ROOT, "js/coords-logic.js"), "utf8")) + noComments10(fs.readFileSync(path.join(ROOT, "js/rules-hub.js"), "utf8"))), "座標訓練畫面文字用書面語");
  const st = State.defaultState(), dd = new Date(2026, 10, 29, 12, 0, 0);
  DAILY.apply(st, "mini", {}, dd); eq(DAILY.status(st, dd).items.find(i => i.id === "mini").ok, true, "完成一輪 → 小練習打勾");
});
test("謎題連勝（邏輯）：起始分數 = 謎題分 − 300（最低 400）；每答啱 +40；揀最接近目標而且未做過嘅題目（距離相同隨機、全部做過先容許重複）；跳過 1 次", () => {
  eq(CFG.STREAK, { START_OFFSET: 300, MIN_START: 400, STEP: 40, SKIPS: 1 });
  eq([PL.streakStart(1000), PL.streakStart(700), PL.streakStart(699), PL.streakStart(500), PL.streakStart(100), PL.streakStart(2000)], [700, 400, 400, 400, 400, 1700], "謎題分 − 300，最低 400");
  eq([PL.streakTarget(700, 0), PL.streakTarget(700, 1), PL.streakTarget(700, 5), PL.streakTarget(400, 10)], [700, 740, 900, 800], "目標分數 = 起始 + 40 × 連勝");
  const mk = (id, r) => ({ id, rating: r, fen: "", moves: [], themes: ["fork"] });
  const pool = [mk("aaaaa", 690), mk("bbbbb", 705), mk("ccccc", 760), mk("ddddd", 745), mk("eeeee", 900)];
  eq(PL.nearestPuzzle(pool, 740, {}).puzzle.id, "ddddd", "最接近 740 係 745"); eq(PL.nearestPuzzle(pool, 740, {}).distance, 5);
  eq(PL.nearestPuzzle(pool, 740, { done: ["ddddd"] }).puzzle.id, "ccccc", "做過嘅唔揀（760，距離 20）");
  eq(PL.nearestPuzzle(pool, 740, { done: ["ddddd"], exclude: ["ccccc"] }).puzzle.id, "bbbbb", "本輪已用嘅唔揀");
  eq(PL.nearestPuzzle(pool, 740, { done: pool.map(p => p.id) }), null, "全部做過：冇（除非容許重複）");
  eq(PL.nearestPuzzle(pool, 740, { done: pool.map(p => p.id), allowDone: true }).puzzle.id, "ddddd", "容許重複：揀最接近");
  eq(PL.nearestPuzzle(pool, 9999, {}).puzzle.id, "eeeee", "目標超出範圍：揀最難嘅");
  eq(PL.nearestPuzzle([], 700, {}), null);
  const tie = [mk("t1111", 700), mk("t2222", 700), mk("t3333", 700)];
  eq(new Set([0, 0.4, 0.9].map(x => PL.nearestPuzzle(tie, 700, { rng: () => x }).puzzle.id)).size, 3, "距離相同：隨機揀");
  eq(PL.streakText(7), "連勝 7 題"); eq(PL.streakBest(5, 7), { best: 7, isNew: true }); eq(PL.streakBest(5, 3), { best: 5, isNew: false }); eq(PL.streakBest(5, 5), { best: 5, isNew: false }, "打平唔算新紀錄");
  // 用真實題庫（全部 2,450 題）：每個目標分數都揀到接近嘅題目
  const all = [].concat(...fs.readdirSync(path.join(ROOT, "data/puzzles")).filter(f => /^r\d{4}\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(ROOT, "data/puzzles", f), "utf8")).map(PL.fromRow)));
  ok(all.length > 2400, "題庫 " + all.length + " 題");
  for (const target of [400, 520, 700, 880, 1000, 1200, 1300]) { const r = PL.nearestPuzzle(all, target, {}); ok(r && r.distance <= 10, "目標 " + target + "：揀到 " + r.puzzle.rating + "（距離 " + r.distance + "）"); }
  // 模擬一輪連勝：每次都揀未用過嘅最接近題目，目標按 +40 上升，題目不重複
  const used = []; let target = PL.streakStart(1000);
  for (let w = 0; w < 12; w++) { const r = PL.nearestPuzzle(all, PL.streakTarget(PL.streakStart(1000), w), { exclude: used }); ok(r.distance <= 12, "第 " + (w + 1) + " 題分數 " + r.puzzle.rating); used.push(r.puzzle.id); }
  eq(new Set(used).size, 12, "12 題不重複");
});
test("謎題連勝（頁面規則）：跳過 1 次（唔計答錯）、冇提示、答錯結束並顯示正確答案、連勝唔改謎題分、每答啱計入「謎題 5 題」、答錯入錯題本、最高連勝入白名單同備份、首頁卡顯示真數字", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/puzzles.js"), "utf8");
  const a = src.indexOf("async function pickStreak"), b = src.indexOf("/* ---------- 我的謎題"), code = src.slice(a, b);
  ok(code.includes("CFG.STREAK.SKIPS") && code.includes("if (res.outcome === \"skip\") { skips--; continue; }"), "跳過：用一次就少一次，連勝同目標分數唔變");
  ok(code.includes('disabled: ctx.skips <= 0') && code.includes("已用完"), "跳過用完：掣停用");
  ok(!/id: "hint"/.test(code) && !/提示/.test(noComments10(code)), "連勝冇提示掣");
  ok(code.includes("uci === moves[idx] || mate"), "最後一步其他將死都算啱");
  ok(code.includes("答錯了，連勝結束") && code.includes("resolve({ outcome: \"lose\"") && code.includes("最後一題的正確走法是") && code.includes('brush: "green"'), "答錯：結束，顯示連勝題數同最後一題正確答案（箭頭）");
  ok(!/applyResult|pz\.rating|\.rated/.test(code), "連勝唔改謎題分、唔計已評分題數");
  ok(code.includes('CO.Activity.log("puzzle", { ok: true, delta: 0 })') && (code.match(/CO\.Activity\.log/g) || []).length === 1, "只喺答啱嗰一題計入每日任務「謎題 5 題」");
  ok(code.includes("PL.updateWrongBook(pz.wrong, p.id, p.rating, false)") && code.includes("PL.markDone(pz.done, p.id)"), "答錯嘅題目入錯題本；做過嘅題目記入 done");
  ok(code.includes("pz.bestStreak = Math.max(pz.bestStreak, wins)"), "最高連勝即時更新");
  ok(code.includes("PL.streakStart(startRating)") && code.includes("PL.streakTarget(start, wins)") && code.includes("PL.nearestPuzzle(pool, target"), "起始分數、目標分數、最接近題目");
  ok(src.includes('id: "go-streak"') && src.includes('"謎題連勝（最高 " + s.bestStreak + " 題）"'), "謎題首頁有連勝入口，顯示最高連勝");
  ok(!CANTO10.test(noComments10(code)), "連勝畫面文字用書面語");
  // 儲存：puzzles.bestStreak 白名單
  eq(State.defaultState().puzzles.bestStreak, 0);
  const n = State.normalizeState({ puzzles: { rating: 800, bestStreak: 12.6 } }).puzzles; eq([n.rating, n.bestStreak], [800, 13], "取整");
  eq(State.normalizeState({ puzzles: { bestStreak: -5 } }).puzzles.bestStreak, 0, "夾 0"); eq(State.normalizeState({ puzzles: { bestStreak: "x" } }).puzzles.bestStreak, 0);
  const s = State.normalizeState({ puzzles: { rating: 900, bestStreak: 9 } });
  eq(State.parseBackup(State.exportBackup(s)).puzzles.bestStreak, 9, "備份往返");
  eq(State.normalizeState(s), s, "冪等");
  // 每答啱一題計入每日任務「謎題 5 題」：模擬連勝 5 題
  const st = State.defaultState(), dd = new Date(2026, 10, 29, 12, 0, 0);
  for (let i = 0; i < 5; i++) DAILY.apply(st, "puzzle", { ok: true, delta: 0 }, dd);
  const task = DAILY.status(st, dd).items.find(i => i.id === "puzzles");
  eq([task.have, task.need, task.ok], [5, 5, true], "連勝答啱 5 題 → 「謎題 5 題」完成"); eq(st.daily.days["2026-11-29"].pdelta, 0, "唔影響謎題分變動");
  // 首頁卡
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8"), mods = require(path.join(ROOT, "js/modules.js"));
  ok(home.includes('"・最高連勝 " + homeState.puzzles.bestStreak + " 題"') && home.includes("CO.CoordsLogic.bestTimed(homeState.records)"), "首頁卡：最高連勝、座標最佳成績（真數字）");
  ok(mods.find(m => m.href === "rules.html").dynamicSub === "rules" && fs.readFileSync(path.join(ROOT, "index.html"), "utf8").includes("js/coords-logic.js"), "「規則快測與小遊戲」卡用動態文字");
});

/* ======================= 第 11 階段（比賽準備：比賽規則、讀譜、記譜） ======================= */
const TRU = require(path.join(ROOT, "data/tournament-rules.js"));
const NTL = require(path.join(ROOT, "js/notation-logic.js"));
const NTD = require(path.join(ROOT, "data/notation.js"));
const noComments11 = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
const CANTO11 = /[嘅咗唔佢喺俾啲嘢冇哋嚟嗰咁乜咩啱睇揀攞畀係諗仲晒呢哩囉喇喎撳搵揸咀隻]|點樣|點解|邊個|而家/;
/* 喺 fen 走 san，回傳判斷用嘅資料 */
const desc11 = (fen, san) => { const g = new Chess(fen), legal = g.moves({ verbose: true }), m = g.move(san); return NTL.describe(m, legal); };

test("比賽規則題資料：5 組 × 5 題＝25 題；題型、選項、答案、解釋齊全；每題有條文編號同原文摘錄；涵蓋指定條文；說明卡 3–5 點；書面語", () => {
  eq(TRU.GROUPS.map(g => g.id), ["touch", "clock", "illegal", "score", "draw"]);
  const all = [].concat(...TRU.GROUPS.map(g => g.questions));
  eq(all.length, 27); TRU.GROUPS.forEach(g => eq(g.questions.length, g.id === "illegal" ? 7 : 5, g.id + "：5 題一組（違例組 7 題）"));
  for (const q of all) {
    ok(["tf", "mc3", "scene"].includes(q.type), "題型 " + q.type);
    if (q.type === "tf") eq(q.options, ["是", "不是"], "是非題選項"); else eq(q.options.length, 3, "三選一／情境題 3 個選項：" + q.q.slice(0, 20));
    ok(new Set(q.options).size === q.options.length && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, "答案 index 有效");
    ok(q.q.length >= 10 && q.explain.length >= 10 && /。$/.test(q.explain), "題目同一句解釋：" + q.q.slice(0, 20));
    ok(/^((\d+\.)+\d+|[A-C](\.\d+)+)(、(\d+\.)+\d+)*$/.test(q.law) && q.quote.length >= 30, "條文編號 " + q.law + " 同原文摘錄");
    ok(!CANTO11.test(q.q + q.options.join("") + q.explain), "書面語：" + q.q.slice(0, 20));
  }
  const laws = new Set([].concat(...all.map(q => q.law.split("、"))));
  for (const l of ["4.2.1", "4.3.1", "4.3.2", "4.4.1", "4.4.2", "4.7", "6.2.3", "7.5.2", "7.5.3", "7.5.4", "7.5.5", "A.3", "8.1.1", "8.1.2", "A.2", "9.2", "9.3", "9.6.1", "9.6.2", "6.9", "A.1"]) ok(laws.has(l), "涵蓋條文 " + l);
  eq(new Set(all.filter(q => q.type !== "tf").map(q => q.answer)).size, 3, "答案位置有分散（唔會全部係第一個）");
  ok(all.some(q => q.type === "tf") && all.some(q => q.type === "scene") && all.some(q => q.type === "mc3"), "三種題型都有");
  // 指定內容：摸馬改走象唔得；三次重複要申請；五次自動；快棋 1 分鐘；15+5 係快棋
  const find = re => all.find(q => re.test(q.q));
  eq(find(/摸了自己的馬/).options[find(/摸了自己的馬/).answer], "不可以，必須走這匹馬");
  ok(find(/第三次出現/).options[find(/第三次出現/).answer].includes("申請"), "三次重複：要申請");
  eq(find(/第五次/).options[find(/第五次/).answer], "自動和棋");
  eq(find(/快棋比賽中，你第一次完成違例走法/).options[find(/快棋比賽中，你第一次完成違例走法/).answer], "1 分鐘");
  eq(find(/15 分鐘，每步加 5 秒/).options[find(/15 分鐘，每步加 5 秒/).answer], "快棋");
  ok(find(/chess\.com/) && find(/chess\.com/).answer === 1, "講明 App／chess.com 自動判和同實體比賽唔同");
  for (const g of TRU.GROUPS) { ok(g.card.length >= 3 && g.card.length <= 5 && !CANTO11.test(g.card.join("") + g.title + g.desc), g.id + "：說明卡 " + g.card.length + " 點、書面語"); }
  ok(TRU.GROUPS.find(g => g.id === "draw").card.some(p => p.includes("chess.com")), "和棋說明卡講明同 chess.com 唔同");
  // 快棋定義計算（附錄 A.1）：時間 + 60 × 每步加秒，多於 10 分鐘而少於 60 分鐘
  const rapid = (min, inc) => { const t = min + inc; return t > 10 && t < 60; };
  eq([rapid(15, 5), rapid(50, 10), rapid(10, 0), rapid(25, 10)], [true, false, false, true], "15+5＝20 分鐘（快棋）；50+10＝60 分鐘（唔係快棋）");
});
test("讀譜／記譜資料：三級棋步全部係開局路線或 Lichess 謎題嘅真實棋步，chess.js 驗證合法；各級包含應有符號（高級真係有消除歧義、升變、吃過路兵）", () => {
  const OPN = require(path.join(ROOT, "data/openings.js")).ROUTES.map(r => r.id);
  const cnt = { 1: {}, 2: {}, 3: {} };
  for (const lv of [1, 2, 3]) {
    ok(NTD[lv].length >= (lv === 1 ? 20 : 40), "第 " + lv + " 級 " + NTD[lv].length + " 段");
    for (const row of NTD[lv]) {
      const s = NTL.parseSeg(row);
      ok(s.src.kind === "opening" ? OPN.includes(s.src.id) : /^[A-Za-z0-9]{5}$/.test(s.src.id), "來源 " + s.src.kind + " " + s.src.id);
      const g = new Chess(s.fen);
      eq([s.ucis.length, s.sans.length, s.feats.length].every(n => n === s.ucis.length), true);
      s.ucis.forEach((u, i) => {
        const m = g.move(parse9(u));
        eq(m.san, s.sans[i], "SAN 同 chess.js 一致");
        const f = s.feats[i];
        ["x", "+", "#", "O", "D", "P", "E"].forEach(ch => { if (f.includes(ch)) cnt[lv][ch] = (cnt[lv][ch] || 0) + 1; });
        eq(f.includes("x"), !!m.captured); eq(f.includes("P"), !!m.promotion); eq(f.includes("E"), m.flags.includes("e"));
        eq(f.includes("D"), /^[KQRBN][a-h1-8]{1,2}x?[a-h][1-8]/.test(m.san));
        if (lv === 1) ok(!/[x+#=]|O-O/.test(m.san) && !f, "初級：普通走法 " + m.san);
        if (lv === 2) ok(!/[DPE]/.test(f), "中級：冇消除歧義、升變、吃過路兵");
      });
      if (lv === 2) ok(s.feats.some(f => /[x+#O]/.test(f)), "中級每段都有吃子、將軍或易位");
      if (lv === 3) ok(s.feats.some(f => /[DPE]/.test(f)), "高級每段都有消除歧義、升變或吃過路兵");
    }
  }
  ok(cnt[2].x >= 50 && cnt[2]["+"] >= 30 && cnt[2].O >= 3, "中級：吃子 " + cnt[2].x + "、將軍 " + cnt[2]["+"] + "、易位 " + cnt[2].O);
  ok(cnt[3].D >= 30 && cnt[3].P >= 30 && cnt[3].E >= 5, "高級：消除歧義 " + cnt[3].D + "、升變 " + cnt[3].P + "、吃過路兵 " + cnt[3].E + " 步");
  ok(NTD[1].some(r => r[0] === "o") && NTD[2].some(r => r[0] === "o"), "初級、中級有開局路線");
  // 每輪 10 步：中級一定有吃子同將軍；高級一定有消除歧義、升變、吃過路兵
  let seed = 7; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const lv of [1, 2, 3]) for (let t = 0; t < 60; t++) {
    const parts = NTL.buildRound(NTD[lv].map(NTL.parseSeg), lv, rng), mv = NTL.roundMoves(parts), fs_ = mv.map(m => m.feat).join("");
    eq(mv.length, 10, "每輪 10 步");
    if (lv === 2) ok(fs_.includes("x") && fs_.includes("+"), "中級一輪有吃子同將軍");
    if (lv === 3) ok(fs_.includes("D") && fs_.includes("P") && fs_.includes("E"), "高級一輪有消除歧義、升變、吃過路兵");
    if (lv === 1) ok(!fs_, "初級一輪全部普通走法");
  }
  eq(NTL.numberedText("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", ["e4", "e5", "Nf3"]), "1.e4 e5 2.Nf3");
  eq(NTL.numberedText("8/8/8/8/8/8/8/K6k b - - 0 23", ["Kg1", "Kb1", "Kh1"]), "23...Kg1 24.Kb1 Kh1", "黑方先走：23...");
});
test("記譜判斷（根據附錄 C）：一定要寫：棋子字母、到達格、兵吃子出發直行、消除歧義、升變棋子、易位；可以省略：x、+、#、e.p.、升變嘅「=」；寫咗嘅符號要啱", () => {
  const S = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const nf3 = desc11(S, "Nf3");
  eq(NTL.judge("Nf3", nf3).ok, true); eq(NTL.judge("Ng1f3", nf3).ok, true, "長寫法（C.8）"); eq(NTL.judge("Bf3", nf3).ok, false, "棋子字母錯");
  eq(NTL.judge("Nf6", nf3).ok, false, "到達格錯"); eq(NTL.judge("Nxf3", nf3).ok, false, "冇吃子寫 x"); eq(NTL.judge("Nf3+", nf3).ok, false, "冇將軍寫 +"); eq(NTL.judge("Ngf3", nf3).ok, true, "唔需要嘅消除歧義：當啱（第 12 階段）"); eq(NTL.judge("Ngf3", nf3).hint, "正確，不過這裡不需要寫 g");
  const e4 = desc11(S, "e4");
  eq([NTL.judge("e4", e4).ok, NTL.judge("e2e4", e4).ok, NTL.judge("Pe4", e4).ok, NTL.judge("e3", e4).ok], [true, true, false, false], "兵：e4、e2e4 啱；Pe4、e3 錯");
  ok(NTL.judge("Pe4", e4).reason.includes("不用寫字母 P"));
  // 兵吃子（C.9.3）：要寫出發直行；x 可以省略
  const px = desc11("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2", "exd5");
  eq([NTL.judge("exd5", px).ok, NTL.judge("ed5", px).ok, NTL.judge("e4xd5", px).ok, NTL.judge("xd5", px).ok, NTL.judge("d5", px).ok], [true, true, true, false, false], "exd5／ed5／e4xd5 啱；xd5、d5 錯");
  // 將軍、將死（C.13.4、C.13.5 可以省略）
  const chk = desc11("4k3/8/8/8/8/8/8/R3K3 w Q - 0 1", "Ra8+");
  eq([NTL.judge("Ra8+", chk).ok, NTL.judge("Ra8", chk).ok, NTL.judge("Ra8#", chk).ok], [true, true, false], "Ra8+、Ra8 啱；只係將軍寫 # 錯");
  ok(NTL.judge("Ra8", chk).notes.some(n => n.includes("+ 可寫可不寫")), "省略 + 有說明");
  const mate = desc11("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "Ra8#");
  eq([NTL.judge("Ra8#", mate).ok, NTL.judge("Ra8", mate).ok, NTL.judge("Ra8++", mate).ok, NTL.judge("Ra8+", mate).ok], [true, true, true, true], "將死：#、++、+、唔寫都接受");
  // 吃子 x（C.9、C.13.3 可以省略）
  const cap = desc11("4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1", "Qxd5");
  eq([NTL.judge("Qxd5", cap).ok, NTL.judge("Qd5", cap).ok, NTL.judge("Qd1xd5", cap).ok, NTL.judge("Qd1d5", cap).ok], [true, true, true, true]);
  ok(NTL.judge("Qd5", cap).notes.some(n => n.includes("x 可寫可不寫")));
  // 易位（C.13.1、C.13.2）：0-0 或 O-O
  const oo = desc11("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "O-O");
  eq([NTL.judge("O-O", oo).ok, NTL.judge("0-0", oo).ok, NTL.judge("O-O-O", oo).ok, NTL.judge("Kg1", oo).ok, NTL.judge("Ke1g1", oo).ok], [true, true, false, false, false]);
  const ooo = desc11("r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1", "O-O-O");
  eq([NTL.judge("O-O-O", ooo).ok, NTL.judge("0-0-0", ooo).ok, NTL.judge("O-O", ooo).ok], [true, true, false]);
  // 升變（C.11：d8Q；chess.js 寫 d8=Q）：要寫新棋子，「=」可寫可不寫
  const pro = desc11("8/3P4/8/8/8/8/k7/4K3 w - - 0 1", "d8=Q");
  eq([NTL.judge("d8=Q", pro).ok, NTL.judge("d8Q", pro).ok, NTL.judge("d8", pro).ok, NTL.judge("d8=N", pro).ok, NTL.judge("d7d8Q", pro).ok], [true, true, false, false, true]);
  const proC = desc11("2r5/3P4/8/8/8/8/k7/4K3 w - - 0 1", "dxc8=Q");
  eq([NTL.judge("dxc8=Q", proC).ok, NTL.judge("dc8Q", proC).ok, NTL.judge("xc8=Q", proC).ok], [true, true, false]);
  // 吃過路兵（e.p. 可以省略）
  const ep = desc11("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "exd6");
  eq([NTL.judge("exd6", ep).ok, NTL.judge("exd6e.p.", ep).ok, NTL.judge("ed6", ep).ok, ep.ep], [true, true, true, true]);
  // 消除歧義（C.10，用附錄 C 嘅例子）
  const k1 = desc11("4k3/8/8/8/8/8/8/4N1NK w - - 0 1", "Ngf3");          // 馬喺 g1、e1：同一橫行 → 寫出發直行
  eq([NTL.judge("Ngf3", k1).ok, NTL.judge("Nf3", k1).ok, NTL.judge("Nef3", k1).ok, NTL.judge("N1f3", k1).ok, NTL.judge("Ng1f3", k1).ok], [true, false, false, false, true], "g1、e1：Ngf3 啱；Nf3 漏寫；Nef3 錯馬；N1f3 分辨唔到");
  ok(NTL.judge("Nf3", k1).reason.includes("消除歧義"));
  const k2 = desc11("4k3/8/8/6N1/8/8/8/6NK w - - 0 1", "N5f3");          // 馬喺 g5、g1：同一直行 → 寫出發橫行
  eq([NTL.judge("N5f3", k2).ok, NTL.judge("Ngf3", k2).ok, NTL.judge("Nf3", k2).ok, NTL.judge("N1f3", k2).ok], [true, false, false, false]);
  const k3 = desc11("4k3/8/8/8/3N4/8/7N/7K w - - 0 1", "Nhf3");          // 馬喺 h2、d4：直行、橫行都唔同 → 首選直行（C.10.3），寫橫行亦接受
  eq([NTL.judge("Nhf3", k3).ok, NTL.judge("N2f3", k3).ok, NTL.judge("Ndf3", k3).ok, NTL.judge("Nf3", k3).ok, NTL.judge("Nhxf3", k3).ok], [true, true, false, false, false], "Nhf3（首選）、N2f3 都啱；Ndf3 錯馬；冇吃子寫 x 錯");
  const k4 = desc11("4k3/8/8/8/8/5p2/8/4N1NK w - - 0 1", "Ngxf3");       // 吃子時：Ngxf3 或 Ngf3（x 可以省略）
  eq([NTL.judge("Ngxf3", k4).ok, NTL.judge("Ngf3", k4).ok, NTL.judge("Nxf3", k4).ok], [true, true, false]);
  eq(NTL.judge("", nf3).ok, false); eq(NTL.judge("Zz9", nf3).ok, false);
  eq(NTL.judge("Nf3", nf3).standard, "Nf3", "答完顯示標準寫法");
  // 原始碼寫明根據附錄 C 嘅判斷規則
  const src = fs.readFileSync(path.join(ROOT, "js/notation-logic.js"), "utf8");
  ok(src.includes("C.13.3–C.13.6") && src.includes("C.10") && src.includes("C.11") && src.includes("C.9.3"), "判斷規則註明附錄 C 條文");
});
test("記譜：全部題目嘅標準寫法同可省略寫法都判啱；選擇題 4 個選項、3 個錯誤選項（常見錯誤）一定判錯而且唔同", () => {
  let n = 0;
  const kinds = {};
  for (const lv of [1, 2, 3]) for (const row of NTD[lv]) {
    const s = NTL.parseSeg(row), g = new Chess(s.fen);
    for (const u of s.ucis) {
      const legal = g.moves({ verbose: true }), m = g.move(parse9(u)), d = NTL.describe(m, legal);
      n++;
      eq(NTL.judge(d.san, d).ok, true, "標準寫法 " + d.san);
      eq(NTL.judge(d.san.replace(/[+#]$/, "").replace("x", "").replace("=", ""), d).ok, true, "省略 x、+、#、= 都啱：" + d.san);
      const ds = NTL.distractors(d, Math.random, 3);
      eq(ds.length, 3, d.san + "：3 個錯誤選項");
      ds.forEach(x => { ok(!NTL.judge(x.text, d).ok && x.text !== d.san, "錯誤選項確實錯：" + x.text + "（標準 " + d.san + "）"); kinds[x.kind] = (kinds[x.kind] || 0) + 1; });
      eq(new Set(ds.map(x => x.text)).size, 3);
      const c = NTL.choiceOptions(d, Math.random);
      ok(c.options.length === 4 && c.options[c.answer] === NTL.standard(d) && new Set(c.options).size === 4, "4 個選項，答案係標準寫法");
    }
  }
  ok(n > 1000, "驗證咗 " + n + " 步");
  for (const k of ["棋子字母錯", "漏寫消除歧義", "兵寫了字母 P", "兵吃子漏寫出發直行", "升變漏寫新棋子", "沒有吃子卻寫了 x", "沒有將軍卻寫了 +"]) ok(kinds[k] > 0, "有「" + k + "」類錯誤選項（" + kinds[k] + "）");
  ok(!kinds["漏寫 x"] && !kinds["漏寫 +"], "唔用「漏寫 x／+」做錯誤選項（附錄 C 話可以省略）");
});
test("記譜鍵盤、成績、白名單同備份、小練習計數、首頁入口（真數字）、頁面規則同書面語", () => {
  const flat = [].concat(...NTL.KEY_ROWS);
  for (const k of ["K", "Q", "R", "B", "N", "a", "b", "c", "d", "e", "f", "g", "h", "1", "2", "3", "4", "5", "6", "7", "8", "x", "+", "#", "=", "O-O", "O-O-O", "⌫"]) ok(flat.includes(k), "鍵盤有 " + k);
  eq(flat.length, 28);
  let t = [];
  for (const k of ["N", "b", "d", "2"]) t = NTL.pressKey(t, k);
  eq(NTL.keyText(t), "Nbd2");
  const t2 = NTL.pressKey(t, "⌫"); eq([NTL.keyText(t2), NTL.keyText(t)], ["Nbd", "Nbd2"], "刪除最後一個鍵，唔改動原本");
  eq(NTL.keyText(NTL.pressKey(NTL.pressKey([], "O-O-O"), "+")), "O-O-O+"); eq(NTL.pressKey(["O-O"], "⌫"), [], "易位鍵一次刪除");
  let long = []; for (let i = 0; i < 20; i++) long = NTL.pressKey(long, "a"); ok(NTL.keyText(long).length <= 13, "輸入長度有上限");
  // 成績
  const ids = ["rules-touch", "rules-clock", "rules-illegal", "rules-score", "rules-draw"].concat(NTL.RECORD_IDS);
  eq(TRU.GROUPS.map(g => "rules-" + g.id), ids.slice(0, 5));
  for (const id of ids) { ok(State.RECORD_IDS.includes(id), id + " 喺白名單"); eq(State.defaultState().records[id], { best: 0, plays: 0 }); }
  eq([NTL.readRecordId(3), NTL.writeRecordId("keys", 2)], ["read-3", "write-keys-2"]);
  let st = State.defaultState();
  st = State.recordResult(st, "rules-draw", 3); st = State.recordResult(st, "rules-draw", 5); st = State.recordResult(st, "rules-draw", 4);
  st = State.recordResult(st, "read-2", 8); st = State.recordResult(st, "write-keys-3", 9);
  eq([st.records["rules-draw"], st.records["read-2"], st.records["write-keys-3"]], [{ best: 5, plays: 3 }, { best: 8, plays: 1 }, { best: 9, plays: 1 }], "最佳成績取最高");
  const back = State.parseBackup(State.exportBackup(st));
  for (const id of ids) eq(back.records[id], st.records[id], id + " 備份往返");
  const dirty = State.normalizeState({ records: { "read-1": { best: 7.6, plays: "2" }, "read-9": { best: 3, plays: 1 } } });
  eq(dirty.records["read-1"], { best: 8, plays: 2 }); ok(!("read-9" in dirty.records), "未登記項目刪走");
  // 頁面
  const src = fs.readFileSync(path.join(ROOT, "js/tournament.js"), "utf8"), html = fs.readFileSync(path.join(ROOT, "tournament.html"), "utf8");
  eq((src.match(/CO\.Activity\.log\("mini"\)/g) || []).length, 3, "完成一組規則小測、一輪讀譜、一輪記譜：三處都計入小練習");
  ok(src.includes('"應該走 " + p.seg.sans[idx] + "（綠色箭頭）') && src.includes("board.undo()") && src.includes('brush: "green"'), "讀譜走錯：即時提示、撤回、綠色箭頭");
  ok(src.includes("NL.choiceOptions(d, Math.random)") && src.includes("NL.judge(text, d)") && src.includes("標準寫法："), "記譜：選擇同鍵盤都用同一套判斷，答完顯示標準寫法");
  ok(src.includes("board.play(parse(mv.uci)") && src.includes("再看一次"), "記譜：App 喺棋盤上走一步（有動畫），可以再看一次");
  ok(["data/tournament-rules.js", "data/notation.js", "js/notation-logic.js", "js/tournament.js", "js/activity.js", "js/speed.js"].every(f => html.includes(f)), "tournament.html 引用檔案齊全");
  ok(!CANTO11.test(noComments11(src) + html + noComments11(fs.readFileSync(path.join(ROOT, "js/notation-logic.js"), "utf8"))), "比賽準備畫面文字用書面語");
  ok(!/law|quote|條文/.test(noComments11(src)), "App 畫面唔顯示條文編號");
  const css = fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8");
  ok(/\.kbd-row \.kbd-key \{[^}]*min-height: 52px/.test(css), "鍵盤按鍵觸控範圍 >= 44px");
  // 首頁入口
  const mods = require(path.join(ROOT, "js/modules.js")), home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  const m = mods.find(x => x.href === "tournament.html");
  ok(m && m.name.startsWith("比賽準備") && m.dynamicSub === "tournament", "首頁有「比賽準備」入口");
  ok(home.includes('"規則小測最佳 " + sumRec("rules-", "best") + " / " + CFG.TOURNAMENT.RULES_TOTAL + "・讀譜 " + sumRec("read-", "plays") + " 次・記譜 " + sumRec("write-", "plays") + " 次"'), "入口顯示規則小測最佳成績、讀譜同記譜完成次數（由紀錄計出）");
  const st2 = State.defaultState(), dd = new Date(2026, 11, 5, 12, 0, 0);
  DAILY.apply(st2, "mini", {}, dd); eq(DAILY.status(st2, dd).items.find(i => i.id === "mini").ok, true, "小練習打勾");
});

/* ======================= 第 12 階段（修正比賽準備＋模擬比賽） ======================= */
const TSM = require(path.join(ROOT, "js/tournament-sim.js"));
const noComments12 = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
const CANTO12 = /[嘅咗唔佢喺俾啲嘢冇哋嚟嗰咁乜咩啱睇揀攞畀係諗仲晒呢哩囉喇喎撳搵揸咀隻]|點樣|點解|邊個|而家/;

test("A1：App 顯示文字冇條文編號（「第 X 條」「附錄」「條文」「Article」）；違例組 A.3 題解釋已改", () => {
  const REF = /第\s*[0-9０-９一二三四五六七八九十]+\s*條|附錄|條文|Article\s*\d|\b[A-C]\.\d+/;
  const bad = [];
  for (const g of TRU.GROUPS) {                              // 比賽規則：只掃描畫面會顯示嘅欄位（law、quote 唔顯示）
    const shown = [g.title, g.desc].concat(g.card, ...g.questions.map(q => [q.q].concat(q.options, q.explain)));
    shown.forEach(t => { if (REF.test(t)) bad.push(g.id + "：" + t.slice(0, 40)); });
  }
  eq(bad, [], "比賽規則畫面文字冇條文編號");
  const files = fs.readdirSync(path.join(ROOT, "js")).map(f => "js/" + f).concat(fs.readdirSync(path.join(ROOT, "data")).filter(f => /\.js$/.test(f) && f !== "tournament-rules.js").map(f => "data/" + f), fs.readdirSync(ROOT).filter(f => /\.html$/.test(f)));
  const hits = [];
  for (const f of files) noComments12(fs.readFileSync(path.join(ROOT, f), "utf8")).split("\n").forEach((l, i) => { if (REF.test(l)) hits.push(f + ":" + (i + 1) + " " + l.trim().slice(0, 60)); });
  eq(hits, [], "全部 App 程式／資料／頁面（註解除外）冇條文編號字眼");
  const a3 = TRU.GROUPS.find(g => g.id === "illegal").questions.find(q => /快棋比賽中，你第一次完成違例走法/.test(q.q));
  eq(a3.explain, "快棋比賽中，違例走法的處罰改為 1 分鐘，不是 2 分鐘。");
  // 判斷提示文字都冇條文編號
  const nl = fs.readFileSync(path.join(ROOT, "js/notation-logic.js"), "utf8");
  ok(!REF.test(noComments12(nl)), "記譜判斷提示冇「附錄」");
});
test("A2：快棋違例（A.5.2）：說明卡新一點、2 題新情境題、違例組 7 題；原文摘錄逐字取自官方全文", () => {
  const g = TRU.GROUPS.find(x => x.id === "illegal");
  eq(g.questions.length, 7); eq(g.card.length, 5);
  eq(g.card[4], "在大部分學界快棋賽，如果裁判沒有看到對手走了違例步，你要在自己走下一步之前舉手告訴裁判；你走了下一步，違例步就算數。");
  const q1 = g.questions.find(q => q.q === "快棋賽中，對手走了違例步，裁判沒有看到。你已經走了下一步，還可以提出嗎？");
  eq(q1.options[q1.answer], "不可以，違例步已經算數，比賽繼續"); eq(q1.type, "scene"); eq(q1.law, "A.5.2");
  const q2 = g.questions.find(q => /一名裁判要看很多盤棋/.test(q.q));
  ok(q2.options[q2.answer].includes("在自己走下一步之前提出") && q2.law === "A.5.2" && q2.type === "scene");
  ok(q1.quote.includes("If the opponent does not claim and the arbiter does not intervene, the illegal move shall stand and the game shall continue.") && q2.quote.includes("the opponent is entitled to claim, provided the opponent has not made his/her next move"), "摘錄係 A.5.2 原文");
  eq(TRU.GROUPS.reduce((a, x) => a + x.questions.length, 0), CFG.TOURNAMENT.RULES_TOTAL, "題目總數同 config 一致（27）");
  eq(CFG.TOURNAMENT.RULES_TOTAL, 27);
  ok(g.desc.includes("走下一步之前"), "組簡介提到要及時提出");
  ok(!CANTO12.test(JSON.stringify([g.card, g.questions.map(q => [q.q, q.options, q.explain])])), "新內容用書面語");
});
test("A3＋A4：記譜：多餘消除歧義當啱＋提示「正確，不過這裡不需要寫 g」；必要消除歧義漏寫仍然錯；升變 e8Q／e8=Q 都啱，標準寫法 e8Q（提示 chess.com 寫作 e8=Q）", () => {
  const S = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const nf3 = desc11(S, "Nf3");
  const r1 = NTL.judge("Ngf3", nf3);
  eq([r1.ok, r1.hint], [true, "正確，不過這裡不需要寫 g"], "唔需要嘅消除歧義：當啱＋提示");
  eq(NTL.judge("N1f3", nf3).hint, "正確，不過這裡不需要寫 1", "寫橫行都一樣"); eq(NTL.judge("Nf3", nf3).hint, "");
  eq([NTL.judge("Nhf3", nf3).ok, NTL.judge("N2f3", nf3).ok, NTL.judge("Nbf3", nf3).ok], [false, false, false], "寫錯嘅直行／橫行（唔係呢枚馬嘅位置）仍然錯");
  eq(NTL.judge("Ng1f3", nf3).hint, "", "完整出發格（長寫法）唔使提示");
  const k1 = desc11("4k3/8/8/8/8/8/8/4N1NK w - - 0 1", "Ngf3");
  eq([NTL.judge("Nf3", k1).ok, NTL.judge("Ngf3", k1).ok, NTL.judge("Ngf3", k1).hint], [false, true, ""], "必要嘅消除歧義漏寫：仍然錯；寫咗：啱，冇提示");
  ok(NTL.judge("Nf3", k1).reason.includes("消除歧義"));
  const k3 = desc11("4k3/8/8/8/3N4/8/7N/7K w - - 0 1", "Nhf3");
  eq([NTL.judge("Nhf3", k3).ok, NTL.judge("Ndf3", k3).ok, NTL.judge("Nf3", k3).ok], [true, false, false]);
  // 升變：標準寫法 e8Q（附錄 C.11），e8Q、e8=Q 都啱；顯示 chess.com 寫法
  const pro = desc11("8/3P4/8/8/8/8/k7/4K3 w - - 0 1", "d8=Q");
  eq([NTL.judge("d8Q", pro).ok, NTL.judge("d8=Q", pro).ok, NTL.judge("d8", pro).ok, NTL.judge("d8=N", pro).ok], [true, true, false, false]);
  eq([NTL.standard(pro), NTL.standardAlt(pro), NTL.judge("d8=Q", pro).standard, NTL.judge("d8=Q", pro).alt], ["d8Q", "d8=Q", "d8Q", "d8=Q"], "標準寫法 d8Q；chess.com 寫作 d8=Q");
  const proC = desc11("2r1k3/3P4/8/8/8/8/8/4K3 w - - 0 1", "dxc8=Q+");
  eq([NTL.standard(proC), NTL.standardAlt(proC)], ["dxc8Q+", "dxc8=Q+"]);
  eq([NTL.judge("dxc8Q+", proC).ok, NTL.judge("dxc8=Q+", proC).ok, NTL.judge("dc8Q", proC).ok, NTL.judge("dxc8Q", proC).ok], [true, true, true, true]);
  const plain = desc11(S, "e4"); eq([NTL.standard(plain), NTL.standardAlt(plain)], ["e4", ""], "非升變：標準寫法就係 SAN，冇額外提示");
  // 選擇題：升變題嘅正確選項係 e8Q 寫法；錯誤選項仍然全部錯；唔會有「e8=Q」呢類其實啱嘅錯誤選項
  let n = 0;
  for (const row of NTD[3]) {
    const seg = NTL.parseSeg(row), g = new Chess(seg.fen);
    for (const u of seg.ucis) {
      const legal = g.moves({ verbose: true }), m = g.move(parse9(u)), d = NTL.describe(m, legal);
      if (!d.promotion) continue;
      n++;
      const c = NTL.choiceOptions(d, Math.random);
      eq(c.options[c.answer], NTL.standard(d), "答案用 e8Q 寫法");
      ok(!c.options.includes(d.san) || d.san === NTL.standard(d), "唔會同時出現 e8=Q（其實啱）做錯誤選項");
      c.options.forEach((o, i) => { if (i !== c.answer) ok(!NTL.judge(o, d).ok, "錯誤選項確實錯：" + o); });
    }
  }
  ok(n >= 30, "驗證咗 " + n + " 個升變步");
  // 頁面：feedback 顯示標準寫法同 chess.com 寫法、多餘消除歧義提示
  const src = fs.readFileSync(path.join(ROOT, "js/tournament.js"), "utf8");
  ok(src.includes('"（chess.com 會寫作 " + alt + "）"') && src.includes("r.hint ? r.hint"), "畫面顯示 chess.com 寫法同多餘消除歧義提示");
});
test("A5：棋鐘新增兩個時間設定：每方 15 分鐘＋每步 5 秒（全港校際快棋賽）、每方 50 分鐘＋每步 10 秒（香港青少年錦標賽）；計時、加秒、白名單、備份", () => {
  eq(CFG.CLOCK.ORDER.slice(4), ["15+5", "50+10"]);
  eq([CFG.CLOCK.OPTIONS["15+5"].base, CFG.CLOCK.OPTIONS["15+5"].inc, CFG.CLOCK.OPTIONS["50+10"].base, CFG.CLOCK.OPTIONS["50+10"].inc], [900, 5, 3000, 10]);
  const a = CKL.create("15+5", 0);
  eq([a.w, a.b, a.inc], [900000, 900000, 5000]); CKL.tick(a, 8000); CKL.move(a, "w", 8000); eq(a.w, 897000, "走一步用 8 秒，加 5 秒 = 900 − 8 + 5");
  const b = CKL.create("50+10", 0); eq([b.w, b.inc, CKL.format(b.w)], [3000000, 10000, "50:00"]); CKL.tick(b, 3000); CKL.move(b, "w", 3000); eq(b.w, 3000000 - 3000 + 10000);
  eq(State.normalizeState({ playSetup: { clock: "50+10" } }).playSetup.clock, "50+10"); eq(State.normalizeState({ playSetup: { clock: "15+5" } }).playSetup.clock, "15+5");
  eq(State.normalizeState({ play: { current: { level: 2, color: "w", moves: ["e2e4"], clock: { id: "50+10", w: 2999000, b: 3000000 } } } }).play.current.clock, { id: "50+10", w: 2999000, b: 3000000 }, "進行中對局保存 50+10 剩餘時間");
  eq(State.parseBackup(State.exportBackup(State.normalizeState({ playSetup: { clock: "15+5" } }))).playSetup.clock, "15+5", "備份往返");
  for (const id of ["15+5", "50+10"]) { ok(CKL.isTimed(id)); ok(CFG.CLOCK.OPTIONS[id].label.length > 10); }
  // 附錄 A.1 計算：快棋＝時間＋60×每步加秒，多於 10 分鐘而少於 60 分鐘
  const rapid = id => { const o = CFG.CLOCK.OPTIONS[id], t = o.base / 60 + o.inc; return t > 10 && t < 60; };
  eq([rapid("15+5"), rapid("50+10"), rapid("10+5"), rapid("15+10")], [true, false, true, true], "15+5＝20 分鐘（快棋）；50+10＝60 分鐘（唔係快棋）；10+5＝15 分鐘（快棋）");
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(play.includes("CK.ORDER.map(id => el(\"button\"") && fs.readFileSync(path.join(ROOT, "css/board.css"), "utf8").includes(".seg.two"), "設定畫面用 CK.ORDER 產生按鈕（包括新設定）");
});
test("A6：shots6 冇網絡自動略過 chess.com 兩項（標示「略過（沒有網絡）」），唔當失敗", () => {
  const src = fs.readFileSync(path.join(ROOT, "tools/shots6.js"), "utf8");
  ok(src.includes("略過（沒有網絡）") && src.includes("api.chess.com/pub/player/hikaru") && src.includes("if (!online)"), "偵測網絡；冇網絡略過");
  ok((src.match(/略過（沒有網絡）/g) || []).length >= 2, "兩項都標示略過");
});
test("B 對手級別：第一輪＝目前電腦級別；贏 +1、輸 −1、和不變；限 1–8；代號對手 A、B…", () => {
  const mk = (start, results) => { let ev = TSM.newEvent({ clock: "15+5", rounds: 7, startLevel: start, rng: () => 0, date: "2026-12-09" }); results.forEach(r => { ev = TSM.addResult(ev, { result: r, reason: "draw" }); }); return ev; };
  eq(TSM.levelOf(mk(3, []), 0), 3, "第一輪＝目前級別");
  const ev = mk(3, ["win", "win", "draw", "loss", "loss", "loss"]);
  eq([0, 1, 2, 3, 4, 5, 6].map(r => TSM.levelOf(ev, r)), [3, 4, 5, 5, 4, 3, 2], "贏 +1、贏 +1、和不變、輸 −1、輸 −1、輸 −1");
  eq(ev.results.map(r => r.level), [3, 4, 5, 5, 4, 3], "每輪結果記低當輪對手級別");
  const top = mk(8, ["win", "win"]); eq([TSM.levelOf(top, 1), TSM.levelOf(top, 2)], [8, 8], "上限 8 級");
  const low = mk(1, ["loss", "loss"]); eq([TSM.levelOf(low, 1), TSM.levelOf(low, 2)], [1, 1], "下限 1 級");
  eq([TSM.nextLevel(8, "win"), TSM.nextLevel(1, "loss"), TSM.nextLevel(5, "draw"), TSM.nextLevel(5, "win"), TSM.nextLevel(5, "loss")], [8, 1, 5, 6, 4]);
  eq([0, 1, 2, 6].map(TSM.nameOf), ["對手 A", "對手 B", "對手 C", "對手 G"]);
  eq(TSM.newEvent({ startLevel: 99 }).startLevel, 8); eq(TSM.newEvent({ startLevel: -3 }).startLevel, 1);
  eq(CFG.TOURNAMENT.SIM, { ROUNDS: [5, 7], DEFAULT_ROUNDS: 7, CLOCKS: ["15+5", "50+10", "10+5"], DEFAULT_CLOCK: "15+5", MIN_LEVEL: 1, MAX_LEVEL: 8, POINTS: { win: 1, draw: 0.5, loss: 0 }, RECENT: 5 });
  eq(State.defaultState().tournament, { current: null, recent: [] });
});
test("B 設定同黑白輪流：預設 15+5、7 輪；可揀 50+10／10+5、5 輪；第一輪隨機；之後黑白輪流", () => {
  const d = TSM.newEvent({ startLevel: 3 }); eq([d.clock, d.rounds], ["15+5", 7], "預設 15+5、7 輪");
  eq(TSM.newEvent({ clock: "50+10", rounds: 5, startLevel: 3 }).clock, "50+10"); eq(TSM.newEvent({ clock: "10+5", rounds: 5, startLevel: 3 }).rounds, 5);
  eq([TSM.newEvent({ clock: "30m", startLevel: 3 }).clock, TSM.newEvent({ rounds: 6, startLevel: 3 }).rounds], ["15+5", 7], "未登記嘅選項退回預設");
  eq([TSM.newEvent({ startLevel: 3, rng: () => 0.1 }).firstColor, TSM.newEvent({ startLevel: 3, rng: () => 0.9 }).firstColor], ["w", "b"], "第一輪隨機（rng < 0.5 執白）");
  const seen = new Set(); for (let i = 0; i < 60; i++) seen.add(TSM.newEvent({ startLevel: 3 }).firstColor); eq(seen.size, 2, "兩種顏色都會出現");
  for (const fc of ["w", "b"]) {
    const ev = TSM.newEvent({ startLevel: 3, rounds: 7, rng: () => (fc === "w" ? 0 : 0.99) });
    eq([0, 1, 2, 3, 4, 5, 6].map(r => TSM.colorOf(ev, r)), [0, 1, 2, 3, 4, 5, 6].map(r => (r % 2 === 0 ? fc : fc === "w" ? "b" : "w")), "黑白輪流（第一輪 " + fc + "）");
  }
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(play.includes("clockId: ev.clock") && play.includes("tn: true") && play.includes("if (!G.tn) update(s => { s.playLevel = G.level; })"), "模擬比賽用所選時限；唔改玩家目前級別");
  ok(/if \(G\.tn\) btnRow\.append\(claimBtn, resignBtn\); else btnRow\.append\(undoBtn, hintBtn, resignBtn\)/.test(play) && play.includes("coach: false, tn: true"), "模擬比賽冇悔棋、提示、教練模式");
});
test("B 和棋規則：三次重複同 50 步唔會自動和棋、要申請；五次重複同 75 步自動和棋；將死優先", () => {
  const sh = n => { const b = ["g1f3", "g8f6", "f3g1", "f6g8"], o = []; for (let i = 0; i < n; i++) o.push(b[i % 4]); return o; };
  const at = n => { const g = new Chess(); sh(n).forEach(u => g.move(parse9(u))); return { g, u: sh(n) }; };
  // 三次重複（第 8 個半步，輪到白方）
  let x = at(7); eq([TSM.drawState(Chess, x.u).reps, TSM.drawState(Chess, x.u).claim], [2, null], "第 2 次：未可以申請");
  x = at(8); let d = TSM.drawState(Chess, x.u); eq([d.reps, d.claim, d.auto], [3, "threefold", null], "第 3 次：可以申請，唔自動");
  eq(TSM.endState(Chess, x.g, x.u).over, false, "三次重複：比賽繼續（唔自動和棋）");
  eq(x.g.isThreefoldRepetition(), true, "chess.js 自己會當三次重複（呢度要覆蓋）");
  const co = TSM.claimOption(Chess, x.u, x.g.turn(), "w"); eq([co.reason, co.label], ["threefold", "申請和棋（三次重複）"]);
  eq(TSM.claimOption(Chess, x.u, x.g.turn(), "b"), null, "唔係輪到你走：唔出現申請掣");
  // 繼續走棋之後申請機會消失
  const g2 = new Chess(); sh(8).concat(["e2e4"]).forEach(u => g2.move(parse9(u)));
  eq(TSM.claimOption(Chess, sh(8).concat(["e2e4"]), g2.turn(), "b"), null, "走咗其他棋步（局面唔同）：冇得申請");
  // 五次重複（第 16 個半步）
  x = at(15); d = TSM.drawState(Chess, x.u); eq([d.reps, d.claim, d.auto], [4, "threefold", null], "第 4 次：仍然只可以申請");
  x = at(16); d = TSM.drawState(Chess, x.u); eq([d.reps, d.auto], [5, "fivefold"], "第 5 次：自動和棋");
  const es = TSM.endState(Chess, x.g, x.u); eq([es.over, es.result, es.reason], [true, "draw", "fivefold"]); ok(es.text.includes("自動和棋"));
  // 唔重複局面嘅 50 步／75 步：用移動兵以外嘅長路線太麻煩，直接用 halfmove 欄位嘅 FEN 驗證判斷數字
  const fen100 = "8/8/8/8/8/k7/8/K6R w - - 100 80", fen150 = "8/8/8/8/8/k7/8/K6R w - - 150 105";
  const d100 = TSM.drawState(Chess, [], fen100), d149 = TSM.drawState(Chess, [], "8/8/8/8/8/k7/8/K6R w - - 149 105"), d150 = TSM.drawState(Chess, [], fen150);
  eq([d100.claim, d100.auto], ["fifty", null], "50 步：要申請"); eq([d149.claim, d149.auto], ["fifty", null], "149 個半步：仍然只可以申請");
  eq([d150.claim, d150.auto], [null, "move75"], "75 步：自動和棋");
  eq(TSM.claimOption(Chess, [], "w", "w", fen100).label, "申請和棋（50 步）");
  eq(TSM.endState(Chess, new Chess(fen100), [], fen100).over, false); eq(TSM.endState(Chess, new Chess(fen150), [], fen150).reason, "move75");
  // 將死優先：第 150 個半步係將死（底線將死），就係將死，唔係 75 步和棋
  const fm = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 149 105", gm = new Chess(fm); gm.move("Ra8");
  const em = TSM.endState(Chess, gm, ["a1a8"], fm); eq([em.over, em.reason, em.result], [true, "checkmate", "w"], "將死優先");
  eq(TSM.drawState(Chess, ["a1a8"], fm).auto, "move75", "（同一局面如果唔係將死，就會係 75 步自動和棋）");
  // 子力不足／逼和照常自動
  eq(TSM.endState(Chess, new Chess("8/8/8/8/8/k7/8/K7 w - - 0 1"), [], "8/8/8/8/8/k7/8/K7 w - - 0 1").reason, "insufficient");
  eq(TSM.endState(Chess, new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), [], "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").reason, "stalemate");
  eq(TSM.endState(Chess, new Chess("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1"), [], "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1").reason, "checkmate");
  eq(PLG.REASON_TEXT.fivefold.includes("五次"), true); eq(PLG.REASON_TEXT.move75.includes("75"), true);
  // 原始碼：模擬比賽用 TS.endState、申請掣、唔用 PlayLogic.endState
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(play.includes("G.tn ? TS.endState(Chess, board.game, history().map(uciOf)) : PLG.endState(board.game)") && play.includes("TS.claimOption(Chess, history().map(uciOf), g.turn(), G.color)") && play.includes('id: "claim-draw"'), "對局頁面：模擬比賽用專用結束判斷同申請和棋掣");
});
test("B 計分、積分表、總結：勝 1、和 0.5、負 0；積分表欄位；總結數字（總分、勝和負、執白執黑、每局大錯）", () => {
  let ev = TSM.newEvent({ clock: "15+5", rounds: 7, startLevel: 3, rng: () => 0, date: "2026-12-09" });          // firstColor w
  const results = ["win", "draw", "loss", "win", "win", "draw", "loss"];
  results.forEach((r, i) => { ev = TSM.addResult(ev, { result: r, reason: r === "win" ? "checkmate" : r === "draw" ? "fivefold" : "resign", pgn: "1. e4 e5", plies: 10 + i, blunders: i % 2 === 0 ? i : null }); });
  eq(TSM.isFinished(ev), true); eq(TSM.nextRound(ev), null);
  eq(TSM.totalScore(ev), 4, "1+0.5+0+1+1+0.5+0 = 4");
  const st = TSM.standings(ev);
  eq(st.map(r => r.total), [1, 1.5, 1.5, 2.5, 3.5, 4, 4], "累積分");
  eq(st[0], { round: 1, name: "對手 A", level: 3, color: "w", result: "win", total: 1 });
  eq(st.map(r => r.level), [3, 4, 4, 3, 4, 5, 5], "對手級別按結果升降");
  eq(st.map(r => r.color), ["w", "b", "w", "b", "w", "b", "w"], "黑白輪流");
  eq(Object.keys(st[0]), ["round", "name", "level", "color", "result", "total"], "積分表欄位：輪次、對手、級別、顏色、結果、累積分");
  const sm = TSM.summary(ev);
  eq([sm.total, sm.rounds, sm.w, sm.d, sm.l], [4, 7, 3, 2, 2]);
  eq(sm.white, { games: 4, score: 2, w: 2, d: 0, l: 2 }, "執白（第 1、3、5、7 輪：勝、負、勝、負）");
  eq(sm.black, { games: 3, score: 2, w: 1, d: 2, l: 0 }, "執黑（第 2、4、6 輪：和、勝、和）");
  eq(sm.blunders, [0, null, 2, null, 4, null, 6], "每局大錯數目（未檢討 null）");
  eq(TSM.blunderTotals(sm), { total: 12, reviewed: 4, unreviewed: 3 });
  eq([TSM.scoreText(4), TSM.scoreText(3.5), TSM.scoreText(0.5), TSM.scoreText(0)], ["4", "3.5", "0.5", "0"]);
  let thrown = false; try { TSM.addResult(ev, { result: "win" }); } catch (e) { thrown = true; } ok(thrown, "完成之後唔可以再加");
  const before = JSON.stringify(ev); TSM.addResult(TSM.newEvent({ startLevel: 3 }), { result: "win" }); eq(JSON.stringify(ev), before, "唔改動傳入物件");
  // 5 輪賽
  let e5 = TSM.newEvent({ rounds: 5, startLevel: 2, rng: () => 0.9 }); eq([TSM.isFinished(e5), TSM.nextRound(e5).no], [false, 1]);
  for (let i = 0; i < 5; i++) e5 = TSM.addResult(e5, { result: "draw" });
  eq([TSM.isFinished(e5), TSM.totalScore(e5)], [true, 2.5]);
  // 頁面：積分表、休息建議、總結
  const src = fs.readFileSync(path.join(ROOT, "js/tournament.js"), "utf8");
  ok(src.includes('"輪", "對手", "級別", "顏色", "結果", "累積分"') && src.includes("建議休息一下再開始下一輪，不強制。") && src.includes('"下一輪（第 "'), "積分表欄位、休息建議（唔強制）、下一輪掣");
  ok(src.includes('"執白"') && src.includes('"執黑"') && src.includes("sim-blunder-total") && src.includes("分析未檢討的對局"), "總結：執白執黑成績、大錯、分析掣");
  ok(!CANTO12.test(noComments12(src)) && !CANTO12.test(noComments12(fs.readFileSync(path.join(ROOT, "js/tournament-sim.js"), "utf8"))), "模擬比賽畫面文字書面語");
});
test("B 儲存：中途離開恢復、最近 5 次紀錄、白名單同備份往返；計入勝負、連贏、每日任務", () => {
  let ev = TSM.newEvent({ clock: "50+10", rounds: 5, startLevel: 4, rng: () => 0.7, date: "2026-12-09" });
  ev = TSM.addResult(ev, { result: "win", reason: "checkmate", pgn: "1. e4 e5", plies: 40, blunders: 2 });
  const s = State.normalizeState({ tournament: { current: ev, recent: [] }, play: { current: { level: 5, color: "b", moves: ["e2e4"], tn: true, clock: { id: "50+10", w: 2900000, b: 3000000 } } } });
  eq(s.tournament.current.results.length, 1); eq(s.tournament.current.clock, "50+10"); eq(s.tournament.current.results[0], { result: "win", reason: "checkmate", pgn: "1. e4 e5", plies: 40, level: 4, color: "b", blunders: 2 });
  eq([s.play.current.tn, s.play.current.clock.id], [true, "50+10"], "中途離開：進行中嗰局（tn）同剩餘時間保存");
  eq(State.normalizeState({ play: { current: { level: 5, color: "b", moves: ["e2e4"], tn: true } } }).play.current.tn, false, "冇計時就唔可能係模擬比賽嘅一局");
  const back = State.parseBackup(State.exportBackup(s));
  eq(back.tournament, s.tournament, "備份往返"); eq(back.play.current.tn, true);
  eq(State.normalizeState(s), s, "冪等");
  // 清洗：未登記時限、輪數夾範圍、結果多過輪數截走
  const dirty = State.normalizeState({ tournament: { current: { clock: "30m", rounds: 7, results: [] }, recent: "x" } }); eq(dirty.tournament, { current: null, recent: [] }, "未登記嘅時限：唔接受");
  const d2 = State.normalizeState({ tournament: { current: { clock: "10+5", rounds: 99, startLevel: 99, firstColor: "x", results: Array.from({ length: 20 }, () => ({ result: "win", level: 99, color: "b", blunders: -4, reason: "zzz", extra: 1 })) } } });
  eq([d2.tournament.current.rounds, d2.tournament.current.startLevel, d2.tournament.current.firstColor, d2.tournament.current.results.length], [9, 8, "w", 9], "夾範圍、結果唔多過輪數");
  eq(d2.tournament.current.results[0], { result: "win", reason: "draw", pgn: "", plies: 0, level: 8, color: "b", blunders: 0 });
  // 最近 5 次紀錄
  let recent = [];
  for (let i = 0; i < 7; i++) { let e = TSM.newEvent({ clock: "15+5", rounds: 5, startLevel: 3, date: "2026-12-0" + (i + 1) }); for (let r = 0; r < 5; r++) e = TSM.addResult(e, { result: r < i % 5 ? "win" : "loss", blunders: r }); recent = TSM.pushRecent(recent, TSM.recentEntry(e)); }
  eq(recent.length, 5, "最近 5 次"); eq(recent[0].date, "2026-12-07", "新→舊"); eq(recent[4].date, "2026-12-03");
  const sr = State.normalizeState({ tournament: { current: null, recent } }); eq(sr.tournament.recent, recent, "最近紀錄白名單往返（總分、勝和負、執白執黑、大錯）");
  eq(Object.keys(recent[0]), ["date", "clock", "rounds", "total", "w", "d", "l", "white", "black", "blunders"]);
  eq(State.parseBackup(State.exportBackup(sr)).tournament.recent, recent, "備份往返");
  eq(TSM.recentText(recent[0]).includes("15 分鐘 + 每步加 5 秒") && TSM.recentText(recent[0]).includes(" / 5"), true);
  // 每局照常計入：勝負紀錄（applyResult）、連贏升級、每日任務「對電腦下一局」
  const lv = PLG.emptyLevels(); let r1 = PLG.applyResult(lv, 3, "win", true), r2 = PLG.applyResult(r1.levels, 3, "win", true), r3 = PLG.applyResult(r2.levels, 3, "win", true);
  eq([r3.levels[3].w, r3.levels[3].streak, r3.levelUp, r3.newLevel], [3, 0, true, 4], "連贏 3 局升級（模擬比賽嘅勝局 clean = true；升級後連贏歸零）");
  const st = State.defaultState(), dd = new Date(2026, 11, 9, 12, 0, 0);
  DAILY.apply(st, "play", { result: "win" }, dd); DAILY.apply(st, "play", { result: "draw" }, dd);
  eq([st.daily.days["2026-12-09"].w, st.daily.days["2026-12-09"].d], [1, 1], "每日任務：每局計入");
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  ok(play.includes("PLG.applyResult(s.play.levels, G.level, outcome, clean)") && play.includes('CO.Activity.log("play", { result: outcome })') && play.includes("TS.addResult(s.tournament.current, { result: outcome, reason: end.reason, pgn, plies: ucis.length })"), "每局：照常 applyResult、Activity.log、再記入模擬比賽");
  ok(play.includes("startGame(Object.assign({}, s.play.current, { resume: true }))") && play.includes("if (resumeClock) G.paused = true"), "中途離開：進行中嗰局同計時一樣保存同恢復（先暫停）");
  ok(play.includes("檢討（不影響比賽進度）") && play.includes("info.tnRound"), "每局完咗可以選擇檢討（唔影響比賽進度）");
  ok(play.includes('"積分表（下一輪）"') && play.includes('"查看總結"'), "完咗去積分表／總結");
});
test("C 首頁：「比賽準備」卡顯示最近一次模擬比賽成績（真數字）；入口文字書面語；白名單欄位", () => {
  const home = fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8");
  ok(home.includes("homeState.tournament.recent.length") && home.includes('"・模擬比賽最近一次 "') && home.includes("homeState.tournament.recent[0].rounds"), "首頁卡顯示最近一次模擬比賽成績（由紀錄計出）");
  ok(!/模擬比賽最近一次 \d/.test(home), "冇寫死數字");
  ok("tournament" in State.STATE_FIELDS && Object.keys(State.STATE_FIELDS).includes("tournament"), "tournament 喺白名單");
  ok(!CANTO12.test(noComments12(home)) && !CANTO12.test(noComments12(fs.readFileSync(path.join(ROOT, "js/modules.js"), "utf8"))), "首頁文字書面語");
  const tn = fs.readFileSync(path.join(ROOT, "tournament.html"), "utf8");
  ok(["js/tournament-sim.js", "js/review-logic.js", "js/engine-manager.js", "js/dialog.js"].every(f => tn.includes(f)) && fs.readFileSync(path.join(ROOT, "play.html"), "utf8").includes("js/tournament-sim.js"), "頁面引用 tournament-sim.js 等檔案");
});

/* ================= 第 13 階段：擴充開局、綜合練習、模擬比賽唔彈級別對話框 ================= */
const CANTO13 = CANTO12;
const NEW13 = {
  "w-alapin-main": ["w", "w-c5", "e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3"],
  "w-alapin-nf6": ["w", "w-c5", "e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3"],
  "w-french-exchange": ["w", "w-e6", "e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O"],
  "w-caro-exchange": ["w", "w-c6", "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Nf3"],
  "w-scandinavian": ["w", "w-d5", "e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3"],
  "b-qgd": ["b", "b-d4", "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3"],
  "b-london": ["b", "b-d4", "d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6"],
  "b-d4-nf3": ["b", "b-d4", "d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6"],
  "b-ruy-lopez": ["b", "b-e4", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7"],
  "b-scotch": ["b", "b-e4", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6"]
};
const withUcis13 = r => { const g = new Chess(); return Object.assign({}, r, { ucis: r.moves.map(s => uciOf(g.move(s))) }); };

test("第 13 階段 10 條新路線：走法同指定完全一樣、全部合法、每步一句書面語解釋；舊 6 條仍然喺度", () => {
  eq(OPEN.ROUTES.length, 16);
  for (const id of Object.keys(NEW13)) {
    const r = OPEN.ROUTES.find(x => x.id === id);
    ok(r, "缺少路線 " + id);
    const [side, group, moves] = NEW13[id];
    eq([r.side, r.group, r.moves.join(" ")], [side, group, moves], id);
    const g = new Chess(); r.moves.forEach(s => g.move(s));
    eq(r.notes.length, r.moves.length);
    r.notes.forEach(n => ok(n.endsWith("。") && (n.match(/。/g) || []).length <= 2, id + " 解釋：" + n));
    ok(!CANTO13.test(r.title + r.desc + r.notes.join("")), id + " 書面語");
  }
});
test("第 13 階段引擎驗證紀錄：docs/stage13-openings-verify.json 同資料一致；depth 14；學習者每步跌幅 < 0.1；冇步被刪走", () => {
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/stage13-openings-verify.json"), "utf8"));
  eq([V.depth, V.maxDrop, V.altMaxDrop], [14, 0.1, 0.03]);
  eq(V.routes.map(r => r.id).sort(), Object.keys(NEW13).sort());
  for (const v of V.routes) {
    const r = OPEN.ROUTES.find(x => x.id === v.id);
    eq(v.kept, r.moves.join(" "), v.id + " 保留嘅步");
    eq(v.failing, null, v.id + " 冇不合格步");
    eq(v.drops.length, r.verify.moves.length);
    v.drops.forEach((d, i) => { ok(d.drop < 0.1, v.id + " " + d.san + " " + d.drop); eq(r.verify.moves[i].drop, d.drop); ok(typeof r.verify.moves[i].cp === "number"); });
    for (const k of Object.keys(r.alts)) r.alts[k].forEach(a => ok(v.alts.some(x => x.kept && x.ply === Number(k) && x.san === a.san && x.drop === a.drop), v.id + " 「也可以」" + a.san + " 有驗證紀錄"));
    const nAlt = Object.values(r.alts).reduce((a, l) => a + l.length, 0);
    ok(nAlt >= 1 && nAlt <= 2, v.id + " 每條路線最多 2 個「也可以」：" + nAlt);
    ok(!("0" in r.alts) && !("1" in r.alts), v.id + " 第一步唔加「也可以」");
    Object.values(r.alts).forEach(l => l.forEach(a => ok(!/^Q/.test(a.san), v.id + "：「也可以」唔應該係早出后 " + a.san)));
  }
});
test("開局分組：7 組、次序同標題正確；每條路線屬於一組而且同學習者顏色、對方第一步一致；頁面顯示每組已掌握數目", () => {
  eq(OPEN.GROUPS.map(g => g.title), ["白方：對 1…e5", "白方：對 1…c5", "白方：對 1…e6", "白方：對 1…c6", "白方：對 1…d5", "黑方：對 1.e4", "黑方：對 1.d4"]);
  for (const r of OPEN.ROUTES) {
    const g = OPEN.GROUPS.find(x => x.id === r.group);
    ok(g && g.side === r.side, r.id + " 分組");
    eq(r.group, r.side === "w" ? "w-" + r.moves[1] : "b-" + r.moves[0], r.id + " 分組同對方第一步一致");
  }
  eq(OPEN.GROUPS.map(g => OPEN.ROUTES.filter(r => r.group === g.id).length), [3, 2, 1, 1, 1, 5, 3]);
  const src = fs.readFileSync(path.join(ROOT, "js/openings.js"), "utf8");
  ok(src.includes("D.GROUPS.forEach") && src.includes('"已掌握 " + masteredIn(list) + " / " + list.length'), "每組顯示已掌握數目");
});
test("稱號同週報嘅「已掌握開局路線」自動包括新路線", () => {
  const s = State.defaultState();
  eq(Object.keys(s.openings.routes).length, 16);
  ["b-qgd", "w-scandinavian", "b-london", "w-caro-exchange"].forEach(id => { s.openings.routes[id].mastered = true; });
  eq(DAILY.titleInfo(s, { stars: 0 }).metrics.routes, 4, "4 條都係新路線");
  const daily = fs.readFileSync(path.join(ROOT, "js/daily.js"), "utf8");
  ok(daily.includes("state.openings.routes[k].mastered"), "由儲存嘅所有路線計");
});
test("綜合練習：只抽學過（最少完成一次）嘅路線；一輪 5 條；夠 5 條唔重複，唔夠唔連續重複", () => {
  const s = State.defaultState();
  eq(OL.learned(OPEN.ROUTES, s.openings.routes), []);
  ["w-italian", "b-qgd", "b-london"].forEach(id => { s.openings.routes[id].runs = 1; });
  const pool = OL.learned(OPEN.ROUTES, s.openings.routes);
  eq(pool.map(r => r.id).sort(), ["b-london", "b-qgd", "w-italian"]);
  eq(OL.MIX_SIZE, 5);
  let seed = 7; const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 200; k++) {
    const three = OL.pickRound(pool, 5, rng);
    eq(three.length, 5); three.forEach(r => ok(pool.includes(r)));
    for (let i = 1; i < 5; i++) ok(three[i] !== three[i - 1], "唔連續重複");
    eq(new Set(three).size, 3, "三條都會出現");
    const big = OL.pickRound(OPEN.ROUTES, 5, rng);
    eq(new Set(big).size, 5, "夠 5 條就唔重複");
  }
  const one = OL.pickRound([pool[0]], 5, rng); eq(one.length, 5); eq(new Set(one).size, 1);
  eq(OL.pickRound([], 5, rng), []);
});
test("綜合練習判斷：另一條學過路線嘅下一步（之前步一樣、同一方）算啱並轉路線；其他唔算", () => {
  const get = id => withUcis13(OPEN.ROUTES.find(r => r.id === id));
  const it = get("w-italian"), tk = get("w-two-knights"), fr = get("w-french-exchange"), qgd = get("b-qgd"), lon = get("b-london");
  const pool = [it, tk, fr, qgd, lon];
  // 意大利同雙馬：頭 5 個半步一樣，第 6 步係對方；法蘭西喺第 2 步已經唔同
  eq(OL.switchRoute(pool, it, 0, "d2d4"), null, "冇學過嘅走法唔轉");
  eq(OL.switchRoute(pool, it, 2, fr.ucis[2]), null, "之前嘅步唔一樣（法蘭西）唔轉");
  eq(OL.switchRoute(pool, qgd, 1, qgd.ucis[1]), lon, "同一個下一步：回傳另一條（呼叫方只喺唔係目前路線嘅步先用）");
  eq(OL.switchRoute(pool, it, 0, qgd.ucis[0]), null, "唔會跳去另一方嘅路線");
  const a = { side: "w", ucis: ["e2e4", "e7e5", "g1f3"] }, b = { side: "w", ucis: ["e2e4", "e7e5", "f1c4"] };
  eq(OL.switchRoute([a, b], a, 2, "f1c4"), b);
  eq(OL.switchRoute([a], a, 2, "f1c4"), null);
});
test("綜合練習正確率同紀錄；儲存白名單清洗、備份往返", () => {
  eq([OL.percent(0, 0), OL.percent(19, 20), OL.percent(2, 3)], [0, 95, 67]);
  const r0 = State.defaultState().openings.mix;
  eq(r0, { rounds: 0, moves: 0, correct: 0, best: 0, last: 0 });
  const r1 = OL.applyMix(r0, 20, 18), r2 = OL.applyMix(r1, 25, 15);
  eq(r1, { rounds: 1, moves: 20, correct: 18, best: 90, last: 90 });
  eq(r2, { rounds: 2, moves: 45, correct: 33, best: 90, last: 60 });
  eq(r0.rounds, 0, "唔改動傳入物件");
  eq(State.normalizeState({ openings: { mix: { rounds: -1, moves: 10, correct: 99, best: 500, last: "x", evil: 1 } } }).openings.mix, { rounds: 0, moves: 10, correct: 10, best: 100, last: 0 });
  const s = State.defaultState(); s.openings.mix = r2; s.openings.routes["b-scotch"] = { streak: 3, mastered: true, runs: 4 };
  const back = State.normalizeState(JSON.parse(JSON.stringify(s)));
  eq(back.openings.mix, r2); eq(back.openings.routes["b-scotch"], { streak: 3, mastered: true, runs: 4 });
  const file = State.parseBackup(State.exportBackup(s));
  eq(file.openings.mix, r2, "匯出再匯入"); eq(file.openings.routes["b-scotch"].mastered, true);
});
test("綜合練習頁面：未學過路線時停用；完成一輪先記錄同計入每日任務「小練習」；唔改路線自己嘅紀錄；書面語", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/openings.js"), "utf8");
  ok(src.includes("先完成最少一條路線，才可以開始綜合練習。") && src.includes('disabled: "disabled"'));
  const a = src.indexOf("function mixResult"), b = src.indexOf("function practice(route, run)");
  ok(a > 0 && b > a && src.slice(a, b).includes("OL.applyMix(") && src.slice(a, b).includes('CO.Activity.log("mini")'), "完成一輪先記錄");
  ok(src.indexOf("if (run) return finishMix(clean);") < src.indexOf("OL.applyRun("), "綜合練習唔改路線紀錄");
  ok(!CANTO13.test(noComments12(src)), "書面語");
});
test("模擬比賽級別：比賽中唔彈對話框；升級只升唔降；降級建議記低；總結畫面先顯示", () => {
  const ev = TSM.newEvent({ startLevel: 4, rng: () => 0 });
  eq([ev.levelUpTo, ev.dropFrom], [0, 0]);
  const up = TSM.applyLevel(ev, 4, 4, { levelUp: true, newLevel: 5, offerDrop: false });
  eq([up.playLevel, up.ev.levelUpTo], [5, 5]); eq(ev.levelUpTo, 0, "唔改動傳入物件");
  const low = TSM.applyLevel(ev, 6, 2, { levelUp: true, newLevel: 3, offerDrop: false });
  eq([low.playLevel, low.ev.levelUpTo], [6, 0], "喺較低級別連贏唔會令級別倒退");
  const drop = TSM.applyLevel(ev, 4, 4, { levelUp: false, newLevel: 4, offerDrop: true });
  eq([drop.playLevel, drop.ev.dropFrom], [4, 4], "降級唔會自動做");
  eq(TSM.applyLevel(ev, 4, 6, { levelUp: false, newLevel: 6, offerDrop: true }).ev.dropFrom, 0, "高過自己級別嘅連輸唔建議降級");
  const levels = State.defaultState().play.levels; levels[4].lstreak = 3;
  eq(TSM.levelNotice(drop.ev, levels, 4, 3), { up: 0, dropFrom: 4 });
  levels[4].lstreak = 0;
  eq(TSM.levelNotice(drop.ev, levels, 4, 3), { up: 0, dropFrom: 0 }, "之後連輸中斷就唔再問");
  eq(TSM.levelNotice(up.ev, levels, 5, 3), { up: 5, dropFrom: 0 });
  const play = fs.readFileSync(path.join(ROOT, "js/play.js"), "utf8");
  const gate = play.indexOf("if (G.tn) return;                                                            // 模擬比賽進行中唔彈");
  ok(gate > 0 && gate < play.indexOf('title: "恭喜升級！"') && gate < play.indexOf('title: "要不要降一級？"'), "對話框之前已經 return");
  ok(play.includes("PLG.applyResult(s.play.levels, G.level, outcome, clean)") && play.includes("s.play.levels = prog.levels"), "勝負同連贏照常計");
  const tn = fs.readFileSync(path.join(ROOT, "js/tournament.js"), "utf8");
  ok(tn.includes('"你在比賽中升到第 " + ln.up + " 級！"') && tn.includes('id: "sim-drop-yes"') && tn.includes('id: "sim-drop-no"'), "總結畫面顯示");
  ok(fs.readFileSync(path.join(ROOT, "tournament.html"), "utf8").includes("js/play-logic.js"));
});
test("模擬比賽級別欄位：白名單清洗同備份往返", () => {
  const ev = TSM.newEvent({ startLevel: 4, rng: () => 0, date: "2026-12-10" }); ev.levelUpTo = 5; ev.dropFrom = 3;
  const s = State.defaultState(); s.tournament.current = ev;
  const back = State.normalizeState(JSON.parse(JSON.stringify(s))).tournament.current;
  eq([back.levelUpTo, back.dropFrom], [5, 3]);
  eq((c => [c.levelUpTo, c.dropFrom])(State.parseBackup(State.exportBackup(s)).tournament.current), [5, 3], "匯出再匯入");
  const old = JSON.parse(JSON.stringify(ev)); delete old.levelUpTo; delete old.dropFrom;
  eq((c => [c.levelUpTo, c.dropFrom])(State.normalizeState({ tournament: { current: old } }).tournament.current), [0, 0], "舊備份冇呢兩個欄位");
  eq((c => [c.levelUpTo, c.dropFrom])(State.normalizeState({ tournament: { current: Object.assign({}, ev, { levelUpTo: 99, dropFrom: "x" }) } }).tournament.current), [8, 0]);
});

/* ---------- 第 14 階段：實體棋局輸入＋小修正 ---------- */
const OT = require("../js/otb-logic.js");
const OPEN14 = require("../data/openings.js");
const fenAfter = sans => OT.replay(Chess, sans.split(" ").filter(Boolean)).fen();
const parse14 = (sans, input) => OT.parseNotation(Chess, fenAfter(sans), input);
const sanOf = (sans, input) => { const r = parse14(sans, input); return r.type === "ok" ? r.move.san : r.type; };
const cmp14 = (sans, color) => OT.compareOpening(sans.split(" "), color, OPEN14.ROUTES);
const text14 = (sans, color) => OT.openingText(cmp14(sans, color), OPEN14.ROUTES);

test("第 14 階段修正：兩條阿拉平路線 c3 解釋改為「為日後推進 d4 做準備」", () => {
  const want = "白方走 c3（阿拉平變例）：為日後推進 d4 做準備，建立雙兵中心。";
  for (const id of ["w-alapin-main", "w-alapin-nf6"]) {
    const r = OPEN14.ROUTES.find(x => x.id === id);
    ok(r.notes.includes(want), id);
    ok(!r.notes.join("").includes("為下一步 d4"), id + " 冇舊句");
  }
});
test("第 14 階段修正：國際大師要 8 條路線（7 條不夠）", () => {
  eq(CFG.TITLES.REQ[4].conds.routes, 8);
  eq(titleOf({ puzzle: 1250, play: 7, routes: 7, stars: 75 }), 3);
  eq(titleOf({ puzzle: 1250, play: 7, routes: 8, stars: 75 }), 4);
});

test("記譜輸入：合法寫法、省略 x／+／#、易位、多餘消除歧義", () => {
  eq(sanOf("", "e4"), "e4"); eq(sanOf("", "Nf3"), "Nf3"); eq(sanOf("e4 d5", "exd5"), "exd5"); eq(sanOf("e4 d5", "ed5"), "exd5", "省略 x");
  eq(sanOf("e4 e5 Bc4 Nc6 Qh5 Nf6", "Qf7"), "Qxf7#"); eq(sanOf("e4 f5", "Qh5"), "Qh5+", "省略 +");
  eq(sanOf("e4 e5 Nf3 Nc6 Bc4 Bc5", "O-O"), "O-O"); eq(sanOf("e4 e5 Nf3 Nc6 Bc4 Bc5", "0-0"), "O-O");
  const extra = parse14("e4 e5", "Ngf3");
  eq([extra.type, extra.move.san], ["ok", "Nf3"]); ok(/不需要寫 g/.test(extra.hint), extra.hint);
});
test("記譜輸入：違例同寫錯都講清楚原因", () => {
  const why = (sans, input) => { const r = parse14(sans, input); eq(r.type, "error", input); return r.reason; };
  eq(why("", ""), "沒有輸入。");
  ok(why("", "Ke2").startsWith("這步不合法"), why("", "Ke2"));
  ok(why("", "e5").startsWith("這步不合法"));
  ok(why("e4 e5", "O-O").includes("這步不合法"));
  ok(why("", "Pe4").includes("兵不用寫字母 P"));
  ok(why("", "hello").includes("寫法不符合"));
  ok(why("", "Nxf3").includes("沒有吃子"));
  ok(why("", "Nf3+").includes("不是將軍"));
  ok(why("e4 f5 Qh5", "a6").includes("被將軍"), why("e4 f5 Qh5", "a6"));
  ok(why("e4 d5", "d5").includes("兵吃子要寫出發的直行"), why("e4 d5", "d5"));
});
test("記譜輸入：缺消除歧義要揀棋子（列出兩枚）", () => {
  const r = parse14("d4 d5 Nf3 Nf6", "Nd2");
  eq(r.type, "ambiguous"); eq(r.reason, "有兩枚馬可以走到 d2，請寫清楚是哪一枚。");
  eq(r.candidates.map(m => m.from).sort(), ["b1", "f3"]);
  eq(sanOf("d4 d5 Nf3 Nf6", "Nbd2"), "Nbd2"); eq(sanOf("d4 d5 Nf3 Nf6", "Nfd2"), "Nfd2");
  const bad = parse14("d4 d5 Nf3 Nf6", "Ncd2");
  eq(bad.type, "ambiguous"); ok(bad.reason.includes("寫上的 c 對不上"), bad.reason);
});
test("記譜輸入：升變 e8Q／=Q 都接受；漏寫新棋子講原因", () => {
  const before = "h4 g5 hxg5 Nf6 g6 e6 gxh7 Ng8";
  eq(sanOf(before, "hxg8Q"), "hxg8=Q"); eq(sanOf(before, "hxg8=Q"), "hxg8=Q"); eq(sanOf(before, "hg8N"), "hxg8=N");
  const r = parse14(before, "hxg8");
  eq(r.type, "error"); ok(r.reason.includes("升變，請寫出新棋子"), r.reason);
});

test("開局對照：跟足路線、自己離開、「也可以」、對方離開、記錄太短、冇對應路線", () => {
  const route = OPEN14.ROUTES.find(r => r.side === "w" && r.id === "w-alapin-main");
  const full = cmp14(route.moves.join(" ") + " a3", "w");
  eq(full.type, "complete"); eq(full.routes, ["w-alapin-main"]);
  ok(text14(route.moves.join(" "), "w").includes("雙方走完了整條路線"));
  // 第 4 步（index 6）自己離開：用第一條路線推算，唔寫死棋步
  const g = OT.replay(Chess, route.moves.slice(0, 4));
  const other = g.moves().find(m => m !== route.moves[4].replace(/[+#]/g, "") && !((route.alts[4] || []).some(a => a.san === m)) && !OPEN14.ROUTES.some(r => r.side === "w" && r.moves.slice(0, 4).join() === route.moves.slice(0, 4).join() && r.moves[4] === m));
  const left = cmp14(route.moves.slice(0, 4).concat(other).join(" "), "w");
  eq([left.type, left.ply, left.played], ["left", 4, other]);
  ok(OT.openingText(left, OPEN14.ROUTES).includes("你在第 3 步離開了路線（你走了 " + other + "，路線是 " + route.moves[4]), OT.openingText(left, OPEN14.ROUTES));
  // 黑方：2.Bc4 呢條路線，自己第 2 步離開
  eq(text14("e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#", "b"), "這局的開局是：對 2.Bc4。你在第 2 步離開了路線（你走了 Nc6，路線是 Nf6）。");
  const opp = cmp14("e4 e5 Nf3 a6 h3", "w");
  eq(opp.type, "opp"); ok(OT.openingText(opp, OPEN14.ROUTES).includes("對方在第"), OT.openingText(opp, OPEN14.ROUTES));
  eq(cmp14("a3 a6", "w").type, "none"); eq(text14("a3 a6", "w"), "這局的開局不在你學過的路線之中。");
  eq(cmp14("h4 e5", "b").type, "none");
  eq(cmp14("e4", "w").type, "short");
  const on = cmp14("e4 c5", "w"); eq(on.type, "onroute");
  const altR = OPEN14.ROUTES.find(r => Object.keys(r.alts || {}).some(k => Number(k) >= 2));      // 第一步就走另一個走法無法分辨開局，所以揀第 2 步之後嘅例子
  const ply = Number(Object.keys(altR.alts).find(k => Number(k) >= 2)), alt = altR.alts[ply][0].san;
  const a = OT.compareOpening(altR.moves.slice(0, ply).concat(alt), altR.side, OPEN14.ROUTES);
  eq([a.type, a.ply], ["alt", ply]);
});

test("PGN 標頭：日期、比賽、黑白、結果、時限；記錄到此為止有註明；雙引號換成單引號", () => {
  const g = { date: "2026-12-05", event: '校際 "A" 組', color: "b", opp: "小明", result: "0-1", clock: "15+5", partial: true, moves: "e4 e5 Nf3" };
  const pgn = OT.buildPgn(g);
  for (const line of ["[Event \"校際 'A' 組\"]",'[Date "2026.12.05"]', '[White "小明"]', '[Black "我"]', '[Result "0-1"]', '[TimeControl "900+5"]']) ok(pgn.includes(line), line + "\n" + pgn);
  ok(pgn.trim().endsWith("1. e4 e5 2. Nf3 {記錄到此為止} 0-1"), pgn);
  const back = new Chess(); back.loadPgn(pgn); eq(back.history(), ["e4", "e5", "Nf3"]);
  ok(OT.buildPgn({ ...g, color: "w", opp: "", partial: false, clock: "other" }).includes('[Black "對手"]'));
});

const game14 = (i, over) => Object.assign({ id: "otest" + String(i).padStart(3, "0"), added: "2026-12-10", date: "2026-12-10", event: "賽 " + i, color: "w", opp: "對手名", result: "1-0", clock: "15+5", partial: false, moves: "e4 e5 Nf3",
  opening: { type: "none", routes: [], ply: -1, played: "", expected: [] }, review: null }, over);

test("實體比賽紀錄：最多 30 局（移除最舊）、刪除、可否完成輸入", () => {
  let list = [];
  for (let i = 0; i < 30; i++) list = OT.addGame(list, game14(i)).list;
  const r = OT.addGame(list, game14(30));
  eq([r.list.length, r.list[0].id, r.dropped.map(g => g.id)], [30, "otest030", ["otest000"]]);
  eq(OT.removeGame(r.list, "otest030").length, 29); eq(r.list.length, 30, "唔改動傳入陣列");
  eq([OT.canFinish([], "w"), OT.canFinish(["e4"], "w"), OT.canFinish(["e4", "e5"], "w"), OT.canFinish(["e4"], "b"), OT.canFinish(["e4", "e5"], "b")], [false, false, true, false, true]);
});
test("實體比賽統計：勝和負、執白執黑、平均大錯、四種原因、最常離開路線", () => {
  const rv = (b, o) => ({ blunders: b, mistakes: 0, inaccuracies: 0, reasons: Object.assign({ mated: 0, missedMate: 0, hang: 0, missedCapture: 0 }, o) });
  const leftOpen = { type: "left", routes: ["w-alapin-main"], ply: 4, played: "a3", expected: ["Nf3"] };
  const games = [game14(1, { result: "1-0", review: rv(2, { hang: 2 }), opening: leftOpen }), game14(2, { result: "0-1", color: "b", review: rv(1, { mated: 1 }) }),
    game14(3, { result: "1/2-1/2", color: "b", opening: leftOpen }), game14(4, { result: "0-1", review: rv(0, { hang: 1 }) })];
  const s = OT.stats(games, OPEN14.ROUTES);
  eq(s.all, { games: 4, w: 2, d: 1, l: 1 }); eq(s.white, { games: 2, w: 1, d: 0, l: 1 }); eq(s.black, { games: 2, w: 1, d: 1, l: 0 });
  eq([s.analyzed, s.avgBlunders], [3, 1]);
  eq(s.reasons, { mated: 1, missedMate: 0, hang: 3, missedCapture: 0 });
  eq(s.left, [{ name: OPEN14.ROUTES.find(r => r.id === "w-alapin-main").title, count: 2 }]);
  eq(OT.topReason(s.reasons), "hang"); eq(OT.topReason(rv(0, {}).reasons), "");
  eq(OT.stats([], OPEN14.ROUTES).avgBlunders, null);
  const sum = OT.reviewSummary({ summary: { counts: { blunder: 1, mistake: 2, inaccuracy: 3 } }, moves: [{ reason: "hang" }, { reason: null }, { reason: "mated" }, { reason: "hang" }] });
  eq(sum, rv(1, { hang: 2, mated: 1 }) && { blunders: 1, mistakes: 2, inaccuracies: 3, reasons: { mated: 1, missedMate: 0, hang: 2, missedCapture: 0 } });
});

test("儲存（otb 欄位）：草稿保存恢復、白名單清洗、30 局上限、備份往返；30 局大小", () => {
  eq(State.defaultState().otb, { games: [], draft: null });
  const s = State.defaultState();
  s.otb.draft = { date: "2026-12-10", event: "未完一局", color: "b", opp: "甲", result: "0-1", clock: "50+10", moves: "e4 c5 Nf3" };
  s.otb.games = [game14(1, { review: { blunders: 1, mistakes: 2, inaccuracies: 0, reasons: { mated: 0, missedMate: 1, hang: 0, missedCapture: 0 } } })];
  const n = State.normalizeState(JSON.parse(JSON.stringify(s)));
  eq(n.otb, s.otb);
  eq(State.parseBackup(State.exportBackup(s)).otb, s.otb, "匯出再匯入");
  eq(State.normalizeState(n).otb, n.otb, "冪等");
  const dirty = State.normalizeState({ otb: { games: [game14(1, { extra: 1, result: "9-9", color: "x", moves: "e4 <script> e5", event: "甲".repeat(60) }), game14(1), { id: "bad" }, null], draft: { moves: 5 } } }).otb;
  eq(dirty.games.length, 1); eq([dirty.games[0].result, dirty.games[0].color, dirty.games[0].moves, dirty.games[0].event.length, "extra" in dirty.games[0]], ["1/2-1/2", "w", "e4", 40, false]);
  eq(dirty.draft.moves, "");
  eq(State.normalizeState({ otb: { games: Array.from({ length: 35 }, (_, i) => game14(i)) } }).otb.games.length, 30);
  // 大小：30 局、每局 40 回合（80 半步）
  const long = new Chess(), rng = mulberry32(14);
  while (long.history().length < 80 && !long.isGameOver()) { const m = long.moves(); long.move(m[Math.floor(rng() * m.length)]); }
  const big = State.defaultState();
  big.otb.games = Array.from({ length: 30 }, (_, i) => game14(i, { event: "全港學界國際象棋比賽 第 3 輪", opp: "對手的名字", moves: long.history().join(" "), opening: { type: "left", routes: ["w-alapin-main", "w-alapin-nf6"], ply: 6, played: "Nf3", expected: ["d4"] }, review: { blunders: 2, mistakes: 3, inaccuracies: 4, reasons: { mated: 1, missedMate: 0, hang: 3, missedCapture: 1 } } }));
  const bytes = Buffer.byteLength(JSON.stringify(State.normalizeState(big).otb), "utf8");
  ok(State.normalizeState(big).otb.games[0].moves.split(" ").length === long.history().length, "步冇俾清洗甩走");
  console.log("    （30 局、每局 " + long.history().length + " 步約 " + (bytes / 1024).toFixed(1) + " KB）");
  ok(bytes < 40 * 1024, bytes);
});

test("家長週報：本週輸入的實體棋局數目（7 日內先計；冇就唔顯示）", () => {
  const RL = require("../js/report-logic.js"), today = new Date(2026, 11, 12);
  const s = State.defaultState();
  eq(RL.build(s, today, {}).otbEntered, 0);
  s.otb.games = [game14(1, { added: "2026-12-12" }), game14(2, { added: "2026-12-06" }), game14(3, { added: "2026-12-05" })];
  eq(RL.build(s, today, {}).otbEntered, 2);
  const src = fs.readFileSync(path.join(ROOT, "js/report.js"), "utf8");
  ok(src.includes("r.otbEntered > 0 ?") && src.includes('"本週輸入了 " + r.otbEntered + " 局實體棋局。"'));
});

test("第 14 階段頁面：引用齊全、刪除用 App 內對話框、書面語、sw 有新檔案", () => {
  const html = fs.readFileSync(path.join(ROOT, "mygames.html"), "utf8");
  for (const f of ["data/openings.js", "js/notation-logic.js", "js/otb-logic.js"]) ok(html.includes('src="' + f + '"'), f);
  const src = fs.readFileSync(path.join(ROOT, "js/otb.js"), "utf8");
  ok(src.includes('title: "刪除這局紀錄？"') && !/\bconfirm\(|\balert\(/.test(src), "App 內對話框");
  for (const f of ["js/otb.js", "js/otb-logic.js"]) ok(!CANTO13.test(noComments12(fs.readFileSync(path.join(ROOT, f), "utf8"))), f + " 書面語");
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  ok(sw.includes("js/otb.js") && sw.includes("js/otb-logic.js"));
});

/* ---------- 第 15 階段：車殘局＋計算訓練 ---------- */
const ROOK15 = require("../data/endgames-rook.js").TOPICS;
const EGL15 = require("../js/endgames-logic.js");
const CALC = require("../js/calc-logic.js");
const CALC_DATA = require("../data/calc.js");
const T15 = require("../js/tactics.js");

test("車殘局資料：4 個課題、各有 3–5 點書面語說明、4 題或以上、id 在白名單內", () => {
  eq(ROOK15.map(t => t.id), ["rcut", "rluc", "rphi", "rbeh"]);
  eq(ROOK15.map(t => t.title), ["切斷王", "盧塞納局面（搭橋）", "菲利道爾防守", "車在通路兵後面"]);
  for (const t of ROOK15) {
    eq(t.group, "rook");
    ok(t.steps.length >= 3 && t.steps.length <= 5, t.id + " 說明點數");
    ok(!CANTO13.test(t.title + t.sub + t.steps.join("")), t.id + " 書面語");
    ok(t.positions.length >= 5 && t.positions.length <= 6, t.id + " 題數 " + t.positions.length);
    t.positions.forEach((p, i) => { eq(p.id, t.id + "-" + (i + 1)); ok(State.ENDGAME_IDS.includes(p.id), p.id); });
  }
  ok(ROOK15[3].positions.some(p => p.task === "convert") && ROOK15[3].positions.some(p => p.task === "hold"), "車在兵後面要有贏同守和");
});
test("車殘局局面：合法、白先走、王車兵對王車；殘局庫紀錄存在而且同課題一致；試走驗證通過", () => {
  const tb = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/stage15-rook-tb.json"), "utf8"));
  const verify = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/stage15-rook-verify.json"), "utf8")).positions;
  for (const t of ROOK15) for (const p of t.positions) {
    const g = new Chess(p.fen);
    eq(g.turn(), "w", p.id);
    const bk = [].concat(...g.board()).find(x => x && x.type === "k" && x.color === "b").square;
    ok(!g.isAttacked(bk, "w") && !g.isGameOver(), p.id + " 局面合法");
    const m = EGL15.material(g);
    eq([m.w.r, m.b.r, m.w.p + m.b.p, m.w.q + m.b.q], [1, 1, 1, 0], p.id);
    ok(p.tb && p.tb.category === p.expect && tb[p.fen].category === p.expect, p.id + " 殘局庫結果");
    eq(p.expect, p.task === "convert" ? "win" : "draw", p.id);
    eq([p.task === "convert", m.w.p === 1], [m.w.p === 1, p.task === "convert"], p.id + " 贏題係白兵、守和題係黑兵");
    const v = verify.find(x => x.fen === p.fen && x.topic === t.id);
    ok(v && v.selfPlay && v.selfPlay.ok, p.id + " 試走紀錄");
    if (t.id === "rluc") ok(/P/.test(p.fen.split("/")[1]), p.id + " 兵在第七橫行");
    if (p.task === "convert") {
      eq(p.shortest, Math.ceil(Math.abs(p.tb.dtm) / 2), p.id + " 距離＝殘局庫將死步數");
      eq(p.cap, Math.min(50, p.shortest * 2 + 5), p.id);
      ok(v.selfPlay.moves <= p.cap, p.id);
    } else eq(p.cap, 15, p.id);
    if (v.selfPlay.why !== "mate") eq(v.selfPlay.endTb, p.task === "hold" ? "draw" : v.selfPlay.end.split(" ")[1] === "w" ? "win" : "loss", p.id + " 完成時殘局庫結果");
  }
});

test("車殘局：由淺入深（贏題按殘局庫距離、守和題按黑兵推進），第四課題車喺通路兵後面或者一步到得", () => {
  const rank = p => +[].concat(...new Chess(p.fen).board()).find(x => x && x.type === "p").square[1];
  for (const t of ROOK15) {
    const win = t.positions.filter(p => p.task === "convert"), hold = t.positions.filter(p => p.task === "hold");
    eq(t.positions, win.concat(hold), t.id + " 贏題排先");
    win.forEach((p, i) => ok(!i || p.shortest >= win[i - 1].shortest, p.id));
    hold.forEach((p, i) => ok(!i || rank(p) <= rank(hold[i - 1]), p.id));
  }
  for (const p of ROOK15[3].positions) {
    const g = new Chess(p.fen), all = [].concat(...g.board()).filter(Boolean);
    const pawn = all.find(x => x.type === "p"), rook = all.find(x => x.type === "r" && x.color === "w");
    const behind = sq => sq[0] === pawn.square[0] && (pawn.color === "w" ? +sq[1] < +pawn.square[1] : +sq[1] > +pawn.square[1]);
    ok(!g.inCheck(), p.id + " 一開始冇被將軍");
    ok(behind(rook.square) || g.moves({ verbose: true }).some(m => m.piece === "r" && behind(m.to)), p.id + " 車可以到兵後面");
  }
});

const rookGame = (fen, moves) => { const g = new Chess(fen); for (const mv of moves || []) g.move(mv); return g; };
const jr = (g, ctx) => EGL15.judgeRook(g, Object.assign({ task: "convert", moves: 1, cap: 50, sideJustMoved: "w", promoted: false }, ctx));
test("車殘局「贏」嘅完成判斷：升變交引擎、將死成功、兵或車被吃失敗、兌子中途不算、步數上限", () => {
  eq(jr(rookGame("1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1", ["Rd1+"])).status, "continue");
  eq(jr(rookGame("2K5/2P1k3/8/8/8/8/6R1/1r6 w - - 0 1", []), { sideJustMoved: "b" }).status, "continue");
  eq(jr(rookGame("1K6/1P6/3k4/8/8/8/r7/2R5 w - - 0 1"), { promoted: false }).status, "continue");
  const promo = rookGame("1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1"); promo.load("1Q6/3k4/1K6/8/8/8/r7/2R5 b - - 0 1");
  eq(jr(promo, { promoted: true }).status, "promoted");
  eq(jr(rookGame("7k/8/6K1/8/8/8/8/R7 w - - 0 1", ["Ra8#"])).status, "success");
  // 黑車吃兵，白王吃得返 → 繼續；吃唔返 → 失敗
  const trade = rookGame("5K2/5P2/2k5/8/8/8/5r2/4R3 b - - 0 1", ["Rxf7+"]);
  eq(jr(trade, { sideJustMoved: "b" }).status, "continue", "王可以吃返，之後仲係王車對王");
  const gone = rookGame("3K4/8/2k5/8/8/8/1P3r2/R7 b - - 0 1", ["Rxb2"]);
  const j = jr(gone, { sideJustMoved: "b" });
  eq([j.status, j.reason], ["fail", "lostPawn"]);
  const rookLost = rookGame("7K/1P6/2k5/8/8/8/r7/R7 b - - 0 1", ["Rxa1"]);
  eq(jr(rookLost, { sideJustMoved: "b" }).reason, "lostRook");
  eq(jr(rookGame("1K6/1P1k4/8/8/8/8/r7/2R5 b - - 0 1"), { sideJustMoved: "b", moves: 50, cap: 50 }).reason, "cap");
});
test("車殘局「守和」嘅完成判斷：守住步數、吃掉黑兵、和棋成功；車被吃、被將死失敗；黑方必勝判定", () => {
  const hold = { task: "hold", cap: 15, sideJustMoved: "b" };
  const start = "7r/8/8/8/3kp3/R7/8/4K3 w - - 0 1";
  eq(jr(rookGame(start), Object.assign({}, hold, { moves: 3 })).status, "continue");
  eq((x => [x.status, x.reason])(jr(rookGame(start), Object.assign({}, hold, { moves: 15 }))), ["success", "held"]);
  eq(jr(rookGame(start), Object.assign({}, hold, { moves: 15, lost: true })).reason, "holdLost", "守夠步數但已經守不住，唔算成功");
  eq(jr(rookGame("8/8/8/8/3k4/8/8/4K3 w - - 0 1"), Object.assign({}, hold, { lost: true })).reason, "draw", "到達和棋照樣算成功");
  eq(jr(rookGame("7r/8/8/8/3k4/8/R7/4K3 w - - 0 1"), hold).reason, "pawnGone");
  eq(jr(rookGame("7r/8/8/8/3k4/8/R7/4K3 w - - 0 1"), Object.assign({}, hold, { sideJustMoved: "w" })).status, "continue", "要等黑方走完");
  eq(jr(rookGame("8/8/8/8/3k4/8/8/4K3 w - - 0 1"), hold).reason, "draw");
  eq(jr(rookGame("7r/8/8/8/3kp3/8/8/4K3 w - - 0 1"), hold).reason, "lostRook");
  eq(jr(rookGame("8/8/8/8/8/6k1/8/r5K1 w - - 0 1"), hold).reason, "mated");
  eq(EGL15.holdLost({ cp: 399, mate: null }), false); eq(EGL15.holdLost({ cp: 400, mate: null }), true);
  eq(EGL15.holdLost({ cp: null, mate: 5 }), true); eq(EGL15.holdLost({ cp: null, mate: -5 }), false);
  eq(EGL15.maybeDrawn({ cp: -20, mate: null }), true); eq(EGL15.maybeDrawn({ cp: -300, mate: null }), false); eq(EGL15.maybeDrawn({ cp: null, mate: -9 }), false);
  eq(EGL15.stars({ success: true, hints: 0, moves: 15, task: "hold" }), 3); eq(EGL15.stars({ success: true, hints: 1, moves: 15, task: "hold" }), 1);
  eq(EGL15.stars({ success: true, hints: 0, moves: 18, shortest: 15, task: "convert" }), 3); eq(EGL15.stars({ success: true, hints: 0, moves: 19, shortest: 15, task: "convert" }), 2);
});
test("車殘局：頁面引用齊全、首頁同週報星數包括車殘局、紀錄可儲存", () => {
  for (const page of ["endgames.html", "index.html", "report.html"]) {
    const h = fs.readFileSync(path.join(ROOT, page), "utf8");
    ok(h.indexOf('src="data/endgames.js"') > 0 && h.indexOf('src="data/endgames-rook.js"') > h.indexOf('src="data/endgames.js"'), page);
  }
  for (const f of ["js/home.js", "js/report.js"]) ok(fs.readFileSync(path.join(ROOT, f), "utf8").includes("CO.Endgames.TOPICS.concat(CO.RookEndgames.TOPICS)"), f);
  const s = State.defaultState(); s.endgames.pos["rluc-1"] = { stars: 3, wins: 1, runs: 1, best: 7 };
  const back = State.parseBackup(State.exportBackup(s));
  eq(back.endgames.pos["rluc-1"], { stars: 3, wins: 1, runs: 1, best: 7 });
  eq(EGL15.totals(require("../data/endgames.js").TOPICS.concat(ROOK15), back.endgames).got, 3);
});

const calcRows = type => CALC.LEVELS.reduce((a, n) => a.concat(CALC_DATA[type][n].map(r => ({ n, q: CALC.parse(type, r) }))), []);
test("計算訓練資料：分數 400–1200、三級分別列 2／4／6 步、每步合法、各級兩種題型都有", () => {
  for (const type of ["where", "last"]) for (const n of CALC.LEVELS) ok(CALC_DATA[type][n].length >= 10, type + n + " 題數 " + CALC_DATA[type][n].length);
  for (const type of ["where", "last"]) for (const { n, q } of calcRows(type)) {
    ok(q.rating >= 400 && q.rating <= 1200, q.id);
    eq(q.listed.length, n * 2, q.id);
    CALC.play(Chess, q);
  }
});
test("計算訓練「棋子在哪裡」：答案同 chess.js 走出嚟一致", () => {
  for (const { q } of calcRows("where")) {
    const w = CALC.whereQuestion(Chess, q);
    ok(w, q.id);
    const end = CALC.play(Chess, q).game, piece = end.get(w.square), start = new Chess(q.fen).get(q.from);
    eq([piece.type, piece.color], [start.type, start.color], q.id);
    ok(w.square !== q.from, q.id + " 有移動");
    const same = [].concat(...end.board()).filter(x => x && x.type === start.type && x.color === start.color).length;
    eq(w.text.startsWith("原本在"), same > 1, q.id + " " + w.text);
    ok(!CANTO13.test(w.text), w.text);
  }
});
test("計算訓練「最後一擊」：答案合法，係將死或者贏子；答啱答錯判斷", () => {
  for (const { q } of calcRows("last")) {
    const g = CALC.play(Chess, q).game, solver = g.turn();
    eq(solver, q.fen.split(" ")[1], q.id + " 列出雙數步之後輪到解題方");
    const before = new Chess(g.fen());
    const m = g.move(CALC.toMove(q.answer));
    if (!g.isCheckmate()) ok(m.captured && T15.VALUE[m.captured] >= 3, q.id + " 贏子");
    ok(CALC.judgeLast(Chess, q, q.answer.slice(0, 2), q.answer.slice(2, 4)).correct, q.id);
    if (!g.isCheckmate()) {
      const other = before.moves({ verbose: true }).find(x => x.from + x.to !== q.answer.slice(0, 4));
      eq(CALC.judgeLast(Chess, q, other.from, other.to).correct, false, q.id);
    }
  }
});
test("計算訓練：將死題任何將死步都當啱；非將死步唔接受", () => {
  const q = { fen: "6k1/8/6K1/8/8/8/8/RQ6 w - - 0 1", listed: [], answer: "a1a8" };
  ok(CALC.answerIsMate(Chess, q));
  for (const [from, to] of [["a1", "a8"], ["b1", "b8"]]) { const r = CALC.judgeLast(Chess, q, from, to); eq([r.correct, r.mate], [true, true], from + to); }
  eq(CALC.judgeLast(Chess, q, "a1", "a2").correct, false);
  eq(CALC.judgeLast(Chess, q, "a1", "h8"), { correct: false, legal: false });
});
test("計算訓練：記譜寫法、一輪 5 題兩種題型交替、盡量唔重覆", () => {
  const q = { fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 7", listed: ["b8c6", "g1f3", "g8f6"], answer: "" };
  eq(CALC.moveText(Chess, q), "1…Nc6 2.Nf3 Nf6");
  eq(CALC.moveText(Chess, { fen: new Chess().fen(), listed: ["e2e4", "e7e5", "g1f3"] }), "1.e4 e5 2.Nf3");
  for (const n of CALC.LEVELS) {
    const round = CALC.buildRound(CALC_DATA, n, mulberry32(n));
    eq(round.map(x => x.type), ["where", "last", "where", "last", "where"]);
    eq(new Set(round.map(x => x.id)).size, 5);
    ok(round.every(x => x.listed.length === n * 2));
    const next = CALC.buildRound(CALC_DATA, n, mulberry32(n), round.map(x => x.id));
    ok(next.every(x => !round.some(y => y.id === x.id)), "避開做過嘅題目");
  }
});
test("計算訓練：最佳成績、備份往返、完成一輪計小練習、答錯先逐步走一次、首頁入口", () => {
  let s = State.defaultState();
  for (const id of ["calc-1", "calc-2", "calc-3"]) eq(s.records[id], { best: 0, plays: 0 });
  s = State.recordResult(s, "calc-2", 4); s = State.recordResult(s, "calc-2", 2);
  eq(s.records["calc-2"], { best: 4, plays: 2 });
  eq(State.parseBackup(State.exportBackup(s)).records["calc-2"], { best: 4, plays: 2 });
  const src = fs.readFileSync(path.join(ROOT, "js/calc.js"), "utf8");
  ok(src.includes('CO.Activity.log("mini")') && src.includes("ST.recordResult(ST.loadState(), id, score)"));
  ok(/else \{\s+board\.setShapes\([^\n]+brush: "red"[^\n]+\);\s+showAnswer\(\);/.test(src) && /async function showAnswer\(\) \{\s+await replay\(\);/.test(src), "答錯先重播");
  const html = fs.readFileSync(path.join(ROOT, "calc.html"), "utf8");
  for (const f of ["js/tactics.js", "js/calc-logic.js", "data/calc.js", "js/calc.js"]) ok(html.includes('src="' + f + '"'), f);
  const mods = require(path.join(ROOT, "js/modules.js"));
  eq(mods.find(m => m.name.startsWith("計算訓練")).href, "calc.html");
  ok(fs.readFileSync(path.join(ROOT, "js/home.js"), "utf8").includes('m.dynamicSub === "calc" ? calcSub()'), "首頁顯示最佳成績");
  for (const f of ["js/calc.js", "js/calc-logic.js", "js/endgames.js", "js/endgames-logic.js"].slice(0, 2)) ok(!CANTO13.test(noComments12(fs.readFileSync(path.join(ROOT, f), "utf8"))), f + " 書面語");
  ok(!CANTO13.test(noComments12(fs.readFileSync(path.join(ROOT, "js/endgames.js"), "utf8"))), "endgames.js 書面語");
  ok(!CANTO13.test(noComments12(fs.readFileSync(path.join(ROOT, "calc.html"), "utf8").replace(/<!--[\s\S]*?-->/g, ""))), "calc.html 書面語");
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  for (const f of ["calc.html", "js/calc.js", "js/calc-logic.js", "data/calc.js", "data/endgames-rook.js"]) ok(sw.includes(f), f);
});

/* ---------- 第 16 階段：3 回合最後一擊補題、稱號星數門檻 ---------- */
test("第 16 階段：國際棋聯大師要殘局 75 星、特級大師要 125 星，而且唔超過殘局總星數", () => {
  eq([CFG.TITLES.REQ[3].conds.stars, CFG.TITLES.REQ[5].conds.stars], [75, 125]);
  const all = require("../data/endgames.js").TOPICS.concat(ROOK15).reduce((n, t) => n + t.positions.length * 3, 0);
  eq(all, 153);
  const s = mkState({ puzzle: 1400, play: 8, routes: 8 });
  eq(DAILY.titleInfo(s, { stars: 124 }).index, 4); eq(DAILY.titleInfo(s, { stars: 125 }).index, 5);
});
test("第 16 階段：3 回合「最後一擊」有 60 題（將死題 30 題）、分數 400–1200、列 6 步、唔重覆", () => {
  const rows = CALC_DATA.last[3].map(r => CALC.parse("last", r));
  eq(rows.length, 60);
  eq(new Set(rows.map(q => q.id)).size, 60);
  eq(rows.filter(q => CALC.answerIsMate(Chess, q)).length, 30);
  for (const q of rows) { eq(q.listed.length, 6, q.id); ok(q.rating >= 400 && q.rating <= 1200, q.id); }
  const extra = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/calc-l3-extra.json"), "utf8"));
  eq(extra.filter, { minRating: 400, maxRating: 1200, maxDeviation: 90, minPopularity: 85, minPlays: 300 });
  ok(/^\d{4}-\d{2}-\d{2}$/.test(extra.downloaded));
  for (const r of extra.rows) ok(CALC_DATA.last[3].some(x => JSON.stringify(x) === JSON.stringify(r)), r[0] + " 要喺 data/calc.js");
});
test("第 16 階段：3 回合將死題——每一個將死步都當啱，非將死步唔當啱", () => {
  for (const q of CALC_DATA.last[3].map(r => CALC.parse("last", r)).filter(q => CALC.answerIsMate(Chess, q))) {
    const g = CALC.play(Chess, q).game;
    for (const m of g.moves({ verbose: true })) {
      const mates = g.moves({ verbose: true }).filter(x => x.from === m.from && x.to === m.to).some(x => x.san.endsWith("#"));
      eq(CALC.judgeLast(Chess, q, m.from, m.to).correct, mates, q.id + " " + m.san);
    }
  }
});
test("第 16 階段：Lichess 原始謎題檔冇入 repo（.gitignore 排除）", () => {
  ok(/^\*\.zst$/m.test(fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").replace(/\r/g, "")));
  ok(!fs.readdirSync(ROOT).some(f => /\.(zst|csv)$/.test(f)));
});

/* ---------- 執行 ---------- */
(async () => {
  let pass = 0, fail = 0;
  for (const t of tests) {
    try { await t.fn(); pass++; console.log("  ✓ " + t.name); }
    catch (e) { fail++; console.log("  ✗ " + t.name + "\n    " + String(e.message).replace(/\n/g, "\n    ")); }
  }
  console.log(`\n${pass} 通過，${fail} 失敗（共 ${tests.length}）`);
  process.exit(fail ? 1 : 0);
})();
