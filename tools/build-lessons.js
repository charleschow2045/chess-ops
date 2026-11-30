/*
 * 技巧課（第 9 階段）：組合 data/lessons/<id>.json（14 課，每課一個檔）同 data/lessons/index.json。
 *   用法：node tools/build-lessons.js <cache.json> <原則題目錄>
 *     cache.json      tools/lessons-cache.js 由 Lichess 謎題資料庫（CC0）篩出嘅暫存檔（唔入 repo）
 *     原則題目錄      tools/lessons-principles.js 輸出嘅 pr-value.json、pr-kingsafety.json、pr-castle.json、pr-develop.json、pr-nohang.json
 * 做咩：
 *   - 殺法（4 課）、戰術（6 課）：每課 30 題（示範 1＋練習 5＋再練 24）；Lichess 謎題，分數 400–1200，RatingDeviation <= 90、Popularity >= 85、NbPlays >= 300。
 *     示範同說明卡棋盤由 tools/lessons-demo.js 用 chess.js 計出（圖案偵測唔成立嘅題目自動換下一題）。
 *     每題用 chess.js 驗證：FEN 合法、每步合法、殺法題最後一步將死。各課之間唔重複同一 FEN。
 *   - 原則（4 課）：三選一局面題（示範 1＋練習 5＋再練 10），每題嘅引擎驗證紀錄（depth 14、三個選項勝率、差距）存喺 ev。
 *   - 總大小必須 <= config.LESSONS.MAX_BYTES（400 KB）。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const CFG = require(path.join(ROOT, "js/config.js"));
const LL = require(path.join(ROOT, "js/lessons-logic.js"));
const { candidates, buildSets, validate } = require("./lessons-pick.js");
const { buildDemo, NAME } = require("./lessons-demo.js");
const { CARDS } = require("./lessons-source.js");

const [CACHE, PRDIR] = [process.argv[2], process.argv[3]];
if (!CACHE || !PRDIR) { console.error("用法：node tools/build-lessons.js <cache.json> <原則題目錄>"); process.exit(1); }
const OUTDIR = path.join(ROOT, "data/lessons");
fs.mkdirSync(OUTDIR, { recursive: true });
for (const f of fs.readdirSync(OUTDIR)) if (/\.json$/.test(f)) fs.unlinkSync(path.join(OUTDIR, f));

const cache = JSON.parse(fs.readFileSync(CACHE, "utf8"));
const rows = cache.rows;
const used = new Set(), usedFen = new Set();
const index = { source: "https://database.lichess.org/lichess_db_puzzle.csv.zst (CC0)", generated: new Date().toISOString().slice(0, 10), filter: cache.filter, lessons: {}, themeStats: {} };
const SIDE = { w: "白", b: "黑" };
const rowOf = r => [r.id, r.fen, r.moves, r.rating];
const write = (id, obj) => { const text = JSON.stringify(obj); fs.writeFileSync(path.join(OUTDIR, id + ".json"), text + "\n"); return Buffer.byteLength(text) + 1; };

/* ---------- 殺法、戰術（Lichess 謎題） ---------- */
let seed = 1;
const theme = id => LL.byId(id).theme;
for (const lesson of LL.LESSONS.filter(l => l.kind === "puzzle")) {
  const spec = { id: lesson.id, theme: lesson.theme, mate: !!lesson.mate };
  const c = candidates(rows, spec, seed++);
  const pool = c.pool.filter(r => !used.has(r.id) && !usedFen.has(r.fen));
  // 示範：分數接近 600 嘅題目（唔太易、唔太難），圖案偵測成立
  const want = spec.mate ? (r => r.moves.split(" ").length === 2 && r.themes.split(" ").includes("mateIn1")) : (r => r.moves.split(" ").length === 4);
  const cand = pool.filter(want).filter(r => r.rating >= 400 && r.rating <= 1000).sort((a, b) => Math.abs(a.rating - 600) - Math.abs(b.rating - 600) || a.id.localeCompare(b.id));
  let demo = null, demoRow = null;
  for (const r of cand) { const d = buildDemo(r, lesson.id, spec.mate); if (d) { demo = d; demoRow = r; break; } }
  if (!demo) throw new Error(lesson.id + "：找不到合格嘅示範題");
  const sets = buildSets(pool, spec, demoRow, used);
  if (sets.practice.length !== 5 || sets.more.length < 24) throw new Error(lesson.id + "：題目不足（練習 " + sets.practice.length + "、再練 " + sets.more.length + "）");
  sets.more = sets.more.slice(0, 24);
  // 第 10 階段：練習 5 題＝呢 29 題（練習＋再練）之中最易嘅 5 題（分數低者先，同分就答案步數少者先，再按 id），由易到難；再練＝其餘 24 題，同樣由易到難。示範題唔變。
  { const all29 = sets.practice.concat(sets.more).sort((a, b) => a.rating - b.rating || a.moves.split(" ").length - b.moves.split(" ").length || a.id.localeCompare(b.id));
    sets.practice = all29.slice(0, 5); sets.more = all29.slice(5); }
  [demoRow].concat(sets.practice, sets.more).forEach(r => { used.add(r.id); usedFen.add(r.fen); });
  const all = [demoRow].concat(sets.practice, sets.more);
  all.forEach(r => { const v = validate(r, spec.mate); if (!v.ok) throw new Error(lesson.id + " " + r.id + "：" + v.why); });
  const card = CARDS[lesson.id];
  const obj = {
    id: lesson.id, unit: lesson.unit, title: lesson.title, en: lesson.en, kind: "puzzle", goal: card.goal,
    card: { points: card.points, board: { fen: demo.card.fen, orientation: demo.card.side === "w" ? "white" : "black", shapes: demo.card.shapes,
      caption: "輪到你（" + SIDE[demo.card.side] + "方）。綠色箭頭是關鍵的一步，紅色和黃色標出重點。" } },
    demo: { id: demo.id, fen: demo.fen, moves: demo.moves, rating: demo.rating, steps: demo.steps },
    practice: sets.practice.map(rowOf), more: sets.more.map(rowOf)
  };
  const bytes = write(lesson.id, obj);
  index.lessons[lesson.id] = { kind: "puzzle", theme: lesson.theme, qualified: c.totalQualified, afterTypeFilter: c.afterTypeFilter, demo: demoRow.id, practice: sets.practice.map(r => r.id), more: sets.more.map(r => r.id), ratings: { min: Math.min(...all.map(r => r.rating)), max: Math.max(...all.map(r => r.rating)) }, bytes };
  index.themeStats[lesson.theme] = c.totalQualified;
  console.log(lesson.id.padEnd(12) + "合格 " + String(c.totalQualified).padStart(6) + "｜示範 " + demoRow.id + "（" + demoRow.rating + "）｜練習分 " + sets.practice.map(r => r.rating).join("/") + "｜再練 " + sets.more.length + " 題｜" + bytes + " B");
}

/* ---------- 原則（三選一，引擎驗證） ---------- */
const readPr = name => JSON.parse(fs.readFileSync(path.join(PRDIR, "pr-" + name + ".json"), "utf8"));
const LABEL = ["A", "B", "C"];
function choiceDemoSteps(it) {
  const arrow = (o, brush) => ({ orig: o.uci.slice(0, 2), dest: o.uci.slice(2, 4), brush });
  const steps = [{ text: it.q, shapes: [] }];
  it.options.forEach((o, i) => steps.push({ text: "選項 " + LABEL[i] + "：" + o.label + "（" + o.san + "）。" + o.note, shapes: [arrow(o, "blue")] }));
  steps.push({ text: "答案是選項 " + LABEL[it.answer] + "（" + it.options[it.answer].san + "）。" + it.why, shapes: it.options.map((o, i) => arrow(o, i === it.answer ? "green" : "red")) });
  return steps;
}
for (const lesson of LL.LESSONS.filter(l => l.kind === "choice")) {
  let items;
  if (lesson.id === "kingsafety") {
    const castle = readPr("castle").items, mate = readPr("kingsafety").items;
    items = []; for (let i = 0; i < 8; i++) { items.push(castle[i]); items.push(mate[i]); }
    items = [items[0], items[1], items[2], items[3], items[4], items[5]].concat(items.slice(6));
  } else items = readPr(lesson.id).items;
  if (items.length < 16) throw new Error(lesson.id + "：原則題不足 16 題（" + items.length + "）");
  items = items.slice(0, 16);
  items.forEach(it => { it.why = it.why.replace(/^答案是 [^：。]*[：。]/, ""); });          // why 只留說明（「答案是…」由畫面組合）
  const seenF = new Set();
  items.forEach(it => {
    if (seenF.has(it.fen)) throw new Error(lesson.id + "：重複局面");
    seenF.add(it.fen);
    const g = new Chess(it.fen);
    it.options.forEach(o => { const m = g.move({ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), promotion: o.uci[4] }); if (!m) throw new Error("選項不合法"); g.undo(); });
    const wcs = it.ev.wc, best = Math.max(...wcs), second = Math.max(...wcs.filter((_, i) => i !== it.answer));
    if (wcs[it.answer] !== best || best - second < CFG.LESSONS.CHOICE_MARGIN - 1e-9) throw new Error(lesson.id + "：引擎驗證不合格 " + it.fen);
    if (it.ev.depth !== CFG.LESSONS.CHOICE_DEPTH) throw new Error("depth 不符");
  });
  const demo = items[0], card = CARDS[lesson.id];
  let board = card.board;
  if (!board) {                                                                  // value、nohang：用示範題做示意棋盤（綠＝答案，紅＝錯誤選項）
    const arrow = (o, brush) => ({ orig: o.uci.slice(0, 2), dest: o.uci.slice(2, 4), brush });
    board = { fen: demo.fen, orientation: demo.side === "w" ? "white" : "black", shapes: demo.options.map((o, i) => arrow(o, i === demo.answer ? "green" : "red")),
      caption: lesson.id === "value" ? "三個吃子的選擇：綠色是最划算的，紅色會虧本。" : "三個選擇：綠色是不會送子的一步，紅色的走法會讓對方白吃棋子。" };
  }
  const obj = { id: lesson.id, unit: lesson.unit, title: lesson.title, en: lesson.en, kind: "choice", goal: card.goal,
    card: Object.assign({ points: card.points, board }, card.link ? { link: card.link } : {}),
    demo: { item: demo, steps: choiceDemoSteps(demo) }, practice: items.slice(1, 6), more: items.slice(6, 16) };
  const bytes = write(lesson.id, obj);
  const margins = items.map(i => i.ev.margin);
  index.lessons[lesson.id] = { kind: "choice", engineDepth: CFG.LESSONS.CHOICE_DEPTH, minMargin: Math.min(...margins), items: items.length, bytes,
    verification: items.map(i => ({ fen: i.fen, answer: i.options[i.answer].uci, options: i.options.map(o => o.uci), wc: i.ev.wc, margin: i.ev.margin, src: i.src })) };
  console.log(lesson.id.padEnd(12) + "原則題 " + items.length + " 題｜最小差距 " + Math.min(...margins) + "｜" + bytes + " B");
}

const total = Object.values(index.lessons).reduce((a, l) => a + l.bytes, 0);
index.totalBytes = total;
const ib = write("index", index);
console.log("\n14 課合共 " + total + " B（" + (total / 1024).toFixed(1) + " KB），index.json " + ib + " B；上限 " + CFG.LESSONS.MAX_BYTES + " B");
if (total + ib > CFG.LESSONS.MAX_BYTES) throw new Error("超過大小上限");
