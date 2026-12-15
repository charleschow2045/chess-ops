/*
 * 第 15 階段流程測試（Playwright，真滑鼠、真 Stockfish）：截圖到 docs/stage15-shots/
 *  - 首頁入口；殘局清單第 5 組「車殘局」→ 四個課題 → 說明卡
 *  - 盧塞納：跟住引擎建議用滑鼠走到升變；菲利道爾：守住 15 步
 *  - 計算訓練：兩種題型、答錯重播、最佳成績、小練習；橫向
 * 用法同 tools/shots14.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));
const CL = require(path.join(ROOT, "js/calc-logic.js"));
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage15-shots");
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
let failed = 0;
function ok(cond, msg) { if (!cond) { failed++; console.log("  ✗ " + msg); } else console.log("  ✓ " + msg); }
const stateWith = fn => { const s = State.defaultState(); s.settings.computerSpeed = "fast"; s.onboarding.welcomed = true; fn(s); return State.normalizeState(s); };
const stateOf = page => page.evaluate(() => JSON.parse(localStorage.getItem("chessops_state") || "{}"));
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + ".png") }); console.log("  📷 " + name + ".png"); }

async function scenario(browser, name, init, fn, viewport) {
  console.log(name);
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: viewport || { width: 820, height: 1180 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(st => { try { if (st && !localStorage.getItem("chessops_state")) localStorage.setItem("chessops_state", JSON.stringify(st)); } catch (e) { /* 忽略 */ } }, init);
  const page = await ctx.newPage();
  page.on("console", m => { if (m.type() === "error") errors.push(name + " → " + m.text()); });
  page.on("pageerror", e => errors.push(name + " → " + e.message));
  try { await fn(page); } catch (e) { failed++; console.log("  ✗ 例外：" + e.message.split("\n")[0]); if (process.env.DEBUG) console.log(e.stack.split("\n").slice(0, 6).join("\n")); }
  await ctx.close();
}
async function clickSq(page, sq) {
  await page.locator("cg-board").scrollIntoViewIfNeeded();
  const r = await page.evaluate(() => { const b = document.querySelector("cg-board").getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, flipped: document.querySelector(".cg-wrap").classList.contains("orientation-black") }; });
  const f = "abcdefgh".indexOf(sq[0]), rk = Number(sq[1]) - 1, s = r.w / 8, col = r.flipped ? 7 - f : f, row = r.flipped ? rk : 7 - rk;
  await page.mouse.click(r.x + (col + 0.5) * s, r.y + (row + 0.5) * s);
  await page.waitForTimeout(100);
}
/* 用滑鼠照引擎建議走，直到練習結束（最多 n 步） */
async function playOut(page, n) {
  for (let i = 0; i < n; i++) {
    await page.waitForFunction(() => { const s = document.querySelector("#status"); return s && (s.dataset.turn === "me" || s.dataset.turn === "over"); }, null, { timeout: 60000 });
    if (await page.locator("#status").getAttribute("data-turn") === "over") return;
    const uci = await page.evaluate(async () => { const g = window.__chessopsEg.board().game; const r = await window.__chessopsMgr.run(g.fen(), window.ChessOps.Config.ENDGAME.HINT); return r.uci; });
    await clickSq(page, uci.slice(0, 2)); await clickSq(page, uci.slice(2, 4));
    await page.waitForTimeout(250);
  }
}
const calcInfo = page => page.evaluate(() => ({ q: window.__chessopsCalc.q, where: window.__chessopsCalc.where }));
async function answer(page, right) {
  const { q, where } = await calcInfo(page);
  if (where) { await clickSq(page, right ? where.square : (where.square === "a1" ? "a2" : "a1")); return; }
  if (right) { await clickSq(page, q.answer.slice(0, 2)); await clickSq(page, q.answer.slice(2, 4)); return; }
  const g = CL.play(Chess, q).game;
  const wrong = g.moves({ verbose: true }).find(m => !CL.judgeLast(Chess, q, m.from, m.to).correct);
  await clickSq(page, wrong.from); await clickSq(page, wrong.to);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });

  await scenario(browser, "首頁入口、第 5 組車殘局、說明卡", stateWith(() => {}), async page => {
    await page.goto(BASE); await page.waitForSelector("#modules a");
    ok(await page.locator('#modules a[href="calc.html"]').count() === 1, "首頁有計算訓練入口");
    await page.locator('#modules a[href="calc.html"]').scrollIntoViewIfNeeded(); await shot(page, "01-home");
    await page.goto(BASE + "endgames.html"); await page.waitForSelector("#rook-group");
    const all = require(path.join(ROOT, "data/endgames.js")).TOPICS.concat(require(path.join(ROOT, "data/endgames-rook.js")).TOPICS).reduce((a, t) => a + t.positions.length * 3, 0);
    ok((await page.locator("#star-total").textContent()) === "0 / " + all + " ★", "星星總數包括車殘局：" + await page.locator("#star-total").textContent());
    ok(await page.locator(".tile-grid .tile").count() === 5, "5 組");
    await shot(page, "02-endgames-groups");
    await page.locator("#rook-group").click();
    ok(await page.locator("[data-topic]").count() === 4, "4 個課題");
    await shot(page, "03-rook-topics");
    for (const [id, name] of [["rcut", "04-cutoff"], ["rluc", "05-lucena"], ["rphi", "06-philidor"], ["rbeh", "07-behind"]]) {
      await page.goto(BASE + "endgames.html?g=rook"); await page.locator('[data-topic="' + id + '"]').click(); await page.waitForSelector("#explain");
      ok(await page.locator("#explain li").count() >= 3 && await page.locator("[data-pos]").count() >= 4, id + " 說明卡同局面");
      await shot(page, name);
    }
    await page.locator("#back").click(); await page.waitForSelector("[data-topic='rcut']");
    ok(true, "返回鍵回到車殘局");
  });

  await scenario(browser, "盧塞納第 1 題：提示、走到升變", stateWith(() => {}), async page => {
    await page.goto(BASE + "endgames.html?g=rook"); await page.locator('[data-topic="rluc"]').click(); await page.locator('[data-pos="rluc-1"]').click(); await page.waitForSelector("cg-board");
    ok((await page.locator("#goal").textContent()).includes("升變"), "目標：升變");
    await page.locator("#hint").click(); await page.waitForSelector("#fb .feedback", { timeout: 60000 });
    await shot(page, "08-lucena-hint");
    await playOut(page, 25);
    await page.waitForSelector("#again", { timeout: 60000 });
    const st = await stateOf(page);
    ok(st.endgames.pos["rluc-1"] && st.endgames.pos["rluc-1"].wins === 1 && st.endgames.pos["rluc-1"].stars === 1, "升變成功，用過提示 1 星：" + JSON.stringify(st.endgames.pos["rluc-1"]));
    await shot(page, "09-lucena-done");
  });

  await scenario(browser, "菲利道爾第 1 題：守住 15 步", stateWith(() => {}), async page => {
    await page.goto(BASE + "endgames.html?g=rook"); await page.locator('[data-topic="rphi"]').click(); await page.locator('[data-pos="rphi-1"]').click(); await page.waitForSelector("cg-board");
    ok((await page.locator("#moves").textContent()) === "已守 0 / 15", "已守 0 / 15");
    await shot(page, "10-philidor-start");
    await playOut(page, 16);
    await page.waitForSelector("#again", { timeout: 60000 });
    const st = await stateOf(page);
    ok(st.endgames.pos["rphi-1"] && st.endgames.pos["rphi-1"].wins === 1 && st.endgames.pos["rphi-1"].stars === 3 && st.daily.days, "守和成功 3 星：" + JSON.stringify(st.endgames.pos["rphi-1"]));
    await shot(page, "11-philidor-done");
  });

  await scenario(browser, "計算訓練 1 回合：一題答錯（重播）、其餘答對、最佳成績、小練習", stateWith(() => {}), async page => {
    await page.goto(BASE + "calc.html"); await page.waitForSelector("[data-level]");
    await shot(page, "12-calc-levels");
    await page.locator('[data-level="1"]').click(); await page.waitForSelector("cg-board");
    await shot(page, "13-calc-where");
    const before = await page.locator("cg-board").evaluate(e => e.innerHTML.length);
    await answer(page, false);
    await page.waitForFunction(() => { const b = document.querySelector("#calc-next"); return b && !b.disabled; }, null, { timeout: 30000 });
    const { q, where } = await calcInfo(page);
    const end = CL.play(Chess, q).game.fen().split(" ")[0];
    ok((await page.evaluate(() => window.__chessopsCalc.board().game.fen())).split(" ")[0] === end, "答錯後棋盤逐步走到結果局面");
    ok((await page.locator("#calc-answer").textContent()).includes("正確答案：" + where.square), "顯示正確答案");
    ok(before > 0, "棋盤有棋子");
    await shot(page, "14-calc-wrong-replay");
    await page.locator("#calc-next").click();
    await page.waitForSelector("cg-board");
    await shot(page, "15-calc-last");
    for (let i = 2; i <= 5; i++) {
      await answer(page, true);
      await page.waitForSelector("#calc-next:not([disabled])");
      if (i === 2) await shot(page, "16-calc-correct");
      ok((await page.locator("#calc-answer").textContent()).includes("答對了"), "第 " + i + " 題答對");
      await page.locator("#calc-next").click();
    }
    await page.waitForSelector("#calc-final");
    ok((await page.locator("#calc-final").textContent()) === "4 / 5", "成績 4 / 5");
    await shot(page, "17-calc-result");
    const st = await stateOf(page);
    const day = Object.values(st.daily.days)[0];
    ok(st.records["calc-1"].best === 4 && st.records["calc-1"].plays === 1 && day.mini === 1, "最佳 4、小練習 1");
    await page.goto(BASE); await page.waitForSelector("#modules a");
    ok((await page.locator('#modules a[href="calc.html"]').textContent()).includes("1 回合 4 / 5"), "首頁顯示最佳成績");
  });

  await scenario(browser, "計算訓練 3 回合（橫向 1180×820）", stateWith(() => {}), async page => {
    await page.goto(BASE + "calc.html"); await page.locator('[data-level="3"]').click(); await page.waitForSelector("cg-board");
    ok((await calcInfo(page)).q.listed.length === 6, "列 6 步");
    const b = await page.locator("cg-board").boundingBox();
    ok(b.y + b.height <= 820 && b.width >= 480, "橫向：列出的步和整個棋盤在同一屏（寬 " + Math.round(b.width) + "px、底邊 " + Math.round(b.y + b.height) + "px）");
    await shot(page, "18-calc-landscape");
    await answer(page, true);
    await page.waitForSelector("#calc-next:not([disabled])");
    await page.locator("#calc-next").click(); await page.waitForSelector("cg-board");
    await answer(page, false);
    await page.waitForFunction(() => { const x = document.querySelector("#calc-next"); return x && !x.disabled; }, null, { timeout: 30000 });
    ok((await page.locator("#calc-answer").textContent()).includes("正確答案"), "「最後一擊」答錯顯示答案");
    await shot(page, "19-calc-last-wrong");
  }, { width: 1180, height: 820 });

  await browser.close();
  ok(errors.length === 0, "冇 console error" + (errors.length ? "：" + errors.slice(0, 4).join(" | ") : ""));
  console.log(failed ? "\n失敗 " + failed + " 項" : "\n全部通過");
  process.exit(failed ? 1 : 0);
})();
