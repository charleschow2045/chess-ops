/* 產生 docs/stage16-content.md（3 回合「最後一擊」新題清單）。node tools/gen-stage16-content.js */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const CL = require(path.join(ROOT, "js/calc-logic.js"));
const X = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/calc-l3-extra.json"), "utf8"));

const out = ["# 第 16 階段內容清單：計算訓練「最後一擊」3 回合新題", "", "由 `node tools/gen-stage16-content.js` 產生。",
  "", "來源：Lichess 公開謎題資料庫（CC0），下載日期 " + X.downloaded + "。原局面 `https://lichess.org/training/<id>`。「列出的步」由對手第一步之後嘅局面開始。", "",
  "新題 " + X.rows.length + " 題（另外保留原有由 App 謎題庫揀出嘅題目）。", "", "| Lichess id | 分數 | 列出的步 | 答案 |", "| --- | --- | --- | --- |"];
for (const row of X.rows) {
  const q = CL.parse("last", row);
  out.push("| " + q.id + " | " + q.rating + " | " + CL.moveText(Chess, q) + " | " + CL.answerSan(Chess, q) + (CL.answerIsMate(Chess, q) ? "（將死；任何將死步都算對）" : "") + " |");
}
fs.writeFileSync(path.join(ROOT, "docs/stage16-content.md"), out.join("\n") + "\n");
console.log("docs/stage16-content.md：" + X.rows.length + " 題");
