/* 產生 docs/stage15-content.md（車殘局說明卡同全部局面、計算訓練題目來源清單）。node tools/gen-stage15-content.js */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const ROOK = require(path.join(ROOT, "data/endgames-rook.js")).TOPICS;
const CL = require(path.join(ROOT, "js/calc-logic.js"));
const DATA = require(path.join(ROOT, "data/calc.js"));

const out = ["# 第 15 階段內容清單", "", "由 `node tools/gen-stage15-content.js` 產生。", "", "## 車殘局", ""];
for (const t of ROOK) {
  out.push("### " + t.title, "", t.sub, "", "**說明卡**", "");
  t.steps.forEach((s, i) => out.push((i + 1) + ". " + s));
  out.push("", "課題：" + t.title + "。「距離」＝殘局庫將死步數；贏題上限 = 距離 × 2 + 5（最多 50）。", "", "| 題 | 任務 | 殘局庫結果 | 距離 | 上限／守住 | FEN（白先走） |", "| --- | --- | --- | --- | --- | --- |");
  for (const p of t.positions) out.push("| " + p.id + " | " + (p.task === "convert" ? "贏" : "守和") + " | " + (p.tb.category === "win" ? "白勝" : "和棋") + " | " + (p.task === "convert" ? p.shortest : "—") + " | " + p.cap + " 步 | `" + p.fen + "` |");
  out.push("");
}

out.push("## 計算訓練題目來源", "", "全部來自 Lichess 公開謎題（CC0），分數 400–1200；原局面 `https://lichess.org/training/<id>`。「列出的步」由表中起始局面開始。", "");
for (const [type, name] of [["where", "棋子在哪裡"], ["last", "最後一擊"]]) {
  for (const n of CL.LEVELS) {
    const rows = DATA[type][n].map(r => CL.parse(type, r));
    out.push("### " + name + "・" + n + " 個回合（" + rows.length + " 題）", "", "| Lichess id | 分數 | 列出的步 | 答案 |", "| --- | --- | --- | --- |");
    for (const q of rows) {
      let ans;
      if (type === "where") { const w = CL.whereQuestion(Chess, q); ans = w.text.replace("現在在哪一格？", "") + "：" + w.square; }
      else ans = CL.answerSan(Chess, q) + (CL.answerIsMate(Chess, q) ? "（將死；任何將死步都算對）" : "");
      out.push("| " + q.id + " | " + q.rating + " | " + CL.moveText(Chess, q) + " | " + ans + " |");
    }
    out.push("");
  }
}
fs.writeFileSync(path.join(ROOT, "docs/stage15-content.md"), out.join("\n") + "\n");
console.log("docs/stage15-content.md：" + out.length + " 行");
