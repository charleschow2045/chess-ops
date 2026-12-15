/*
 * 計算訓練（calc.html，第 15 階段）
 *  - 棋盤顯示起始局面（棋子不動）；下面用記譜列出接下來 2／4／6 步，要在腦中想像走完之後的局面。
 *  - 兩種題型交替：「棋子在哪裡」（撳一格）、「最後一擊」（撳起點同終點）。
 *  - 答錯：先用棋盤動畫逐步走一次，再顯示正確答案。一輪 5 題，記錄每級最佳成績；完成一輪計入每日任務「小練習」。
 *  純邏輯喺 js/calc-logic.js；題目 data/calc.js（Lichess 謎題）。
 */
import { createBoard } from "./board.js";
import { Chess } from "../vendor/chess.js/chess.esm.js";

const CO = window.ChessOps;
const { el } = CO.Util;
const CL = CO.CalcLogic, DATA = CO.CalcData, ST = CO.State;
const $ = id => document.getElementById(id);
const stage = $("stage"), backLink = $("back");
const delay = ms => new Promise(r => setTimeout(r, ms));
const STEP_MS = 900, ANIM_MS = 500;
const COLOR = { w: "white", b: "black" };
const LEVEL_TEXT = n => "想 " + n + " 個回合（" + n * 2 + " 步）";

let board = null, token = 0;
const seen = [];                                   // 今次打開頁面做過嘅題目（新一輪盡量避開）

function clear() {
  token++;
  if (board) { board.destroy(); board = null; }
  stage.textContent = "";
}
const bestText = level => { const r = ST.loadState().records[CL.recordId(level)]; return r.plays ? "最佳 " + r.best + " / " + CL.ROUND : "尚未練習"; };

/* ======================= 揀級別 ======================= */
function home() {
  clear();
  backLink.href = "./"; backLink.textContent = "‹ 返回";
  stage.append(
    el("div", { class: "card" }, [
      el("p", { style: "margin:0 0 6px", text: "棋盤上的棋子不會移動。看著下面列出的幾步棋，在腦中想像走完之後的局面，再回答問題。" }),
      el("p", { class: "muted", style: "margin:0", text: "一輪 " + CL.ROUND + " 題，兩種題型交替：「棋子在哪裡」和「最後一擊」。答錯會逐步走一次給你看。題目來自 Lichess 公開謎題。" })]),
    el("h2", { class: "section-title", text: "選擇難度" }),
    el("div", { class: "tile-grid" }, CL.LEVELS.map(n => el("button", { class: "tile", type: "button", "data-level": n, style: "text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: () => round(n) }, [
      el("b", { text: n + " 個回合" }), el("span", { text: LEVEL_TEXT(n) }), el("div", { class: "rec", text: bestText(n) })]))));
}

/* ======================= 一輪 ======================= */
function round(level) {
  const qs = CL.buildRound(DATA, level, Math.random, seen);
  let i = 0, score = 0;
  const show = () => question(level, qs[i], i, qs.length, score, ok => {
    if (ok) score++;
    i++;
    if (i < qs.length) show(); else finish(level, score, qs.length);
  });
  show();
}

function question(level, q, index, total, score, done) {
  clear();
  const my = token;
  backLink.href = "calc.html"; backLink.textContent = "‹ 離開";
  window.scrollTo(0, 0);
  seen.push(q.id);
  const played = CL.play(Chess, q);
  const startTurn = q.fen.split(" ")[1];
  const side = q.type === "last" ? played.game.turn() : startTurn;      // 棋盤方向：最後一擊由要走棋嘅一方看
  const where = q.type === "where" ? CL.whereQuestion(Chess, q) : null;
  const ask = where ? where.text : "走完之後輪到" + CL.COLOR_ZH[played.game.turn()] + "：走出將死或贏子的一步。";
  const how = where ? "在棋盤上點選那一格。" : "先點起點，再點終點（棋盤上的棋子不會移動）。";

  const wrap = el("div", { id: "board" });
  const status = el("div", { class: "status-line", id: "calc-status", "data-turn": "me", text: how });
  const answerBox = el("div", { id: "calc-answer", "aria-live": "polite" });
  stage.append(el("div", { class: "calc-grid" }, [
    el("div", { class: "meta-row" }, [el("span", { class: "q-prog", id: "calc-prog", text: LEVEL_TEXT(level) + "・第 " + (index + 1) + " / " + total + " 題" }), el("span", { class: "chip gold", id: "calc-score", text: "答對 " + score })]),
    el("div", { class: "card calc-line" }, [
      el("div", { class: "muted", text: "起始局面：" + CL.COLOR_ZH[startTurn] + "先走。在腦中走以下的步：" }),
      el("div", { id: "calc-moves", text: CL.moveText(Chess, q) })]),
    el("div", { class: "q-text calc-ask", id: "calc-ask", text: ask }),
    wrap, status, answerBox]));

  board = createBoard(wrap, { fen: q.fen, orientation: COLOR[side], interactive: false, viewOnly: true });
  let answered = false, busy = false, from = null;
  window.__chessopsCalc = { q, board: () => board, where };

  const squareAt = e => {
    const b = wrap.querySelector("cg-board").getBoundingClientRect(), size = b.width / 8;
    let f = Math.floor((e.clientX - b.left) / size), r = 7 - Math.floor((e.clientY - b.top) / size);
    if (f < 0 || f > 7 || r < 0 || r > 7) return null;
    if (board.cg.state.orientation === "black") { f = 7 - f; r = 7 - r; }
    return "abcdefgh"[f] + (r + 1);
  };
  wrap.addEventListener("pointerup", e => {
    if (answered || busy) return;
    const sq = squareAt(e);
    if (!sq) return;
    if (where) return settle(sq === where.square, sq);
    if (!from) { from = sq; board.setShapes([{ orig: sq, brush: "yellow" }]); status.textContent = "起點 " + sq + "，再點終點。"; return; }
    if (sq === from) { from = null; board.clearShapes(); status.textContent = how; return; }
    const r = CL.judgeLast(Chess, q, from, sq);
    settle(r.correct, sq, from);
  });

  function answerShapes() {
    if (where) return [{ orig: where.square, brush: "green" }];
    return [{ orig: q.answer.slice(0, 2), dest: q.answer.slice(2, 4), brush: "green" }];
  }
  const answerText = () => where ? "正確答案：" + where.square + "。" : "正確答案：" + CL.answerSan(Chess, q) + (CL.answerIsMate(Chess, q) ? "（任何將死的走法都算對）" : "") + "。";

  /* 由起始局面逐步走一次列出嘅步；走完停喺結果局面 */
  async function replay() {
    busy = true; buttons();
    board.load(q.fen);
    status.textContent = "逐步走一次…"; status.dataset.turn = "opp";
    await delay(STEP_MS);
    for (let k = 0; k < q.listed.length; k++) {
      if (my !== token) return;
      board.play(CL.toMove(q.listed[k]), { duration: ANIM_MS });
      status.textContent = "走第 " + (k + 1) + " / " + q.listed.length + " 步：" + played.sans[k];
      await delay(STEP_MS);
    }
    if (my !== token) return;
    busy = false;
  }

  let correct = false;
  function buttons() {
    answerBox.textContent = "";
    if (!answered) return;
    CO.Feedback.show(answerBox, { ok: correct, title: correct ? "答對了！" : "答錯了", text: busy && !correct ? "先看一次走法。" : answerText() });
    answerBox.append(el("div", { class: "btn-row" }, [
      el("button", { class: "btn", type: "button", id: "calc-replay", text: "再看一次走法", disabled: busy, onclick: showAnswer }),
      el("button", { class: "btn primary", type: "button", id: "calc-next", text: index === total - 1 ? "看成績" : "下一題 ›", disabled: busy, onclick: () => done(correct) })]));
  }
  async function showAnswer() {
    await replay();
    if (my !== token) return;
    board.setShapes(answerShapes());
    status.textContent = "走完之後的局面（綠色為答案）"; status.dataset.turn = "over";
    buttons();
  }
  function settle(ok, sq, fromSq) {
    answered = true; correct = ok;
    board.clearShapes();
    board.feedback(ok);
    if (ok) {
      status.textContent = where ? "答對了：" + sq : "答對了：" + CL.judgeLast(Chess, q, fromSq, sq).san; status.dataset.turn = "over";
      board.setShapes([where ? { orig: sq, brush: "green" } : { orig: fromSq, dest: sq, brush: "green" }]);
      buttons();
    } else {
      board.setShapes([where ? { orig: sq, brush: "red" } : { orig: fromSq, dest: sq, brush: "red" }]);
      showAnswer();
    }
  }
}

function finish(level, score, total) {
  clear();
  const id = CL.recordId(level);
  const before = ST.loadState().records[id];
  ST.recordResult(ST.loadState(), id, score);
  CO.Activity.log("mini");
  window.scrollTo(0, 0);
  const better = !before.plays || score > before.best;
  stage.append(
    el("div", { class: "card score-box", id: "calc-result" }, [
      el("div", { class: "muted", text: LEVEL_TEXT(level) }),
      el("div", { class: "big", id: "calc-final", text: score + " / " + total }),
      el("p", { class: "muted", id: "calc-best", text: (better ? "新的最佳成績。" : "最佳成績：" + before.best + " / " + CL.ROUND + "。") + "已計入今日的小練習。" })]),
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "calc-again", text: "再做一輪", onclick: () => round(level) }),
      el("button", { class: "btn", type: "button", id: "calc-home", text: "選擇難度", onclick: home })]));
}

home();
