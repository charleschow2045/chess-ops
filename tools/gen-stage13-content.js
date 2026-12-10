/*
 * 產生 docs/stage13-content.md：10 條新開局路線嘅最終走法、每步解釋、引擎數值、「也可以」走法。
 *   node tools/gen-stage13-content.js
 */
"use strict";
const path = require("path");
const fs = require("fs");
const ROOT = path.resolve(__dirname, "..");
const OPEN = require(path.join(ROOT, "data/openings.js"));
const V = require(path.join(ROOT, "docs/stage13-openings-verify.json"));
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));

const label = (i, san) => (Math.floor(i / 2) + 1) + (i % 2 === 0 ? "." : "…") + san;
const pawn = cp => (cp >= 0 ? "+" : "−") + (Math.abs(cp) / 100).toFixed(2);
const out = [];
out.push("# 第 13 階段內容清單（10 條新開局路線，供逐條核對）", "",
  "由 `node tools/gen-stage13-content.js` 自動產生（走法同解釋來源：`tools/openings13-source.js`；引擎數字：`docs/stage13-openings-verify.json`）。", "",
  "## 數值點睇", "",
  "- 引擎：Stockfish 19 lite，depth " + V.depth + "。**只檢查學習者一方嘅步**；對方嘅步係指定路線，冇評分。",
  "- 「也可以」走法**每條路線最多 2 個**；學習者走咗佢唔當錯，App 會叫佢再走主線。",
  "- **勝率跌幅**：走呢步之後，勝率（−1 至 +1 嘅尺度，同賽後檢討一樣）比走之前跌咗幾多。主線要 < " + V.maxDrop + "，「也可以」要 < " + V.altMaxDrop + "。0 代表冇跌。",
  "- **評分**：走完之後引擎評分（以兵為單位，正數代表學習者一方較好）。",
  "- **引擎首選**：引擎喺嗰個局面最想走嘅步。同路線唔同唔代表路線錯，只要跌幅喺範圍內。",
  "- 開局階段嘅引擎評分差距好細，唔同深度可能有少少出入。", "");

out.push("## 總覽", "", "| 路線 | 分組 | 半步數 | 學習者步 | 最大跌幅 | 也可以 |", "|---|---|---|---|---|---|");
const routes = V.routes.map(v => ({ v, r: OPEN.ROUTES.find(x => x.id === v.id) }));
for (const { r } of routes) {
  const g = OPEN.GROUPS.find(x => x.id === r.group);
  out.push("| " + r.title + " | " + g.title + " | " + r.moves.length + " | " + r.verify.moves.length + " | " + Math.max(...r.verify.moves.map(m => m.drop)).toFixed(3) + " | " + Object.values(r.alts).reduce((a, l) => a + l.length, 0) + " 個 |");
}
out.push("");

routes.forEach(({ v, r }, n) => {
  const g = new Chess();
  r.moves.forEach(s => g.move(s));
  out.push("## " + (n + 1) + ". " + r.title + "（`" + r.id + "`，學習者執" + (r.side === "w" ? "白" : "黑") + "）", "",
    r.moves.map((s, i) => (i % 2 === 0 ? (i / 2 + 1) + "." : "") + s).join(" "), "",
    "路線完結局面：`" + g.fen() + "`", "",
    "| 步 | 誰走 | 解釋（App 顯示） | 勝率跌幅 | 評分 | 引擎首選 | 「也可以」（跌幅／評分） |", "|---|---|---|---|---|---|---|");
  r.moves.forEach((s, i) => {
    const mine = (i % 2 === 0) === (r.side === "w");
    const m = mine ? v.drops.find(d => d.ply === i + 1) : null;
    const alts = (r.alts[i] || []).map(a => a.san + "（" + a.drop + "／" + pawn(a.cp) + "）").join("、");
    out.push("| " + label(i, s) + " | " + (mine ? "**學習者**" : "對方") + " | " + r.notes[i] + " | " + (m ? m.drop : "—") + " | " + (m ? pawn(m.evalAfter) : "—") + " | " + (m ? m.best || "—" : "—") + " | " + (mine ? alts || "無" : "—") + " |");
  });
  const rejected = v.alts.filter(a => !a.kept);
  const spare = rejected.filter(a => a.drop < V.altMaxDrop), bad = rejected.filter(a => a.drop >= V.altMaxDrop);
  if (spare.length) out.push("", "合格但冇加入（每條路線最多 2 個；想換就話我知）：" + spare.map(a => label(a.ply, a.san) + "（" + a.drop + "）").join("、"));
  if (bad.length) out.push("", "跌幅 ≥ " + V.altMaxDrop + "，不合格：" + bad.map(a => label(a.ply, a.san) + "（" + a.drop + "）").join("、"));
  out.push("");
});
fs.writeFileSync(path.join(ROOT, "docs/stage13-content.md"), out.join("\n") + "\n");
console.log("docs/stage13-content.md：" + routes.length + " 條路線，" + out.length + " 行");
