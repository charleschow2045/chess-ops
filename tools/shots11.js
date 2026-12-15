/*
 * 第 11 階段流程測試（Playwright，真滑鼠，820×1180）：截圖到 docs/stage11-shots/
 *  - 首頁「比賽準備」入口（真數字）；比賽準備首頁三部分
 *  - 比賽規則：說明卡、小測一組（答對 4、答錯 1）、最佳成績、重做、計入小練習
 *  - 讀譜：初級（走錯一步即時提示＋箭頭）、高級（有消除歧義、升變）；成績、計入小練習
 *  - 記譜：選擇（4 選 1，錯誤選項確實錯）、鍵盤（標準寫法、省略 x／+ 都算對、漏消除歧義算錯）；成績
 * 用法同 tools/shots10.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage11-shots");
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
  if (u.length > 4 && await page.locator(".promo-list button").count()) { await page.locator(".promo-list button").nth("qrbn".indexOf(u[4])).click(); await page.waitForTimeout(250); }
};
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + ".png") }); console.log("  📷 " + name + ".png"); }
const stateOf = page => page.evaluate(() => JSON.parse(localStorage.getItem("chessops_state") || "{}"));
const dateKey = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const keysOf = san => { const m = /^(O-O-O|O-O)(.*)$/.exec(san); return m ? [m[1]].concat(m[2].split("")) : san.split(""); };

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

/* 讀譜一輪：wrongAt＝第幾步故意走錯（-1 唔走錯）；回傳見過嘅 SAN */
async function playRead(page, wrongAt) {
  const sans = [];
  for (let k = 0; k < 10; k++) {
    const want = await page.evaluate(() => window.__chessopsNotation.expected());
    sans.push(await page.evaluate(() => window.__chessopsNotation.san()));
    ok((await page.locator("#status").textContent()).includes(sans[k]), "第 " + (k + 1) + " 步：狀態行顯示要走 " + sans[k]);
    if (k === wrongAt) {
      const wrong = await page.evaluate(w => { const g = window.__chessopsNotation.board.game; const m = g.moves({ verbose: true }).find(x => x.from + x.to + (x.promotion || "") !== w && !x.promotion); return m.from + m.to; }, want);
      await mvUci(page, wrong);
      await page.waitForSelector("#fb .feedback.bad");
      ok((await page.locator("#fb").textContent()).includes("應該走 " + sans[k]) && await page.locator(".cg-shapes line, .cg-shapes path").count() >= 1, "走錯：即時提示並用綠色箭頭顯示正確走法 " + sans[k]);
      await shot(page, "07-read-wrong");
    }
    await mvUci(page, want);
    await page.waitForTimeout(150);
  }
  return sans;
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });
  const fresh = stateWith(() => {});

  await scenario(browser, "首頁入口同比賽準備首頁", fresh, async page => {
    await page.goto(BASE); await page.waitForSelector("#modules .mod");
    const t = (await page.locator("#modules a[href='tournament.html']").textContent()).replace(/\s+/g, " ");
    ok(t.includes("比賽準備") && t.includes("比賽規則、讀譜、記譜"), "首頁有「比賽準備」入口：" + t);
    ok(await page.locator("#modules a.mod").count() === 10, "首頁 10 個模組");
    await shot(page, "01-home");
    await page.locator("#modules a[href='tournament.html']").click(); await page.waitForSelector("#go-rules");
    ok(await page.locator("#go-rules").count() + await page.locator("#go-read").count() + await page.locator("#go-write").count() === 3, "三部分：比賽規則、讀譜、記譜");
    ok((await page.locator("#go-rules").textContent()).includes("小測最佳 0 / 27"), "比賽規則：小測最佳 0 / 27");
    await shot(page, "02-tournament-home");
  });

  await scenario(browser, "比賽規則：說明卡、小測（答對 4 錯 1）、最佳成績、重做", fresh, async page => {
    await page.goto(BASE + "tournament.html"); await page.locator("#go-rules").click(); await page.waitForSelector("[data-card]");
    ok(await page.locator("[data-card]").count() === 5, "5 張說明卡");
    ok((await page.locator("[data-card='draw']").textContent()).includes("chess.com"), "和棋說明卡講明同 App／chess.com 自動判和不同");
    ok(await page.locator("[data-group]").count() === 5, "5 組小測");
    await shot(page, "03-rules-cards");
    await page.locator("[data-group='touch']").click(); await page.waitForSelector("#rule-q");
    for (let i = 0; i < 5; i++) {
      const ans = await page.evaluate(() => window.__chessopsRules.answer());
      const n = await page.locator(".opt-btn").count();
      const pick = i === 1 ? (ans + 1) % n : ans;
      if (i === 0) await shot(page, "04-rules-question");
      await page.locator("#opt-" + pick).click(); await page.waitForSelector("#fb .feedback");
      ok((await page.locator("#fb").textContent()).length > 10, "第 " + (i + 1) + " 題：顯示解釋");
      if (i === 1) { ok(await page.locator("#fb .feedback.bad").count() === 1 && (await page.locator("#fb").textContent()).includes("答案是"), "答錯：講出答案同解釋"); await shot(page, "05-rules-wrong"); }
      await page.locator("#next").click();
    }
    await page.waitForSelector("#rules-score");
    ok((await page.locator("#rules-score").textContent()) === "4 / 5", "結果 4 / 5");
    let st = await stateOf(page);
    ok(st.records["rules-touch"].best === 4 && st.records["rules-touch"].plays === 1 && st.daily.days[dateKey()].mini === 1, "最佳成績 4、計入小練習");
    await shot(page, "06-rules-result");
    await page.locator("#again").click(); await page.waitForSelector("#rule-q");
    for (let i = 0; i < 5; i++) { const ans = await page.evaluate(() => window.__chessopsRules.answer()); await page.locator("#opt-" + ans).click(); await page.locator("#next").click(); }
    await page.waitForSelector("#rules-score");
    st = await stateOf(page);
    ok((await page.locator("#rules-best").textContent()).includes("新紀錄") && st.records["rules-touch"].best === 5 && st.records["rules-touch"].plays === 2, "重做 5 / 5：新紀錄");
  });

  await scenario(browser, "讀譜：初級（走錯即時提示）同高級（消除歧義、升變）", fresh, async page => {
    await page.goto(BASE + "tournament.html"); await page.locator("#go-read").click(); await page.waitForSelector("[data-level]");
    await page.locator("[data-level='1']").click(); await page.waitForSelector("#nota");
    const sans = await playRead(page, 2);
    ok(sans.every(s => !/[x+#=]|O-O/.test(s)), "初級：全部係普通走法：" + sans.join(" "));
    await page.waitForSelector("#n-score");
    ok((await page.locator("#n-score").textContent()) === "9 / 10", "初級結果 9 / 10（走錯一步）");
    let st = await stateOf(page);
    ok(st.records["read-1"].best === 9 && st.daily.days[dateKey()].mini === 1, "成績已儲存，計入小練習");
    await page.locator("#to-levels").click(); await page.locator("[data-level='3']").click(); await page.waitForSelector("#nota");
    const parts = await page.evaluate(() => window.__chessopsNotation.parts().map(p => ({ sans: p.seg.sans.slice(0, p.count) })));
    const all = [].concat(...parts.map(p => p.sans));
    ok(all.length === 10 && all.some(s => /=/.test(s)) && all.some(s => /^[KQRBN][a-h1-8]{1,2}x?[a-h][1-8]/.test(s)), "高級：10 步之中有升變同消除歧義：" + all.join(" "));
    await shot(page, "08-read-advanced");
    await playRead(page, -1);
    await page.waitForSelector("#n-score");
    ok((await page.locator("#n-score").textContent()) === "10 / 10", "高級全對 10 / 10");
  });

  await scenario(browser, "記譜（選擇）：4 個選項、錯誤選項確實錯、答錯顯示標準寫法", fresh, async page => {
    await page.goto(BASE + "tournament.html"); await page.locator("#go-write").click(); await page.waitForSelector("[data-mode]");
    await page.locator("[data-mode='choice']").click(); await page.locator("[data-level='2']").click(); await page.waitForSelector("#answer-box button");
    for (let k = 0; k < 10; k++) {
      await page.waitForSelector("#answer-box button");
      const info = await page.evaluate(() => ({ a: window.__chessopsWrite.answer(), o: window.__chessopsWrite.options() }));
      if (k === 0) { ok(info.o.length === 4 && new Set(info.o).size === 4 && info.o.includes(info.a), "4 個不同選項：" + info.o.join(" ")); await page.waitForTimeout(900); await shot(page, "09-write-choice"); }
      const pick = k === 3 ? info.o.find(x => x !== info.a) : info.a;
      await page.locator("#answer-box button[data-san='" + pick + "']").click();
      await page.waitForSelector("#fb .feedback");
      if (k === 3) { ok(await page.locator("#fb .feedback.bad").count() === 1 && (await page.locator("#fb").textContent()).includes("標準寫法：" + info.a), "答錯：顯示原因同標準寫法 " + info.a); await shot(page, "10-write-choice-wrong"); }
      await page.locator("#next").click();
    }
    await page.waitForSelector("#n-score");
    ok((await page.locator("#n-score").textContent()) === "9 / 10", "選擇模式 9 / 10");
    const st = await stateOf(page);
    ok(st.records["write-choice-2"].best === 9, "成績 write-choice-2 = 9");
  });

  await scenario(browser, "記譜（鍵盤）：標準寫法、省略 x／+ 都算對、漏消除歧義算錯", fresh, async page => {
    await page.goto(BASE + "tournament.html"); await page.locator("#go-write").click(); await page.waitForSelector("[data-mode]");
    await page.locator("[data-mode='keys']").click(); await page.locator("[data-level='3']").click(); await page.waitForSelector("#kbd");
    const keys = await page.locator(".kbd-key").evaluateAll(bs => bs.map(b => b.dataset.key));
    ok(keys.length === 28 && ["K", "Q", "R", "B", "N", "a", "h", "1", "8", "x", "+", "#", "=", "O-O", "O-O-O", "⌫"].every(k => keys.includes(k)), "記譜鍵盤 28 個鍵（K Q R B N、a–h、1–8、x + # = O-O O-O-O 刪除）");
    let wrongDone = false, omitDone = false, correct = 0;
    for (let k = 0; k < 10; k++) {
      await page.waitForSelector("#kbd");
      const d = await page.evaluate(() => window.__chessopsWrite.d);
      let text = d.san, expectOk = true, why = "標準寫法";
      if (!wrongDone && /^[KQRBN][a-h1-8]{1,2}x?[a-h][1-8]/.test(d.san)) { text = d.san[0] + d.san.replace(/^[KQRBN][a-h1-8]{1,2}(x?[a-h][1-8].*)$/, "$1"); expectOk = false; why = "漏寫消除歧義"; wrongDone = true; }
      else if (!omitDone && /[x+#]/.test(d.san) && d.piece !== "p") { text = d.san.replace(/x/, "").replace(/[+#]$/, ""); why = "省略 x／+"; omitDone = true; }
      // 用畫面上嘅鍵輸入（第一個字輸錯再刪除，測試刪除鍵）
      await page.locator(".kbd-key[data-key='a']").click(); await page.locator(".kbd-key[data-key='⌫']").click();
      for (const key of keysOf(text)) await page.locator(".kbd-key[data-key='" + key + "']").click();
      ok((await page.locator("#kbd-display").textContent()) === text, "輸入顯示 " + text);
      await page.locator("#kbd-ok").click(); await page.waitForSelector("#fb .feedback");
      const good = await page.locator("#fb .feedback.ok").count() === 1;
      ok(good === expectOk, why + "：" + text + "（標準 " + d.san + "）→ " + (good ? "對" : "錯") + "；" + (await page.locator("#fb").textContent()).replace(/\s+/g, " ").slice(0, 80));
      if (good) correct++;
      if (why === "漏寫消除歧義") await shot(page, "11-write-keys-disambig-wrong");
      if (why === "省略 x／+") await shot(page, "12-write-keys-omit-ok");
      await page.locator("#next").click();
    }
    await page.waitForSelector("#n-score");
    ok(wrongDone, "這輪有消除歧義嘅題目（高級）");
    ok((await page.locator("#n-score").textContent()) === correct + " / 10", "鍵盤模式 " + correct + " / 10");
    await shot(page, "13-write-result");
    const st = await stateOf(page);
    ok(st.records["write-keys-3"].best === correct && st.daily.days[dateKey()].mini === 1, "成績同小練習");
    await page.goto(BASE); await page.waitForSelector("#modules .mod");
    ok((await page.locator("#modules a[href='tournament.html']").textContent()).includes("記譜 1 次"), "首頁入口：記譜 1 次（真數字）");
  });

  await browser.close();
  console.log(errors.length ? "\nconsole 錯誤：\n" + errors.join("\n") : "\n沒有 console 錯誤");
  console.log(failed ? "\n失敗 " + failed + " 項" : "\n全部通過");
  process.exit(failed || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
