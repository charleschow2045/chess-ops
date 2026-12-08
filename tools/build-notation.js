/*
 * 第 11 階段（比賽準備：讀譜、記譜）：由真實棋步產生 data/notation.js。唔自己作棋步。
 *   用法：node tools/build-notation.js [lessons-cache.json（第 9 階段 Lichess 暫存檔，用嚟搵吃過路兵例子）]
 * 來源：
 *   - 開局路線（data/openings.js，第 4 階段）：由開局局面開始嘅真實棋步。
 *   - Lichess 謎題（data/puzzles/*.json，約 2,450 題，CC0）：由謎題局面開始，對手第一步＋解答（全部係真實棋步）。
 *   - 吃過路兵：data/puzzles 入面冇，所以由 Lichess 資料庫（主題 enPassant，同一篩選）搵。
 * 三級（同一套資料讀譜同記譜共用）：
 *   1 初級：普通走法（冇 x、+、#、易位、升變、消除歧義）——開局路線開頭、謎題開頭冇特別符號嘅幾步。
 *   2 中級：有吃子（x）、將軍（+）或易位（O-O、O-O-O），但冇消除歧義、升變、吃過路兵——開局路線全線、謎題。
 *   3 高級：有消除歧義（例如 Nbd2、R1e2）、升變（e8=Q）或吃過路兵——謎題。
 * 每段都用 chess.js 驗證：FEN 合法、每步合法；SAN 由 chess.js 產生。只印統計數字。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const OP = require(path.join(ROOT, "data/openings.js"));
const { mulberry32 } = require("./lessons-pick.js");

const CACHE = process.argv[2];
const rng = mulberry32(20261205);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const uciOf = m => m.from + m.to + (m.promotion || "");
const START = new Chess().fen();

/* 一步嘅特徵：x 吃子、+ 將軍、# 將死、O 易位、D 消除歧義、P 升變、E 吃過路兵 */
function feats(m) {
  const f = [];
  if (m.captured) f.push("x");
  if (/#$/.test(m.san)) f.push("#"); else if (/\+$/.test(m.san)) f.push("+");
  if (m.flags.includes("k") || m.flags.includes("q")) f.push("O");
  if (/^[KQRBN][a-h1-8]{1,2}x?[a-h][1-8]/.test(m.san)) f.push("D");
  if (m.promotion) f.push("P");
  if (m.flags.includes("e")) f.push("E");
  return f;
}
/* 由 fen 行 ucis（或 SAN）：回傳 { fen, ucis, sans, feats } 或 null（任何一步唔合法） */
function line(fen, moves, isSan) {
  const g = new Chess(fen), ucis = [], sans = [], fs_ = [];
  for (const x of moves) {
    let m;
    try { m = g.move(isSan ? x : parse(x)); } catch (e) { return null; }
    if (!m) return null;
    ucis.push(uciOf(m)); sans.push(m.san); fs_.push(feats(m));
  }
  return { fen, ucis, sans, feats: fs_ };
}
const plain = f => f.length === 0;
const advanced = f => f.some(x => x === "D" || x === "P" || x === "E");

const segs = { 1: [], 2: [], 3: [] };
const seen = new Set();
function add(level, src, l) {
  const key = level + l.fen + l.ucis.join(" ");
  if (seen.has(key)) return;
  seen.add(key);
  segs[level].push({ src, fen: l.fen, ucis: l.ucis, sans: l.sans, feats: l.feats });
}

/* 開局路線 */
for (const R of OP.ROUTES) {
  const l = line(START, R.moves, true);
  if (!l) throw new Error("開局路線不合法：" + R.id);
  let k = 0; while (k < l.sans.length && plain(l.feats[k])) k++;
  if (k >= 4) add(1, { kind: "opening", id: R.id }, { fen: START, ucis: l.ucis.slice(0, k), sans: l.sans.slice(0, k), feats: l.feats.slice(0, k) });
  if (!l.feats.some(advanced) && l.feats.some(f => f.length)) add(2, { kind: "opening", id: R.id }, l);
}
/* Lichess 謎題 */
const rows = [].concat(...fs.readdirSync(path.join(ROOT, "data/puzzles")).filter(f => /^r\d{4}\.json$/.test(f)).sort().map(f => JSON.parse(fs.readFileSync(path.join(ROOT, "data/puzzles", f), "utf8"))));
let pz = 0;
for (const r of shuffle(rows)) {
  const l = line(r[1], r[2].split(" "), false);
  if (!l) continue;
  pz++;
  const src = { kind: "lichess", id: r[0] };
  if (l.feats.some(advanced)) { add(3, src, l); continue; }
  let k = 0; while (k < l.sans.length && plain(l.feats[k])) k++;
  if (k >= 2) add(1, src, { fen: l.fen, ucis: l.ucis.slice(0, k), sans: l.sans.slice(0, k), feats: l.feats.slice(0, k) });
  if (l.feats.some(f => f.length) && segs[2].length < 160) add(2, src, l);
}
/* 吃過路兵（Lichess 資料庫 enPassant 主題） */
let epFound = 0;
if (CACHE && fs.existsSync(CACHE)) {
  const crows = JSON.parse(fs.readFileSync(CACHE, "utf8")).rows.filter(r => /\benPassant\b/.test(r.themes));
  for (const r of crows) {
    const l = line(r.fen, r.moves.split(" "), false);
    if (l && l.feats.some(f => f.includes("E"))) { add(3, { kind: "lichess", id: r.id }, l); epFound++; }
  }
}
const count = (lv, ch) => segs[lv].filter(s => s.feats.some(f => f.includes(ch))).length;
const plies = lv => segs[lv].reduce((a, s) => a + s.ucis.length, 0);
console.log("驗證咗 " + pz + " 題謎題；吃過路兵例子 " + epFound + " 題");
console.log("初級：" + segs[1].length + " 段，" + plies(1) + " 步（開局 " + segs[1].filter(s => s.src.kind === "opening").length + " 段）");
console.log("中級：" + segs[2].length + " 段，" + plies(2) + " 步；有吃子 " + count(2, "x") + "、將軍 " + count(2, "+") + "、易位 " + count(2, "O") + " 段");
console.log("高級：" + segs[3].length + " 段，" + plies(3) + " 步；消除歧義 " + count(3, "D") + "、升變 " + count(3, "P") + "、吃過路兵 " + count(3, "E") + " 段");
if (count(3, "D") < 5 || count(3, "P") < 5 || segs[1].length < 6) throw new Error("例子不足");

const pack = s => [s.src.kind === "opening" ? "o" : "l", s.src.id, s.fen, s.ucis.join(" "), s.sans.join(" "), s.feats.map(f => f.join("") || "-").join(" ")];
const data = { 1: segs[1].map(pack), 2: segs[2].map(pack), 3: segs[3].map(pack) };
const text = "/* 比賽準備（讀譜、記譜）題目：開局路線（data/openings.js）同 Lichess 謎題（CC0）嘅真實棋步，由 tools/build-notation.js 產生，請不要手改。\n" +
  " * 每段：[來源（o 開局路線／l Lichess）, 來源 id, 開始局面 FEN, uci 棋步, SAN 棋步（chess.js）, 每步特徵（x 吃子 + 將軍 # 將死 O 易位 D 消除歧義 P 升變 E 吃過路兵；- 冇）]\n" +
  " * 級別：1 初級（普通走法）、2 中級（吃子、將軍、易位）、3 高級（消除歧義、升變、吃過路兵）。 */\n" +
  "(function (root, factory) {\n  if (typeof module === \"object\" && module.exports) module.exports = factory();\n  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.NotationData = factory(); }\n})(typeof self !== \"undefined\" ? self : this, function () {\n  \"use strict\";\n  return " +
  JSON.stringify(data).replace(/\],\[/g, "],\n[") + ";\n});\n";
fs.writeFileSync(path.join(ROOT, "data/notation.js"), text);
console.log("data/notation.js：" + Math.round(Buffer.byteLength(text) / 1024) + " KB");
