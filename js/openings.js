/*
 * 開局訓練（openings.html）
 *  - 路線練習：學習者走自己一方，App 自動走對方（約 0.5 秒）；走錯即時顯示正確走法（箭頭）同解釋，可以再試；
 *    「也可以」走法（data 內 route.alts，Stockfish 驗證）：顯示「也可以！不過這條路線練習的是 X，請再走一次。」，還原棋步，唔當錯；
 *    同一條路線「連續 3 次全對」（整條路線冇走錯）= 已掌握。
 *  - 開局列表按「對方第一步」分組（data GROUPS），每組顯示已掌握數目。
 *  - 綜合練習：喺學過嘅路線入面隨機抽 5 條，唔講係邊條，照樣要走啱；完成一輪記錄正確率，計入每日任務「小練習」。
 *  - 開局原則小測：10 題「下面哪一步最符合開局原則？」（3 個選項）。
 *  資料 data/openings.js 由 tools/verify-openings.js 產生，並已用 Stockfish 驗證（見 docs/stage4-content.md）。
 */
import { createBoard } from "./board.js";
import { Chess } from "../vendor/chess.js/chess.esm.js";

const CO = window.ChessOps;
const { el } = CO.Util;
const D = CO.Openings;
const stage = document.getElementById("stage");
const OL = CO.OpeningsLogic;
const NEED = OL.NEED;                            // 連續全對次數 = 已掌握
const uciOf = m => m.from + m.to + (m.promotion || "");
const delay = ms => new Promise(r => setTimeout(r, ms));
const getS = () => CO.State.loadState();
function update(fn) { const s = CO.State.loadState(); fn(s); return CO.State.saveState(s); }

function routeUcis(route) {
  const g = new Chess(), out = [];
  route.moves.forEach(s => { out.push(uciOf(g.move(s))); });
  return out;
}
let liveBoard = null;
/* 清畫面之前要拆走舊棋盤（否則箭頭會喺零尺寸嘅棋盤重畫而出錯） */
function clearStage() {
  if (liveBoard) { liveBoard.destroy(); liveBoard = null; }
  stage.textContent = "";
}

/* ======================= 選單 ======================= */
function home() {
  const s = getS().openings;
  clearStage();
  const masteredIn = list => list.filter(r => s.routes[r.id].mastered).length;
  const known = OL.learned(D.ROUTES, s.routes);
  const groups = [];
  D.GROUPS.forEach(g => {
    const list = D.ROUTES.filter(r => r.group === g.id);
    groups.push(
      el("h2", { class: "section-title grp-title", "data-group": g.id }, [
        el("span", { text: g.title }), el("span", { class: "chip gold grp-count", text: "已掌握 " + masteredIn(list) + " / " + list.length })]),
      el("div", { class: "tile-grid", "data-group-list": g.id }, list.map(routeTile)));
  });
  stage.append(
    el("div", { class: "card score-box" }, [
      el("div", { class: "muted", text: "已掌握的路線" }),
      el("div", { class: "big", id: "mastered", text: masteredIn(D.ROUTES) + " / " + D.ROUTES.length }),
      el("p", { class: "muted", text: "同一條路線連續 " + NEED + " 次全對，就算掌握。" })]),
    el("h2", { class: "section-title", text: "綜合練習" }),
    el("button", Object.assign({ class: "tile", id: "mix-tile", type: "button", style: "width:100%;text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: startMix }, known.length ? {} : { disabled: "disabled" }), [
      el("b", { text: "隨機抽學過的路線，考考你記不記得" }),
      el("span", { text: known.length ? "一輪 " + OL.MIX_SIZE + " 條，從你學過的 " + known.length + " 條路線中抽出" : "先完成最少一條路線，才可以開始綜合練習。" }),
      el("div", { class: "rec", id: "mix-rec", text: s.mix.rounds ? "完成 " + s.mix.rounds + " 輪・上次正確率 " + s.mix.last + "%・最佳 " + s.mix.best + "%" : "尚未完成" })]),
    ...groups,
    el("h2", { class: "section-title", text: "開局原則小測" }),
    el("button", { class: "tile", id: "quiz-tile", type: "button", style: "width:100%;text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: startQuiz }, [
      el("b", { text: "下面哪一步最符合開局原則？" }),
      el("span", { text: "10 題局面題，每題 3 個選項" }),
      el("div", { class: "rec", text: s.quiz.plays ? "最佳 " + s.quiz.best + " / 10・完成 " + s.quiz.plays + " 次" : "尚未完成" })]),
    el("p", { class: "muted", style: "margin-top:16px", text: "開局原則：控制中心、盡快出子、儘早易位、不要過早出后、不要重複走同一枚子。" }));
}

function routeTile(r) {
  const st = getS().openings.routes[r.id];
  const rec = st.mastered ? "已掌握 ✓" : st.runs ? "連續全對 " + st.streak + " / " + NEED + "・練習 " + st.runs + " 次" : "尚未練習";
  return el("button", { class: "tile", type: "button", "data-route": r.id, style: "text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: () => practice(r) }, [
    el("b", { text: r.title }), el("span", { text: r.desc }), el("div", { class: "rec", text: rec })]);
}

/* ======================= 綜合練習 ======================= */
function startMix() {
  const pool = OL.learned(D.ROUTES, getS().openings.routes).map(r => Object.assign({}, r, { ucis: routeUcis(r) }));
  if (!pool.length) return home();
  const run = { pool, list: OL.pickRound(pool, OL.MIX_SIZE), at: 0, moves: 0, correct: 0, clean: 0 };
  window.__chessopsMix = run;
  window.scrollTo(0, 0);
  practice(run.list[0], run);
}

function mixResult(run) {
  const s = update(x => { x.openings.mix = OL.applyMix(x.openings.mix, run.moves, run.correct); });
  CO.Activity.log("mini");
  clearStage();
  const p = OL.percent(run.correct, run.moves);
  stage.append(
    el("div", { class: "card score-box" }, [
      el("div", { class: "muted", text: "綜合練習・本輪正確率" }),
      el("div", { class: "big", id: "mix-score", text: p + "%" }),
      el("p", { id: "mix-detail", text: run.moves + " 步中有 " + run.correct + " 步第一次就走對；" + run.list.length + " 條路線中有 " + run.clean + " 條全對。" }),
      el("p", { class: "muted", text: "已完成 " + s.openings.mix.rounds + " 輪・最佳正確率 " + s.openings.mix.best + "%" })]),
    el("div", { class: "btn-row" }, [el("button", { class: "btn primary", id: "again", type: "button", text: "再來一輪", onclick: startMix }), el("button", { class: "btn", id: "back-home", type: "button", text: "返回選單", onclick: home })]));
}

/* ======================= 路線練習 ======================= */
/* run 有值＝綜合練習嘅一條（唔顯示路線名、唔改路線紀錄） */
function practice(route, run) {
  let ucis = routeUcis(route);
  const mine = route.side;                                   // 學習者顏色
  let idx = 0, mistakes = 0, missed = false, auto = true, lastText = null;
  clearStage();
  const wrap = el("div", { id: "board" }), fb = el("div", { id: "fb", "aria-live": "polite" });
  const log = el("div", { class: "movelist-box", id: "route-log", style: "max-height:220px" });
  const status = el("div", { class: "status-line", id: "status" });
  const retry = el("button", { class: "btn hidden", id: "retry", type: "button", text: "再試一次" });
  stage.append(
    el("div", { class: "meta-row" }, [el("span", { class: "q-prog", text: (run ? "綜合練習・第 " + (run.at + 1) + " / " + run.list.length + " 條" : route.title) + "・你執" + (mine === "w" ? "白" : "黑") }), el("span", { class: "chip gold", id: "mistakes", text: "走錯 0 次" })]),
    status, wrap, fb, el("div", { class: "btn-row" }, [retry, el("button", { class: "btn", id: "leave", type: "button", text: "返回選單", onclick: home })]),
    el("h2", { class: "section-title", text: "每一步的想法" }), log);

  const board = createBoard(wrap, {
    orientation: mine === "w" ? "white" : "black", interactive: false, promotion: "ask",
    onMove(move) { if (!auto) onLearnerMove(move); }
  });
  liveBoard = board;

  /* 綜合練習：走咗另一條學過路線嘅下一步，就轉去嗰條路線 */
  function switchTo(u) {
    const other = run && OL.switchRoute(run.pool, run.pool.find(r => r.id === route.id), idx, u);
    if (!other) return false;
    route = other; ucis = other.ucis;
    return true;
  }

  function note(i) { return route.notes[i]; }
  function addLog(i, san) {
    const n = Math.floor(i / 2) + 1, white = i % 2 === 0;
    log.append(el("div", {}, [el("b", { text: (white ? n + ". " : n + "… ") + san + "　" }), el("span", { text: note(i) })]));
    log.scrollTop = log.scrollHeight;
  }
  const side = i => (i % 2 === 0 ? "w" : "b");

  async function playOpponentUntilMine() {
    auto = true; board.setInteractive(false);
    while (idx < ucis.length && side(idx) !== mine) {
      status.textContent = "對手思考中…"; status.dataset.turn = "opp";
      const spd = CO.Speed.current();
      await delay(CO.Speed.pauseMs(spd));                   // 電腦出棋速度（設定）
      if (!wrap.isConnected) return;                        // 已經離開呢個畫面
      const u = ucis[idx];
      const m = board.play({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }, { duration: spd.anim });
      addLog(idx, m.san); idx++;
      lastText = CO.Speed.describeMove(m, "對手");
    }
    auto = false;
    if (idx >= ucis.length) return finish();
    board.setInteractive(mine === "w" ? "white" : "black");
    status.textContent = lastText || "輪到你：走出這條路線的下一步"; status.dataset.turn = "me";
  }

  function onLearnerMove(move) {
    const u = uciOf(move);
    if (u === ucis[idx] || switchTo(u)) {
      if (run) { run.moves++; if (!missed) run.correct++; missed = false; }
      CO.Feedback.show(fb, { ok: true, title: "走對了！", text: note(idx) });
      addLog(idx, move.san); idx++; board.clearShapes(); lastText = null;
      board.feedback(true);
      if (idx >= ucis.length) return finish();
      playOpponentUntilMine();
    } else if (((route.alts && route.alts[idx]) || []).some(a => a.uci === u)) {
      // 「也可以」走法（Stockfish 驗證勝率跌幅 < 0.03，符合開局原則）：唔當錯，還原棋步，等學習者走主線；唔影響「連續 3 次全對」
      board.undo(); board.clearShapes();
      board.setInteractive(mine === "w" ? "white" : "black");
      CO.Feedback.show(fb, { ok: true, title: "也可以！", text: "不過這條路線練習的是 " + route.moves[idx] + "，請再走一次。" });
    } else {
      mistakes++; missed = true;
      stage.querySelector("#mistakes").textContent = "走錯 " + mistakes + " 次";
      board.undo(); board.setInteractive(false); board.feedback(false);
      const exp = ucis[idx];
      board.setShapes([{ orig: exp.slice(0, 2), dest: exp.slice(2, 4), brush: "green" }]);
      const san = new Chess(board.game.fen()).move({ from: exp.slice(0, 2), to: exp.slice(2, 4), promotion: exp[4] }).san;
      CO.Feedback.show(fb, { ok: false, title: "走錯了", text: "這條路線的下一步是 " + san + "（綠色箭頭）。" + note(idx) });
      retry.classList.remove("hidden");
    }
  }
  retry.addEventListener("click", () => { retry.classList.add("hidden"); CO.Feedback.clear(fb); board.clearShapes(); board.setInteractive(mine === "w" ? "white" : "black"); status.textContent = lastText || "輪到你：走出這條路線的下一步"; });

  function finish() {
    board.setInteractive(false);
    const clean = mistakes === 0;
    if (run) return finishMix(clean);
    let st;
    update(s => {
      const r = s.openings.routes[route.id];
      st = OL.applyRun(r, clean);
      s.openings.routes[route.id] = st;
    });
    CO.Activity.log("mini");
    status.textContent = "路線完成";
    CO.Feedback.show(fb, { ok: clean, title: clean ? (st.mastered && st.streak === NEED ? "已掌握這條路線！" : "全對！") : "完成，但這次走錯了 " + mistakes + " 次",
      text: clean ? "連續全對 " + st.streak + " / " + NEED + " 次" + (st.mastered ? "，已掌握。" : "，再練 " + (NEED - st.streak) + " 次就掌握。") : "連續全對次數歸零，再練習一次吧。" });
    stage.querySelector("#leave").before(el("button", { class: "btn primary", id: "again", type: "button", text: "再練一次", onclick: () => practice(route) }));
  }

  function finishMix(clean) {
    if (clean) run.clean++;
    status.textContent = "路線完成";
    CO.Feedback.show(fb, { ok: clean, title: clean ? "全對！" : "完成，但這次走錯了 " + mistakes + " 次", text: "這條路線是「" + route.title + "」。" });
    const last = run.at === run.list.length - 1;
    stage.querySelector("#leave").before(el("button", { class: "btn primary", id: "next", type: "button", text: last ? "看結果" : "下一條 ›", onclick() {
      window.scrollTo(0, 0);
      if (last) return mixResult(run);
      run.at++; practice(run.list[run.at], run);
    } }));
  }

  playOpponentUntilMine();
}

/* ======================= 開局原則小測 ======================= */
function startQuiz() {
  let i = 0, score = 0;
  function show() {
    const q = D.QUIZ[i];
    clearStage();
    const wrap = el("div", { id: "board" }), fb = el("div", { id: "fb", "aria-live": "polite" });
    const next = el("button", { class: "btn primary hidden", id: "next", type: "button", text: i === D.QUIZ.length - 1 ? "看結果" : "下一題 ›" });
    const box = el("div", { class: "opt-list" });
    stage.append(
      el("div", { class: "meta-row" }, [el("span", { class: "q-prog", text: "第 " + (i + 1) + " / " + D.QUIZ.length + " 題" }), el("span", { class: "chip gold", text: "得分 " + score })]),
      el("div", { class: "bar" }, [el("i", { style: "width:" + (i / D.QUIZ.length * 100) + "%" })]),
      el("div", { class: "q-text", text: "下面哪一步最符合開局原則？（" + (q.turn === "w" ? "白方" : "黑方") + "走棋）" }), wrap, box, fb, el("div", { class: "btn-row" }, [next]));
    const board = createBoard(wrap, { fen: q.fen, orientation: q.turn === "w" ? "white" : "black", interactive: false, viewOnly: true });
    liveBoard = board;
    q.options.forEach(o => box.append(el("button", { class: "opt", type: "button", "data-uci": o.uci, text: "走 " + o.san, onclick() {
      const ok = o.uci === q.answer;
      if (ok) score++;
      box.querySelectorAll(".opt").forEach(b => { b.disabled = true; if (b.dataset.uci === q.answer) b.classList.add("right"); });
      if (!ok) box.querySelector('[data-uci="' + o.uci + '"]').classList.add("wrong");
      board.setShapes([{ orig: q.answer.slice(0, 2), dest: q.answer.slice(2, 4), brush: "green" }].concat(ok ? [] : [{ orig: o.uci.slice(0, 2), dest: o.uci.slice(2, 4), brush: "red" }]));
      board.feedback(ok);
      CO.Feedback.show(fb, { ok, title: ok ? "答對了！" : "答錯了", text: q.explain });
      next.classList.remove("hidden");
    } })));
    next.addEventListener("click", () => { i++; window.scrollTo(0, 0); i < D.QUIZ.length ? show() : result(); });
  }
  function result() {
    const s = update(x => { x.openings.quiz.plays += 1; x.openings.quiz.best = Math.max(x.openings.quiz.best, score); });
    clearStage();
    stage.append(
      el("div", { class: "card score-box" }, [
        el("div", { class: "muted", text: "開局原則小測" }),
        el("div", { class: "big", id: "quiz-score", text: score + " / " + D.QUIZ.length }),
        el("p", { text: score >= 9 ? "非常好，開局原則掌握得很好！" : "多練習幾次，記住：控制中心、盡快出子、儘早易位。" }),
        el("p", { class: "muted", text: "最佳成績 " + s.openings.quiz.best + " / 10・已完成 " + s.openings.quiz.plays + " 次" })]),
      el("div", { class: "btn-row" }, [el("button", { class: "btn primary", id: "again", type: "button", text: "再試一次", onclick: startQuiz }), el("button", { class: "btn", id: "back-home", type: "button", text: "返回選單", onclick: home })]));
  }
  show();
}

home();
