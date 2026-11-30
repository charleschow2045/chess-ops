/*
 * 第 10 階段流程測試（Playwright，真滑鼠，820×1180）：截圖到 docs/stage10-shots/
 *  - 「規則快測與小遊戲」選單有第 5 個小遊戲「座標訓練」；首頁卡顯示新紀錄（真數字）
 *  - 座標訓練：找格子（白方在下、黑方在下）、說格名（4 個選項）；訓練時座標同格名隱藏、完成後恢復；
 *    30 秒計時（真等 30 秒）同不計時 20 題；答錯即時顯示正確格並自動下一題；最佳成績、計入每日任務「小練習」
 *  - 謎題連勝：起始分數 = 謎題分 − 300（最低 400）、每答啱目標分數 +40、跳過 1 次、答錯結束（連勝題數＋正確答案箭頭）、
 *    連勝唔改謎題分、每答啱一題計入「謎題 5 題」、答錯入錯題本、最高連勝記錄
 * 用法同 tools/shots9.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage10-shots");
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
let failed = 0;
function ok(cond, msg) { if (!cond) { failed++; console.log("  ✗ " + msg); } else console.log("  ✓ " + msg); }
const stateWith = fn => { const s = State.defaultState(); s.settings.computerSpeed = "fast"; s.onboarding.welcomed = true; fn(s); return State.normalizeState(s); };

async function rect(page) { await page.locator("cg-board").scrollIntoViewIfNeeded(); return page.evaluate(() => { const b = document.querySelector("cg-board").getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, flipped: !!document.querySelector(".orientation-black") }; }); }
async function pt(page, sq) { const r = await rect(page), f = "abcdefgh".indexOf(sq[0]), rk = Number(sq[1]) - 1, s = r.w / 8; const col = r.flipped ? 7 - f : f, row = r.flipped ? rk : 7 - rk; return { x: r.x + (col + 0.5) * s, y: r.y + (row + 0.5) * s }; }
async function clickSq(page, sq) { const p = await pt(page, sq); await page.mouse.click(p.x, p.y); await page.waitForTimeout(80); }
const mvUci = async (page, u) => {
  await clickSq(page, u.slice(0, 2)); await clickSq(page, u.slice(2, 4));
  if (u.length > 4 && await page.locator(".promo-list button").count()) { await page.locator(".promo-list button").nth("qrbn".indexOf(u[4])).click(); await page.waitForTimeout(300); }
};
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + ".png") }); console.log("  📷 " + name + ".png"); }
const stateOf = page => page.evaluate(() => JSON.parse(localStorage.getItem("chessops_state") || "{}"));
const turnIs = (page, who) => page.waitForFunction(w => { const s = document.querySelector("#status"); return s && s.dataset.turn === w; }, who, { timeout: 20000 });
const dateKey = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const wrongSq = t => (t === "a1" ? "h8" : "a1");

async function scenario(browser, name, init, fn) {
  console.log(name);
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(st => { try { if (st && !localStorage.getItem("chessops_state")) localStorage.setItem("chessops_state", JSON.stringify(st)); } catch (e) { /* 忽略 */ } }, init);
  const page = await ctx.newPage();
  page.on("console", m => { if (m.type() === "error") errors.push(name + " → " + m.text()); });
  page.on("pageerror", e => errors.push(name + " → " + e.message));
  try { await fn(page); } catch (e) { failed++; console.log("  ✗ 例外：" + e.message.split("\n")[0]); if (process.env.DEBUG) console.log(e.stack.split("\n").slice(0, 6).join("\n")); }
  await ctx.close();
}
const choose = async (page, mode, color, timing) => {
  await page.locator("[data-mode='" + mode + "']").click(); await page.locator("[data-color='" + color + "']").click(); await page.locator("[data-timing='" + timing + "']").click();
};
const coordsHidden = page => page.evaluate(() => {
  const ranks = document.querySelector(".bf-ranks"), files = document.querySelector(".bf-files");
  return { off: !!document.querySelector(".coords-off"), ranksHidden: getComputedStyle(ranks).visibility === "hidden", filesHidden: getComputedStyle(files).visibility === "hidden", squareNames: document.querySelectorAll("coords, .cg-wrap coords").length };
});

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });
  const fresh = stateWith(() => {});

  await scenario(browser, "選單：第 5 個小遊戲「座標訓練」", fresh, async page => {
    await page.goto(BASE + "rules.html"); await page.waitForSelector("#game-tiles .tile");
    const titles = await page.locator("#game-tiles .tile b").allTextContents();
    ok(titles.length === 5 && titles.includes("座標訓練"), "小遊戲 5 個：" + titles.join("、"));
    ok(await page.locator("#game-tiles a[href='game-coords.html']").count() === 1 && (await page.locator("#game-tiles a[href='game-coords.html']").textContent()).includes("尚未完成"), "座標訓練入口：尚未完成");
    await shot(page, "01-rules-hub");
    await page.locator("a[href='game-coords.html']").click(); await page.waitForSelector("#start");
    ok((await page.locator("[data-seg='mode'] button").allTextContents()).join("|") === "找格子|說格名", "兩種玩法：找格子、說格名");
    ok((await page.locator("[data-seg='color'] button").allTextContents()).join("|") === "白方在下|黑方在下", "兩個視角");
    ok((await page.locator("[data-seg='timing'] button").allTextContents()).join("|") === "30 秒計時|不計時（20 題）", "計時／不計時");
    await shot(page, "02-coords-setup");
  });

  await scenario(browser, "找格子（白方在下，30 秒）：座標隱藏、答錯即時顯示正確格、計時結束、完成後座標恢復", fresh, async page => {
    await page.goto(BASE + "game-coords.html"); await page.waitForSelector("#start");
    await choose(page, "find", "w", "timed"); await page.locator("#start").click(); await page.waitForSelector("#prompt");
    const h = await coordsHidden(page);
    ok(h.off && h.ranksHidden && h.filesHidden && h.squareNames === 0, "訓練時邊座標隱藏、格內格名隱藏：" + JSON.stringify(h));
    const t0 = Date.now();
    await shot(page, "03-find-white");
    let right = 0;
    for (let k = 0; k < 6; k++) {                              // 前 6 題：第 3 題故意答錯
      const target = await page.evaluate(() => window.__chessopsCoords.target());
      ok(target === (await page.locator("#prompt").textContent()), "題目顯示格名 " + target);
      if (k === 2) {
        await clickSq(page, wrongSq(target));
        ok((await page.locator("#fb").textContent()).includes("正確的格是 " + target) && await page.locator(".cg-shapes circle").count() >= 2, "答錯：即時顯示正確的格（綠圈）同你點的格（紅圈）");
        await shot(page, "04-find-wrong-reveal");
        await page.waitForFunction(old => window.__chessopsCoords.target() !== old, target, { timeout: 3000 });
        ok(true, "答錯之後自動下一題（唔使撳掣）");
      } else { await clickSq(page, target); right++; await page.waitForFunction(old => window.__chessopsCoords.target() !== old, target, { timeout: 3000 }); }
    }
    ok((await page.locator("#score").textContent()) === "答對 " + right, "答對題數：" + await page.locator("#score").textContent());
    ok(/^\d+ 秒$/.test(await page.locator("#left").textContent()), "計時顯示：" + await page.locator("#left").textContent());
    // 等 30 秒完（期間繼續答對）
    while (Date.now() - t0 < 31500) {
      if (await page.locator("#coords-result").count()) break;
      const target = await page.evaluate(() => window.__chessopsCoords && window.__chessopsCoords.target()); if (target) { await clickSq(page, target).catch(() => {}); right++; }
    }
    await page.waitForSelector("#coords-result", { timeout: 10000 });
    const elapsed = (Date.now() - t0) / 1000;
    ok(elapsed >= 29 && elapsed <= 36, "一輪 30 秒：由開始到結果畫面 " + elapsed.toFixed(1) + " 秒");
    const score = Number(await page.locator("#coords-score").textContent());
    ok(score >= right - 2 && score >= 8, "結果：答對 " + score + " 題（" + await page.locator("#coords-text").textContent() + "）");
    const h2 = await page.evaluate(() => ({ off: !!document.querySelector(".coords-off"), ranks: getComputedStyle(document.querySelector(".bf-ranks")).visibility, files: getComputedStyle(document.querySelector(".bf-files")).visibility }));
    ok(!h2.off && h2.ranks === "visible" && h2.files === "visible", "完成後棋盤座標恢復顯示：" + JSON.stringify(h2));
    ok((await page.locator("#coords-wrong").textContent()).includes("答錯的格"), "結果列出答錯的格：" + await page.locator("#coords-wrong").textContent());
    await shot(page, "05-find-result");
    const st = await stateOf(page);
    ok(st.records["coords-find-w-timed"].best === score && st.records["coords-find-w-timed"].plays === 1, "最佳成績已儲存：" + JSON.stringify(st.records["coords-find-w-timed"]));
    ok(st.records["coords-find-b-timed"].plays === 0, "其他設定嘅紀錄唔受影響");
    ok(st.daily.days[dateKey()] && st.daily.days[dateKey()].mini === 1, "完成一輪：計入每日任務「小練習」");
    await page.locator("#to-setup").click(); await page.waitForSelector("#best-line");
    ok((await page.locator("#best-line").textContent()).includes("最佳 " + score + " 題"), "設定畫面顯示最佳成績：" + await page.locator("#best-line").textContent());
  });

  await scenario(browser, "找格子（黑方在下，不計時 20 題）：視角換算、正確率、最佳成績", fresh, async page => {
    await page.goto(BASE + "game-coords.html"); await page.waitForSelector("#start");
    await choose(page, "find", "b", "free"); await page.locator("#start").click(); await page.waitForSelector("#prompt");
    ok(await page.evaluate(() => !!document.querySelector(".orientation-black")) && (await page.locator("#left").textContent()) === "第 1 / 20 題", "黑方在下；不計時：第 1 / 20 題");
    const h = await coordsHidden(page); ok(h.off && h.ranksHidden && h.filesHidden, "座標隱藏");
    const corners = await page.evaluate(() => { const r = document.querySelector("cg-board").getBoundingClientRect(); return [r.left, r.top, r.width]; });
    ok(corners[2] > 400, "棋盤大小 " + Math.round(corners[2]) + "px");
    await shot(page, "06-find-black");
    for (let k = 0; k < 20; k++) {
      const target = await page.evaluate(() => window.__chessopsCoords.target());
      if (k === 3 || k === 7) { await clickSq(page, wrongSq(target)); await page.waitForTimeout(900); }
      else await clickSq(page, target);
      if (k < 19) await page.waitForFunction(n => window.__chessopsCoords.round().asked > n, k, { timeout: 4000 });
    }
    await page.waitForSelector("#coords-result", { timeout: 5000 });
    ok((await page.locator("#coords-score").textContent()) === "18 / 20", "黑方視角點擊換算正確：18 / 20（答錯 2 題）");
    ok((await page.locator("#coords-text").textContent()).includes("正確率 90%"), "正確率 90%：" + await page.locator("#coords-text").textContent());
    ok((await page.locator("#coords-best").textContent()).includes("新紀錄"), "新紀錄提示");
    await shot(page, "07-free-result");
    const st = await stateOf(page);
    ok(st.records["coords-find-b-free"].best === 18 && st.records["coords-find-b-free"].plays === 1, "最佳成績 18：" + JSON.stringify(st.records["coords-find-b-free"]));
    // 再玩一輪：只答 5 題就放棄 → 唔記錄
    await page.locator("#again").click(); await page.waitForSelector("#prompt");
    for (let k = 0; k < 5; k++) { const t = await page.evaluate(() => window.__chessopsCoords.target()); await clickSq(page, t); await page.waitForFunction(n => window.__chessopsCoords.round().asked > n, k); }
    await page.locator("#stop").click(); await page.waitForSelector("#start");
    const st2 = await stateOf(page);
    ok(st2.records["coords-find-b-free"].plays === 1 && st2.daily.days[dateKey()].mini === 1, "放棄一輪：唔記錄、唔計小練習");
  });

  await scenario(browser, "說格名（4 個選項；白方、黑方）", fresh, async page => {
    await page.goto(BASE + "game-coords.html"); await page.waitForSelector("#start");
    await choose(page, "name", "w", "free"); await page.locator("#start").click(); await page.waitForSelector("#opts button");
    ok(await page.locator("#opts button").count() === 4, "4 個選項");
    const h = await coordsHidden(page); ok(h.off && h.ranksHidden && h.filesHidden && h.squareNames === 0, "座標隱藏");
    ok(await page.locator(".cg-shapes circle").count() === 1, "棋盤高亮一格");
    await shot(page, "08-name-white");
    for (let k = 0; k < 20; k++) {
      const info = await page.evaluate(() => ({ t: window.__chessopsCoords.target(), o: window.__chessopsCoords.options() }));
      if (k === 0) ok(new Set(info.o).size === 4 && info.o.includes(info.t), "選項各不相同，包括答案：" + info.o.join(" "));
      if (k === 1) {
        const bad = info.o.find(x => x !== info.t);
        await page.locator("#opts button[data-sq='" + bad + "']").click();
        ok(await page.locator("#opts .right").getAttribute("data-sq") === info.t && await page.locator("#opts .wrong").count() === 1, "答錯：正確嘅選項標綠、你揀嘅標紅");
        await shot(page, "09-name-wrong");
        await page.waitForTimeout(900);
      } else await page.locator("#opts button[data-sq='" + info.t + "']").click();
      if (k < 19) await page.waitForFunction(n => window.__chessopsCoords.round().asked > n, k, { timeout: 4000 });
      if (k < 19) await page.waitForFunction(() => document.querySelectorAll("#opts button:not([disabled])").length === 4);
    }
    await page.waitForSelector("#coords-result", { timeout: 5000 });
    ok((await page.locator("#coords-score").textContent()) === "19 / 20", "說格名：19 / 20");
    const st = await stateOf(page);
    ok(st.records["coords-name-w-free"].best === 19, "紀錄 coords-name-w-free = 19");
    await page.locator("#to-setup").click(); await choose(page, "name", "b", "timed"); await page.locator("#start").click(); await page.waitForSelector("#opts button");
    ok(await page.evaluate(() => !!document.querySelector(".orientation-black")), "說格名：黑方在下");
    const info = await page.evaluate(() => ({ t: window.__chessopsCoords.target() }));
    await page.locator("#opts button[data-sq='" + info.t + "']").click(); await page.waitForTimeout(300);
    ok((await page.locator("#score").textContent()) === "答對 1", "計時輪答對 1 題");
    await shot(page, "10-name-black-timed");
  });

  await scenario(browser, "首頁卡顯示新紀錄（真數字）", stateWith(s => { s.records["coords-find-w-timed"] = { best: 23, plays: 2 }; s.records["coords-name-b-timed"] = { best: 31, plays: 1 }; s.puzzles.bestStreak = 7; s.puzzles.rating = 900; }), async page => {
    await page.goto(BASE); await page.waitForSelector("#modules .mod");
    const rules = (await page.locator("#modules a[href='rules.html']").textContent()).replace(/\s+/g, " ");
    const puz = (await page.locator("#modules a[href='puzzles.html']").textContent()).replace(/\s+/g, " ");
    ok(rules.includes("座標訓練 30 秒最佳 31 題"), "「規則快測與小遊戲」卡：" + rules);
    ok(puz.includes("謎題分 900") && puz.includes("最高連勝 7 題"), "「戰術謎題」卡：" + puz);
    await shot(page, "11-home-cards");
    await page.goto(BASE + "rules.html"); await page.waitForSelector("#game-tiles .tile");
    ok((await page.locator("#game-tiles a[href='game-coords.html']").textContent()).includes("30 秒最佳 31 題・完成 3 次"), "選單座標訓練紀錄：" + (await page.locator("#game-tiles a[href='game-coords.html']").textContent()).replace(/\s+/g, " "));
  });

  /* ----- 謎題連勝 ----- */
  async function solveStreak(page, wrong) {
    await turnIs(page, "me");
    if (wrong) { const w = await page.evaluate(() => window.__chessopsDebug.wrongMove()); await mvUci(page, w); await page.waitForSelector("#fb .feedback.bad"); return; }
    for (let g = 0; g < 6; g++) {
      const exp = await page.evaluate(() => window.__chessopsDebug.expected()); await mvUci(page, exp);
      await page.waitForFunction(old => document.querySelector("#fb .feedback.ok") || window.__chessopsDebug.expected() !== old, exp, { timeout: 20000 });
      if (await page.locator("#fb .feedback.ok").count()) return;
      await turnIs(page, "me");
    }
    throw new Error("連勝題做不完");
  }
  await scenario(browser, "謎題連勝：由易開始、每答啱 +40、跳過 1 次、答錯結束", stateWith(s => { s.puzzles.rating = 1000; }), async page => {
    await page.goto(BASE + "puzzles.html"); await page.waitForSelector("#go-streak");
    ok((await page.locator("#go-streak").textContent()).includes("最高 0 題") && (await page.locator("#go-streak").textContent()).includes("由 700 分開始"), "連勝入口：起始 700（1000 − 300）、最高 0 題");
    await shot(page, "12-puzzles-home-streak");
    await page.locator("#go-streak").click(); await page.waitForSelector("#streak-now");
    let st = await page.evaluate(() => window.__chessopsDebug.streak());
    ok(st.start === 700 && st.target === 700 && st.skips === 1, "起始分數 700、目標 700、跳過 1 次：" + JSON.stringify(st));
    const p0 = await page.evaluate(() => window.__chessopsDebug.puzzle());
    ok(Math.abs(p0.rating - 700) <= 20, "第 1 題分數 " + p0.rating + "（最接近 700）");
    ok(await page.locator("#hint").count() === 0, "冇提示掣");
    await shot(page, "13-streak-q1");
    const ids = [p0.id], ratings = [p0.rating];
    await solveStreak(page, false);
    ok((await page.locator("#fb").textContent()).includes("連勝 1 題") && (await page.locator("#fb").textContent()).includes("目標分數是 740"), "答對：連勝 1，下一題目標 740：" + (await page.locator("#fb").textContent()).replace(/\s+/g, " "));
    await shot(page, "14-streak-win");
    await page.waitForFunction(() => window.__chessopsDebug.streak().wins === 1, null, { timeout: 5000 });
    st = await page.evaluate(() => window.__chessopsDebug.streak());
    ok(st.target === 740, "第 2 題目標分數 740（+40）");
    ok((await page.locator("#streak-now").textContent()) === "連勝 1", "顯示目前連勝 1");
    const p1 = await page.evaluate(() => window.__chessopsDebug.puzzle()); ids.push(p1.id); ratings.push(p1.rating);
    ok(Math.abs(p1.rating - 740) <= 20 && p1.id !== p0.id, "第 2 題分數 " + p1.rating + "（最接近 740，唔重複）");
    // 跳過 1 次
    ok(!(await page.locator("#skip").isDisabled()) && (await page.locator("#skip").textContent()).includes("還有 1 次"), "跳過掣：還有 1 次");
    await turnIs(page, "me");
    await page.locator("#skip").click();
    await page.waitForFunction(old => window.__chessopsDebug.puzzle().id !== old, p1.id, { timeout: 5000 });
    st = await page.evaluate(() => window.__chessopsDebug.streak());
    ok(st.wins === 1 && st.skips === 0 && st.target === 740, "跳過：連勝仍然 1、目標分數唔變（740）、跳過用完：" + JSON.stringify(st));
    ok(await page.locator("#skip").isDisabled() && (await page.locator("#skip").textContent()).includes("已用完"), "跳過用完：掣停用");
    ok(await page.locator("#streak-now").textContent() === "連勝 1", "跳過唔計答錯");
    await solveStreak(page, false);                                   // 第 2 題答對
    await page.waitForFunction(() => window.__chessopsDebug.streak().wins === 2, null, { timeout: 5000 });
    await solveStreak(page, false);                                   // 第 3 題答對
    await page.waitForFunction(() => window.__chessopsDebug.streak().wins === 3, null, { timeout: 5000 });
    st = await page.evaluate(() => window.__chessopsDebug.streak());
    ok(st.target === 820, "連勝 3：下一題目標 820（700 + 40×3 = 820）：" + JSON.stringify(st));
    const failP = await page.evaluate(() => window.__chessopsDebug.puzzle());
    await solveStreak(page, true);                                    // 第 4 題答錯：結束
    ok(await page.locator(".cg-shapes line, .cg-shapes path").count() >= 1 && (await page.locator("#fb").textContent()).includes("連勝結束"), "答錯：結束，顯示正確走法箭頭");
    await shot(page, "15-streak-lost");
    await page.locator("#next").click(); await page.waitForSelector("#streak-result");
    ok((await page.locator("#streak-score").textContent()) === "連勝 3 題", "結果：連勝 3 題");
    ok((await page.locator("#streak-answer").textContent()).includes("最後一題的正確走法是") && await page.locator(".cg-shapes line, .cg-shapes path").count() >= 1, "顯示最後一題嘅正確答案（箭頭）：" + await page.locator("#streak-answer").textContent());
    ok((await page.locator("#streak-best-line").textContent()).includes("最高紀錄：3 題") && (await page.locator("#streak-best-line").textContent()).includes("新紀錄"), "最高紀錄 3（新紀錄）");
    await shot(page, "16-streak-result");
    const s2 = await stateOf(page);
    ok(s2.puzzles.rating === 1000 && s2.puzzles.rated === 0, "連勝唔影響謎題分（仍然 1000，已計分題數 0）");
    ok(s2.puzzles.bestStreak === 3, "最高連勝 3 已儲存");
    ok(s2.puzzles.wrong.some(w => w.id === failP.id), "答錯嘅題目入錯題本：" + failP.id);
    ok(s2.daily.days[dateKey()].puz === 3 && s2.daily.days[dateKey()].puzOk === 3, "每答啱一題計入每日任務「謎題 5 題」：puz = " + s2.daily.days[dateKey()].puz);
    ok(s2.puzzles.done.includes(failP.id) && s2.puzzles.done.includes(p0.id), "做過嘅題目記入 done（下次唔會再出）");
    await page.locator("#back-home").click(); await page.waitForSelector("#go-streak");
    ok((await page.locator("#go-streak").textContent()).includes("最高 3 題"), "謎題首頁：最高 3 題");
  });
  await scenario(browser, "謎題連勝：謎題分低於 700 時起始分數最低 400；第一題答錯即結束（連勝 0 題）", stateWith(s => { s.puzzles.rating = 500; }), async page => {
    await page.goto(BASE + "puzzles.html"); await page.waitForSelector("#go-streak");
    await page.locator("#go-streak").click(); await page.waitForSelector("#streak-now");
    const st = await page.evaluate(() => window.__chessopsDebug.streak());
    ok(st.start === 400 && st.target === 400, "謎題分 500 − 300 = 200 → 最低 400：" + JSON.stringify(st));
    await solveStreak(page, true); await page.locator("#next").click(); await page.waitForSelector("#streak-result");
    ok((await page.locator("#streak-score").textContent()) === "連勝 0 題", "第一題答錯：連勝 0 題");
    const s2 = await stateOf(page);
    ok(s2.puzzles.bestStreak === 0 && (!s2.daily.days[dateKey()] || s2.daily.days[dateKey()].puz === 0), "冇答啱：最高連勝 0、每日謎題 0 題");
  });

  await browser.close();
  console.log(errors.length ? "\nconsole 錯誤：\n" + errors.join("\n") : "\n沒有 console 錯誤");
  console.log(failed ? "\n失敗 " + failed + " 項" : "\n全部通過");
  process.exit(failed || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
