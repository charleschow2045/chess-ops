/*
 * 第 9 階段（技巧課）第 1 步：由 Lichess 公開謎題資料庫（CC0）篩出「技巧課」可能用到嘅謎題，存成一個細嘅暫存檔（唔入 repo）。
 *   用法：node tools/lessons-cache.js <lichess_db_puzzle.csv.zst> <輸出 cache.json>
 *   注意：原始檔有幾百 MB，只用串流處理（逐個 zstd frame 解壓、逐行讀取），終端機只印統計數字。
 * 篩選（同第 2 階段一致，只係分數段改為 400–1200）：Rating 400–1200；RatingDeviation <= 90；Popularity >= 85；NbPlays >= 300。
 * 只保留有下面任何一個主題嘅題目（正式主題同候補主題）。再用 tools/build-lessons.js 揀題、用 chess.js 驗證、輸出 data/lessons/。
 */
"use strict";
const fs = require("fs");
const zlib = require("zlib");

const SRC = process.argv[2], OUT = process.argv[3];
if (!SRC || !OUT) { console.error("用法：node tools/lessons-cache.js <lichess_db_puzzle.csv.zst> <cache.json>"); process.exit(1); }

const FILTER = { minRating: 400, maxRating: 1200, maxDeviation: 90, minPopularity: 85, minPlays: 300 };
/* 正式主題（14 課用）同候補主題（正式主題題目唔夠先用） */
const MAIN = ["backRankMate", "smotheredMate", "arabianMate", "hookMate", "fork", "pin", "skewer", "discoveredAttack", "capturingDefender", "deflection"];
const ALT = ["anastasiaMate", "bodenMate", "doubleBishopMate", "dovetailMate", "vukovicMate", "attraction", "interference", "trappedPiece", "clearance", "xRayAttack", "hangingPiece", "sacrifice", "exposedKing", "mateIn1", "mateIn2"];
const KEEP = new Set(MAIN.concat(ALT));

/* Lichess 嘅 .zst 係 pzstd 格式：每個 zstd frame 前面有一個 skippable frame（payload = 下一個 frame 嘅壓縮後長度），所以按 frame 逐個讀取、逐個解壓 */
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

let lines = 0, qualified = 0, header = null;
const rows = [];
function handle(line) {
  lines++;
  if (!header) { header = line.split(","); return; }
  const f = line.split(",");
  const rating = +f[3], dev = +f[4], pop = +f[5], plays = +f[6];
  if (rating < FILTER.minRating || rating > FILTER.maxRating || dev > FILTER.maxDeviation || pop < FILTER.minPopularity || plays < FILTER.minPlays) return;
  qualified++;
  const themes = f[7].split(" ");
  if (!themes.some(t => KEEP.has(t))) return;
  rows.push({ id: f[0], fen: f[1], moves: f[2], rating, pop, plays, themes: themes.join(" ") });
}

let carry = "";
for (const buf of frames(SRC)) {
  const parts = (carry + buf.toString("utf8")).split("\n");
  carry = parts.pop();
  for (const line of parts) handle(line.replace(/\r$/, ""));
}
if (carry) handle(carry.replace(/\r$/, ""));
if (!header || lines < 1000) throw new Error("解壓結果異常：只讀到 " + lines + " 行");
fs.writeFileSync(OUT, JSON.stringify({ filter: FILTER, rows }));

/* 只印統計 */
console.log(`讀取 ${lines.toLocaleString()} 行；符合篩選 ${qualified.toLocaleString()} 題；入暫存 ${rows.length.toLocaleString()} 題`);
const cnt = t => rows.filter(r => r.themes.split(" ").includes(t)).length;
console.log("\n主題（400–1200 分，合格題數）：");
MAIN.concat(ALT).forEach(t => console.log("  " + t.padEnd(20) + String(cnt(t)).padStart(6) + (MAIN.includes(t) ? "" : "   （候補）")));
const m = t => rows.filter(r => { const th = r.themes.split(" "); return th.includes(t) && (th.includes("mateIn1") || th.includes("mateIn2")); }).length;
console.log("\n殺法主題同時係 mateIn1／mateIn2：" + ["backRankMate", "smotheredMate", "arabianMate", "hookMate", "anastasiaMate", "bodenMate", "doubleBishopMate", "dovetailMate", "vukovicMate"].map(t => t + " " + m(t)).join("｜"));
