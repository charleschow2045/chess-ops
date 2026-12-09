/*
 * 第 12 階段流程測試（Playwright，真滑鼠，820×1180）：截圖到 docs/stage12-shots/
 *  - 修正：違例組 7 題（新增 A.5 兩題）、說明卡新一點、畫面冇條文編號；記譜：多餘消除歧義當啱＋提示、升變標準寫法 e8Q；棋鐘新增兩個時間設定
 *  - 模擬比賽：設定（預設 15+5、7 輪）、開始、積分表、對手級別升降、黑白輪流、計時對局（冇悔棋／提示）、中途離開再繼續、
 *    申請和棋掣（三次重複）、五次重複自動和棋、完成後總結同最近紀錄
 *  可以用測試專用短時限同快速結果：用預先寫好嘅儲存狀態（進行中嘅對局、已完成嘅輪次），認輸／一步將死／申請和棋快速結束一局。
 * 用法同 tools/shots11.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));
const TS = require(path.join(ROOT, "js/tournament-sim.js"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage12-shots");
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
let failed = 0;
function ok(cond, msg) { if (!cond) { failed++; console.log("  ✗ " + msg); } else console.log("  ✓ " + msg); }
const stateWith = fn => { const s = State.defaultState(); s.settings.computerSpeed = "fast"; s.onboarding.welcomed = true; fn(s); return State.normalizeState(s); };
async function rect(page) { await page.locator("cg-board").scrollIntoViewIfNeeded(); return page.evaluate(() => { const b = document.querySelector("cg-board").getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, flipped: !!document.querySelector(".orientation-black") }; }); }
async function pt(page, sq) { const r = await rect(page), f = "abcdefgh".indexOf(sq[0]), rk = Number(sq[1]) - 1, s = r.w / 8; const col = r.flipped ? 7 - f : f, row = r.flipped ? rk : 7 - rk; return { x: r.x + (col + 0.5) * s, y: r.y + (row + 0.5) * s }; }
async function clickSq(page, sq) { const p = await pt(page, sq); await page.mouse.click(p.x, p.y); await page.waitForTimeout(80); }
const mvUci = async (page, u) => { await clickSq(page, u.slice(0, 2)); await clickSq(page, u.slice(2, 4)); };
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + ".png") }); console.log("  📷 " + name + ".png"); }
const stateOf = page => page.evaluate(() => JSON.parse(localStorage.getItem("chessops_state") || "{}"));
const turnIs = (page, who, t) => page.waitForFunction(w => { const s = document.querySelector("#status"); return s && s.dataset.turn === w; }, who, { timeout: t || 30000 });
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
/* 預先寫好嘅一場比賽：results＝已完成各輪嘅結果；ev.date＝今日 */
function seedEvent(over) {
  let ev = TS.newEvent({ clock: "15+5", rounds: 5, startLevel: 3, rng: () => 0.2, date: dateKey() });        // firstColor = "w"
  ev = Object.assign(ev, over.ev || {});
  (over.results || []).forEach(r => { ev = TS.addResult(ev, { result: r, reason: r === "draw" ? "threefold" : r === "win" ? "checkmate" : "resign", pgn: "1. e4 e5 2. Nf3 Nc6", plies: 4 }); });
  return ev;
}
const ck = (w, b) => ({ id: "15+5", w: w || 900000, b: b || 900000 });

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });
  const fresh = stateWith(() => {});

  await scenario(browser, "修正：違例組 7 題、A.5 說明同新題；畫面冇條文編號；記譜多餘消除歧義當啱；升變標準寫法；棋鐘新時間設定", fresh, async page => {
    await page.goto(BASE + "tournament.html"); await page.locator("#go-rules").click(); await page.waitForSelector("[data-card]");
    ok((await page.locator("[data-card='illegal'] li").count()) === 5 && (await page.locator("[data-card='illegal']").textContent()).includes("在自己走下一步之前舉手告訴裁判"), "違例組說明卡有 A.5 新一點（共 5 點）");
    ok((await page.locator("[data-group='illegal']").textContent()).includes("（7 題）"), "違例組 7 題");
    await page.locator("[data-group='illegal']").click(); await page.waitForSelector("#rule-q");
    const texts = [];
    for (let i = 0; i < 7; i++) {
      const q = await page.locator("#rule-q").textContent(); texts.push(q);
      const ans = await page.evaluate(() => window.__chessopsRules.answer()); await page.locator("#opt-" + ans).click(); await page.waitForSelector("#fb .feedback");
      const fbText = await page.locator("#fb").textContent();
      ok(!/第\s*\d+\s*條|附錄|條文/.test(q + fbText), "第 " + (i + 1) + " 題畫面冇條文編號");
      if (/快棋比賽中，你第一次完成違例走法/.test(q)) ok(fbText.includes("快棋比賽中，違例走法的處罰改為 1 分鐘，不是 2 分鐘。"), "A.3 題解釋已改：" + fbText.replace(/\s+/g, " ").slice(0, 60));
      await page.locator("#next").click();
    }
    ok(texts.some(t => t.includes("你已經走了下一步，還可以提出嗎")) && texts.some(t => t.includes("你還沒有走下一步")), "兩條 A.5 新題都出現");
    await page.waitForSelector("#rules-score"); ok((await page.locator("#rules-score").textContent()) === "7 / 7", "違例組全對 7 / 7");
    await shot(page, "01-rules-illegal-7");
    // 首頁顯示 / 27
    await page.goto(BASE + "tournament.html"); await page.waitForSelector("#go-rules");
    ok((await page.locator("#go-rules").textContent()).includes("小測最佳 7 / 27"), "比賽規則：小測最佳 7 / 27");
    // 棋鐘新時間設定
    await page.goto(BASE + "play.html"); await page.waitForSelector("[data-clock]");
    const labels = await page.locator("[data-clock]").allTextContents();
    ok(labels.length === 6 && labels.includes("15 分鐘 + 每步加 5 秒（全港校際快棋賽）") && labels.includes("50 分鐘 + 每步加 10 秒（香港青少年錦標賽）"), "棋鐘 6 個時間設定：" + labels.join("｜"));
    await page.locator("[data-clock='50+10']").click(); await page.locator("#start").click(); await page.waitForSelector("cg-board");
    await page.waitForFunction(() => /^50:00|^49:5/.test(document.querySelector("#clock-me").textContent), null, { timeout: 5000 });
    ok(true, "50+10：開局 " + await page.locator("#clock-me").textContent());
    await shot(page, "02-clock-50-10");
  });

  await scenario(browser, "記譜（鍵盤）：多餘消除歧義當啱＋提示；升變 e8Q／e8=Q 都啱，標準寫法 e8Q 並提示 chess.com 寫法", fresh, async page => {
    await page.goto(BASE + "tournament.html"); await page.locator("#go-write").click(); await page.locator("[data-mode='keys']").click(); await page.locator("[data-level='3']").click(); await page.waitForSelector("#kbd");
    let doneExtra = false, donePromo = false;
    for (let k = 0; k < 10; k++) {
      await page.waitForSelector("#kbd");
      const d = await page.evaluate(() => window.__chessopsWrite.d);
      let text = d.san, expect = "ok", extra = null;
      if (!doneExtra && /^N[a-h]?[a-h][1-8]$/.test(d.san) && !d.ambig.length) { text = "N" + d.from[0] + d.san.slice(1); extra = d.from[0]; doneExtra = true; }
      else if (!donePromo && d.promotion) { text = d.san.replace("=", ""); donePromo = true; extra = "promo"; }
      const keys = /^(O-O-O|O-O)/.test(text) ? [text.match(/^(O-O-O|O-O)/)[1]].concat(text.replace(/^(O-O-O|O-O)/, "").split("")) : text.split("");
      for (const key of keys) await page.locator(".kbd-key[data-key='" + key + "']").click();
      await page.locator("#kbd-ok").click(); await page.waitForSelector("#fb .feedback");
      const t = await page.locator("#fb").textContent();
      ok(await page.locator("#fb .feedback.ok").count() === 1, "第 " + (k + 1) + " 題：" + text + "（標準 " + (d.promotion ? d.san.replace("=", "") : d.san) + "）→ 對");
      if (extra && extra !== "promo") { ok(t.includes("正確，不過這裡不需要寫 " + extra), "多餘消除歧義：提示「正確，不過這裡不需要寫 " + extra + "」"); await shot(page, "03-write-extra-disambiguation"); }
      if (extra === "promo") { ok(t.includes("標準寫法：" + d.san.replace("=", "")) && t.includes("chess.com 會寫作 " + d.san), "升變：標準寫法 " + d.san.replace("=", "") + "；chess.com 會寫作 " + d.san); await shot(page, "04-write-promotion"); }
      await page.locator("#next").click();
    }
  });

  await scenario(browser, "模擬比賽：設定→開始→認輸→積分表（對手 −1 級、換顏色）；計時對局冇悔棋提示；最近紀錄", stateWith(s => { s.playLevel = 3; }), async page => {
    await page.goto(BASE + "tournament.html"); await page.waitForSelector("#go-sim");
    ok((await page.locator("#go-sim").textContent()).includes("尚未開始"), "比賽準備首頁有「模擬比賽」");
    await page.locator("#go-sim").click(); await page.waitForSelector("#sim-new");
    ok((await page.locator("[data-clock='15+5']").getAttribute("aria-pressed")) === "true" && (await page.locator("[data-rounds='7']").getAttribute("aria-pressed")) === "true", "預設：15+5、7 輪");
    ok((await page.locator("[data-seg='clock'] button").allTextContents()).join("|").includes("50 分鐘") && await page.locator("[data-seg='clock'] button").count() === 3 && await page.locator("[data-seg='rounds'] button").count() === 2, "可揀 50+10 或 10+5；輪數 5 或 7");
    await shot(page, "05-sim-setup");
    await page.locator("[data-rounds='5']").click(); await page.locator("#sim-new").click(); await page.waitForSelector("#sim-start");
    ok((await page.locator("#sim-score").textContent()) === "0 / 5" && (await page.locator(".st-row.next").textContent()).includes("對手 A") && (await page.locator(".st-row.next").textContent()).includes("第 3 級"), "第一輪：對手 A、第 3 級（＝目前電腦級別）");
    const first = await page.evaluate(() => window.__chessopsSim.event().firstColor);
    await shot(page, "06-sim-round1");
    await page.locator("#sim-start").click(); await page.waitForSelector("cg-board");
    ok(await page.locator(".player-row .who").first().textContent() === "對手 A" && (await page.locator(".lvl-badge").textContent()).includes("第 1 / 5 輪・第 3 級"), "對局畫面：對手 A、第 1 / 5 輪、第 3 級");
    ok(await page.locator("#undo").count() === 0 || !(await page.locator("#undo").isVisible()), "冇悔棋掣");
    ok(await page.locator("#hint").count() === 0 || !(await page.locator("#hint").isVisible()), "冇提示掣");
    ok(/^15:0|^14:5/.test(await page.locator("#clock-me").textContent()), "計時 15+5：" + await page.locator("#clock-me").textContent());
    ok(await page.evaluate(f => !!document.querySelector(f === "b" ? ".orientation-black" : ".orientation-white"), first), "第一輪執色：" + first);
    await shot(page, "07-sim-game");
    await page.locator("#resign").click(); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button[data-key='yes']").click(); await page.waitForSelector("#to-standings");
    let st = await stateOf(page);
    ok(st.tournament.current.results.length === 1 && st.tournament.current.results[0].result === "loss" && st.tournament.current.results[0].level === 3, "認輸：記入第 1 輪（負、對手第 3 級）");
    ok(st.play.levels[3].l === 1, "照常計入勝負紀錄（第 3 級負 1 局）");
    ok(st.daily.days[dateKey()].l === 1, "計入每日任務「對電腦下一局」（今日負 1 局）");
    ok(st.playLevel === 3, "對手級別升降唔影響你目前嘅電腦級別（仍然第 3 級）");
    await page.locator("#to-standings").click(); await page.waitForSelector("#standings");
    const row1 = await page.locator(".st-row[data-round='1']:not(.next)").textContent(), nxt = await page.locator(".st-row.next").textContent();
    ok(row1.includes("對手 A") && row1.includes("負") && nxt.includes("對手 B") && nxt.includes("第 2 級"), "積分表：第 1 輪負；下一輪對手 B 降到第 2 級");
    ok(nxt.includes(first === "w" ? "執黑" : "執白"), "第 2 輪顏色對調：" + nxt.replace(/\s+/g, " "));
    ok((await page.locator("#sim-score").textContent()) === "0 / 5" && (await page.locator("#sim-rest").textContent()).includes("休息"), "積分 0 / 5；畫面建議休息一下再開始");
    await shot(page, "08-sim-standings");
    // 中途離開：第 2 輪走一步就離開，返嚟「繼續」
    await page.locator("#sim-start").click(); await page.waitForSelector("cg-board");
    await turnIs(page, "me", 30000).catch(() => {});
    const my = await page.evaluate(() => window.__chessopsPlay.G().color);
    ok(my === (first === "w" ? "b" : "w"), "第 2 輪執色同第 1 輪相反");
    if (my === "w") { await mvUci(page, "e2e4"); await turnIs(page, "opp"); await turnIs(page, "me"); } else { await turnIs(page, "me"); await mvUci(page, "e7e5"); await turnIs(page, "opp"); await turnIs(page, "me"); }
    await page.waitForTimeout(500);
    await page.goto(BASE + "tournament.html#sim"); await page.waitForSelector("#sim-start");
    ok((await page.locator("#sim-start").textContent()).includes("繼續第 2 輪") && (await page.locator("#sim-rest").textContent()).includes("未完成"), "離開後：顯示「繼續第 2 輪」（有一局未完成）");
    await page.locator("#sim-start").click(); await page.waitForSelector(".dlg-box");
    ok((await page.locator(".dlg-box h3").textContent()).includes("已暫停"), "繼續：先顯示「已暫停」（同計時對局一樣）");
    ok((await page.evaluate(() => window.__chessopsPlay.board().game.history().length)) >= 2, "棋步已恢復");
    await shot(page, "09-sim-resume-paused");
  });

  /* 一步將死快速結果：玩家執黑，傻瓜殺（f3 e5 g4 → Qh4#） */
  const foolsMate = ["f2f3", "e7e5", "g2g4"];
  const tnGame = (ev, moves, color, level, clock) => stateWith(s => { s.tournament.current = ev; s.play.current = { level, color, moves, undos: 0, hints: 0, usedUndo: false, usedHint: false, coach: false, tn: true, clock: clock || ck() }; });
  await scenario(browser, "模擬比賽：最後一輪一步將死 → 總結（總分、勝和負、執白執黑、每局大錯）、最近 5 次紀錄", (() => {
    const ev = seedEvent({ results: ["win", "draw", "loss", "win"], ev: { firstColor: "b" } });   // 4 輪：勝、和、負、勝；第 5 輪（index 4）顏色＝firstColor（黑）
    return tnGame(ev, foolsMate, "b", TS.levelOf(ev, 4));
  })(), async page => {
    await page.goto(BASE + "play.html?tn=1"); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button").click(); await turnIs(page, "me");
    ok((await page.locator(".lvl-badge").textContent()).includes("第 5 / 5 輪"), "最後一輪：第 5 / 5 輪");
    await mvUci(page, "d8h4"); await page.waitForSelector("#to-standings");
    ok((await page.locator("#to-standings").textContent()).includes("查看總結") && (await page.locator("#fb").textContent()).includes("你贏了"), "將死對手：你贏了；按鈕「查看總結」");
    let st = await stateOf(page);
    ok(st.tournament.current.results.length === 5 && st.tournament.current.results[4].result === "win", "第 5 輪記入：勝");
    await shot(page, "10-sim-last-win");
    await page.locator("#to-standings").click(); await page.waitForSelector("#sim-total");
    ok((await page.locator("#sim-total").textContent()) === "3.5 / 5", "總分 3.5 / 5（勝、和、負、勝、勝）：" + await page.locator("#sim-total").textContent());
    ok((await page.locator("#sim-wdl").textContent()) === "勝 3・和 1・負 1", "勝和負：" + await page.locator("#sim-wdl").textContent());
    const wt = await page.locator("#sim-white").textContent(), bt = await page.locator("#sim-black").textContent();
    ok(/執白：.* \/ \d 局/.test(wt) && /執黑：.* \/ \d 局/.test(bt), "執白同執黑各自成績：" + wt + "；" + bt);
    ok(await page.locator("#standings .st-row[data-round]").count() === 5 && (await page.locator("#standings .bl").first().textContent()) === "未檢討", "每局大錯數目（未檢討顯示「未檢討」）");
    ok((await page.locator("#sim-blunder-total").textContent()).includes("未檢討"), "大錯合共：" + await page.locator("#sim-blunder-total").textContent());
    await shot(page, "11-sim-summary");
    st = await stateOf(page);
    ok(st.tournament.recent.length === 1 && st.tournament.recent[0].total === 3.5 && st.tournament.recent[0].rounds === 5 && st.tournament.current.finalized === true, "總結已記入最近紀錄（只記一次）");
    await page.reload(); await page.waitForSelector("#sim-total"); st = await stateOf(page);
    ok(st.tournament.recent.length === 1, "重新載入唔會重複記錄");
    await page.locator("#sim-again").click(); await page.waitForSelector("#sim-new");
    ok((await page.locator("[data-recent='0']").textContent()).includes("3.5 / 5"), "設定畫面顯示最近一次 3.5 / 5");
    await page.goto(BASE); await page.waitForSelector("#modules .mod");
    ok((await page.locator("#modules a[href='tournament.html']").textContent()).includes("模擬比賽最近一次 3.5 / 5"), "首頁「比賽準備」卡顯示最近一次模擬比賽成績（真數字）");
    await shot(page, "12-home-card");
  });

  /* 申請和棋：三次重複要自己申請；五次重複自動和 */
  const shuffleMoves = n => { const base = ["g1f3", "g8f6", "f3g1", "f6g8"]; const out = []; for (let i = 0; i < n; i++) out.push(base[i % 4]); return out; };
  await scenario(browser, "模擬比賽：三次重複要自己按「申請和棋」（唔按就繼續下）", tnGame(seedEvent({ results: [], ev: { firstColor: "w" } }), shuffleMoves(8), "w", 3), async page => {
    await page.goto(BASE + "play.html?tn=1"); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button").click(); await turnIs(page, "me");
    ok(await page.locator("#claim-draw").isVisible() && (await page.locator("#claim-draw").textContent()).includes("三次重複"), "同一局面第 3 次出現，輪到你走：出現「申請和棋（三次重複）」");
    ok(await page.locator("#end-box .btn-row").count() === 0, "冇自動判和：比賽仍然繼續");
    await shot(page, "13-sim-claim-draw");
    await page.locator("#claim-draw").click(); await page.waitForSelector("#to-standings");
    ok((await page.locator("#fb").textContent()).includes("和棋") && (await page.locator("#fb").textContent()).includes("你申請和棋"), "按咗先判和：" + (await page.locator("#fb").textContent()).replace(/\s+/g, " ").slice(0, 60));
    const st = await stateOf(page);
    ok(st.tournament.current.results[0].result === "draw" && st.tournament.current.results[0].reason === "threefold", "記入第 1 輪：和（0.5 分）");
    await page.locator("#to-standings").click(); await page.waitForSelector("#standings");
    ok((await page.locator("#sim-score").textContent()) === "0.5 / 5" && (await page.locator(".st-row.next").textContent()).includes("第 3 級"), "積分 0.5 / 5；和棋：下一輪對手級別不變（仍然第 3 級）");
  });
  await scenario(browser, "模擬比賽：唔按申請，繼續走棋，申請掣消失；五次重複自動和棋", tnGame(seedEvent({ results: [], ev: { firstColor: "b" } }), shuffleMoves(15), "b", 3, ck()), async page => {
    await page.goto(BASE + "play.html?tn=1"); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button").click(); await turnIs(page, "me");
    ok(await page.locator("#claim-draw").isVisible(), "第 15 個半步之後：已經三次重複（但未五次），出現申請掣");
    await mvUci(page, "f6g8");                                                      // 第 16 個半步：同一局面第 5 次出現
    await page.waitForSelector("#to-standings");
    ok((await page.locator("#fb").textContent()).includes("五次重複") && (await page.locator("#fb").textContent()).includes("自動和棋"), "第 5 次重複：自動和棋：" + (await page.locator("#fb").textContent()).replace(/\s+/g, " ").slice(0, 70));
    const st = await stateOf(page);
    ok(st.tournament.current.results[0].result === "draw" && st.tournament.current.results[0].reason === "fivefold", "記入：和（五次重複）");
  });

  await browser.close();
  console.log(errors.length ? "\nconsole 錯誤：\n" + errors.join("\n") : "\n沒有 console 錯誤");
  console.log(failed ? "\n失敗 " + failed + " 項" : "\n全部通過");
  process.exit(failed || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
