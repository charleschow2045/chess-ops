/*
 * 產生 docs/stage12-content.md：第 12 階段嘅內容改動，供核對：
 *   1. 違例組（7 題）：A.5 說明卡新一點、2 題新情境題（題目、選項、答案、解釋、條文編號同原文摘錄）、A.3 題解釋修正
 *   2. 附錄 A.4／A.5／A.6 原文（快棋點樣揀規則）
 *   3. 記譜判斷改動（多餘消除歧義、升變標準寫法）同棋鐘新增時間設定、模擬比賽規則
 * 用法：node tools/gen-stage12-content.js
 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const TR = require(path.join(ROOT, "data/tournament-rules.js"));
const CFG = require(path.join(ROOT, "js/config.js"));
const out = [], w = s => out.push(s);
const g = TR.GROUPS.find(x => x.id === "illegal");
const A5 = g.questions.filter(q => q.law === "A.5.2");

w("# 第 12 階段內容清單（供逐題核對）\n");
w("條文來源：" + TR.SOURCE + "，https://handbook.fide.com/chapter/E012023 。原文摘錄逐字取自官方全文（已用程式比對）；App 畫面唔顯示條文編號。\n");
w("## 一、快棋違例（附錄 A.5.2）\n");
w("### 附錄 A.4／A.5／A.6 原文（賽事規程決定用邊一種）\n");
w("> A.4 The Competitive Rules of Play shall apply if: A.4.1 one arbiter supervises at most three games and A.4.2 each game is recorded by the arbiter or his/her assistant and, if possible, by electronic means.");
w("> A.5 Otherwise the following apply: …");
w("> A.5.2 If the arbiter observes an action taken under Article 7.5.1, 7.5.2, 7.5.3 or 7.5.4, he/she shall act according to Article 7.5.5, provided the opponent has not made his/her next move. If the arbiter does not intervene, the opponent is entitled to claim, provided the opponent has not made his/her next move. If the opponent does not claim and the arbiter does not intervene, the illegal move shall stand and the game shall continue. Once the opponent has made his/her next move, an illegal move cannot be corrected unless this is agreed by the players without intervention of the arbiter.");
w("> A.6 The regulations of an event shall specify whether Article A.4 or Article A.5 shall apply for the entire event.\n");
w("學界快棋賽通常一名裁判要看多過三盤棋（唔符合 A.4.1），所以多數適用 A.5；實際用邊一種由賽事規程決定（A.6），請以全港校際快棋賽嘅規程為準。\n");
w("### 違例組說明卡（" + g.card.length + " 點，第 5 點係新增）\n");
g.card.forEach((p, i) => w((i + 1) + ". " + p + (i === 4 ? "　**（新增）**" : "")));
w("\n### 違例組題目（" + g.questions.length + " 題；第 6、7 題係新增）\n");
g.questions.forEach((q, i) => {
  const isNew = q.law === "A.5.2", edited = /快棋比賽中，你第一次完成違例走法/.test(q.q);
  w("**3-" + (i + 1) + "（" + { tf: "是非題", mc3: "三選一", scene: "情境題" }[q.type] + "）**" + (isNew ? "　**（新增）**" : edited ? "　**（解釋已修改）**" : "") + " " + q.q + "\n");
  q.options.forEach((o, k) => w("- " + (k === q.answer ? "✅ " : "") + "ABC"[k] + "．" + o));
  w("\n解釋：" + q.explain + "\n");
  w("條文：**" + q.law + "**　原文：> " + q.quote + "\n");
});
w("### 修正：A.3 題嘅解釋\n");
w("- 舊：「快棋比賽中，第 7 條和第 9 條提到的處罰改為 1 分鐘，不是 2 分鐘。」（畫面出現條文編號）");
w("- 新：「" + g.questions.find(q => /快棋比賽中，你第一次完成違例走法/.test(q.q)).explain + "」\n");
w("## 二、記譜判斷改動\n");
w("- **多餘嘅消除歧義**（例如唔需要時寫 Ngf3）：改為當啱，顯示提示「正確，不過這裡不需要寫 g」。必要嘅消除歧義漏寫仍然判錯；寫咗唔係呢枚棋子自己位置嘅直行／橫行仍然判錯。");
w("- **升變**：國際棋聯附錄 C.11 嘅寫法係新棋子字母緊接喺後面（d8Q、exf8N），冇等號（C.12 嘅 (=) 係提和記號）。e8Q 同 e8=Q 都當啱；答完顯示嘅「標準寫法」用 e8Q，並加一句「chess.com 會寫作 e8=Q」；選擇題嘅正確選項亦用 e8Q 寫法。讀譜照舊（記譜行用 chess.js 寫法 e8=Q）。\n");
w("## 三、棋鐘新增時間設定\n");
CFG.CLOCK.ORDER.forEach(id => w("- " + CFG.CLOCK.OPTIONS[id].label + "（base " + CFG.CLOCK.OPTIONS[id].base + " 秒、每步加 " + CFG.CLOCK.OPTIONS[id].inc + " 秒）" + (id === "15+5" || id === "50+10" ? "　**（新增）**" : "")));
w("\n快棋定義（附錄 A.1）：每方時間＋60×每步加秒，多於 10 分鐘而少於 60 分鐘。15+5＝20 分鐘（快棋）；50+10＝60 分鐘（唔係快棋）；10+5＝15 分鐘（快棋）。\n");
w("## 四、模擬比賽規則（App 內說明）\n");
w("- 設定：時限（" + CFG.TOURNAMENT.SIM.CLOCKS.map(id => CFG.CLOCK.OPTIONS[id].label).join("、") + "；預設 15+5）、輪數（" + CFG.TOURNAMENT.SIM.ROUNDS.join(" 或 ") + " 輪；預設 " + CFG.TOURNAMENT.SIM.DEFAULT_ROUNDS + "）。黑白輪流，第一輪隨機。");
w("- 對手：第一輪用你目前嘅電腦級別；之後贏 +1 級、輸 −1 級、和棋不變（限 1–8 級）；代號「對手 A」「對手 B」…");
w("- 每輪計時對局：唔可以悔棋、提示、教練模式。三次重複同 50 步要自己「申請和棋」；五次重複同 75 步自動和棋。");
w("- 勝 1 分、和 0.5 分、負 0 分；每輪完咗積分表；全部完成後總結；保存最近 " + CFG.TOURNAMENT.SIM.RECENT + " 次紀錄。");
fs.writeFileSync(path.join(ROOT, "docs/stage12-content.md"), out.join("\n") + "\n");
console.log("docs/stage12-content.md：" + out.length + " 行");
