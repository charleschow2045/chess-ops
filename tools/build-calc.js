/*
 * 計算訓練題目（第 15 階段）：由第 2 階段用 Lichess 公開謎題資料庫（CC0）篩出嚟嘅 data/puzzles/r*.json 再揀。
 *   node tools/build-calc.js
 * 產生 data/calc.js 同 docs/stage15-content.md 嘅題目清單部分（tools/gen-stage15-content.js 再合併說明卡）。
 * 只用分數 400–1200。唔自己作題；每題用 chess.js 逐步驗證合法同答案。只印統計數字。
 *
 * 謎題格式：fen（對手走之前）＋ moves（對手一步、解題方一步……）。級別 n＝列出 2n 步：
 *   last （最後一擊）：moves 數目 = 2n+2。起始局面＝對手走完第一步；列出 moves[1..2n]；答案＝最後一步。
 *        只收最後一步係將死，或者係贏子（吃馬／象／車／后，計埋對方即時吃返之後淨得益 >= 2 兵，整條線亦淨賺 >= 2 兵）。
 *   where（棋子在哪裡）：有 2n+1 步或以上就由對手走完第一步起列 2n 步，否則由原局面起列 2n 步；
 *        問一枚喺列出嘅步入面移動過、冇被吃、冇升變、而且唔係返咗原位嘅棋子。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const CL = require(path.join(ROOT, "js/calc-logic.js"));
const T = require(path.join(ROOT, "js/tactics.js"));

const MIN = 400, MAX = 1200, KEEP = 60;
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry32(20261214);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const puzzles = [];
for (const f of fs.readdirSync(path.join(ROOT, "data/puzzles")).filter(f => /^r\d{4}\.json$/.test(f)).sort())
  for (const [id, fen, moves, rating] of JSON.parse(fs.readFileSync(path.join(ROOT, "data/puzzles", f), "utf8")))
    if (rating >= MIN && rating <= MAX) puzzles.push({ id, fen, moves: moves.split(" "), rating });

const after = (fen, ucis) => { const g = new Chess(fen); ucis.forEach(u => g.move(CL.toMove(u))); return g; };
const balance = (g, color) => { let s = 0; g.board().forEach(r => r.forEach(p => { if (p) s += (p.color === color ? 1 : -1) * T.VALUE[p.type]; })); return s; };

function lastRow(p, n) {
  if (p.moves.length !== 2 * n + 2) return null;
  const start = after(p.fen, p.moves.slice(0, 1)), solver = start.turn();
  const listed = p.moves.slice(1, 2 * n + 1), answer = p.moves[2 * n + 1];
  const g = after(start.fen(), listed);
  const m = g.moves({ verbose: true }).find(x => x.from === answer.slice(0, 2) && x.to === answer.slice(2, 4) && (x.promotion || "") === (answer[4] || ""));
  if (!m) throw new Error(p.id + " 解法不合法");
  const done = new Chess(g.fen()); done.move(CL.toMove(answer));
  if (!done.isCheckmate()) {
    if (!m.captured || T.VALUE[m.captured] < 3) return null;
    const risk = done.moves({ verbose: true }).some(x => x.to === m.to && x.captured) ? T.VALUE[m.piece] : 0;
    if (T.VALUE[m.captured] - risk < 2 || balance(done, solver) - risk - balance(start, solver) < 2) return null;
  }
  return [p.id, p.rating, start.fen(), listed.join(" "), answer];
}

function whereRow(p, n) {
  const skip = p.moves.length >= 2 * n + 1 ? 1 : 0;
  if (p.moves.length < skip + 2 * n) return null;
  const start = after(p.fen, p.moves.slice(0, skip));
  const listed = p.moves.slice(skip, skip + 2 * n);
  const q = { fen: start.fen(), listed };
  const r = CL.play(Chess, q);
  // 候選：喺列出嘅步入面移動過嘅棋子（由起始格追蹤）
  const froms = [];
  const board = start.board();
  for (const row of board) for (const pc of row) {
    if (!pc) continue;
    const end = CL.trackPiece(r.moves, pc.square);
    if (end && end !== pc.square) froms.push(pc.square);
  }
  if (!froms.length) return null;
  const from = froms[Math.floor(rng() * froms.length)];
  const w = CL.whereQuestion(Chess, Object.assign({ from }, q));
  if (!w || r.game.get(w.square).type !== w.piece || r.game.get(w.square).color !== w.color) throw new Error(p.id + " 棋子追蹤錯誤");
  return [p.id, p.rating, q.fen, listed.join(" "), from];
}

const out = { where: {}, last: {} }, stats = [];
for (const n of CL.LEVELS) {
  const lasts = shuffle(puzzles.map(p => lastRow(p, n)).filter(Boolean));
  const lastKeep = lasts.slice(0, KEEP);
  const taken = new Set(lastKeep.map(r => r[0]));
  const wheres = shuffle(puzzles.filter(p => !taken.has(p.id))).map(p => whereRow(p, n)).filter(Boolean);
  out.last[n] = lastKeep.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  out.where[n] = wheres.slice(0, KEEP).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  const mates = out.last[n].filter(r => CL.answerIsMate(Chess, CL.parse("last", r))).length;
  stats.push("級別 " + n + "：最後一擊 " + out.last[n].length + " 題（可用 " + lasts.length + "，其中將死 " + mates + "）；棋子在哪裡 " + out.where[n].length + " 題（可用 " + wheres.length + "）");
}

const body = ["where", "last"].map(t => "    " + t + ": {\n" + CL.LEVELS.map(n => "      " + n + ": [\n" + out[t][n].map(r => "        " + JSON.stringify(r)).join(",\n") + "\n      ]").join(",\n") + "\n    }").join(",\n");
fs.writeFileSync(path.join(ROOT, "data/calc.js"), `/* 計算訓練題目：Lichess 公開謎題（CC0），分數 ${MIN}–${MAX}。由 tools/build-calc.js 產生，請不要手改。格式見 js/calc-logic.js。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.CalcData = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  return {
${body}
  };
});
`);
console.log("來源謎題（分數 " + MIN + "–" + MAX + "）：" + puzzles.length + " 題");
stats.forEach(s => console.log(s));
console.log("data/calc.js " + (fs.statSync(path.join(ROOT, "data/calc.js")).size / 1024).toFixed(0) + " KB");
