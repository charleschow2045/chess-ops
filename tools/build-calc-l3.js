/*
 * 第 16 階段：補充計算訓練「最後一擊」3 回合（6 步）嘅題目。
 *   node tools/build-calc-l3.js <lichess_db_puzzle.csv.zst 的路徑>      之後跑 node tools/build-calc.js 合併
 * 原始檔有幾百 MB，只用串流處理；終端機只印統計數字。原始檔唔好放入 repo。
 * 篩選同第 2 階段一樣：RatingDeviation <= 90、Popularity >= 85、NbPlays >= 300；分數 400–1200；
 * 另外要求 moves 剛好 8 步（對手一步＋列出 6 步＋答案），答案要係將死或者贏子（tools/calc-lib.js）。
 * 唔收已經喺 App 謎題庫（data/puzzles）入面嘅題目。固定種子抽樣，盡量平均分佈喺 8 個分數段。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const ROOT = path.resolve(__dirname, "..");
const { lastRow } = require("./calc-lib.js");

const SRC = process.argv[2];
if (!SRC) { console.error("用法：node tools/build-calc-l3.js <lichess_db_puzzle.csv.zst>"); process.exit(1); }
const FILTER = { minRating: 400, maxRating: 1200, maxDeviation: 90, minPopularity: 85, minPlays: 300 };
const ROUNDS = 3, TARGET = 60, BANDS = 8, CAP = 120;
const WANT_MATE = 30;                // 合共 60 題入面將死題嘅目標

function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry32(20261215);
const bandOf = r => Math.min(BANDS - 1, Math.floor((r - FILTER.minRating) / 100));

/* 題庫已有嘅題目 id */
const inBank = new Set();
for (const f of fs.readdirSync(path.join(ROOT, "data/puzzles")).filter(f => /^r\d{4}\.json$/.test(f)))
  for (const row of JSON.parse(fs.readFileSync(path.join(ROOT, "data/puzzles", f), "utf8"))) inBank.add(row[0]);
/* 由題庫揀出、已經喺 3 回合「最後一擊」嘅題目（保留） */
const fromBank = [];
for (const f of fs.readdirSync(path.join(ROOT, "data/puzzles")).filter(f => /^r\d{4}\.json$/.test(f)).sort())
  for (const [id, fen, moves, rating] of JSON.parse(fs.readFileSync(path.join(ROOT, "data/puzzles", f), "utf8")))
    if (rating >= FILTER.minRating && rating <= FILTER.maxRating) { const r = lastRow({ id, fen, moves: moves.split(" "), rating }, ROUNDS); if (r) fromBank.push(r); }

const seen = { mate: Array(BANDS).fill(0), win: Array(BANDS).fill(0) };
const pool = { mate: Array.from({ length: BANDS }, () => []), win: Array.from({ length: BANDS }, () => []) };
let lines = 0, qualified = 0, header = null;

/* pzstd 格式：每個 frame 前面有 skippable frame（同 tools/build-puzzles.js） */
function* frames(file) {
  const fd = fs.openSync(file, "r");
  const size = fs.fstatSync(fd).size;
  let pos = 0;
  const read = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; };
  while (pos < size) {
    const hdr = read(8, pos);
    let len = size - pos;
    if (((hdr.readUInt32LE(0) & 0xFFFFFFF0) >>> 0) === 0x184D2A50) {
      const psize = hdr.readUInt32LE(4);
      if (psize === 4) { len = read(4, pos + 8).readUInt32LE(0); pos += 12; } else { pos += 8 + psize; len = size - pos; }
    }
    yield zlib.zstdDecompressSync(read(len, pos));
    pos += len;
  }
  fs.closeSync(fd);
}

function handle(line) {
  lines++;
  if (!header) { header = line.split(","); return; }
  const f = line.split(",");
  const rating = +f[3], dev = +f[4], pop = +f[5], plays = +f[6];
  if (rating < FILTER.minRating || rating > FILTER.maxRating || dev > FILTER.maxDeviation || pop < FILTER.minPopularity || plays < FILTER.minPlays) return;
  const moves = f[2].split(" ");
  if (moves.length !== 2 * ROUNDS + 2 || inBank.has(f[0])) return;
  qualified++;
  const kind = f[7].split(" ").includes("mate") ? "mate" : "win";
  const b = bandOf(rating);
  const p = { id: f[0], fen: f[1], moves, rating };
  const n = ++seen[kind][b];
  const list = pool[kind][b];
  if (list.length < CAP) list.push(p);
  else { const j = Math.floor(rng() * n); if (j < CAP) list[j] = p; }
}

let carry = "";
for (const buf of frames(SRC)) {
  const parts = (carry + buf.toString("utf8")).split("\n");
  carry = parts.pop();
  for (const line of parts) handle(line.replace(/\r$/, ""));
}
if (carry) handle(carry.replace(/\r$/, ""));
if (!header || lines < 1000) throw new Error("解壓結果異常：只讀到 " + lines + " 行");

/* 逐段輪流抽，直至夠數 */
let invalid = 0;
function pick(kind, count) {
  const out = [], next = Array(BANDS).fill(0);
  for (let progressed = true; out.length < count && progressed;) {
    progressed = false;
    for (let b = 0; b < BANDS && out.length < count; b++) {
      while (next[b] < pool[kind][b].length) {
        const p = pool[kind][b][next[b]++];
        let row = null;
        try { row = lastRow(p, ROUNDS); } catch (e) { invalid++; }
        if (row) { out.push(row); progressed = true; break; }
      }
    }
  }
  return out;
}
const need = TARGET - fromBank.length;
const bankMates = fromBank.filter(r => isMate(r)).length;
function isMate(row) { const CL = require(path.join(ROOT, "js/calc-logic.js")); const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs")); return CL.answerIsMate(Chess, CL.parse("last", row)); }
const mates = pick("mate", Math.min(need, WANT_MATE - bankMates));
const wins = pick("win", need - mates.length);
const rows = mates.concat(wins).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));

fs.writeFileSync(path.join(ROOT, "tools/calc-l3-extra.json"), JSON.stringify({
  source: "https://database.lichess.org/lichess_db_puzzle.csv.zst (CC0)", downloaded: fs.statSync(SRC).mtime.toISOString().slice(0, 10),
  filter: FILTER, rounds: ROUNDS
}, null, 1).replace(/\n\}$/, ",\n \"rows\": [\n" + rows.map(r => "  " + JSON.stringify(r)).join(",\n") + "\n ]\n}") + "\n");

const sum = a => a.reduce((x, y) => x + y, 0);
console.log("讀取 " + lines.toLocaleString() + " 行；符合篩選而且 8 步 " + qualified.toLocaleString() + " 題（將死 " + sum(seen.mate).toLocaleString() + "、其他 " + sum(seen.win).toLocaleString() + "）");
console.log("分數段（400 起每 100 分）將死：" + seen.mate.join(" ") + "；其他：" + seen.win.join(" "));
console.log("題庫原有 " + fromBank.length + " 題（將死 " + bankMates + "）；新抽 " + rows.length + " 題（將死 " + mates.length + "、贏子 " + wins.length + "）；不合法 " + invalid);
