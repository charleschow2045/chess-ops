/*
 * 第 10 階段 A：產生 docs/stage10-content.md，列出（1）改動咗嘅示範文字（舊／新對照）、（2）殺法同戰術課新嘅練習次序。
 * 「舊」＝ main 分支（第 9 階段）嘅 data/lessons/<id>.json（git show main:…）；「新」＝而家嘅 data/lessons/<id>.json。
 *   用法：node tools/gen-stage10-content.js [舊版本 git ref，預設 main]
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const LL = require(path.join(ROOT, "js/lessons-logic.js"));
const REF = process.argv[2] || "main";
const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const out = [];
const w = s => out.push(s);
const oldOf = id => JSON.parse(execSync("git show " + REF + ":data/lessons/" + id + ".json", { cwd: ROOT, maxBuffer: 20 * 1024 * 1024 }).toString("utf8"));
const newOf = id => JSON.parse(fs.readFileSync(path.join(ROOT, "data/lessons/" + id + ".json"), "utf8"));
const sanLine = (fen, moves) => { const g = new Chess(fen); return moves.split(" ").map((u, i) => (i === 0 ? "（對手）" : "") + g.move(parse(u)).san).join(" "); };

w("# 第 10 階段 A：技巧課微調（供核對）\n");
w("只改兩樣：殺法、戰術課嘅練習題次序（唔換題，只係重新排同分配）；示範文字入面「吃子步」嘅講法。原則課冇改。\n");
w("## 1. 示範文字：有吃子嘅步驟（舊 → 新）\n");
let nChanged = 0, nSame = 0;
const rows = [];
for (const meta of LL.LESSONS.filter(l => l.kind === "puzzle")) {
  const o = oldOf(meta.id), n = newOf(meta.id);
  if (JSON.stringify(o.demo.fen) !== JSON.stringify(n.demo.fen)) throw new Error(meta.id + "：示範局面唔應該改");
  const g = new Chess(n.demo.fen);
  w("### " + n.title + "（" + n.id + "）示範：Lichess " + n.demo.id + "　`" + n.demo.fen + "`\n");
  n.demo.steps.forEach((s, i) => {
    const m = g.move(parse(s.uci));
    const was = o.demo.steps[i].text;
    const cap = m.captured ? "（吃子步：吃掉 " + m.to + " 的" + { p: "兵", n: "馬", b: "象", r: "車", q: "后" }[m.captured] + "）" : "（冇吃子）";
    if (was !== s.text) { nChanged++; w((i + 1) + ". " + (s.who === "opp" ? "對手" : "你") + " " + s.san + " " + cap + "　**有改**\n   - 舊：" + was + "\n   - 新：" + s.text); }
    else { nSame++; w((i + 1) + ". " + (s.who === "opp" ? "對手" : "你") + " " + s.san + " " + cap + "　（冇改）：" + s.text); }
  });
  w("");
}
w("共 " + nChanged + " 句有改、" + nSame + " 句冇改（冇吃子嘅步驟逐字冇變）。\n");
w("## 2. 練習次序（殺法、戰術課）\n");
w("規則：示範題唔變；練習 5 題＝該課 29 題（原本嘅練習 5＋再練 24）之中**分數最低**嘅 5 題（同分就答案步數少者先，再按 Lichess id），由易到難；再練 24 題＝其餘題目，同樣由易到難。每輪「再練 5 題」按次序取（第 1 輪＝再練題 1–5，第 2 輪＝6–10 …），所以越練越難。\n");
w("| 課 | 練習 5 題（分數） | 再練 24 題（分數，由易到難） | 題目集合同舊版一樣？ |");
w("|---|---|---|---|");
for (const meta of LL.LESSONS.filter(l => l.kind === "puzzle")) {
  const o = oldOf(meta.id), n = newOf(meta.id);
  const same = JSON.stringify(o.practice.concat(o.more).map(r => r[0]).sort()) === JSON.stringify(n.practice.concat(n.more).map(r => r[0]).sort());
  const asc = a => a.every((r, i) => i === 0 || a[i - 1][3] <= r[3]);
  if (!same || !asc(n.practice) || !asc(n.more) || Math.max(...n.practice.map(r => r[3])) > Math.min(...n.more.map(r => r[3]))) throw new Error(meta.id + "：次序不符合規則");
  w("| " + n.title + " | " + n.practice.map(r => r[3]).join("／") + " | " + n.more.map(r => r[3]).join("／") + " | " + (same ? "是" : "否") + " |");
}
w("\n### 逐題（新次序）\n");
for (const meta of LL.LESSONS.filter(l => l.kind === "puzzle")) {
  const n = newOf(meta.id);
  w("**" + n.title + "**\n");
  w("| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |");
  w("|---|---|---|---|---|");
  n.practice.forEach((r, i) => w("| 練習 | " + (i + 1) + " | [" + r[0] + "](https://lichess.org/training/" + r[0] + ") | " + r[3] + " | " + sanLine(r[1], r[2]) + " |"));
  n.more.forEach((r, i) => w("| 再練第 " + (Math.floor(i / 5) + 1) + " 輪 | " + (i + 1) + " | [" + r[0] + "](https://lichess.org/training/" + r[0] + ") | " + r[3] + " | " + sanLine(r[1], r[2]) + " |"));
  w("");
}
fs.writeFileSync(path.join(ROOT, "docs/stage10-content.md"), out.join("\n") + "\n");
console.log("docs/stage10-content.md：" + nChanged + " 句示範文字有改、" + nSame + " 句冇改");
