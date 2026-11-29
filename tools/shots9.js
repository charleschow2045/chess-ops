/*
 * 第 9 階段流程測試（Playwright，真滑鼠，820×1180）：截圖到 docs/stage9-shots/
 *  - 首頁入口「技巧課」顯示真數字（已完成 X / 14 課）；課程列表（3 個單元、14 課）
 *  - 戰術課（捉雙）完整流程：說明卡 → 示範（逐步，每步一句解釋）→ 練習 5 題（答對 4 題、答錯 1 題顯示箭頭）→ 完成 ★ → 儲存 → 「再練 5 題」（同主題其他題目）→ 最佳成績更新
 *  - 答對 3 題：未完成（可以重看說明卡、再試）；最後一步其他將死都算啱（殺法課）
 *  - 原則課（不要送子）：說明卡（連結走棋前三問）、示範（三個選項逐個講解）、三選一練習（答對、答錯顯示答案同每個選項說明）
 *  - 每輪練習完成計入每日任務「小練習」；紀錄喺 localStorage（lessons 欄位）
 * 用法同 tools/shots8.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));
const LL = require(path.join(ROOT, "js/lessons-logic.js"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage9-shots");
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
let failed = 0;
function ok(cond, msg) { if (!cond) { failed++; console.log("  ✗ " + msg); } else console.log("  ✓ " + msg); }
const stateWith = fn => { const s = State.defaultState(); s.settings.computerSpeed = "fast"; s.onboarding.welcomed = true; fn(s); return State.normalizeState(s); };

async function rect(page) { await page.locator("cg-board").scrollIntoViewIfNeeded(); return page.evaluate(() => { const b = document.querySelector("cg-board").getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, flipped: !!document.querySelector(".orientation-black") }; }); }
async function pt(page, sq) { const r = await rect(page), f = "abcdefgh".indexOf(sq[0]), rk = Number(sq[1]) - 1, s = r.w / 8; const col = r.flipped ? 7 - f : f, row = r.flipped ? rk : 7 - rk; return { x: r.x + (col + 0.5) * s, y: r.y + (row + 0.5) * s }; }
async function clickSq(page, sq) { const p = await pt(page, sq); await page.mouse.click(p.x, p.y); await page.waitForTimeout(100); }
const mvUci = async (page, u) => {
  await clickSq(page, u.slice(0, 2)); await clickSq(page, u.slice(2, 4));
  if (u.length > 4 && await page.locator(".promo-list button").count()) { await page.locator(".promo-list button").nth("qrbn".indexOf(u[4])).click(); await page.waitForTimeout(300); }   // 升變：揀答案嗰隻
};
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + ".png") }); console.log("  📷 " + name + ".png"); }
const stateOf = page => page.evaluate(() => JSON.parse(localStorage.getItem("chessops_state") || "{}"));
const turnIs = (page, who) => page.waitForFunction(w => { const s = document.querySelector("#status"); return s && s.dataset.turn === w; }, who, { timeout: 20000 });
const dateKey = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };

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

/* 做一題謎題：wrong＝true 就故意走錯一步（然後撳「下一題」）；alt＝true 就最後一步用另一個將死（如果有） */
async function solvePuzzle(page, wrong, alt) {
  await turnIs(page, "me");
  if (wrong) {
    const w = await page.evaluate(() => window.__chessopsLesson.wrongMove());
    await mvUci(page, w);
    await page.waitForSelector("#fb .feedback.bad");
    return "wrong";
  }
  for (let guard = 0; guard < 6; guard++) {
    const exp = await page.evaluate(() => window.__chessopsLesson.expected());
    let u = exp;
    if (alt) {
      const altMate = await page.evaluate(() => { const L = window.__chessopsLesson, g = L.board.game; const e = L.expected(); for (const m of g.moves({ verbose: true })) { const uci = m.from + m.to + (m.promotion || ""); if (uci === e) continue; g.move(m); const mate = g.isCheckmate(); g.undo(); if (mate) return uci; } return null; });
      if (altMate) { u = altMate; await mvUci(page, u); await page.waitForSelector("#fb .feedback.ok"); return "alt"; }
    }
    await mvUci(page, u);
    await page.waitForFunction(old => document.querySelector("#fb .feedback.ok") || window.__chessopsLesson.expected() !== old, exp, { timeout: 20000 });
    if (await page.locator("#fb .feedback.ok").count()) return "ok";
    await turnIs(page, "me");
  }
  throw new Error("題目做不完");
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });
  const fresh = stateWith(() => {});

  await scenario(browser, "首頁入口同課程列表", fresh, async page => {
    await page.goto(BASE); await page.waitForSelector("#modules .mod");
    const entry = page.locator("#modules a[href='lessons.html']");
    ok(await entry.count() === 1 && (await entry.textContent()).includes("已完成 0 / 14 課"), "首頁「技巧課」入口顯示真數字：" + (await entry.textContent()).replace(/\s+/g, " "));
    await shot(page, "01-home-entry");
    await entry.click(); await page.waitForSelector("#lessons-done");
    ok((await page.locator("#lessons-done").textContent()) === "已完成 0 / 14 課", "列表標題：已完成 0 / 14 課");
    ok(await page.locator(".lesson-tile").count() === 14, "14 課");
    ok((await page.locator(".section-title").allTextContents()).join("|") === "原則（0 / 4）|殺法（0 / 4）|戰術（0 / 6）", "三個單元：" + (await page.locator(".section-title").allTextContents()).join("｜"));
    ok((await page.locator(".lesson-tile b").allTextContents()).join("|") === "子力價值|王的安全|出動所有棋子|不要送子|底線殺|悶殺|阿拉伯殺|鉤殺|捉雙|牽制|串擊|閃擊|消除保護者|引離", "課名：" + (await page.locator(".lesson-tile b").allTextContents()).join("、"));
    await shot(page, "02-lessons-list");
  });

  await scenario(browser, "戰術課（捉雙）：說明卡 → 示範 → 練習（答對 4、答錯 1）→ 完成 → 再練 5 題", fresh, async page => {
    await page.goto(BASE + "lessons.html"); await page.waitForSelector(".lesson-tile");
    await page.locator("[data-lesson='fork']").click(); await page.waitForSelector("#card-points");
    const nPts = await page.locator(".pts li").count();
    ok(nPts >= 3 && nPts <= 5, "說明卡：" + nPts + " 點（3–5 點）");
    ok(await page.locator("cg-board").count() === 1 && (await page.locator("#card-caption").textContent()).length > 5, "說明卡有示意棋盤同說明：" + (await page.locator("#card-caption").textContent()));
    ok(await page.locator(".cg-shapes line, .cg-shapes path, .cg-shapes circle").count() >= 2, "示意棋盤有箭頭／圈標出重點");
    const topCard = (await rect(page)).y + await page.evaluate(() => window.scrollY);
    await shot(page, "03-card-fork");
    await page.locator("#to-demo").click(); await page.waitForSelector("#demo-next");
    ok((await page.locator("#demo-text").textContent()).includes("按「下一步」"), "示範開始：提示按「下一步」");
    const nSteps = await page.evaluate(() => window.__chessopsLesson.steps());
    ok(nSteps === 4, "示範共 " + nSteps + " 步（對手一步、你的關鍵步、對方回應、你吃子）");
    const lines = [];
    for (let i = 0; i < nSteps; i++) {
      await page.locator("#demo-next").click(); await page.waitForTimeout(500);
      lines.push((await page.locator("#demo-line").textContent()).trim());
      if (i === 1) await shot(page, "04-demo-fork-key-step");
    }
    ok(lines.every(l => l.length > 6) && lines[1].includes("同時攻擊"), "每步一句解釋；關鍵步：" + lines[1]);
    const topDemo = (await rect(page)).y + await page.evaluate(() => window.scrollY);
    ok(Math.abs(topDemo - topCard) <= 1, "說明卡同示範嘅棋盤位置一樣（差 " + Math.abs(topDemo - topCard) + "px）");
    ok((await page.locator("#demo-next").textContent()) === "開始練習", "最後一步：按鈕變「開始練習」");
    await page.locator("#demo-next").click();
    // 練習 5 題：第 3 題故意答錯
    for (let k = 0; k < 5; k++) {
      await page.waitForSelector("#lesson-prog");
      ok((await page.locator("#lesson-prog").textContent()).includes("第 " + (k + 1) + " / 5 題"), "第 " + (k + 1) + " / 5 題");
      if (k === 0) await shot(page, "05-practice-fork");
      const r = await solvePuzzle(page, k === 2);
      if (k === 2) { ok(await page.locator(".cg-shapes line, .cg-shapes path").count() >= 1 && (await page.locator("#fb").textContent()).includes("綠色箭頭"), "答錯：顯示綠色箭頭（正確走法）"); await shot(page, "06-practice-wrong"); }
      else ok(await page.locator("#fb .feedback.ok").count() === 1, "答對");
      await page.locator("#next").click();
    }
    await page.waitForSelector("#round-score");
    ok((await page.locator("#round-score").textContent()) === "4 / 5", "結果 4 / 5：" + await page.locator("#round-text").textContent());
    ok((await page.locator("#round-star").textContent()).includes("已完成"), "答對 4 題：完成本課（★）");
    await shot(page, "07-result-pass");
    let st = await stateOf(page);
    ok(st.lessons.fork && st.lessons.fork.done === true && st.lessons.fork.best === 4 && st.lessons.fork.plays === 1 && /^\d{4}-\d{2}-\d{2}$/.test(st.lessons.fork.date), "已儲存：" + JSON.stringify(st.lessons.fork));
    ok(st.daily.days[dateKey()] && st.daily.days[dateKey()].mini === 1, "完成一輪練習：計入每日任務「小練習」（mini = " + (st.daily.days[dateKey()] && st.daily.days[dateKey()].mini) + "）");
    ok(st.puzzles.rating === 700 && st.puzzles.history.length === 0, "技巧課不計謎題分（謎題分仍然 700，冇答題紀錄）");
    // 再練 5 題：全部答對 → 最佳 5
    const firstPractice = await page.evaluate(() => null);
    await page.locator("#more").click();
    const idsMore = [];
    for (let k = 0; k < 5; k++) {
      await page.waitForSelector("#lesson-prog");
      if (k === 0) ok((await page.locator("#lesson-prog").textContent()).includes("再練"), "「再練 5 題」：" + await page.locator("#lesson-prog").textContent());
      idsMore.push(await page.evaluate(() => window.__chessopsLesson.item()[0]));
      await solvePuzzle(page, false); await page.locator("#next").click();
    }
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data/lessons/fork.json"), "utf8"));
    ok(idsMore.every(id => data.more.some(r => r[0] === id)) && !idsMore.some(id => data.practice.some(r => r[0] === id)), "再練嘅題目係同主題其他題目（唔係練習嗰 5 題）：" + idsMore.join("、"));
    await page.waitForSelector("#round-score");
    ok((await page.locator("#round-score").textContent()) === "5 / 5", "再練 5 題全對：5 / 5");
    st = await stateOf(page);
    ok(st.lessons.fork.best === 5 && st.lessons.fork.plays === 2 && st.daily.days[dateKey()].mini === 2, "最佳成績更新為 5；練習次數 2；小練習 2");
    await page.locator("#back-list").click(); await page.waitForSelector("#lessons-done");
    ok((await page.locator("#lessons-done").textContent()) === "已完成 1 / 14 課", "列表：已完成 1 / 14 課");
    ok((await page.locator("[data-lesson='fork'] .rec").textContent()).includes("已完成・最佳 5 / 5"), "捉雙：★ 已完成・最佳 5 / 5");
    await shot(page, "08-lessons-list-done");
    await page.goto(BASE); await page.waitForSelector("#modules .mod");
    ok((await page.locator("#modules a[href='lessons.html']").textContent()).includes("已完成 1 / 14 課"), "首頁入口數字同步：已完成 1 / 14 課");
  });

  await scenario(browser, "答對 3 題：未完成；殺法課最後一步其他將死都算啱", fresh, async page => {
    await page.goto(BASE + "lessons.html"); await page.waitForSelector(".lesson-tile");
    await page.locator("[data-lesson='backrank']").click(); await page.waitForSelector("#to-demo");
    ok((await page.locator("#card-points").textContent()).includes("底線殺"), "底線殺說明卡");
    await page.locator("#to-demo").click(); await page.waitForSelector("#demo-next");
    const n = await page.evaluate(() => window.__chessopsLesson.steps());
    ok(n === 2, "殺法示範 " + n + " 步（對手一步、你將死）");
    for (let i = 0; i < n; i++) { await page.locator("#demo-next").click(); await page.waitForTimeout(400); }
    const line = (await page.locator("#demo-line").textContent());
    ok(line.includes("底線殺") && line.includes("#"), "將死步解釋：" + line);
    await page.locator("#demo-next").click();
    let altSeen = 0;
    for (let k = 0; k < 5; k++) { await page.waitForSelector("#lesson-prog"); const r = await solvePuzzle(page, k >= 3, k === 0 || k === 1); if (r === "alt") altSeen++; await page.locator("#next").click(); }
    
    await page.waitForSelector("#round-score");
    ok((await page.locator("#round-score").textContent()) === "3 / 5", "結果 3 / 5：" + await page.locator("#round-text").textContent());
    ok((await page.locator("#round-star").textContent()) === "" && (await page.locator("#round-text").textContent()).includes("要答對 4 題以上"), "未達 4 題：不算完成");
    ok(await page.locator("#again-card").count() === 1 && await page.locator("#retry-practice").count() === 1 && await page.locator("#more").count() === 1, "可以重看說明卡、再試這 5 題、再練 5 題");
    const st = await stateOf(page);
    ok(st.lessons.backrank.done === false && st.lessons.backrank.best === 3 && st.lessons.backrank.plays === 1, "已儲存：" + JSON.stringify(st.lessons.backrank));
    await shot(page, "09-result-fail");
  });

  // 底線殺「再練」第 3 輪（第 11–15 題）有一題（第 15 題）最後一步除咗答案之外仲有另一個將死：走另一個將死都要算答對
  const altInit = stateWith(s => { s.lessons = { backrank: { best: 0, done: false, plays: 2, date: "" } }; });
  await scenario(browser, "殺法課：最後一步走另一個將死，都算答對", altInit, async page => {
    await page.goto(BASE + "lessons.html"); await page.waitForSelector(".lesson-tile");
    await page.locator("[data-lesson='backrank']").click(); await page.waitForSelector("#to-demo");
    await page.locator("#to-demo").click(); await page.waitForSelector("#demo-next");
    for (let i = 0; i < 3; i++) await page.locator("#demo-next").click();
    for (let k = 0; k < 5; k++) { await page.waitForSelector("#lesson-prog"); await solvePuzzle(page, false); await page.locator("#next").click(); }
    await page.waitForSelector("#round-score"); await page.locator("#more").click();
    let alt = 0;
    for (let k = 0; k < 5; k++) { await page.waitForSelector("#lesson-prog"); const r = await solvePuzzle(page, false, true); if (r === "alt") { alt++; ok((await page.locator("#fb").textContent()).includes("答對了"), "第 " + (k + 1) + " 題：走另一個將死，顯示答對"); } await page.locator("#next").click(); }
    ok(alt >= 1, "有 " + alt + " 題用另一個將死步完成");
    await page.waitForSelector("#round-score");
    ok((await page.locator("#round-score").textContent()) === "5 / 5", "5 題全部答對（包括另一個將死）：" + await page.locator("#round-score").textContent());
  });

  await scenario(browser, "原則課（不要送子）：說明卡、示範、三選一（答對、答錯）", fresh, async page => {
    await page.goto(BASE + "lessons.html"); await page.waitForSelector(".lesson-tile");
    await page.locator("[data-lesson='nohang']").click(); await page.waitForSelector("#card-link");
    ok((await page.locator("#card-link").getAttribute("href")) === "three.html", "連結「走棋前三問」：" + await page.locator("#card-link").textContent());
    await shot(page, "10-card-nohang");
    await page.locator("#to-demo").click(); await page.waitForSelector("#demo-next");
    const n = await page.evaluate(() => window.__chessopsLesson.steps());
    ok(n === 5, "三選一示範 " + n + " 步（題目、選項 A、B、C、答案）");
    for (let i = 0; i < n; i++) { await page.locator("#demo-next").click(); await page.waitForTimeout(250); if (i === 2) await shot(page, "11-demo-nohang-option"); }
    ok((await page.locator("#demo-line").textContent()).includes("答案是選項"), "最後一步講答案：" + await page.locator("#demo-line").textContent());
    await page.locator("#demo-next").click();
    for (let k = 0; k < 5; k++) {
      await page.waitForSelector(".opt-btn");
      ok(await page.locator(".opt-btn").count() === 3, "第 " + (k + 1) + " 題：三個選項");
      const ans = await page.evaluate(() => window.__chessopsLesson.answer());
      const pick = k === 1 ? (ans + 1) % 3 : ans;
      await page.locator("#opt-" + pick).click();
      await page.waitForSelector("#fb .feedback");
      if (k === 1) {
        ok(await page.locator("#fb .feedback.bad").count() === 1 && (await page.locator("#fb").textContent()).includes("答案是選項"), "答錯：講出答案");
        ok(await page.locator("#opt-notes p").count() === 3, "答錯：三個選項各有一句說明");
        ok(await page.locator(".cg-shapes line, .cg-shapes path").count() >= 3, "棋盤用箭頭標出三個選項（綠＝答案、紅＝錯）");
        await shot(page, "12-choice-wrong");
      } else ok(await page.locator("#fb .feedback.ok").count() === 1, "答對");
      if (k === 0) await shot(page, "13-choice-right");
      await page.locator("#next").click();
    }
    await page.waitForSelector("#round-score");
    ok((await page.locator("#round-score").textContent()) === "4 / 5" && (await page.locator("#round-star").textContent()).includes("已完成"), "原則課 4 / 5：完成");
    const st = await stateOf(page);
    ok(st.lessons.nohang.done === true && st.lessons.nohang.best === 4, "已儲存：" + JSON.stringify(st.lessons.nohang));
  });

  await browser.close();
  console.log(errors.length ? "\nconsole 錯誤：\n" + errors.join("\n") : "\n沒有 console 錯誤");
  console.log(failed ? "\n失敗 " + failed + " 項" : "\n全部通過");
  process.exit(failed || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
