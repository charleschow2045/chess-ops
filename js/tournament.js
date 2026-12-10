/*
 * 比賽準備（幫學界實體比賽做準備：全港校際快棋賽每方 15 分鐘＋每步 5 秒，用國際棋聯規則）
 *  1. 比賽規則：說明卡＋小測 25 題（5 題一組，可以重做，記錄每組最佳成績）。題目喺 data/tournament-rules.js，逐題對照 FIDE Laws of Chess 2023 原文。
 *  2. 讀譜：App 顯示一串記譜，喺棋盤上逐步走出嚟；走錯即時提示並用箭頭顯示正確走法（要走啱先繼續）。初、中、高三級，每輪 10 步。
 *  4. 模擬比賽（第 12 階段）：模仿學界快棋賽一日 7 輪嘅節奏；每輪一局計時對局喺 play.html?tn=1 進行，邏輯喺 js/tournament-sim.js。
 *  3. 記譜：App 喺棋盤上走一步（有動畫），寫出正確記譜。兩種模式：選擇（4 選 1）、鍵盤（畫面上嘅記譜鍵盤）。判斷規則見 js/notation-logic.js（根據附錄 C 核實）。
 *  - 棋步全部係真實棋步（開局路線、Lichess 謎題），由 tools/build-notation.js 產生 data/notation.js。
 *  - 成績：state.records（rules-<組>、read-<級>、write-<模式>-<級>）；完成一組小測、一輪讀譜或一輪記譜計入每日任務「小練習」。
 *  - 版面：頂部標題行（40px）、狀態行（28px）固定高度，棋盤位置唔會移動；記譜、選項、鍵盤、回饋都喺棋盤下面。
 */
import { createBoard } from "./board.js";
import { Chess } from "../vendor/chess.js/chess.esm.js";

const CO = window.ChessOps;
const { el } = CO.Util;
const ST = CO.State, NL = CO.NotationLogic, TR = CO.TournamentRules;
const stage = document.getElementById("stage");
const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const SEGS = { 1: CO.NotationData[1].map(NL.parseSeg), 2: CO.NotationData[2].map(NL.parseSeg), 3: CO.NotationData[3].map(NL.parseSeg) };
let currentBoard = null;
function clearStage() { if (currentBoard) { try { currentBoard.destroy(); } catch (e) { /* 忽略 */ } currentBoard = null; } stage.textContent = ""; }
const rec = id => ST.loadState().records[id];
const rulesBestTotal = () => TR.GROUPS.reduce((a, g) => a + rec("rules-" + g.id).best, 0);
const plays = ids => ids.reduce((a, id) => a + rec(id).plays, 0);
const head = (title, chips) => el("div", { class: "lesson-head" }, [el("span", { class: "q-prog", id: "t-title", text: title }), el("span", { class: "lesson-steps" }, chips)]);

/* ---------- 首頁 ---------- */
function simLine() {
  const t = ST.loadState().tournament, ev = t.current;
  if (ev) return TS.isFinished(ev) ? "剛完成一場：" + TS.scoreText(TS.totalScore(ev)) + " / " + ev.rounds : "進行中：已完成 " + ev.results.length + " / " + ev.rounds + " 輪（" + TS.scoreText(TS.totalScore(ev)) + " 分）";
  return t.recent.length ? "最近一次：" + TS.scoreText(t.recent[0].total) + " / " + t.recent[0].rounds : "尚未開始";
}
function home() {
  clearStage();
  const readIds = [1, 2, 3].map(NL.readRecordId), writeIds = NL.RECORD_IDS.filter(i => i.startsWith("write-"));
  const tile = (id, title, desc, line, onclick) => el("button", { class: "tile", type: "button", id, style: "width:100%;text-align:left;color:inherit;font:inherit;cursor:pointer;margin-bottom:12px", onclick }, [el("b", { text: title }), el("span", { text: desc }), el("div", { class: "rec", text: line })]);
  stage.append(
    el("div", { class: "card" }, [el("p", { style: "margin:0", text: "準備學界實體比賽：全港校際快棋賽每方 15 分鐘，每步加 5 秒，使用國際棋聯規則。實體比賽和網上下棋有些規則不一樣，先在這裏練習。" })]),
    el("h2", { class: "section-title", text: "三個部分" }),
    tile("go-rules", "比賽規則", "摸子走子、按鐘、違例走法、記譜、和棋：說明卡和小測 " + TR.GROUPS.reduce((a, g) => a + g.questions.length, 0) + " 題", "小測最佳 " + rulesBestTotal() + " / " + TR.GROUPS.reduce((a, g) => a + g.questions.length, 0), rulesHome),
    tile("go-read", "讀譜", "看記譜，在棋盤上走出來（初級、中級、高級）", "完成 " + plays(readIds) + " 次", () => levelPick("read")),
    tile("go-write", "記譜", "看棋盤上的走法，寫出記譜（選擇或鍵盤）", "完成 " + plays(writeIds) + " 次", () => levelPick("write")),
    tile("go-sim", "模擬比賽", "模仿學界快棋賽一日 7 輪的節奏：每輪一個電腦對手、計時、和棋要自己申請", simLine(), simHome));
}

/* ---------- 1. 比賽規則 ---------- */
function rulesHome() {
  clearStage();
  stage.append(el("h2", { class: "section-title", text: "比賽規則說明卡" }));
  TR.GROUPS.forEach(g => stage.append(el("div", { class: "card", style: "margin-bottom:12px", "data-card": g.id }, [el("b", { text: g.title }), el("ul", { class: "pts" }, g.card.map(p => el("li", { text: p })))])));
  stage.append(el("h2", { class: "section-title", text: "小測（每組 5 至 7 題，可以重做）" }),
    el("div", { class: "tile-grid" }, TR.GROUPS.map((g, i) => {
      const r = rec("rules-" + g.id);
      return el("button", { class: "tile", type: "button", "data-group": g.id, style: "text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: () => rulesQuiz(g) }, [
        el("b", { text: "第 " + (i + 1) + " 組：" + g.title + "（" + g.questions.length + " 題）" }), el("span", { text: g.desc }), el("div", { class: "rec", text: r.plays ? "最佳 " + r.best + " / " + g.questions.length + "・完成 " + r.plays + " 次" : "尚未完成" })]);
    })),
    el("div", { class: "btn-row" }, [el("button", { class: "btn", type: "button", id: "back-home", text: "返回比賽準備", onclick: home })]));
}

function rulesQuiz(g) {
  let i = 0, correct = 0;
  function show() {
    clearStage();
    const q = g.questions[i];
    const fb = el("div", { id: "fb", "aria-live": "polite" });
    const next = el("button", { class: "btn primary hidden", type: "button", id: "next", text: i === g.questions.length - 1 ? "看結果" : "下一題 ›" });
    const kind = q.type === "tf" ? "是非題" : q.type === "scene" ? "情境題" : "三選一";
    const btns = q.options.map((o, k) => el("button", { class: "btn opt-btn", type: "button", id: "opt-" + k, text: o, onclick: () => pick(k) }));
    stage.append(head(g.title, [el("span", { class: "chip", text: kind }), el("span", { class: "chip gold", id: "q-prog", text: "第 " + (i + 1) + " / " + g.questions.length + " 題" })]),
      el("div", { class: "card", id: "rule-q" }, [el("p", { style: "margin:0;font-size:19px;font-weight:700;line-height:1.5", text: q.q })]),
      el("div", { class: "opt-list" }, btns), fb, el("div", { class: "btn-row" }, [next]));
    window.__chessopsRules = { answer: () => q.answer };
    function pick(k) {
      if (btns[0].disabled) return;
      const ok = k === q.answer;
      if (ok) correct++;
      btns.forEach((b, j) => { b.disabled = true; b.classList.toggle("right", j === q.answer); b.classList.toggle("wrong", j === k && !ok); });
      CO.Feedback.show(fb, { ok, title: ok ? "答對了！" : "答錯了", text: (ok ? "" : "答案是「" + q.options[q.answer] + "」。") + q.explain });
      next.classList.remove("hidden");
    }
    next.addEventListener("click", () => { i++; window.scrollTo(0, 0); i < g.questions.length ? show() : done(); });
  }
  function done() {
    const id = "rules-" + g.id, before = rec(id).best;
    const r = ST.recordResult(ST.loadState(), id, correct).records[id];
    CO.Activity.log("mini");                                      // 完成一組規則小測：計入每日任務「小練習」
    clearStage();
    stage.append(el("div", { class: "card score-box", id: "rules-result" }, [
      el("div", { class: "muted", text: "比賽規則・" + g.title }),
      el("div", { class: "big", id: "rules-score", text: correct + " / " + g.questions.length }),
      el("p", { class: correct > before ? "stars" : "muted", id: "rules-best", text: (correct > before ? "新紀錄！" : "") + "這一組的最佳成績：" + r.best + " / " + g.questions.length + "・完成 " + r.plays + " 次" })]),
      el("div", { class: "btn-row" }, [
        el("button", { class: "btn primary", type: "button", id: "again", text: "再做一次", onclick: () => rulesQuiz(g) }),
        el("button", { class: "btn", type: "button", id: "to-rules", text: "返回比賽規則", onclick: rulesHome })]));
  }
  show();
}

/* ---------- 揀級別（讀譜、記譜） ---------- */
let writeMode = "choice";
function levelPick(kind) {
  clearStage();
  const isRead = kind === "read";
  stage.append(el("div", { class: "card" }, [el("p", { style: "margin:0", text: isRead ? "App 會顯示一串記譜，請在棋盤上逐步走出來。走錯會即時提示，並用綠色箭頭顯示正確的走法。每輪 10 步。" : "App 會在棋盤上走一步，請寫出這一步的記譜。每輪 10 步。" })]));
  if (!isRead) {
    stage.append(el("h2", { class: "section-title", text: "模式" }),
      el("div", { class: "seg-row" }, [["choice", "選擇（4 選 1）"], ["keys", "鍵盤（自己寫）"]].map(([v, t]) => el("button", { class: "btn", type: "button", "data-mode": v, "aria-pressed": String(writeMode === v), text: t, onclick() { writeMode = v; levelPick(kind); } }))));
  }
  stage.append(el("h2", { class: "section-title", text: "級別" }),
    el("div", { class: "tile-grid" }, NL.LEVELS.map(lv => {
      const id = isRead ? NL.readRecordId(lv) : NL.writeRecordId(writeMode, lv), r = rec(id);
      return el("button", { class: "tile", type: "button", "data-level": lv, style: "text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: () => (isRead ? readRound(lv) : writeRound(lv, writeMode)) }, [
        el("b", { text: NL.LEVEL_NAME[lv] }), el("span", { text: NL.LEVEL_DESC[lv] }), el("div", { class: "rec", text: r.plays ? "最佳 " + r.best + " / 10・完成 " + r.plays + " 次" : "尚未完成" })]);
    })),
    el("div", { class: "btn-row" }, [el("button", { class: "btn", type: "button", id: "back-home", text: "返回比賽準備", onclick: home })]));
}

/* 一段嘅記譜（有步數），highlight＝而家第幾步；marks＝每步結果（true 第一次就啱、false 走錯過） */
function notationLine(seg, count, highlight, marks) {
  return el("div", { class: "nota", id: "nota" }, NL.numbered(seg.fen, seg.sans.slice(0, count)).map((t, i) =>
    el("span", { class: "nota-mv" + (i === highlight ? " cur" : "") + (marks[i] === true ? " ok" : marks[i] === false ? " bad" : ""), "data-i": i, text: t.label + t.san })));
}
const srcText = seg => seg.src.kind === "opening" ? "開局路線" : "Lichess 謎題 " + seg.src.id;

/* ---------- 2. 讀譜 ---------- */
function readRound(level) {
  const parts = NL.buildRound(SEGS[level], level, Math.random, NL.ROUND);
  const total = parts.reduce((a, p) => a + p.count, 0);
  let pi = 0, idx = 0, done = 0, correct = 0, missed = false, finished = false;
  const marks = parts.map(() => []);
  clearStage();
  const progChip = el("span", { class: "chip gold", id: "r-prog" }), scoreChip = el("span", { class: "chip accent", id: "r-score" });
  const status = el("div", { class: "status-line", id: "status", "data-turn": "me" });
  const wrap = el("div", { id: "board" }), notaBox = el("div", { class: "card", id: "nota-box" }), fb = el("div", { id: "fb", "aria-live": "polite" });
  stage.append(head("讀譜・" + NL.LEVEL_NAME[level], [progChip, scoreChip]), status, wrap, notaBox, fb,
    el("div", { class: "btn-row" }, [el("button", { class: "btn", type: "button", id: "stop", text: "放棄這一輪", onclick: () => levelPick("read") })]));
  const board = currentBoard = createBoard(wrap, { fen: parts[0].seg.fen, orientation: "white", interactive: "turn", promotion: "ask", onMove });
  function paint() {
    const p = parts[pi], label = NL.numbered(p.seg.fen, p.seg.sans)[idx];
    progChip.textContent = "第 " + Math.min(done + 1, total) + " / " + total + " 步"; scoreChip.textContent = "答對 " + correct;
    status.textContent = "請走：" + (label ? label.label + label.san : "");
    notaBox.textContent = "";
    notaBox.append(el("div", { class: "muted", style: "margin-bottom:6px", text: "記譜（" + srcText(p.seg) + "）" }), notationLine(p.seg, p.count, idx, marks[pi]));
  }
  function onMove(m) {
    if (finished) return;
    const p = parts[pi], want = p.seg.ucis[idx], uci = m.from + m.to + (m.promotion || "");
    if (uci !== want) {
      missed = true;
      board.undo(); board.feedback(false);
      board.setShapes([{ orig: want.slice(0, 2), dest: want.slice(2, 4), brush: "green" }]);
      CO.Feedback.show(fb, { ok: false, title: "這步不對", text: "應該走 " + p.seg.sans[idx] + "（綠色箭頭）。請在棋盤上走出來。" });
      return;
    }
    board.clearShapes();
    marks[pi][idx] = !missed;
    if (!missed) correct++;
    missed = false; done++; idx++;
    CO.Feedback.clear(fb);
    if (done >= total) return finish();
    if (idx >= p.count) {
      pi++; idx = 0;
      board.load(parts[pi].seg.fen);
      CO.Feedback.show(fb, { ok: true, title: "新的局面", text: "上一段完成了。下一段記譜由這個局面開始（" + srcText(parts[pi].seg) + "）。" });
    }
    paint();
  }
  function finish() {
    finished = true; board.setInteractive(false);
    paint();
    const id = NL.readRecordId(level), before = rec(id).best;
    const r = ST.recordResult(ST.loadState(), id, correct).records[id];
    CO.Activity.log("mini");                                        // 完成一輪讀譜：計入每日任務「小練習」
    result("讀譜・" + NL.LEVEL_NAME[level], correct, total, before, r, () => readRound(level), () => levelPick("read"));
  }
  window.__chessopsNotation = { expected: () => parts[pi].seg.ucis[idx], san: () => parts[pi].seg.sans[idx], parts: () => parts, board };
  paint();
}

/* ---------- 3. 記譜 ---------- */
function writeRound(level, mode) {
  const parts = NL.buildRound(SEGS[level], level, Math.random, NL.ROUND);
  const moves = NL.roundMoves(parts);
  let k = 0, correct = 0;
  function show() {
    clearStage();
    const mv = moves[k], seg = parts[mv.part].seg;
    const g = new Chess(seg.fen);
    for (let i = 0; i < mv.index; i++) g.move(parse(seg.ucis[i]));
    const fenBefore = g.fen(), legal = g.moves({ verbose: true });
    const m = new Chess(fenBefore).move(parse(mv.uci));
    const d = NL.describe(m, legal);
    const side = g.turn() === "w" ? "白方" : "黑方";
    const status = el("div", { class: "status-line", id: "status", "data-turn": "opp", text: side + "走了一步，怎樣記錄？" });
    const wrap = el("div", { id: "board" }), fb = el("div", { id: "fb", "aria-live": "polite" }), answerBox = el("div", { id: "answer-box" });
    const next = el("button", { class: "btn primary hidden", type: "button", id: "next", text: k === moves.length - 1 ? "看結果" : "下一題 ›" });
    const replay = el("button", { class: "btn", type: "button", id: "replay", text: "再看一次", onclick: () => play() });
    stage.append(head("記譜・" + (mode === "keys" ? "鍵盤" : "選擇") + "・" + NL.LEVEL_NAME[level], [el("span", { class: "chip gold", id: "w-prog", text: "第 " + (k + 1) + " / " + moves.length + " 題" }), el("span", { class: "chip accent", id: "w-score", text: "答對 " + correct })]),
      status, wrap, el("p", { class: "muted", id: "w-hint", text: "這是" + side + "第 " + fenBefore.split(" ")[5] + " 步（" + srcText(seg) + "）。" }),
      answerBox, fb, el("div", { class: "btn-row" }, [replay, next]));
    const board = currentBoard = createBoard(wrap, { fen: fenBefore, orientation: "white", interactive: false });
    function play() {
      board.load(fenBefore); board.clearShapes();
      const spd = CO.Speed.current();
      setTimeout(() => { if (currentBoard === board) board.play(parse(mv.uci), { duration: Math.max(spd.anim, 400) }); }, 450);
    }
    play();
    let answered = false;
    function finishAnswer(text, ok, r) {
      answered = true;
      if (ok) correct++;
      document.getElementById("w-score").textContent = "答對 " + correct;
      const extra = ok && r.notes.length ? "你的寫法也正確：" + r.notes.join("；") + "。" : "";
      const std = NL.standard(d), alt = NL.standardAlt(d);
      CO.Feedback.show(fb, { ok, title: ok ? "答對了！" : "答錯了", text: (ok ? (r.hint ? r.hint + "。" : "") : (r.reason ? r.reason + "。" : "")) + "標準寫法：" + std + (alt ? "（chess.com 會寫作 " + alt + "）" : "") + (d.castle ? "（記錄紙上也可以寫 " + std.replace(/O/g, "0") + "）" : "") + "。" + extra });
      next.classList.remove("hidden");
    }
    if (mode === "choice") {
      const c = NL.choiceOptions(d, Math.random);
      const btns = c.options.map((o, i) => el("button", { class: "btn", type: "button", id: "opt-" + i, "data-san": o, text: o, onclick() {
        if (answered) return;
        const ok = i === c.answer, r = NL.judge(o, d);
        btns.forEach((b, j) => { b.disabled = true; b.classList.toggle("right", j === c.answer); b.classList.toggle("wrong", j === i && !ok); });
        finishAnswer(o, ok, r);
      } }));
      answerBox.append(el("div", { class: "coord-opts nota-opts" }, btns));
      window.__chessopsWrite = { answer: () => c.options[c.answer], options: () => c.options.slice(), d };
    } else {
      let tokens = [];
      const display = el("div", { class: "kbd-display", id: "kbd-display", "aria-live": "polite" });
      const okBtn = el("button", { class: "btn primary", type: "button", id: "kbd-ok", text: "確定", onclick() {
        if (answered) return;
        const text = NL.keyText(tokens);
        if (!text) return;
        const r = NL.judge(text, d);
        answerBox.querySelectorAll("button").forEach(b => { b.disabled = true; });
        display.classList.add(r.ok ? "right" : "wrong");
        finishAnswer(text, r.ok, r);
      } });
      const paintDisplay = () => { display.textContent = NL.keyText(tokens) || " "; };
      answerBox.append(display, el("div", { class: "kbd", id: "kbd" }, NL.KEY_ROWS.map(row => el("div", { class: "kbd-row" }, row.map(key => el("button", { class: "btn kbd-key", type: "button", "data-key": key, text: key === "⌫" ? "⌫ 刪除" : key, onclick() { if (answered) return; tokens = NL.pressKey(tokens, key); paintDisplay(); } }))))),
        el("div", { class: "btn-row" }, [okBtn]));
      paintDisplay();
      window.__chessopsWrite = { answer: () => d.san, d, type: async keys => { for (const kk of keys) { tokens = NL.pressKey(tokens, kk); } paintDisplay(); } };
    }
    next.addEventListener("click", () => { k++; window.scrollTo(0, 0); k < moves.length ? show() : finish(); });
  }
  function finish() {
    const id = NL.writeRecordId(mode, level), before = rec(id).best;
    const r = ST.recordResult(ST.loadState(), id, correct).records[id];
    CO.Activity.log("mini");                                        // 完成一輪記譜：計入每日任務「小練習」
    result("記譜・" + (mode === "keys" ? "鍵盤" : "選擇") + "・" + NL.LEVEL_NAME[level], correct, moves.length, before, r, () => writeRound(level, mode), () => levelPick("write"));
  }
  show();
}

/* ---------- 結果 ---------- */
function result(title, correct, total, before, r, again, back) {
  clearStage();
  stage.append(el("div", { class: "card score-box", id: "n-result" }, [
    el("div", { class: "muted", text: title }),
    el("div", { class: "big", id: "n-score", text: correct + " / " + total }),
    el("p", { text: correct === total ? "全部第一次就答對！" : "第一次就答對 " + correct + " 步。" }),
    el("p", { class: correct > before ? "stars" : "muted", id: "n-best", text: (correct > before ? "新紀錄！" : "") + "最佳成績：" + r.best + " / " + total + "・完成 " + r.plays + " 次" })]),
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "again", text: "再來一輪", onclick: again }),
      el("button", { class: "btn", type: "button", id: "to-levels", text: "更改級別", onclick: back }),
      el("button", { class: "btn", type: "button", id: "back-home", text: "返回比賽準備", onclick: home })]));
  window.scrollTo(0, 0);
}

/* ---------- 4. 模擬比賽（模仿學界快棋賽一日 7 輪嘅節奏） ---------- */
const TS = CO.TournamentSim, CFGT = CO.Config;
const todayStr = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const getS = () => ST.loadState();
function update(fn) { const s = ST.loadState(); fn(s); return ST.saveState(s); }
const colorText = c => (c === "w" ? "白" : "黑");
const clockLabel = id => CFGT.CLOCK.OPTIONS[id].label;
let simSetupChoice = { clock: CFGT.TOURNAMENT.SIM.DEFAULT_CLOCK, rounds: CFGT.TOURNAMENT.SIM.DEFAULT_ROUNDS };

function simHome() {
  history.replaceState(null, "", "#sim");
  const ev = getS().tournament.current;
  if (!ev) return simSetup();
  return TS.isFinished(ev) ? simSummary() : simRound();
}

function simSetup() {
  clearStage();
  const S = CFGT.TOURNAMENT.SIM;
  const seg = (key, list, text) => el("div", { class: "seg-row", "data-seg": key }, list.map(v => el("button", Object.assign({ class: "btn", type: "button", "aria-pressed": String(simSetupChoice[key] === v), text: text(v), onclick() { simSetupChoice[key] = v; simSetup(); } }, { ["data-" + key]: String(v) }))));
  const recent = getS().tournament.recent;
  stage.append(
    el("div", { class: "card" }, [
      el("p", { style: "margin:0 0 6px", text: "模擬學界快棋賽一日的節奏：每輪一個電腦對手，對手會隨你的成績調整級別（贏了下一輪對手強一級，輸了弱一級，和棋不變）。黑白輪流執，第一輪隨機。" }),
      el("ul", { class: "pts" }, [
        el("li", { text: "每輪是計時對局：不能悔棋、不能使用提示、不能使用教練模式。" }),
        el("li", { text: "三次重複和 50 步不會自動和棋：出現時畫面會出現「申請和棋」，要自己按才會和棋；五次重複和 75 步才會自動和棋。" }),
        el("li", { text: "勝 1 分、和 0.5 分、負 0 分。每輪完了會顯示積分表，休息一下再開始下一輪（不強制）。" }),
        el("li", { text: "可以中途離開，下次按「繼續模擬比賽」，由下一輪開始。" })])]),
    el("h2", { class: "section-title", text: "時限" }), seg("clock", S.CLOCKS, v => clockLabel(v)),
    el("h2", { class: "section-title", text: "輪數" }), seg("rounds", S.ROUNDS, v => v + " 輪" + (v === S.DEFAULT_ROUNDS ? "（一日 7 輪）" : "")),
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "sim-new", text: "開始模擬比賽", onclick() {
        update(s => { s.tournament.current = TS.newEvent({ clock: simSetupChoice.clock, rounds: simSetupChoice.rounds, startLevel: s.playLevel, date: todayStr() }); });
        simRound();
      } }),
      el("button", { class: "btn", type: "button", id: "back-home", text: "返回比賽準備", onclick: () => { history.replaceState(null, "", location.pathname); home(); } })]),
    el("h2", { class: "section-title", text: "最近的模擬比賽（最多 " + S.RECENT + " 次）" }));
  if (!recent.length) stage.append(el("p", { class: "muted", id: "sim-recent-empty", text: "還沒有完成的模擬比賽。" }));
  recent.forEach((e, i) => stage.append(el("div", { class: "card", style: "margin-bottom:10px", "data-recent": i }, [
    el("b", { text: TS.recentText(e) }),
    el("div", { class: "muted", text: "執白 " + TS.scoreText(e.white.score) + " / " + e.white.games + "・執黑 " + TS.scoreText(e.black.score) + " / " + e.black.games + "・每局大錯：" + e.blunders.map(b => (b === null ? "未檢討" : b)).join("、") })])));
}

/* 積分表（每輪完咗顯示）：輪次、對手、級別、執白或執黑、結果、累積分 */
function standingsTable(ev, next) {
  const rows = TS.standings(ev).map(r => el("div", { class: "st-row", "data-round": r.round }, [
    el("span", { text: String(r.round) }), el("span", { text: r.name }), el("span", { text: "第 " + r.level + " 級" }), el("span", { text: "執" + colorText(r.color) }),
    el("span", { class: "st-res " + r.result, text: TS.RESULT_TEXT[r.result] }), el("span", { text: TS.scoreText(r.total) })]));
  if (next) rows.push(el("div", { class: "st-row next", "data-round": next.no }, [el("span", { text: String(next.no) }), el("span", { text: next.name }), el("span", { text: "第 " + next.level + " 級" }), el("span", { text: "執" + colorText(next.color) }), el("span", { class: "muted", text: "下一輪" }), el("span", { text: "" })]));
  return el("div", { class: "st-table", id: "standings" }, [el("div", { class: "st-row st-head" }, ["輪", "對手", "級別", "顏色", "結果", "累積分"].map(t => el("span", { text: t }))), ...rows]);
}

function simRound() {
  clearStage();
  const s = getS(), ev = s.tournament.current;
  if (!ev) return simSetup();
  if (TS.isFinished(ev)) return simSummary();
  const next = TS.nextRound(ev), cur = s.play.current, midGame = !!(cur && cur.tn);
  stage.append(
    el("div", { class: "card score-box", id: "sim-head" }, [
      el("div", { class: "muted", text: "模擬比賽・" + clockLabel(ev.clock) }),
      el("div", { class: "big", id: "sim-score", text: TS.scoreText(TS.totalScore(ev)) + " / " + ev.rounds }),
      el("p", { class: "muted", id: "sim-progress", text: ev.results.length ? "已完成 " + ev.results.length + " 輪，共 " + ev.rounds + " 輪" : "共 " + ev.rounds + " 輪，還沒有開始" })]),
    el("h2", { class: "section-title", text: "積分表" }), standingsTable(ev, next),
    el("p", { class: "muted", id: "sim-rest", text: midGame ? "第 " + next.no + " 輪有一局未完成，按「繼續」會先暫停，準備好再按「繼續」才開始計時。" : (ev.results.length ? "建議休息一下再開始下一輪，不強制。" : "準備好就開始第 1 輪。") }),
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "sim-start", text: midGame ? "繼續第 " + next.no + " 輪" : (ev.results.length ? "下一輪（第 " + next.no + " 輪）" : "開始第 1 輪"), async onclick() {
        if (cur && !cur.tn && cur.moves.length) {
          const k = await CO.Dialog.show({ title: "開始這一輪？", text: "會放棄「對電腦下棋」上一局未完成的對局。", buttons: [{ key: "yes", label: "開始", primary: true }, { key: "no", label: "取消" }] });
          if (k !== "yes") return;
        }
        location.href = "play.html?tn=1";
      } }),
      el("button", { class: "btn danger", type: "button", id: "sim-abandon", text: "放棄這場比賽", async onclick() {
        const k = await CO.Dialog.show({ title: "放棄這場模擬比賽？", text: "已完成的對局仍然計入勝負紀錄，但這場比賽不會有總結。", buttons: [{ key: "yes", label: "放棄", danger: true }, { key: "no", label: "保留", primary: true }] });
        if (k === "yes") { update(x => { x.tournament.current = null; if (x.play.current && x.play.current.tn) x.play.current = null; }); simSetup(); }
      } }),
      el("button", { class: "btn", type: "button", id: "back-home", text: "返回比賽準備", onclick: () => { history.replaceState(null, "", location.pathname); home(); } })]));
}

/* 總結：總分、勝和負、執白同執黑成績、每局大錯數目；總結記入最近 5 次紀錄（只記一次） */
function simSummary() {
  clearStage();
  let ev = getS().tournament.current;
  if (!ev) return simSetup();
  if (!ev.finalized) {
    update(s => { s.tournament.current.finalized = true; s.tournament.recent = TS.pushRecent(s.tournament.recent, TS.recentEntry(s.tournament.current)); });
    ev = getS().tournament.current;
  }
  const sm = TS.summary(ev), bt = TS.blunderTotals(sm);
  const st = getS(), need = CFGT.PLAY.lossesToOfferDrop;
  const ln = TS.levelNotice(ev, st.play.levels, st.playLevel, need);
  const answerDrop = drop => {
    update(s => {
      if (drop) s.playLevel = ln.dropFrom - 1; else s.play.levels = CO.PlayLogic.declineDrop(s.play.levels, ln.dropFrom);
      s.tournament.current.dropFrom = 0;
    });
    simSummary();
  };
  const levelCards = [];
  if (ln.up) levelCards.push(el("div", { class: "card", id: "sim-levelup", style: "margin-top:12px" }, [el("b", { text: "你在比賽中升到第 " + ln.up + " 級！" }), el("p", { class: "muted", text: "之後對電腦下棋會由第 " + st.playLevel + " 級開始。" })]));
  if (ln.dropFrom) levelCards.push(el("div", { class: "card", id: "sim-drop", style: "margin-top:12px" }, [
    el("b", { text: "要不要降一級？" }),
    el("p", { class: "muted", text: "你在第 " + ln.dropFrom + " 級已經連輸 " + need + " 局。可以降到第 " + (ln.dropFrom - 1) + " 級再練習，也可以保持目前級別。" }),
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "sim-drop-yes", text: "降到第 " + (ln.dropFrom - 1) + " 級", onclick: () => answerDrop(true) }),
      el("button", { class: "btn", type: "button", id: "sim-drop-no", text: "保持目前級別", onclick: () => answerDrop(false) })])]));
  const sideLine = (name, x) => name + "：" + TS.scoreText(x.score) + " / " + x.games + " 局（勝 " + x.w + "・和 " + x.d + "・負 " + x.l + "）";
  const rows = ev.results.map((r, i) => el("div", { class: "st-row", "data-round": i + 1 }, [
    el("span", { text: String(i + 1) }), el("span", { text: TS.nameOf(i) }), el("span", { text: "第 " + r.level + " 級" }), el("span", { text: "執" + colorText(r.color) }),
    el("span", { class: "st-res " + r.result, text: TS.RESULT_TEXT[r.result] }), el("span", { class: "bl", text: r.blunders === null ? "未檢討" : r.blunders + " 個" })]));
  const status = el("p", { class: "muted", id: "sim-analyze-msg" });
  stage.append(
    el("div", { class: "card score-box", id: "sim-summary" }, [
      el("div", { class: "muted", text: "模擬比賽總結・" + clockLabel(ev.clock) }),
      el("div", { class: "big", id: "sim-total", text: TS.scoreText(sm.total) + " / " + sm.rounds }),
      el("p", { id: "sim-wdl", text: "勝 " + sm.w + "・和 " + sm.d + "・負 " + sm.l }),
      el("p", { id: "sim-white", text: sideLine("執白", sm.white) }), el("p", { id: "sim-black", text: sideLine("執黑", sm.black) }),
      el("p", { class: "muted", id: "sim-blunder-total", text: bt.unreviewed ? "大錯合共 " + bt.total + " 個（只計已檢討的 " + bt.reviewed + " 局；還有 " + bt.unreviewed + " 局未檢討）" : "大錯合共 " + bt.total + " 個" })]),
    ...levelCards,
    el("h2", { class: "section-title", text: "每局成績（大錯數目）" }),
    el("div", { class: "st-table", id: "standings" }, [el("div", { class: "st-row st-head" }, ["輪", "對手", "級別", "顏色", "結果", "大錯"].map(t => el("span", { text: t }))), ...rows]),
    status,
    el("div", { class: "btn-row" }, [
      ...(bt.unreviewed ? [el("button", { class: "btn primary", type: "button", id: "sim-analyze", text: "分析未檢討的對局", onclick: () => analyzeAll(status) })] : []),
      el("button", { class: "btn" + (bt.unreviewed ? "" : " primary"), type: "button", id: "sim-again", text: "開始新的模擬比賽", onclick() { update(s => { s.tournament.current = null; }); simSetup(); } }),
      el("button", { class: "btn", type: "button", id: "back-home", text: "返回比賽準備", onclick: () => { history.replaceState(null, "", location.pathname); home(); } })]));
}

/* 逐局分析未檢討嘅對局（引擎，需要一點時間）；結果寫返入進行中嘅比賽同最近紀錄 */
let simMgr = null;
async function analyzeAll(statusEl) {
  const btn = document.getElementById("sim-analyze");
  if (btn) btn.disabled = true;
  simMgr = simMgr || new CO.EngineManager("vendor/stockfish/stockfish-19-lite-single.js", () => {});
  const RV = CO.ReviewLogic, CFGR = CFGT.REVIEW;
  const ev = getS().tournament.current;
  for (let i = 0; i < ev.results.length; i++) {
    if (ev.results[i].blunders !== null) continue;
    statusEl.textContent = "分析中：第 " + (i + 1) + " 輪…";
    let ucis;
    try { const g = new Chess(); g.loadPgn(ev.results[i].pgn); ucis = g.history({ verbose: true }).map(m => m.from + m.to + (m.promotion || "")); } catch (e) { continue; }
    try {
      const res = await RV.reviewGame(Chess, ucis, ev.results[i].color, async fen => { const r = await simMgr.run(fen, { movetime: CFGR.maxMsPerMove, depth: CFGR.maxDepth }); return { cp: r.info.cp, mate: r.info.mate, best: r.uci }; }, {
        onProgress(d, t) { statusEl.textContent = "分析中：第 " + (i + 1) + " 輪（" + d + " / " + t + " 步）"; } });
      update(s => {
        const c = s.tournament.current; if (!c || !c.results[i]) return;
        c.results[i].blunders = res.summary.counts.blunder;
        if (c.finalized && s.tournament.recent[0]) s.tournament.recent[0].blunders = c.results.map(r => r.blunders);
      });
    } catch (e) { statusEl.textContent = "引擎暫時無法使用，無法分析。請稍後再試。"; if (btn) btn.disabled = false; return; }
  }
  simSummary();
}
window.__chessopsSim = { event: () => getS().tournament.current };

if (location.hash === "#sim") simHome(); else home();
