/*
 * 座標訓練（規則快測與小遊戲第 5 個小遊戲；參考 Lichess「座標」）
 *  - 找格子：畫面顯示格名（例如 e4），撳棋盤上嗰一格。說格名：棋盤高亮一格，喺 4 個選項入面揀啱嘅格名。
 *  - 視角：白方在下／黑方在下（點擊位置按視角換算，見 js/coords-logic.js 嘅 squareFromPoint）。
 *  - 訓練時隱藏棋盤邊座標同格內格名（棋盤用 coords:false；邊座標用 visibility 隱藏，位置保留）；完成後嘅結果畫面棋盤恢復座標（跟「顯示格名」設定）。
 *  - 計時 30 秒（成績＝答啱題數）；不計時做 20 題（成績＝答啱題數，正確率 = 答啱 / 20）。答錯即時顯示正確嘅格（約 0.7 秒），自動下一題，唔使撳掣。
 *  - 每種玩法 × 視角 × 計時／不計時各有最佳成績；完成一輪計入每日任務「小練習」。放棄一輪（中途離開）唔記錄。
 *  - 版面：頂部標題行（40px）同題目區（64px）固定高度，棋盤位置唔會移動；選項同回饋喺棋盤下面。
 */
import { createRawBoard } from "./board.js";

const CO = window.ChessOps;
const { el } = CO.Util;
const CL = CO.CoordsLogic, ST = CO.State, CFG = CO.Config;
const C = CFG.COORDS;
const stage = document.getElementById("stage");
const EMPTY = "8/8/8/8/8/8/8/8 w - - 0 1";
const orientationOf = color => (color === "b" ? "black" : "white");
let cfg = { mode: "find", color: "w", timing: "timed" };
let active = null;                                   // 目前進行緊嘅一輪（離開畫面時用嚟停止計時）

function stopActive() { if (active && active.timer) clearInterval(active.timer); if (active && active.revealTimer) clearTimeout(active.revealTimer); active = null; }

/* ---------- 設定畫面 ---------- */
function setup() {
  stopActive();
  stage.textContent = "";
  const seg = (key, list, names) => el("div", { class: "seg-row", "data-seg": key }, list.map(v => el("button", Object.assign({ class: "btn", type: "button", "aria-pressed": String(cfg[key] === v), text: names[v], onclick() { cfg[key] = v; setup(); } }, { ["data-" + key]: v }))));
  const rec = ST.loadState().records[CL.recordId(cfg.mode, cfg.color, cfg.timing)];
  stage.append(
    el("div", { class: "card" }, [
      el("p", { style: "margin:0 0 6px", text: "訓練時棋盤旁邊的座標和格名會隱藏，要靠記憶找出正確的格。答錯會立即顯示正確的格，不用停下來。" }),
      el("p", { class: "muted", style: "margin:0", text: "你可以用白方或黑方的角度練習，兩個都要練。" })]),
    el("h2", { class: "section-title", text: "玩法" }), seg("mode", CL.MODES, CL.MODE_NAME),
    el("p", { class: "muted", id: "mode-desc", text: cfg.mode === "find" ? "畫面顯示一個格名（例如 e4），在棋盤上點選那一格。" : "棋盤上有一格被標出來，在 4 個選項中選出正確的格名。" }),
    el("h2", { class: "section-title", text: "視角" }), seg("color", CL.COLORS, CL.COLOR_NAME),
    el("h2", { class: "section-title", text: "計時" }), seg("timing", CL.TIMINGS, CL.TIMING_NAME),
    el("p", { class: "muted", id: "best-line", text: "這個設定的最佳成績：" + CL.recText(rec, cfg.timing) }),
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "start", text: "開始", onclick: run }),
      el("a", { class: "btn", href: "rules.html", text: "返回選單" })]));
}

/* ---------- 一輪 ---------- */
function run() {
  stopActive();
  stage.textContent = "";
  const { mode, color, timing } = cfg;
  const timed = timing === "timed";
  let round = CL.newRound(mode, color, timing, Date.now());
  let target = null, locked = false, finished = false, options = [];
  const S = active = { timer: null, revealTimer: null };

  const timeChip = el("span", { class: "chip gold", id: "left", text: timed ? C.SECONDS + " 秒" : "第 1 / " + C.FREE_COUNT + " 題" });
  const scoreChip = el("span", { class: "chip accent", id: "score", text: "答對 0" });
  const head = el("div", { class: "lesson-head" }, [el("span", { class: "q-prog", text: CL.MODE_NAME[mode] + "・" + CL.COLOR_NAME[color] }), el("span", { class: "lesson-steps" }, [timeChip, scoreChip])]);
  const prompt = el("div", { class: "coord-prompt" + (mode === "name" ? " small" : ""), id: "prompt", "aria-live": "polite" });
  const wrap = el("div", { id: "board" });
  const fb = el("div", { id: "fb", "aria-live": "polite" });
  const optBox = el("div", { class: "coord-opts", id: "opts" });
  const stopBtn = el("button", { class: "btn", type: "button", id: "stop", text: "放棄這一輪", onclick: setup });
  stage.append(head, prompt, wrap);
  if (mode === "name") stage.append(optBox);
  stage.append(fb, el("div", { class: "btn-row" }, [stopBtn]));
  const cg = createRawBoard(wrap, { fen: EMPTY, orientation: orientationOf(color), viewOnly: true, coords: false });   // coords:false＝隱藏座標同格名

  const boardEl = wrap.querySelector("cg-board");
  function updateChips() {
    scoreChip.textContent = "答對 " + round.correct;
    if (!timed) timeChip.textContent = "第 " + Math.min(round.asked + 1, C.FREE_COUNT) + " / " + C.FREE_COUNT + " 題";
  }
  function ask() {
    locked = false; CO.Feedback.clear(fb);
    target = CL.pickSquare(Math.random, target);
    cg.setShapes([]);
    if (mode === "find") prompt.textContent = target;
    else {
      prompt.textContent = "這一格叫什麼名字？";
      cg.setShapes([{ orig: target, brush: "yellow" }]);
      options = CL.options(target, Math.random);
      optBox.textContent = "";
      options.forEach((name, i) => optBox.append(el("button", { class: "btn", type: "button", id: "opt-" + i, "data-sq": name, text: name, onclick: () => handle(CL.judgeName(target, name), name) })));
    }
    updateChips();
  }
  function handle(ok, chosen) {
    if (locked || finished) return;
    const asked = target;
    round = CL.answer(round, asked, ok);
    updateChips();
    CO.Feedback.flash(wrap, ok);
    if (ok) { if (CL.isFinished(round, Date.now())) return finish(); return ask(); }
    // 答錯：即時顯示正確嘅格，唔使停（C.REVEAL_MS 之後自動下一題）
    locked = true;
    if (mode === "find") cg.setShapes([{ orig: asked, brush: "green" }, { orig: chosen, brush: "red" }]);
    else {
      optBox.querySelectorAll("button").forEach(b => { b.disabled = true; b.classList.toggle("right", b.dataset.sq === asked); b.classList.toggle("wrong", b.dataset.sq === chosen); });
      cg.setShapes([{ orig: asked, brush: "green" }]);
    }
    CO.Feedback.show(fb, { ok: false, title: "答錯了", text: "正確的格是 " + asked + (mode === "find" ? "（綠圈）。你點了 " + chosen + "。" : "。") });
    S.revealTimer = setTimeout(() => { if (CL.isFinished(round, Date.now())) finish(); else ask(); }, C.REVEAL_MS);
  }
  if (mode === "find") {
    wrap.querySelector(".bf-board").addEventListener("click", e => {
      if (locked || finished) return;
      const r = boardEl.getBoundingClientRect();
      const sq = CL.squareFromPoint(e.clientX - r.left, e.clientY - r.top, r.width, color);
      if (sq) handle(CL.judgeFind(target, sq), sq);
    });
  }
  if (timed) {
    S.timer = setInterval(() => {
      const ms = CL.remainingMs(round, Date.now());
      timeChip.textContent = Math.ceil(ms / 1000) + " 秒"; timeChip.classList.toggle("low", ms <= 10000);
      if (ms <= 0 && !locked) finish();
      else if (ms <= 0) { /* 答錯顯示緊：顯示完先結束（revealTimer 會處理） */ }
    }, 100);
  }
  function finish() {
    if (finished) return;
    finished = true; stopActive();
    result(round);
  }
  window.__chessopsCoords = { target: () => target, round: () => round, options: () => options.slice(), mode, color, timing };
  ask();
}

/* ---------- 結果 ---------- */
function result(round) {
  const id = CL.recordId(round.mode, round.color, round.timing);
  const before = ST.loadState().records[id];
  let rec = before;
  if (round.asked > 0) {
    rec = ST.recordResult(ST.loadState(), id, CL.scoreOf(round)).records[id];
    CO.Activity.log("mini");                                     // 完成一輪：計入每日任務「小練習」
  }
  const timed = round.timing === "timed";
  const pct = CL.percent(round.correct, round.asked);
  const isNew = round.asked > 0 && round.correct > before.best;
  stage.textContent = "";
  const wrap = el("div", { id: "board" });
  stage.append(
    el("div", { class: "card score-box", id: "coords-result" }, [
      el("div", { class: "muted", text: CL.MODE_NAME[round.mode] + "・" + CL.COLOR_NAME[round.color] + "・" + (timed ? C.SECONDS + " 秒" : "不計時") }),
      el("div", { class: "big", id: "coords-score", text: timed ? String(round.correct) : round.correct + " / " + C.FREE_COUNT }),
      el("p", { id: "coords-text", text: timed ? "題答對（共作答 " + round.asked + " 題，正確率 " + pct + "%）" : "題答對（正確率 " + CL.percent(round.correct, C.FREE_COUNT) + "%）" }),
      el("p", { class: isNew ? "stars" : "muted", id: "coords-best", text: (isNew ? "新紀錄！" : "") + "這個設定的最佳成績：" + CL.recText(rec, round.timing) })]),
    el("p", { class: "muted", id: "coords-wrong", text: round.wrong.length ? "答錯的格（紅圈）：" + round.wrong.join("、") + "。棋盤的座標已經恢復顯示。" : "全部答對！棋盤的座標已經恢復顯示。" }),
    wrap,
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "again", text: "再玩一輪", onclick: run }),
      el("button", { class: "btn", type: "button", id: "to-setup", text: "更改設定", onclick: setup }),
      el("a", { class: "btn", href: "rules.html", text: "返回選單" })]));
  // 完成後恢復座標：呢個棋盤唔隱藏座標（座標同格名跟「顯示格名」設定）
  const cg = createRawBoard(wrap, { fen: EMPTY, orientation: orientationOf(round.color), viewOnly: true });
  cg.setShapes(round.wrong.map(sq => ({ orig: sq, brush: "red" })));
  window.scrollTo(0, 0);
}

setup();
