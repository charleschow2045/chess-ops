/*
 * 產生 docs/stage11-content.md：全部比賽規則題（題目、選項、答案、解釋、條文編號同原文摘錄）、說明卡、
 * 讀譜同記譜嘅題目來源清單（每段來源、開始局面、記譜），供逐題核對。用法：node tools/gen-stage11-content.js
 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const TR = require(path.join(ROOT, "data/tournament-rules.js"));
const ND = require(path.join(ROOT, "data/notation.js"));
const NL = require(path.join(ROOT, "js/notation-logic.js"));
const out = [], w = s => out.push(s);
const TYPE = { tf: "是非題", mc3: "三選一", scene: "情境題" };
const FEAT = { x: "吃子", "+": "將軍", "#": "將死", O: "易位", D: "消除歧義", P: "升變", E: "吃過路兵" };

w("# 第 11 階段內容清單：比賽準備（供逐題核對）\n");
w("條文來源：" + TR.SOURCE + "，網址 https://handbook.fide.com/chapter/E012023 。（指令提到嘅 rcc.fide.com 規則頁而家已轉去 arbiters.fide.com，舊網址 404，所以用國際棋聯手冊嘅同一份官方英文全文。）原文摘錄逐字取自該頁；中間省略嘅部分用「…」表示。App 畫面唔顯示條文編號。\n");
w("## 一、比賽規則（25 題，5 題一組）\n");
TR.GROUPS.forEach((g, gi) => {
  w("### 第 " + (gi + 1) + " 組：" + g.title + "（" + g.id + "）\n");
  w("說明卡：\n"); g.card.forEach((p, i) => w((i + 1) + ". " + p)); w("");
  g.questions.forEach((q, i) => {
    w("**" + (gi + 1) + "-" + (i + 1) + "（" + TYPE[q.type] + "）** " + q.q + "\n");
    q.options.forEach((o, k) => w("- " + (k === q.answer ? "✅ " : "") + "ABC"[k] + "．" + o));
    w("\n解釋：" + q.explain + "\n");
    w("條文：**" + q.law + "**　原文：> " + q.quote + "\n");
  });
});
w("## 二、讀譜、記譜題目來源\n");
w("全部係真實棋步：開局路線（data/openings.js，第 4 階段）或者 Lichess 謎題（CC0；由謎題局面開始：對手第一步＋解答）；吃過路兵例子由 Lichess 謎題資料庫主題 enPassant 搵（分數 400–1200 同一篩選）。每段都用 chess.js 驗證，SAN 由 chess.js 產生。讀譜同記譜共用同一套資料；每輪由程式揀幾段湊夠 10 步（中級一定有吃子同將軍；高級一定有消除歧義、升變、吃過路兵）。\n");
for (const lv of [1, 2, 3]) {
  const segs = ND[lv].map(NL.parseSeg);
  const cnt = {}; segs.forEach(s => s.feats.forEach(f => f.split("").forEach(c => { cnt[c] = (cnt[c] || 0) + 1; })));
  w("### " + NL.LEVEL_NAME[lv] + "（" + NL.LEVEL_DESC[lv] + "）：" + segs.length + " 段、" + segs.reduce((a, s) => a + s.ucis.length, 0) + " 步\n");
  w("特徵步數：" + (Object.keys(cnt).length ? Object.keys(cnt).map(c => FEAT[c] + " " + cnt[c]).join("、") : "全部普通走法") + "\n");
  w("| # | 來源 | 開始局面 FEN | 記譜 |");
  w("|---|---|---|---|");
  segs.forEach((s, i) => w("| " + (i + 1) + " | " + (s.src.kind === "opening" ? "開局路線 " + s.src.id : "Lichess [" + s.src.id + "](https://lichess.org/training/" + s.src.id + ")") + " | `" + s.fen + "` | " + NL.numberedText(s.fen, s.sans) + " |"));
  w("");
}
w("## 三、記譜判斷規則（附錄 C 核實結果）\n");
w("見 js/notation-logic.js 開頭註解同 docs/stage11-report.md。\n");
fs.writeFileSync(path.join(ROOT, "docs/stage11-content.md"), out.join("\n") + "\n");
console.log("docs/stage11-content.md：" + out.length + " 行，" + Math.round(Buffer.byteLength(out.join("\n")) / 1024) + " KB");
