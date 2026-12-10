/*
 * 第 13 階段：驗證 10 條新開局路線，並把新路線加入 data/openings.js（舊 6 條同小測原封不動，只加 group 欄位）。
 *   node tools/verify-openings13.js
 * 用 Node 版 Stockfish 19（tools/lib-sf.js，depth 14，單線程，結果可重現），唔使瀏覽器。
 * 驗證：
 *   1. 每條路線每一步都用 chess.js 驗證合法。
 *   2. 學習者一方每一步用 Stockfish（depth 14）計勝率跌幅（js/review-logic.js），要 < 0.1。
 *      唔合格嘅步：路線喺嗰步之前截短（唔自己改走法），並列喺 docs/stage13-openings-verify.json，等用戶決定。
 *   3. 「也可以」走法：每條路線最多 2 個（來源檔 altPick 指定），勝率跌幅要 < 0.03。其他候選嘅數字只記喺驗證檔供參考。
 * 輸出：data/openings.js（舊路線 + 新路線）、docs/stage13-openings-verify.json（原始數字，供 docs/stage13-content.md 同報告使用）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const RV = require(path.join(ROOT, "js/review-logic.js"));
const { Stockfish } = require("./lib-sf.js");
const SRC = require("./openings13-source.js");
const OLD = require(path.join(ROOT, "data/openings.js"));
const DEPTH = 14, MAX_DROP = 0.1, ALT_MAX_DROP = 0.03, ALT_MAX = 2;      // ALT_MAX：每條路線
const uciOf = m => m.from + m.to + (m.promotion || "");
const r3 = x => Math.round(x * 1000) / 1000;

(async () => {
  const sf = new Stockfish(); await sf.ready();
  const analyze = fen => sf.evalFen(fen, DEPTH);
  const newRoutes = [], report = [];
  for (const r of SRC.ROUTES) {
    if (r.notes.length !== r.moves.length) throw new Error(r.id + " 解釋數目同步數不一致");
    const g = new Chess(), ucis = [];
    r.moves.forEach((s, i) => { let m; try { m = g.move(s); } catch (e) { throw new Error(r.id + " 第 " + (i + 1) + " 個半步 " + s + " 不合法"); } ucis.push(uciOf(m)); });
    const rv = await RV.reviewGame(Chess, ucis, r.side, analyze, {});
    const failing = rv.moves.find(m => m.drop >= MAX_DROP) || null;
    const keep = failing ? failing.ply - 1 : r.moves.length;
    // 「也可以」
    const altMap = {}, altReport = [];
    for (const k of Object.keys(r.altCandidates)) {
      const ply = Number(k);
      if (ply >= keep) continue;
      const base = rv.moves.find(m => m.ply === ply + 1);
      const gg = new Chess(); r.moves.slice(0, ply).forEach(s => gg.move(s));
      const cands = [];
      for (const san of r.altCandidates[k]) {
        const g2 = new Chess(gg.fen());
        let m; try { m = g2.move(san); } catch (e) { console.warn("略過不合法候選：" + r.id + " ply " + ply + " " + san); continue; }
        if (uciOf(m) === ucis[ply] || cands.some(c => c.uci === uciOf(m))) continue;
        const a = await analyze(g2.fen());
        const evalAfter = -RV.scoreToCp({ cp: a.cp, mate: a.mate });
        cands.push({ san: m.san, uci: uciOf(m), drop: r3(RV.winDrop(base.evalBefore, evalAfter)), cp: evalAfter });
      }
      cands.forEach(c => {
        const kept = r.altPick.some(p => p[0] === ply && p[1] === c.san) && c.drop < ALT_MAX_DROP;
        if (kept) (altMap[ply] = altMap[ply] || []).push(c);
        altReport.push({ ply, san: c.san, drop: c.drop, cp: c.cp, kept });
      });
    }
    const nKept = altReport.filter(a => a.kept).length;
    if (r.altPick.length > ALT_MAX || (!failing && nKept !== r.altPick.length)) throw new Error(r.id + "：altPick 超過 " + ALT_MAX + " 個，或者有一個不合法／跌幅過大（保留 " + nKept + " / " + r.altPick.length + "）");
    const kept = rv.moves.filter(m => m.ply <= keep);
    newRoutes.push({ id: r.id, side: r.side, group: r.group, title: r.title, desc: r.desc, moves: r.moves.slice(0, keep), notes: r.notes.slice(0, keep), alts: altMap,
      verify: { depth: DEPTH, maxDrop: Math.max(0, ...kept.map(m => m.drop)), moves: kept.map(m => ({ ply: m.ply, san: m.san, drop: r3(m.drop), best: m.bestSan, cp: m.evalAfter })) } });
    report.push({ id: r.id, original: r.moves.join(" "), kept: r.moves.slice(0, keep).join(" "), failing: failing ? { ply: failing.ply, san: failing.san, drop: r3(failing.drop), best: failing.bestSan, cp: failing.evalAfter } : null,
      drops: rv.moves.map(m => ({ ply: m.ply, san: m.san, drop: r3(m.drop), best: m.bestSan, evalBefore: m.evalBefore, evalAfter: m.evalAfter })), alts: altReport });
  }
  sf.quit();

  const oldRoutes = OLD.ROUTES.filter(r => !SRC.ROUTES.some(n => n.id === r.id)).map(r => Object.assign({}, r, { group: SRC.OLD_GROUP[r.id] || r.group }));
  const routes = oldRoutes.concat(newRoutes);
  const fmt = o => JSON.stringify(o, null, 1).replace(/\n\s*/g, " ");
  fs.writeFileSync(path.join(ROOT, "data/openings.js"),
`/* 開局訓練資料：路線（每步一句解釋）同 10 題開局原則小測。路線由 tools/verify-openings.js（第 4 階段，6 條）同 tools/verify-openings13.js（第 13 階段，10 條）產生，請不要手改。
 * 學習者一方每一步已用 Stockfish 19（depth ${DEPTH}）驗證：勝率跌幅 < ${MAX_DROP}；小測正確答案比次好選項勝率高至少 0.05。
 * GROUPS：開局列表嘅分組（顯示次序）；每條路線有 group。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.Openings = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  return {
    GROUPS: ${fmt(SRC.GROUPS)},
    ROUTES: ${fmt(routes)},
    QUIZ: ${fmt(OLD.QUIZ)}
  };
});
`);
  fs.writeFileSync(path.join(ROOT, "docs/stage13-openings-verify.json"), JSON.stringify({ depth: DEPTH, maxDrop: MAX_DROP, altMaxDrop: ALT_MAX_DROP, routes: report }, null, 1) + "\n");
  for (const r of report) {
    const nr = newRoutes.find(x => x.id === r.id);
    console.log(r.id + "：保留 " + nr.moves.length + "/" + r.original.split(" ").length + " 步，最大跌幅 " + nr.verify.maxDrop.toFixed(3) + "，也可以 " + Object.values(nr.alts).reduce((a, l) => a + l.length, 0) + " 個"
      + (r.failing ? "\n  ✗ 不合格：第 " + r.failing.ply + " 個半步 " + r.failing.san + "（跌幅 " + r.failing.drop + "，引擎較佳 " + r.failing.best + "）" : ""));
    console.log("  跌幅：" + r.drops.map(d => d.san + " " + d.drop + "(" + d.best + ")").join("、"));
  }
})().catch(e => { console.error(e); process.exit(1); });
