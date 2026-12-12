/*
 * 第 14 階段流程測試（Playwright，真滑鼠，820×1180 同 1180×820）：截圖到 docs/stage14-shots/
 *  - 棋盤輸入同記譜輸入（可切換）、不合法、兩枚棋子要揀（棋盤圈出＋點選）、e8Q／省略符號、退回上一步
 *  - 草稿保存同恢復、完成輸入 → 重試 → 檢討清單＋開局對照＋複製 PGN
 *  - 記錄到此為止、紀錄列表、統計、刪除（App 內對話框）、30 局上限、家長週報一行
 * 用法同 tools/shots13.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));
const OT = require(path.join(ROOT, "js/otb-logic.js"));
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage14-shots");
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
let failed = 0;
function ok(cond, msg) { if (!cond) { failed++; console.log("  ✗ " + msg); } else console.log("  ✓ " + msg); }
const stateWith = fn => { const s = State.defaultState(); s.settings.computerSpeed = "fast"; s.onboarding.welcomed = true; fn(s); return State.normalizeState(s); };
const dateKey = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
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

/* 真滑鼠點格 */
async function clickSq(page, sq) {
  await page.locator("cg-board").scrollIntoViewIfNeeded();
  const r = await page.evaluate(() => { const b = document.querySelector("cg-board").getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, flipped: document.querySelector(".cg-wrap").classList.contains("orientation-black") }; });
  const f = "abcdefgh".indexOf(sq[0]), rk = Number(sq[1]) - 1, s = r.w / 8, col = r.flipped ? 7 - f : f, row = r.flipped ? rk : 7 - rk;
  await page.mouse.click(r.x + (col + 0.5) * s, r.y + (row + 0.5) * s);
  await page.waitForTimeout(120);
}
const mv = async (page, u) => { await clickSq(page, u.slice(0, 2)); await clickSq(page, u.slice(2, 4)); await page.waitForTimeout(200); };
const movesText = page => page.locator("#otb-moves .mv").allTextContents().then(a => a.join(" "));
async function typeKeys(page, keys) { for (const k of keys) await page.locator('#kbd [data-key="' + k + '"]').click(); await page.locator("#kbd-ok").click(); await page.waitForTimeout(250); }
const setMode = (page, m) => page.locator('#otb-mode [data-v="' + m + '"]').click();
const dlg = async (page, label) => { await page.locator(".dlg-box button", { hasText: label }).click(); await page.waitForTimeout(150); };
async function fillForm(page, o) {
  await page.locator("#otb-new").click();
  await page.locator("#otb-date").fill(o.date || dateKey());
  await page.locator("#otb-event").fill(o.event);
  await page.locator('#otb-color [data-v="' + o.color + '"]').click();
  await page.locator("#otb-opp").fill(o.opp || "");
  if (o.result) await page.locator('#otb-result [data-v="' + o.result + '"]').click();
  await page.locator("#otb-start").click();
}
const draftWith = (sans, color) => stateWith(s => { s.otb.draft = { date: dateKey(), event: "測試賽", color: color || "w", opp: "", result: "1-0", clock: "15+5", moves: sans }; });
async function openDraft(page) { await page.goto(BASE + "mygames.html"); await page.locator("#otb-resume").click(); await page.waitForSelector("cg-board"); }

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });

  await scenario(browser, "完整短棋局：資料 → 棋盤＋記譜輸入 → 退回 → 草稿恢復 → 重試 → 檢討、開局對照、PGN、紀錄、週報", stateWith(() => {}), async page => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(BASE + "mygames.html"); await page.waitForSelector("#otb-new");
    await shot(page, "01-mygames-home");
    await page.locator("#otb-new").click();
    await page.locator("#otb-start").click();
    ok((await page.locator("#otb-form-msg").textContent()).includes("請先選擇結果"), "沒選結果不可以開始");
    await page.locator("#otb-cancel").click();
    await fillForm(page, { event: "校際快棋賽 第 3 輪", color: "b", opp: "陳大文", result: "1-0" });
    await page.waitForSelector("cg-board");
    await mv(page, "e2e4"); await mv(page, "e7e5"); await mv(page, "f1c4"); await mv(page, "b8c6");
    ok(await movesText(page) === "e4 e5 Bc4 Nc6", "棋盤輸入 4 步：" + await movesText(page));
    await shot(page, "02-board-entry");
    await setMode(page, "keys");
    await typeKeys(page, ["K", "e", "3"]);
    ok((await page.locator("#otb-reason").textContent()).includes("這步不合法"), "不合法：" + await page.locator("#otb-reason").textContent());
    await shot(page, "03-keys-illegal");
    await page.locator('#kbd [data-key="⌫"]').click(); await page.locator('#kbd [data-key="⌫"]').click(); await page.locator('#kbd [data-key="⌫"]').click();
    await typeKeys(page, ["Q", "h", "5"]);
    ok(await movesText(page) === "e4 e5 Bc4 Nc6 Qh5", "記譜輸入 Qh5");
    await page.locator("#otb-undo").click();
    ok(await movesText(page) === "e4 e5 Bc4 Nc6", "退回上一步");
    await typeKeys(page, ["Q", "h", "5"]);
    await page.locator("#otb-save").click(); await page.waitForSelector("#otb-draft-info");
    ok((await page.locator("#otb-draft-info").textContent()).includes("已輸入 5 步"), "草稿保存 5 步");
    await page.reload(); await page.waitForSelector("#otb-resume"); await page.locator("#otb-resume").click(); await page.waitForSelector("cg-board");
    ok(await movesText(page) === "e4 e5 Bc4 Nc6 Qh5", "重新載入後恢復草稿");
    await setMode(page, "keys");
    await typeKeys(page, ["N", "f", "6"]);
    await typeKeys(page, ["Q", "f", "7"]);                       // 省略 x 同 #
    ok(await movesText(page) === "e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#", "省略 x、# 也接受：" + await movesText(page));
    await shot(page, "04-keys-complete");
    await page.locator("#otb-done").click(); await page.waitForSelector(".dlg-box");
    await dlg(page, "儲存並分析");
    await page.waitForSelector("#rt-prog, #rv-summary", { timeout: 120000 });
    ok(await page.locator("#rt-prog").count() === 1, "分析完先做「自己再想一次」");
    await shot(page, "05-retry");
    await page.locator("#rt-skip").click();
    for (let i = 0; i < 4 && await page.locator("#rt-skip").count(); i++) await page.locator("#rt-skip").click();
    await page.waitForSelector("#rt-result");
    ok(await page.locator("[data-act='add']").count() >= 1, "重試失敗的局面可以加入我的謎題");
    await page.locator("[data-act='add']").first().click();
    ok((await stateOf(page)).mygames.puzzles.length === 1, "已加入我的謎題 1 題");
    await page.locator("#rt-to-review").click(); await page.waitForSelector("#otb-opening");
    const open = await page.locator("#otb-opening").textContent();
    ok(open.includes("你在第 2 步離開了路線（你走了 Nc6，路線是 Nf6）"), "開局對照：" + open);
    await shot(page, "06-review-result");
    await page.locator("#otb-copy").click(); await page.waitForSelector(".dlg-box");
    const pgn = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
    ok(pgn.includes('[Event "校際快棋賽 第 3 輪"]') && pgn.includes('[White "陳大文"]') && pgn.includes('[Black "我"]') && pgn.includes('[Result "1-0"]') && pgn.includes('[Date "' + dateKey().replace(/-/g, ".") + '"]') && pgn.includes("4. Qxf7# 1-0"), "PGN 標頭同棋步");
    await dlg(page, "好");
    let st = await stateOf(page);
    ok(st.otb.games.length === 1 && st.otb.draft === null && st.otb.games[0].review && st.otb.games[0].review.blunders >= 1 && st.mygames.recent.length === 0, "紀錄 1 局（有檢討摘要）、草稿清除、不混入網上對局摘要");
    await page.locator("#otb-to-records").click(); await page.waitForSelector("#otb-stats");
    ok((await page.locator("#otb-all").textContent()).includes("1 局（勝 0・和 0・負 1）") && (await page.locator("#otb-black").textContent()).includes("1 局"), "統計：負 1（執黑）");
    await shot(page, "07-records");
    await page.goto(BASE + "report.html"); await page.waitForSelector("#summary");
    ok((await page.locator("#otb-week").textContent()) === "本週輸入了 1 局實體棋局。", "家長週報多一行");
    await shot(page, "08-report");
  });

  await scenario(browser, "兩枚馬都可以走到 d2：說明原因、棋盤圈出、點棋盤上的棋子或按鈕", draftWith("d4 d5 Nf3 Nf6"), async page => {
    await openDraft(page); await setMode(page, "keys");
    await typeKeys(page, ["N", "d", "2"]);
    ok((await page.locator("#otb-reason").textContent()) === "有兩枚馬可以走到 d2，請寫清楚是哪一枚。", "原因：" + await page.locator("#otb-reason").textContent());
    ok(await page.locator("#otb-cands button").count() === 2 && await page.locator("cg-container svg circle").count() === 2, "兩個按鈕、棋盤圈出 2 枚");
    await shot(page, "09-ambiguous");
    await clickSq(page, "f3");
    ok(await movesText(page) === "d4 d5 Nf3 Nf6 Nfd2", "點棋盤上的 f3 馬：" + await movesText(page));
    await page.locator("#otb-undo").click(); await typeKeys(page, ["N", "d", "2"]);
    await page.locator('#otb-cands [data-from="b1"]').click(); await page.waitForTimeout(250);
    ok(await movesText(page) === "d4 d5 Nf3 Nf6 Nbd2", "按按鈕揀 b1 馬");
    ok(await page.locator("cg-container svg circle").count() === 0 && await page.locator("#otb-cands").count() === 0, "揀完清走圈同按鈕");
  });

  await scenario(browser, "升變 e8Q／=Q；棋盤升變彈窗", draftWith("h4 g5 hxg5 Nf6 g6 e6 gxh7 Ng8"), async page => {
    await openDraft(page); await setMode(page, "keys");
    await typeKeys(page, ["h", "g", "8"]);
    ok((await page.locator("#otb-reason").textContent()).includes("升變"), "漏寫新棋子：" + await page.locator("#otb-reason").textContent());
    for (let i = 0; i < 3; i++) await page.locator('#kbd [data-key="⌫"]').click();
    await typeKeys(page, ["h", "g", "8", "Q"]);
    ok((await movesText(page)).endsWith("hxg8=Q"), "hg8Q 接受：" + await movesText(page));
    await page.locator("#otb-undo").click(); await typeKeys(page, ["h", "x", "g", "8", "=", "N"]);
    ok((await movesText(page)).endsWith("hxg8=N"), "=N 接受");
    await page.locator("#otb-undo").click(); await setMode(page, "board");
    await mv(page, "h7g8"); await page.waitForSelector(".promo-overlay, .dlg-overlay", { timeout: 5000 });
    await shot(page, "10-promotion");
  });

  await scenario(browser, "記錄到此為止、沒有對應路線、刪除（App 內對話框）、30 局上限", stateWith(s => {
    const g = (i) => ({ id: "oold" + String(i).padStart(3, "0"), added: "2026-01-01", date: "2026-01-01", event: "舊賽 " + i, color: i % 2 ? "b" : "w", result: "1-0", clock: "15+5", moves: "e4 e5", opening: { type: "none", routes: [] }, review: null });
    s.otb.games = Array.from({ length: 30 }, (_, i) => g(i));
  }), async page => {
    await page.goto(BASE + "mygames.html"); await page.waitForSelector("#otb-records");
    ok((await page.locator("#otb-records").textContent()).includes("30 / 30"), "30 / 30 局");
    await fillForm(page, { event: "練習賽", color: "w", result: "1/2-1/2" });
    await page.waitForSelector("cg-board");
    await mv(page, "a2a3"); await mv(page, "a7a6");
    await page.locator("#otb-partial").click(); await page.waitForSelector(".dlg-box");
    ok((await page.locator(".dlg-box p").textContent()).includes("移除最舊的一局"), "滿 30 局先提示");
    await dlg(page, "儲存並分析");
    await page.waitForSelector("#rt-prog, #rv-summary", { timeout: 120000 });
    if (await page.locator("#rt-prog").count()) await page.locator("#rt-exit").click();
    await page.waitForSelector("#otb-opening");
    ok((await page.locator("#otb-opening").textContent()).includes("這局的開局不在你學過的路線之中"), "沒有對應路線");
    let st = await stateOf(page);
    ok(st.otb.games.length === 30 && st.otb.games[0].event === "練習賽" && st.otb.games[0].partial === true && !st.otb.games.some(x => x.id === "oold029"), "仍是 30 局，最舊的移除，partial");
    await page.locator("#otb-to-records").click(); await page.waitForSelector("#otb-stats");
    const first = page.locator(".otb-game").first();
    ok((await first.textContent()).includes("記錄到此為止"), "列表標明記錄到此為止");
    await first.locator("[data-act='delete']").click(); await page.waitForSelector(".dlg-box");
    await shot(page, "11-delete-dialog");
    await dlg(page, "保留");
    ok((await stateOf(page)).otb.games.length === 30, "按保留不刪除");
    await page.locator(".otb-game").first().locator("[data-act='delete']").click(); await dlg(page, "刪除");
    st = await stateOf(page);
    ok(st.otb.games.length === 29 && st.otb.games[0].event === "舊賽 0", "刪除 1 局");
  });

  await scenario(browser, "橫向 1180×820：輸入畫面", draftWith("e4 e5 Nf3 Nc6"), async page => {
    await openDraft(page);
    await shot(page, "12-landscape-board");
    await setMode(page, "keys");
    await shot(page, "13-landscape-keys");
    const b = await page.locator("#kbd-ok").boundingBox();
    ok(b && b.y + b.height <= 820, "確定鍵在第一屏（底邊 " + Math.round(b.y + b.height) + "px）");
  }, { width: 1180, height: 820 });

  await browser.close();
  ok(errors.length === 0, "冇 console error" + (errors.length ? "：" + errors.slice(0, 4).join(" | ") : ""));
  console.log(failed ? "\n失敗 " + failed + " 項" : "\n全部通過");
  process.exit(failed ? 1 : 0);
})();
