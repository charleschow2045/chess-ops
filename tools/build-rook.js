/*
 * 第 15 階段車殘局：核實候選局面並產生 data/endgames-rook.js。
 *   1. node tools/serve.js 8123
 *   2. NODE_PATH=…/playwright-core 所在 node_modules node tools/build-rook.js
 * 殘局庫結果：查 https://tablebase.lichess.ovh（結果暫存喺 docs/stage15-rook-tb.json，有咗就唔再查）。
 * 合格條件：
 *   1. 殘局庫結果同課題一致（贏＝win；守和＝draw；「車在通路兵後面」win 或 draw，按結果分「贏」「守和」題）。
 *   2. 用同 App 一樣嘅設定試走（白方＝提示設定、黑方＝防守設定）：「贏」要喺 50 步內升變而且仍然贏；
 *      「守和」要守到（和棋、黑兵冇咗、或者守住指定步數），而且黑方分數從未達到 HOLD_LOSS_CP。
 * 只印統計。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const { TOPICS, GOAL } = require("./endgames-rook-source.js");
const BASE = process.env.BASE || "http://localhost:8123/";
const TB_FILE = path.join(ROOT, "docs/stage15-rook-tb.json");
const PER_TOPIC = 6;

const tb = fs.existsSync(TB_FILE) ? JSON.parse(fs.readFileSync(TB_FILE, "utf8")) : {};
async function probe(fen) {
  if (tb[fen]) return tb[fen];
  let j = null;
  for (let a = 0; a < 5 && !j; a++) {
    const r = await fetch("https://tablebase.lichess.ovh/standard?fen=" + encodeURIComponent(fen), { headers: { "User-Agent": "chess-ops-stage15-research" } });
    if (r.ok) j = await r.json(); else await new Promise(s => setTimeout(s, 3000 * (a + 1)));
  }
  if (!j) throw new Error("殘局庫查詢失敗：" + fen);
  tb[fen] = { category: j.category, dtz: j.dtz, dtm: j.dtm === undefined ? null : j.dtm };
  fs.writeFileSync(TB_FILE, JSON.stringify(tb, null, 1) + "\n");
  return tb[fen];
}
/* 殘局庫距離＝將死步數（DTM 係半步數） */
const distance = r => r.dtm === null ? null : Math.ceil(Math.abs(r.dtm) / 2);
const pawnRank = fen => { const i = fen.split(" ")[0].split("/").findIndex(row => /p/i.test(row)); return 8 - i; };

(async () => {
  for (const t of TOPICS) for (const fen of t.cands) await probe(fen);
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });
  const page = await (await browser.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: "block" })).newPage();
  await page.goto(BASE + "endgames.html"); await page.waitForTimeout(800);

  const out = [], report = [];
  let short = 0;
  for (const t of TOPICS) {
    const positions = [];
    // 「任何」課題：贏同守和各一半
    const quota = t.want === "any" ? { convert: PER_TOPIC / 2, hold: PER_TOPIC / 2 } : { convert: PER_TOPIC, hold: PER_TOPIC };
    const have = { convert: 0, hold: 0 };
    for (const fen of t.cands) {
      const r = tb[fen];
      const rec = { topic: t.id, fen, tb: r };
      report.push(rec);
      const okCat = t.want === "any" ? r.category === "win" || r.category === "draw" : r.category === t.want;
      if (!okCat) { rec.rejected = "殘局庫結果 " + r.category + " 同課題不一致"; continue; }
      const task = r.category === "win" ? "convert" : "hold";
      // 「贏」題要係白兵、「守和」題要係黑兵（自己有多一兵嘅和局唔適合叫人「守和」）
      if (fen.split(" ")[0].indexOf(task === "convert" ? "P" : "p") < 0) { rec.rejected = "兵的顏色同任務不合"; continue; }
      if (positions.length >= PER_TOPIC || have[task] >= quota[task]) { rec.unused = "名額已滿"; continue; }
      const dist = task === "convert" ? distance(r) : null;
      if (task === "convert" && dist === null) { rec.rejected = "殘局庫冇將死距離"; continue; }
      const cap = task === "convert" ? Math.min(50, dist * 2 + 5) : GOAL;
      const sp = await page.evaluate(async ({ fen, task, cap }) => {
        const { Chess } = await import("/vendor/chess.js/chess.esm.js");
        const CO = window.ChessOps, EL = CO.EndgamesLogic, CFG = CO.Config.ENDGAME;
        if (!window.__mgr) { window.__mgr = new CO.EngineManager("vendor/stockfish/stockfish-19-lite-single.js", () => {}); await window.__mgr.ensure(); }
        const mgr = window.__mgr;
        const g = new Chess(fen);
        let moves = 0, maxLoss = null;
        for (let ply = 0; ply < 140; ply++) {
          const white = g.turn() === "w";
          const r = await mgr.run(g.fen(), white ? CFG.HINT : CFG.DEFENDER, 60000);
          if (!white && task === "hold" && EL.holdLost(r.info)) return { ok: false, moves, why: "holdLost cp " + r.info.cp + " mate " + r.info.mate };
          if (!white && task === "hold" && r.info.cp !== null) maxLoss = Math.max(maxLoss === null ? -9999 : maxLoss, r.info.cp);
          const lost = !white && task === "hold" && EL.holdLost(r.info);
          const m = g.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), promotion: r.uci[4] });
          if (white) moves++;
          const j = EL.judgeRook(g, { task, moves, cap, sideJustMoved: m.color, promoted: !!m.promotion, lost });
          if (j.status === "success") return { ok: true, moves, why: j.reason, maxLoss, end: g.fen() };
          if (j.status === "fail") return { ok: false, moves, why: j.reason };
          if (j.status === "promoted") {
            const a = await mgr.run(g.fen(), { depth: CFG.DEFENDER.depth }, 60000);
            if (task === "hold") { if (EL.holdLost(a.info)) return { ok: false, moves, why: "promotion" }; continue; }
            const v = EL.promotionVerdict(g, a.info);
            return { ok: v.win, moves, why: v.win ? "promoted" : "promotion", end: g.fen() };
          }
        }
        return { ok: false, moves, why: "noend" };
      }, { fen, task, cap });
      rec.task = task; rec.selfPlay = sp;
      // 完成嗰一刻嘅局面再查殘局庫：贏題要仍然判白勝（或者將死），守和題要仍然係和
      if (sp.ok && sp.why !== "mate") {
        sp.endTb = (await probe(sp.end)).category;
        const whiteToMove = sp.end.split(" ")[1] === "w";
        const good = task === "hold" ? sp.endTb === "draw" : sp.endTb === (whiteToMove ? "win" : "loss");
        if (!good) { sp.ok = false; sp.why = "完成時殘局庫結果 " + sp.endTb; }
      }
      if (!sp.ok) { rec.rejected = "試走未能完成（" + sp.why + "）"; console.log("  × " + t.id + " #" + t.cands.indexOf(fen) + " " + task + " " + sp.moves + " 步 " + sp.why); continue; }
      have[task]++;
      const p = { fen, task, expect: r.category, tb: r };
      if (task === "convert") p.shortest = dist;
      p.cap = cap;
      positions.push(p);
    }
    // 由淺入深：贏題按殘局庫距離；守和題排喺後面，黑兵越接近升變越後（同一橫行按候選次序）
    positions.sort((a, b) => a.task !== b.task ? (a.task === "convert" ? -1 : 1) : a.task === "convert" ? a.shortest - b.shortest : pawnRank(b.fen) - pawnRank(a.fen));
    positions.forEach((p, i) => { p.id = t.id + "-" + (i + 1); });
    console.log(t.id + "：" + positions.length + " 題（" + positions.map(p => p.task === "convert" ? "贏 " + p.shortest + "／" + p.cap : "守和").join("、") + "）");
    if (positions.length < 5) { console.log("  ⚠ " + t.id + " 合格局面不足 5 題"); short++; }
    out.push({ id: t.id, group: "rook", title: t.title, sub: t.sub, task: t.task, steps: t.steps, positions });
  }
  await browser.close();
  if (short) { console.log("有課題局面不足，不寫檔"); process.exit(1); }

  fs.writeFileSync(path.join(ROOT, "data/endgames-rook.js"), `/* 車殘局（第 15 階段）：由 tools/build-rook.js 產生，請不要手改。
 * 每個局面嘅 tb 係 Lichess 殘局庫（tablebase.lichess.ovh）結果（白方先走）；並用 Stockfish 19 按 App 嘅設定試走過。
 * 「贏」題 shortest = 殘局庫距離（將死步數），cap = shortest × 2 + 5（最多 50）；「守和」題 cap = 要守住嘅步數。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.RookEndgames = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  return { TOPICS: ${JSON.stringify(out, null, 1).replace(/\n\s*/g, " ")} };
});
`);
  fs.writeFileSync(path.join(ROOT, "docs/stage15-rook-verify.json"), JSON.stringify({ goal: GOAL, positions: report }, null, 1) + "\n");
  console.log("候選 " + report.length + "；不合格 " + report.filter(r => r.rejected).length + "；名額已滿沒有試走 " + report.filter(r => r.unused).length);
})().catch(e => { console.error(e); process.exit(1); });
