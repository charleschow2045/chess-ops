/*
 * 比賽準備（幫學界實體比賽做準備：全港校際快棋賽每方 15 分鐘＋每步 5 秒，用國際棋聯規則）
 *  1. 比賽規則：說明卡＋小測 25 題（5 題一組，可以重做，記錄每組最佳成績）。題目喺 data/tournament-rules.js，逐題對照 FIDE Laws of Chess 2023 原文。
 *  2. 讀譜：App 顯示一串記譜，喺棋盤上逐步走出嚟；走錯即時提示並用箭頭顯示正確走法（要走啱先繼續）。初、中、高三級，每輪 10 步。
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
function home() {
  clearStage();
  const readIds = [1, 2, 3].map(NL.readRecordId), writeIds = NL.RECORD_IDS.filter(i => i.startsWith("write-"));
  const tile = (id, title, desc, line, onclick) => el("button", { class: "tile", type: "button", id, style: "width:100%;text-align:left;color:inherit;font:inherit;cursor:pointer;margin-bottom:12px", onclick }, [el("b", { text: title }), el("span", { text: desc }), el("div", { class: "rec", text: line })]);
  stage.append(
    el("div", { class: "card" }, [el("p", { style: "margin:0", text: "準備學界實體比賽：全港校際快棋賽每方 15 分鐘，每步加 5 秒，使用國際棋聯規則。實體比賽和網上下棋有些規則不一樣，先在這裏練習。" })]),
    el("h2", { class: "section-title", text: "三個部分" }),
    tile("go-rules", "比賽規則", "摸子走子、按鐘、違例走法、記譜、和棋：說明卡和小測 25 題", "小測最佳 " + rulesBestTotal() + " / 25", rulesHome),
    tile("go-read", "讀譜", "看記譜，在棋盤上走出來（初級、中級、高級）", "完成 " + plays(readIds) + " 次", () => levelPick("read")),
    tile("go-write", "記譜", "看棋盤上的走法，寫出記譜（選擇或鍵盤）", "完成 " + plays(writeIds) + " 次", () => levelPick("write")));
}

/* ---------- 1. 比賽規則 ---------- */
function rulesHome() {
  clearStage();
  stage.append(el("h2", { class: "section-title", text: "比賽規則說明卡" }));
  TR.GROUPS.forEach(g => stage.append(el("div", { class: "card", style: "margin-bottom:12px", "data-card": g.id }, [el("b", { text: g.title }), el("ul", { class: "pts" }, g.card.map(p => el("li", { text: p })))])));
  stage.append(el("h2", { class: "section-title", text: "小測（每組 5 題，可以重做）" }),
    el("div", { class: "tile-grid" }, TR.GROUPS.map((g, i) => {
      const r = rec("rules-" + g.id);
      return el("button", { class: "tile", type: "button", "data-group": g.id, style: "text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: () => rulesQuiz(g) }, [
        el("b", { text: "第 " + (i + 1) + " 組：" + g.title }), el("span", { text: g.desc }), el("div", { class: "rec", text: r.plays ? "最佳 " + r.best + " / 5・完成 " + r.plays + " 次" : "尚未完成" })]);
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
      el("p", { class: correct > before ? "stars" : "muted", id: "rules-best", text: (correct > before ? "新紀錄！" : "") + "這一組的最佳成績：" + r.best + " / 5・完成 " + r.plays + " 次" })]),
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
      CO.Feedback.show(fb, { ok, title: ok ? "答對了！" : "答錯了", text: (ok ? "" : (r.reason ? r.reason + "。" : "")) + "標準寫法：" + d.san + (d.castle ? "（記錄紙上也可以寫 " + d.san.replace(/O/g, "0") + "）" : "") + "。" + extra });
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

home();
