/*
 * 第 8 階段流程測試（Playwright，真滑鼠、真 Stockfish，820×1180）：截圖到 docs/stage8-shots/
 *  - 開局設定：時間（無限時、30 分鐘、15+10、10+5）、教練模式、記住上次選擇、計時對局禁用教練模式
 *  - 計時對局：鐘顯示同高亮、加秒、禁用悔棋提示、轉去其他 App 自動暫停（「已暫停」）、繼續上一局保存／恢復剩餘時間、超時判負／判勝
 *  - 教練模式：大錯對話框（原因）、「再想想」還原（唔扣悔棋次數）、「照走」、教練對局唔計連贏
 *  - 檢討「自己再想一次」：試走一次錯再試啱、兩次錯公佈答案、加入我的謎題、重試成績、之後完整檢討
 * 用法同 tools/shots7.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));
const PLG = require(path.join(ROOT, "js/play-logic.js"));
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage8-shots");
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
let failed = 0;
function ok(cond, msg) { if (!cond) { failed++; console.log("  ✗ " + msg); } else console.log("  ✓ " + msg); }
const uciOf = m => m.from + m.to + (m.promotion || "");
const stateWith = fn => { const s = State.defaultState(); s.settings.computerSpeed = "fast"; s.onboarding.welcomed = true; fn(s); return State.normalizeState(s); };

async function rect(page) { await page.locator("cg-board").scrollIntoViewIfNeeded(); return page.evaluate(() => { const b = document.querySelector("cg-board").getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, flipped: !!document.querySelector(".orientation-black") }; }); }
async function pt(page, sq) { const r = await rect(page), f = "abcdefgh".indexOf(sq[0]), rk = Number(sq[1]) - 1, s = r.w / 8; const col = r.flipped ? 7 - f : f, row = r.flipped ? rk : 7 - rk; return { x: r.x + (col + 0.5) * s, y: r.y + (row + 0.5) * s }; }
async function clickSq(page, sq) { const p = await pt(page, sq); await page.mouse.click(p.x, p.y); await page.waitForTimeout(100); }
async function move(page, from, to) { await clickSq(page, from); await clickSq(page, to); }
const mvUci = (page, u) => move(page, u.slice(0, 2), u.slice(2, 4));
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + ".png") }); console.log("  📷 " + name + ".png"); }
const stateOf = page => page.evaluate(() => JSON.parse(localStorage.getItem("chessops_state") || "{}"));
const turnIs = (page, who, t) => page.waitForFunction(w => { const s = document.querySelector("#status"); return s && s.dataset.turn === w; }, who, { timeout: t || 40000 });
const clockText = (page, id) => page.locator("#clock-" + id).textContent();
const secs = txt => { const m = /^(\d+):(\d+)(?:\.(\d))?$/.exec(txt.trim()); return Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 10 : 0); };

async function scenario(browser, name, init, fn) {
  console.log(name);
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(st => { try { if (st && !localStorage.getItem("chessops_state")) localStorage.setItem("chessops_state", JSON.stringify(st)); } catch (e) { /* 忽略 */ } }, init);
  const page = await ctx.newPage();
  page.on("console", m => { if (m.type() === "error") errors.push(name + " → " + m.text()); });
  page.on("pageerror", e => errors.push(name + " → " + e.message));
  try { await fn(page); } catch (e) { failed++; console.log("  ✗ 例外：" + e.message.split("\n")[0]); }
  await ctx.close();
}
const startGame = async (page, level) => { await page.locator("button[data-level='" + (level || 1) + "']").click(); await page.locator("button[data-color='w']").click(); await page.locator("#start").click(); await page.waitForSelector("cg-board"); };

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });

  await scenario(browser, "開局設定：時間、教練模式、記住上次選擇", stateWith(() => {}), async page => {
    await page.goto(BASE + "play.html"); await page.waitForSelector("#start");
    ok(await page.locator("[data-clock]").count() === 6, "時間有 6 個選項（第 12 階段新增 15+5、50+10）");
    ok((await page.locator("[data-clock]").allTextContents()).join("|") === "無限時|30 分鐘|15 分鐘 + 每步加 10 秒|10 分鐘 + 每步加 5 秒|15 分鐘 + 每步加 5 秒（全港校際快棋賽）|50 分鐘 + 每步加 10 秒（香港青少年錦標賽）", "選項文字：" + (await page.locator("[data-clock]").allTextContents()).join("｜"));
    ok((await page.locator("[data-clock='none']").getAttribute("aria-pressed")) === "true", "預設：無限時");
    ok(!(await page.locator("#coach-toggle").isChecked()) && !(await page.locator("#coach-toggle").isDisabled()), "教練模式預設關閉（無限時可以選）");
    await shot(page, "01-setup-default");
    await page.locator("[data-clock='15+10']").click();
    ok(await page.locator("#coach-toggle").isDisabled(), "選計時：教練模式停用");
    ok((await page.locator("#clock-note").textContent()).includes("不能悔棋、不能使用提示、不能使用教練模式"), "設定畫面寫明計時對局不能悔棋、提示、教練模式");
    await shot(page, "02-setup-timed");
    await page.reload(); await page.waitForSelector("#start");
    ok((await page.locator("[data-clock='15+10']").getAttribute("aria-pressed")) === "true", "重新載入：記住「15 分鐘 + 每步加 10 秒」");
    await page.locator("[data-clock='none']").click(); await page.locator("#coach-toggle").check();
    ok((await stateOf(page)).playSetup.coach === true && (await stateOf(page)).playSetup.clock === "none", "教練模式已儲存");
    await page.reload(); await page.waitForSelector("#start");
    ok(await page.locator("#coach-toggle").isChecked(), "重新載入：記住教練模式");
    await page.locator("[data-clock='30m']").click();
    ok((await stateOf(page)).playSetup.coach === false && (await stateOf(page)).playSetup.clock === "30m", "改選計時：教練模式自動關閉");
  });

  await scenario(browser, "計時對局（10 分鐘 + 每步加 5 秒）：鐘、加秒、禁用悔棋提示、暫停、離開再繼續", stateWith(() => {}), async page => {
    await page.goto(BASE + "play.html"); await page.waitForSelector("#start");
    await page.locator("[data-clock='10+5']").click(); await startGame(page, 1);
    ok(await page.locator("#clock-opp").count() === 1 && await page.locator("#clock-me").count() === 1, "電腦嘅鐘（棋盤上面）同你嘅鐘（棋盤下面）");
    const rOpp = await page.locator("#clock-opp").boundingBox(), rMe = await page.locator("#clock-me").boundingBox(), rb = await page.locator("cg-board").boundingBox();
    ok(rOpp.y < rb.y && rMe.y > rb.y + rb.height - 2, "電腦鐘喺棋盤上面，玩家鐘喺棋盤下面");
    ok(secs(await clockText(page, "me")) <= 600 && secs(await clockText(page, "me")) > 595, "開局 10:00 → " + await clockText(page, "me"));
    ok((await page.locator("#clock-me").getAttribute("class")).includes("active") && !(await page.locator("#clock-opp").getAttribute("class")).includes("active"), "輪到你：你嘅鐘高亮");
    ok(await page.locator("#undo").isDisabled() && await page.locator("#hint").isDisabled(), "計時對局：悔棋、提示停用（" + (await page.locator("#undo").textContent()) + "）");
    await shot(page, "03-timed-game");
    await turnIs(page, "me");
    await move(page, "e2", "e4"); await turnIs(page, "opp"); await turnIs(page, "me");
    const me = secs(await clockText(page, "me")), opp = secs(await clockText(page, "opp"));
    ok(me > 600 - 4 && me <= 605, "你走完一步加 5 秒：" + await clockText(page, "me"));
    ok(opp > 600 - 6 && opp <= 605, "電腦思考同停頓都有計時，走完加 5 秒：" + await clockText(page, "opp"));
    ok((await page.locator("#clock-me").getAttribute("class")).includes("active"), "輪返你：你嘅鐘高亮");
    // 暫停：轉去其他 App（模擬頁面隱藏）
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForSelector(".dlg-box");
    ok((await page.locator(".dlg-box h3").textContent()).includes("已暫停"), "自動暫停，顯示「已暫停」");
    await shot(page, "04-timed-paused");
    const t1 = secs(await clockText(page, "me")); await page.waitForTimeout(1500); const t2 = secs(await clockText(page, "me"));
    ok(t1 === t2, "暫停期間唔計時（" + t1 + " → " + t2 + "）");
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); });
    await page.locator(".dlg-box button").click(); await page.waitForTimeout(1500);
    ok(secs(await clockText(page, "me")) < t2 - 0.5, "按「繼續」之後再計時");
    // 離開再繼續：剩餘時間保存
    const saved = (await stateOf(page)).play.current;
    ok(saved && saved.clock && saved.clock.id === "10+5" && saved.clock.w > 590000 && saved.clock.b > 590000, "已保存剩餘時間：" + JSON.stringify(saved && saved.clock));
    await page.goto(BASE + "play.html"); await page.waitForSelector("#resume");
    ok((await page.locator("#resume-card").textContent()).includes("10 分鐘 + 每步加 5 秒"), "繼續卡顯示時間設定");
    await page.locator("#resume").click(); await page.waitForSelector(".dlg-box");
    ok((await page.locator(".dlg-box h3").textContent()).includes("已暫停"), "繼續上一局：先顯示「已暫停」");
    const r1 = secs(await clockText(page, "me")), r2 = secs(await clockText(page, "opp"));
    ok(Math.abs(r1 * 1000 - saved.clock[saved.color === "w" ? "w" : "b"]) < 1500 && Math.abs(r2 * 1000 - saved.clock[saved.color === "w" ? "b" : "w"]) < 1500, "雙方剩餘時間恢復（" + r1 + "／" + r2 + " 秒）");
    await shot(page, "05-timed-resume-paused");
    await page.locator(".dlg-box button").click();
  });

  const lowState = (w, b, moves, color) => stateWith(s => { s.play.current = { level: 1, color: color || "w", moves: moves || ["e2e4", "e7e5"], undos: 0, hints: 0, usedUndo: false, usedHint: false, coach: false, clock: { id: "10+5", w, b } }; });
  await scenario(browser, "計時對局：少過 30 秒變紅、少過 10 秒顯示十分之一秒、超時判負", lowState(12500, 600000), async page => {
    await page.goto(BASE + "play.html"); await page.waitForSelector("#resume"); await page.locator("#resume").click(); await page.waitForSelector(".dlg-box");
    ok((await page.locator("#clock-me").getAttribute("class")).includes("low") && !(await page.locator("#clock-me").textContent()).includes("."), "12.5 秒：紅色，未顯示十分之一秒（" + await page.locator("#clock-me").textContent() + "）");
    await page.locator(".dlg-box button").click();
    await page.waitForFunction(() => /^0:0\d\.\d$/.test(document.querySelector("#clock-me").textContent), null, { timeout: 8000 });
    ok((await page.locator("#clock-me").getAttribute("class")).includes("tenths"), "少過 10 秒：顯示十分之一秒（" + await page.locator("#clock-me").textContent() + "）");
    await shot(page, "06-timed-low-tenths");
    await page.waitForSelector("#end-box .btn-row", { timeout: 20000 });
    ok((await page.locator("#fb").textContent()).includes("你輸了") && (await page.locator("#fb").textContent()).includes("你的時間用完了，判負。"), "你超時：判負，原因：" + (await page.locator("#fb .feedback span").textContent()));
    await shot(page, "07-timeout-loss");
    const st = await stateOf(page);
    ok(st.play.recent[0].reason === "timeout" && st.play.recent[0].result === "loss" && st.play.recent[0].clock === "10+5" && st.play.current === null, "已記錄：超時判負、時間設定、清走進行中對局");
    ok(st.play.levels[1].l === 1, "計入勝負（第 1 級負 1 局）");
  });
  await scenario(browser, "計時對局：電腦超時，判你勝出", lowState(600000, 300, ["e2e4"], "w"), async page => {
    await page.goto(BASE + "play.html"); await page.waitForSelector("#resume"); await page.locator("#resume").click(); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button").click();
    await page.waitForSelector("#end-box .btn-row", { timeout: 20000 });
    ok((await page.locator("#fb").textContent()).includes("你贏了") && (await page.locator("#fb").textContent()).includes("電腦的時間用完了，你勝出。"), "電腦超時：" + (await page.locator("#fb .feedback span").textContent()));
    const st = await stateOf(page);
    ok(st.play.recent[0].result === "win" && st.play.recent[0].reason === "timeout" && st.play.levels[1].w === 1 && st.play.levels[1].streak === 1, "計時對局照常計入勝負同連贏（連贏 1）");
  });

  const coachState = stateWith(s => { s.play.current = { level: 1, color: "w", moves: ["e2e4", "e7e5", "d1h5", "b8c6"], undos: 0, hints: 0, usedUndo: false, usedHint: false, coach: true, clock: null }; });
  await scenario(browser, "教練模式：大錯對話框（原因）→ 再想想（唔扣悔棋次數）→ 走好步", coachState, async page => {
    await page.goto(BASE + "play.html"); await page.waitForSelector("#resume"); await page.locator("#resume").click(); await page.waitForSelector("cg-board");
    await turnIs(page, "me");
    await page.waitForTimeout(800);                                      // 等預先計算
    await move(page, "h5", "e5");                                       // 3.Qxe5??（Nxe5 送后）
    await page.waitForSelector(".dlg-box", { timeout: 8000 });
    ok((await page.locator(".dlg-box h3").textContent()) === "這步可能是大錯。", "對話框標題：「這步可能是大錯。」");
    ok((await page.locator(".dlg-box p").textContent()).includes("沒有注意到對方可以吃子"), "原因：" + (await page.locator(".dlg-box p").textContent()));
    ok(!/Qxe5|Nxe5|較好|正確/.test(await page.locator(".dlg-box").textContent()), "唔顯示正確答案");
    ok((await page.locator(".dlg-box button").allTextContents()).join("|") === "再想想|照走", "按鈕：再想想／照走");
    await shot(page, "08-coach-dialog");
    await page.locator(".dlg-box button[data-key='back']").click();
    await page.waitForFunction(() => window.__chessopsPlay.board().game.history().length === 4);
    ok(await page.evaluate(() => window.__chessopsPlay.board().game.turn() === "w" && window.__chessopsPlay.G().undos === 0 && window.__chessopsPlay.G().usedUndo === false), "「再想想」：還原呢步，輪返你，悔棋次數冇扣");
    ok((await page.locator("#undo").textContent()).includes("剩 3"), "悔棋仍然剩 3 次");
    await turnIs(page, "me");
    await mvUci(page, "g1f3");                                           // 好步：唔應該彈出對話框
    await turnIs(page, "opp"); await turnIs(page, "me");
    ok(await page.locator(".dlg-box").count() === 0, "走好步：冇對話框，電腦照常回應");
  });
  await scenario(browser, "教練模式：「照走」繼續；對局完結寫明教練模式、唔計連贏", coachState, async page => {
    await page.goto(BASE + "play.html"); await page.waitForSelector("#resume"); await page.locator("#resume").click(); await page.waitForSelector("cg-board");
    await turnIs(page, "me"); await page.waitForTimeout(800);
    await move(page, "h5", "e5"); await page.waitForSelector(".dlg-box", { timeout: 8000 });
    await page.locator(".dlg-box button[data-key='go']").click();
    await page.waitForFunction(() => window.__chessopsPlay.board().game.history().length >= 6, null, { timeout: 20000 });
    ok(true, "「照走」：電腦繼續回應（棋譜 " + await page.evaluate(() => window.__chessopsPlay.board().game.history().length) + " 步）");
    await turnIs(page, "me");
    await page.locator("#resign").click(); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button[data-key='yes']").click(); await page.waitForSelector("#end-box .btn-row");
    ok(await page.locator("#coach-note").count() === 1 && (await page.locator("#coach-note").textContent()).includes("教練模式對局"), "結果畫面寫明「教練模式對局」");
    ok((await page.locator("#fb").textContent()).includes("教練模式對局"), "結果文字：" + (await page.locator("#fb .feedback span").textContent()));
    const st = await stateOf(page);
    ok(st.play.recent[0].coach === true && st.play.levels[1].l === 1, "照常記錄勝負，並標記教練模式");
    await shot(page, "09-coach-result");
  });

  // 賽後檢討「自己再想一次」：黑方（用戶）2…Nf6?? 錯過 Qh4#，之後仲有幾個錯誤
  const pgnUcis = (() => { const g = new Chess(); "f3 e5 g4 Nf6 d3 d5 e4 dxe4 dxe4 Qxd1+ Kxd1 Nxe4 fxe4 Bb4".split(" ").forEach(x => g.move(x)); return g.history({ verbose: true }).map(uciOf); })();
  const pgn = PLG.buildPgn(Chess, pgnUcis, { playerColor: "b", level: 3, result: "w", date: "2026-11-14", reason: "resign" });
  await scenario(browser, "檢討重試：啱一次、錯一次、兩次錯公佈答案、加入我的謎題、成績、完整檢討", stateWith(s => { s.play.recent = [{ date: "2026-11-14", level: 3, color: "b", result: "loss", reason: "resign", pgn, blunders: null, plies: pgnUcis.length }]; }), async page => {
    await page.goto(BASE + "play.html"); await page.waitForSelector(".recent-row");
    await page.locator(".recent-row button:has-text('檢討')").click();
    await page.waitForSelector("#rt-prog", { timeout: 120000 });
    const n = await page.evaluate(() => window.__chessopsRetry.recs().length);
    ok(n >= 2, "先顯示「自己再想一次」：共 " + n + " 個位置（大錯、錯著）");
    ok((await page.locator("#rt-prog").textContent()).includes("第 1 / " + n + " 題") && (await page.locator("#rt-status").textContent()).includes("找出最好的一步"), "第 1 題：顯示走錯之前嘅局面，唔講答案");
    ok(await page.locator(".cg-shapes line, .cg-shapes path").count() === 0, "冇箭頭（唔即刻講答案）");
    await shot(page, "10-retry-position");
    // 位置 1：先走錯（唔係最佳步）→ 仲有一次機會 → 再走啱
    const it0 = await page.evaluate(() => window.__chessopsRetry.item());
    const wrong0 = await page.evaluate(() => { const b = window.__chessopsRetry.board.game, best = window.__chessopsRetry.item().bestUci; const m = b.moves({ verbose: true }).filter(x => x.from + x.to + (x.promotion || "") !== best && !x.captured && x.piece === "p")[0] || b.moves({ verbose: true }).find(x => x.from + x.to !== best); return m.from + m.to + (m.promotion || ""); });
    await mvUci(page, wrong0);
    await page.waitForFunction(() => /還有一次機會|不是最好|沒有保持將死/.test(document.querySelector("#fb").textContent), null, { timeout: 15000 });
    ok((await page.locator("#rt-tries").textContent()).includes("還有 1 次機會") && await page.locator(".cg-shapes line, .cg-shapes path").count() === 0, "走錯一次：仲有 1 次機會，仍然冇箭頭／答案");
    await shot(page, "11-retry-wrong-once");
    await mvUci(page, it0.bestUci);
    await page.waitForSelector("#fb .feedback.ok", { timeout: 15000 });
    ok(await page.locator("#rt-next").isVisible(), "第 2 次走啱：答對，出現「下一題」");
    await shot(page, "12-retry-correct");
    await page.locator("#rt-next").click();
    // 位置 2：兩次都錯 → 公佈答案
    if (n >= 2) {
      await page.waitForFunction(() => window.__chessopsRetry.recs().length >= 2 && document.querySelector("#rt-prog").textContent.includes("第 2 /"), null, { timeout: 10000 });
      for (let k = 0; k < 2; k++) {
        const w = await page.evaluate(() => { const b = window.__chessopsRetry.board.game, best = window.__chessopsRetry.item().bestUci; const ms = b.moves({ verbose: true }).filter(x => x.from + x.to + (x.promotion || "") !== best); const pick = ms.find(x => x.piece === "k") || ms.find(x => x.piece === "p") || ms[0]; return pick.from + pick.to + (pick.promotion || ""); });
        await mvUci(page, w); await page.waitForTimeout(1200);
        await page.waitForFunction(() => document.querySelector("#rt-tries").textContent.length > 0 && !document.querySelector("#rt-status").textContent.includes("正在檢查"), null, { timeout: 15000 });
        if (await page.locator("#fb .feedback.ok").count()) break;
      }
      const revealed = await page.locator("#rt-add").isVisible();
      if (revealed) {
        ok((await page.locator(".cg-shapes line, .cg-shapes path").count()) > 0 && (await page.locator("#fb").textContent()).includes("較好的走法"), "兩次都錯：用箭頭同說明公佈較好走法");
        await shot(page, "13-retry-reveal");
        await page.locator("#rt-add").click(); await page.waitForSelector("#fb .feedback.ok");
        ok((await stateOf(page)).mygames.puzzles.length === 1, "加入我的謎題（現在 " + (await stateOf(page)).mygames.puzzles.length + " 題）");
      } else console.log("  （第 2 題試走剛好被判為接近最佳，跳過公佈答案檢查）");
      await page.locator("#rt-next").click();
    }
    // 其餘位置：跳過
    for (let k = 2; k < n; k++) { await page.waitForSelector("#rt-skip"); await page.locator("#rt-skip").click(); }
    await page.waitForSelector("#rt-score", { timeout: 15000 });
    const sc = await page.locator("#rt-score").textContent();
    ok(/^重試成績：\d+ \/ \d+$/.test(sc.trim()) && sc.trim().endsWith("/ " + n), "成績畫面：" + sc.trim());
    await shot(page, "14-retry-score");
    await page.locator("#rt-to-review").click(); await page.waitForSelector("#rv-summary");
    ok(await page.locator(".rev-item").count() >= 1, "之後去完整檢討清單（功能保留）");
    await page.locator(".rev-item").first().click(); await page.waitForSelector("#rv-pos-text"); ok(true, "完整檢討嘅局面頁仍然可用");
  });

  await browser.close();
  console.log(errors.length ? "\nconsole 錯誤：\n" + errors.join("\n") : "\n沒有 console 錯誤");
  process.exit(failed || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
