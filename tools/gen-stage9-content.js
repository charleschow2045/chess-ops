/*
 * 由 data/lessons/*.json 產生 docs/stage9-content.md：14 課全部說明卡文字、示範局面同每步解釋、每題 FEN／Lichess id／答案、
 * 原則題選項同引擎數值，供人手逐題核對。用法：node tools/gen-stage9-content.js
 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const LL = require(path.join(ROOT, "js/lessons-logic.js"));
const dir = path.join(ROOT, "data/lessons");
const index = JSON.parse(fs.readFileSync(path.join(dir, "index.json"), "utf8"));
const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const LABEL = ["A", "B", "C"];
const out = [];
const w = s => out.push(s);

/* 謎題答案：整條解法嘅 SAN（第一步係對手） */
function sanLine(fen, moves) {
  const g = new Chess(fen), side = g.turn(), res = [];
  moves.split(" ").forEach((u, i) => { const m = g.move(parse(u)); res.push((i === 0 ? "（對手）" : "") + m.san); });
  return { san: res.join(" "), solver: side === "w" ? "黑" : "白" };
}
function puzzleTable(rows, label) {
  w("**" + label + "**\n");
  w("| # | Lichess id | 分數 | 你執 | 局面 FEN（對手走之前） | 答案（第一步係對手） |");
  w("|---|---|---|---|---|---|");
  rows.forEach((r, i) => { const s = sanLine(r[1], r[2]); w("| " + (i + 1) + " | [" + r[0] + "](https://lichess.org/training/" + r[0] + ") | " + r[3] + " | " + s.solver + " | `" + r[1] + "` | " + s.san + " |"); });
  w("");
}
function choiceBlock(it, tag) {
  const g = new Chess(it.fen);
  w("- **" + tag + "**　`" + it.fen + "`（" + (it.side === "w" ? "白" : "黑") + "方走）　來源：" + (it.src.kind === "lichess" ? "Lichess " + it.src.id : "開局路線 " + it.src.id));
  w("  - 題目：" + it.q);
  it.options.forEach((o, i) => w("  - " + (i === it.answer ? "✅ " : "") + LABEL[i] + "：" + o.san + "（" + o.label + "）　引擎勝率 " + it.ev.wc[i] + "（cp " + it.ev.cp[i] + "）　說明：" + o.note));
  w("  - 解釋：" + it.why + "　引擎驗證：depth " + it.ev.depth + "，答案比次好高 **" + it.ev.margin + "**（要求 >= 0.05）");
}

w("# 第 9 階段內容清單：技巧課（14 課）\n");
w("供逐題核對。全部由 `data/lessons/*.json` 自動產生（`node tools/gen-stage9-content.js`）。\n");
w("- 殺法、戰術題目：Lichess 謎題資料庫（CC0），分數 400–1200、RatingDeviation ≤ 90、Popularity ≥ 85、NbPlays ≥ 300；每題用 chess.js 驗證（FEN 合法、每步合法、殺法題最後一步將死）。");
w("- 原則題目：三選一；答案用 Stockfish 19（depth 14）驗證係三個選項之中最好，而且比次好高至少 0.05 勝率（勝率＝ReviewLogic.winChance，範圍 −1 至 1）；子力價值題另外用 chess.js 同 兵 1、馬象 3、車 5、后 9 計交換。");
w("- 每個主題 400–1200 分合格題目數：" + Object.keys(index.themeStats).map(t => t + " " + index.themeStats[t]).join("、") + "（全部 ≥ 15，所以冇換主題）。");
w("- 檔案總大小：" + index.totalBytes + " B（上限 409,600 B）。\n");

for (const unit of LL.UNITS) {
  w("\n## 單元：" + unit.name + "（" + unit.sub + "）\n");
  for (const meta of LL.lessonsOf(unit.id)) {
    const L = JSON.parse(fs.readFileSync(path.join(dir, meta.id + ".json"), "utf8"));
    w("\n### " + L.title + "（" + L.en + "）`" + L.id + "`\n");
    w("**目標**：" + L.goal + "\n");
    w("**說明卡**（" + L.card.points.length + " 點）：\n");
    L.card.points.forEach((p, i) => w((i + 1) + ". " + p));
    w("\n示意棋盤：`" + L.card.board.fen + "`（" + (L.card.board.orientation === "white" ? "白" : "黑") + "方在下）；說明：" + L.card.board.caption + "　箭頭／圈：" + L.card.board.shapes.map(s => s.orig + (s.dest ? "→" + s.dest : "（圈）") + "［" + s.brush + "］").join("、"));
    if (L.card.link) w("\n連結：" + L.card.link.text + "（" + L.card.link.href + "）");
    w("");
    if (L.kind === "puzzle") {
      const d = L.demo;
      w("**示範**（Lichess [" + d.id + "](https://lichess.org/training/" + d.id + ")，分數 " + d.rating + "）：`" + d.fen + "`\n");
      d.steps.forEach((s, i) => w((i + 1) + ". " + (s.who === "opp" ? "對手" : "你") + " " + s.san + "：" + s.text));
      w("");
      puzzleTable(L.practice, "練習 5 題（固定）");
      puzzleTable(L.more, "再練題目（每輪取 5 題，共 " + L.more.length + " 題）");
    } else {
      w("**示範**（三選一，逐個選項講解）：\n");
      L.demo.steps.forEach((s, i) => w((i + 1) + ". " + s.text));
      w("\n**示範題 引擎驗證**：\n");
      choiceBlock(L.demo.item, "示範");
      w("\n**練習 5 題（固定）**：\n");
      L.practice.forEach((it, i) => choiceBlock(it, "練習 " + (i + 1)));
      w("\n**再練題目（" + L.more.length + " 題）**：\n");
      L.more.forEach((it, i) => choiceBlock(it, "再練 " + (i + 1)));
    }
  }
}
fs.writeFileSync(path.join(ROOT, "docs/stage9-content.md"), out.join("\n") + "\n");
console.log("docs/stage9-content.md：" + out.length + " 行，" + Math.round(Buffer.byteLength(out.join("\n")) / 1024) + " KB");
