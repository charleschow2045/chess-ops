/*
 * 第 13 階段流程測試（Playwright，真滑鼠，820×1180）：截圖到 docs/stage13-shots/
 *  - 開局列表分組同每組已掌握數目；10 條新路線逐條走完；「也可以」同走錯
 *  - 綜合練習：未學過時停用；一輪 5 條、正確率、每日任務「小練習」、唔改路線紀錄
 *  - 模擬比賽：比賽中升級／降級唔彈對話框，總結畫面先顯示；普通對局照舊彈
 * 用法同 tools/shots12.js（先 node tools/serve.js 8123；NODE_PATH 指向 playwright-core）。
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "..");
const State = require(path.join(ROOT, "js/state.js"));
const TS = require(path.join(ROOT, "js/tournament-sim.js"));
const OPEN = require(path.join(ROOT, "data/openings.js"));
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));

const BASE = process.env.BASE || "http://localhost:8123/";
const OUT = process.env.OUT || path.resolve(__dirname, "../docs/stage13-shots");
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
const ucisOf = r => { const g = new Chess(); return r.moves.map(s => { const m = g.move(s); return m.from + m.to + (m.promotion || ""); }); };
const routeById = id => OPEN.ROUTES.find(r => r.id === id);
const isMine = (r, i) => (i % 2 === 0) === (r.side === "w");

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
/* 走完目前呢條路線（只走學習者嘅步）。wrongFirst＝第一個學習者步先故意走錯一次 */
async function walk(page, route, wrongFirst) {
  const ucis = ucisOf(route);
  let wrong = !!wrongFirst, mine = 0;
  for (let i = 0; i < ucis.length; i++) {
    if (!isMine(route, i)) continue;
    await turnIs(page, "me"); await page.waitForTimeout(150);
    if (wrong) {
      await mvUci(page, route.side === "w" ? "h2h3" : "h7h6");
      await page.waitForSelector("#retry:not(.hidden)"); await page.locator("#retry").click(); await page.waitForTimeout(300);
      wrong = false;
    }
    await mvUci(page, ucis[i]); mine++;
    await page.waitForTimeout(150);
  }
  return mine;
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER === "chrome" ? "chrome" : "msedge" });

  await scenario(browser, "開局列表：7 組、16 條路線、每組已掌握數目；綜合練習未學過時停用", stateWith(() => {}), async page => {
    await page.goto(BASE + "openings.html"); await page.waitForSelector("[data-route]");
    const titles = await page.locator(".grp-title").allTextContents();
    ok(titles.length === 7 && titles[0].startsWith("白方：對 1…e5") && titles[6].startsWith("黑方：對 1.d4"), "7 組：" + titles.join("／"));
    ok((await page.locator(".grp-count").allTextContents()).join("|") === [3, 2, 1, 1, 1, 5, 3].map(n => "已掌握 0 / " + n).join("|"), "每組已掌握 0 / N");
    ok(await page.locator("[data-route]").count() === 16 && (await page.locator("#mastered").textContent()) === "0 / 16", "16 條路線；0 / 16");
    ok(await page.locator("#mix-tile").isDisabled() && (await page.locator("#mix-tile").textContent()).includes("先完成最少一條路線"), "綜合練習停用並說明原因");
    await shot(page, "01-openings-groups");
    await page.locator("[data-group='b-e4']").scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector("[data-group='b-e4']").scrollIntoView());
    await shot(page, "02-openings-black-groups");
  });

  await scenario(browser, "10 條新路線：逐條用滑鼠走完，全部「全對」", stateWith(() => {}), async page => {
    const added = OPEN.ROUTES.slice(6);
    for (const r of added) {
      await page.goto(BASE + "openings.html"); await page.waitForSelector("[data-route='" + r.id + "']");
      await page.locator("[data-route='" + r.id + "']").click(); await page.waitForSelector("cg-board");
      await walk(page, r);
      await page.waitForSelector("#again", { timeout: 20000 });
      const st = await stateOf(page), logged = await page.locator("#route-log > div").count();
      ok(st.openings.routes[r.id].runs === 1 && st.openings.routes[r.id].streak === 1 && logged === r.moves.length, r.title + "：走完 " + logged + " 步、全對");
      if (r.id === "w-alapin-main") await shot(page, "03-alapin-done");
      if (r.id === "b-qgd") await shot(page, "04-qgd-done");
    }
  });

  await scenario(browser, "新路線：「也可以」走法唔當錯；走錯顯示正確走法", stateWith(() => {}), async page => {
    const r = routeById("b-scotch");
    await page.goto(BASE + "openings.html"); await page.waitForSelector("[data-route='b-scotch']");
    await page.locator("[data-route='b-scotch']").click(); await page.waitForSelector("cg-board");
    await turnIs(page, "me"); await page.waitForTimeout(300);
    await mvUci(page, "e7e5"); await page.waitForTimeout(300); await turnIs(page, "me"); await page.waitForTimeout(300);
    const alt = r.alts["3"][0];
    await mvUci(page, alt.uci); await page.waitForSelector("#fb .feedback");
    ok((await page.locator("#fb").textContent()).includes("也可以！") && (await page.locator("#mistakes").textContent()) === "走錯 0 次", "走 " + alt.san + "：也可以，唔計錯");
    await shot(page, "05-alt-move");
    await page.waitForTimeout(400); await mvUci(page, "h7h6"); await page.waitForSelector("#retry:not(.hidden)");
    ok((await page.locator("#fb").textContent()).includes("這條路線的下一步是 Nc6") && (await page.locator("#mistakes").textContent()) === "走錯 1 次", "走錯：顯示正確走法 Nc6");
    await shot(page, "06-wrong-move");
  });

  await scenario(browser, "分組已掌握數目跟紀錄更新", stateWith(s => { ["b-qgd", "b-london", "w-italian"].forEach(id => { s.openings.routes[id] = { streak: 3, mastered: true, runs: 3 }; }); }), async page => {
    await page.goto(BASE + "openings.html"); await page.waitForSelector("[data-route]");
    ok((await page.locator("[data-group='b-d4'] .grp-count").textContent()) === "已掌握 2 / 3", "黑方對 1.d4：2 / 3");
    ok((await page.locator("[data-group='w-e5'] .grp-count").textContent()) === "已掌握 1 / 3" && (await page.locator("#mastered").textContent()) === "3 / 16", "白方對 1…e5：1 / 3；合共 3 / 16");
    await page.goto(BASE); await page.waitForSelector("#modules .mod");
    ok((await page.locator("a.mod[href='openings.html']").textContent()).includes("已掌握 3 / 16 條路線"), "首頁顯示 3 / 16");
  });

  const learned = ["w-italian", "w-french-exchange", "b-london"];
  await scenario(browser, "綜合練習：一輪 5 條（第一條故意走錯一次）→ 正確率、紀錄、每日任務", stateWith(s => { learned.forEach(id => { s.openings.routes[id] = { streak: 1, mastered: false, runs: 1 }; }); }), async page => {
    await page.goto(BASE + "openings.html"); await page.waitForSelector("#mix-tile");
    ok(!(await page.locator("#mix-tile").isDisabled()) && (await page.locator("#mix-tile").textContent()).includes("學過的 3 條路線"), "學過 3 條：可以開始");
    await page.locator("#mix-tile").click(); await page.waitForSelector("cg-board");
    const ids = await page.evaluate(() => window.__chessopsMix.list.map(r => r.id));
    ok(ids.length === 5 && ids.every(id => learned.includes(id)) && ids.every((id, i) => i === 0 || id !== ids[i - 1]), "抽 5 條，全部係學過嘅：" + ids.join(", "));
    let total = 0;
    for (let k = 0; k < 5; k++) {
      const head = await page.locator(".q-prog").textContent(), r = routeById(ids[k]);
      ok(head.includes("綜合練習・第 " + (k + 1) + " / 5 條") && !head.includes(r.title), "第 " + (k + 1) + " 條：畫面唔講路線名（" + head + "）");
      if (k === 0) { await turnIs(page, "me"); await shot(page, "07-mix-playing"); }
      total += await walk(page, r, k === 0);
      await page.waitForSelector("#next", { timeout: 20000 });
      ok((await page.locator("#fb").textContent()).includes(r.title), "走完先顯示路線名：" + r.title);
      if (k === 0) await shot(page, "08-mix-route-done");
      await page.locator("#next").click();
    }
    await page.waitForSelector("#mix-score");
    const pct = Math.round((total - 1) / total * 100);
    ok((await page.locator("#mix-score").textContent()) === pct + "%", "正確率 " + pct + "%（" + total + " 步錯 1 步）");
    ok((await page.locator("#mix-detail").textContent()).includes("5 條路線中有 4 條全對"), "4 條全對");
    await shot(page, "09-mix-result");
    const st = await stateOf(page);
    ok(st.openings.mix.rounds === 1 && st.openings.mix.moves === total && st.openings.mix.correct === total - 1 && st.openings.mix.best === pct, "已記錄綜合練習");
    ok(st.daily.days[dateKey()].mini === 1, "每日任務「小練習」+1（一輪計 1 次）");
    ok(learned.every(id => st.openings.routes[id].runs === 1 && st.openings.routes[id].streak === 1), "路線自己嘅紀錄冇變");
    await page.locator("#back-home").click(); await page.waitForSelector("#mix-rec");
    ok((await page.locator("#mix-rec").textContent()).includes("完成 1 輪・上次正確率 " + pct + "%"), "列表顯示綜合練習紀錄");
  });

  await scenario(browser, "綜合練習中途離開：唔記錄", stateWith(s => { s.openings.routes["b-london"] = { streak: 0, mastered: false, runs: 1 }; }), async page => {
    await page.goto(BASE + "openings.html"); await page.locator("#mix-tile").click(); await page.waitForSelector("cg-board");
    await page.locator("#leave").click(); await page.waitForSelector("#mix-tile"); await page.waitForTimeout(1500);
    const st = await stateOf(page);
    ok(st.openings.mix.rounds === 0 && !(st.daily.days && st.daily.days[dateKey()] && st.daily.days[dateKey()].mini), "冇紀錄");
  });

  /* ---------- 模擬比賽級別 ---------- */
  const foolsMate = ["f2f3", "e7e5", "g2g4"];                                    // 輪到黑方：Qh4#
  const ck = { id: "15+5", w: 900000, b: 900000 };
  function seeded(results, firstColor, fn) {
    let ev = TS.newEvent({ clock: "15+5", rounds: 5, startLevel: 3, rng: () => 0.2, date: dateKey() });
    ev.firstColor = firstColor;
    results.forEach(r => { ev = TS.addResult(ev, { result: r, reason: "draw", pgn: "1. e4 e5 2. Nf3 Nc6", plies: 4 }); });
    return stateWith(s => {
      s.playLevel = 3; s.tournament.current = ev;
      s.play.current = { level: TS.levelOf(ev, results.length), color: TS.colorOf(ev, results.length), moves: foolsMate, undos: 0, hints: 0, usedUndo: false, usedHint: false, coach: false, tn: true, clock: ck };
      if (fn) fn(s);
    });
  }
  const noDialog = async page => { await page.waitForTimeout(1500); return (await page.locator(".dlg-box").count()) === 0; };
  const openGame = async page => { await page.goto(BASE + "play.html?tn=1"); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button").click(); await turnIs(page, "me"); };

  await scenario(browser, "模擬比賽中途升級：唔彈對話框，勝負照計", seeded(["draw", "draw"], "b", s => { s.play.levels[3].streak = 2; }), async page => {
    await openGame(page); await mvUci(page, "d8h4"); await page.waitForSelector("#to-standings");
    ok(await noDialog(page), "冇「恭喜升級」對話框");
    const st = await stateOf(page);
    ok(st.playLevel === 4 && st.play.levels[3].w === 1 && st.tournament.current.levelUpTo === 4, "勝負照計、升到第 4 級（已記低）");
    await shot(page, "10-tn-win-no-dialog");
    await page.locator("#to-standings").click(); await page.waitForSelector("#standings");
    ok(await page.locator("#sim-levelup").count() === 0 && (await page.locator(".st-row.next").textContent()).includes("第 4 級"), "未完成：積分表唔顯示升級消息");
  });

  await scenario(browser, "模擬比賽最後一輪升級：總結畫面顯示「你在比賽中升到第 4 級！」", seeded(["draw", "draw", "draw", "draw"], "b", s => { s.play.levels[3].streak = 2; }), async page => {
    await openGame(page); await mvUci(page, "d8h4"); await page.waitForSelector("#to-standings");
    ok(await noDialog(page), "冇對話框");
    await page.locator("#to-standings").click(); await page.waitForSelector("#sim-levelup");
    ok((await page.locator("#sim-levelup").textContent()).includes("你在比賽中升到第 4 級！"), "總結顯示升級");
    await shot(page, "11-tn-summary-levelup");
  });

  const dropSeed = () => seeded(["draw", "draw", "draw", "draw"], "b", s => { s.play.levels[3].lstreak = 2; });   // 執黑＝輪到自己（否則電腦可能一步將死）
  for (const choice of ["yes", "no"]) {
    await scenario(browser, "模擬比賽連輸：唔彈對話框；總結先問，揀「" + (choice === "yes" ? "降一級" : "保持") + "」", dropSeed(), async page => {
      await openGame(page); await page.locator("#resign").click(); await page.waitForSelector(".dlg-box"); await page.locator(".dlg-box button[data-key='yes']").click(); await page.waitForSelector("#to-standings");
      ok(await noDialog(page), "認輸之後冇「要不要降一級」對話框");
      await page.locator("#to-standings").click(); await page.waitForSelector("#sim-drop");
      ok((await page.locator("#sim-drop").textContent()).includes("你在第 3 級已經連輸 3 局"), "總結畫面先問");
      if (choice === "yes") await shot(page, "12-tn-summary-drop");
      await page.locator("#sim-drop-" + choice).click(); await page.waitForSelector("#sim-total");
      const st = await stateOf(page);
      ok(await page.locator("#sim-drop").count() === 0, "答完張卡消失");
      if (choice === "yes") ok(st.playLevel === 2, "降到第 2 級");
      else ok(st.playLevel === 3 && st.play.levels[3].lstreak === 0, "保持第 3 級，連輸歸零");
      await page.reload(); await page.waitForSelector("#sim-total");
      ok(await page.locator("#sim-drop").count() === 0, "重新載入唔會再問");
    });
  }

  await scenario(browser, "普通對局：升級照舊彈對話框", stateWith(s => { s.playLevel = 3; s.play.levels[3].streak = 2; s.play.current = { level: 3, color: "b", moves: foolsMate, undos: 0, hints: 0, usedUndo: false, usedHint: false, coach: false, tn: false }; }), async page => {
    await page.goto(BASE + "play.html"); await page.locator("#resume").click(); await turnIs(page, "me");
    await mvUci(page, "d8h4"); await page.waitForSelector(".dlg-box", { timeout: 10000 });
    ok((await page.locator(".dlg-box h3").textContent()).includes("恭喜升級"), "彈「恭喜升級！」");
  });

  await browser.close();
  ok(errors.length === 0, "冇 console error" + (errors.length ? "：" + errors.slice(0, 4).join(" | ") : ""));
  console.log(failed ? "\n失敗 " + failed + " 項" : "\n全部通過");
  process.exit(failed ? 1 : 0);
})();
