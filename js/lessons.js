/*
 * 技巧課（參考 Lichess「練習」：先說明，再示範，然後自己練習）
 *  - 3 個單元、14 課（原則 4、殺法 4、戰術 6）。內容喺 data/lessons/<id>.json（tools/build-lessons.js 產生）。
 *  - 每課：說明卡（3–5 點＋示意棋盤）→ 示範（1 個真實局面，App 逐步走出解法，每步一句解釋，撳「下一步」先繼續）→ 練習 5 題。
 *      殺法、戰術：Lichess 謎題，規則同「戰術謎題」一樣（對手第一步自動走、走錯顯示箭頭、最後一步其他將死都算啱）。
 *      原則：三選一局面題（答案用 Stockfish depth 14 驗證係三個選項之中最好）。
 *  - 5 題答啱 4 題或以上 = 完成本課（⭐）；完成後可以「再練 5 題」（同主題其他題目）。技巧課唔計謎題分。
 *  - 每輪練習完成（5 題都答咗）計入每日任務「小練習」。
 *  - 版面：頂部（標題行、狀態行）固定高度，棋盤喺所有步驟（說明、示範、練習）嘅位置一樣；文字同按鈕全部放喺棋盤下面。
 */
import { createBoard } from "./board.js";
import { Chess } from "../vendor/chess.js/chess.esm.js";

const CO = window.ChessOps;
const { el } = CO.Util;
const LL = CO.LessonsLogic, ST = CO.State, CFG = CO.Config;
const stage = document.getElementById("stage");
const LABEL = ["A", "B", "C"];
const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const pad = n => String(n).padStart(2, "0");
const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const cache = new Map();
async function loadLesson(id) {
  if (!cache.has(id)) {
    const res = await fetch("data/lessons/" + id + ".json");
    if (!res.ok) throw new Error("載入課程失敗：" + id);
    cache.set(id, await res.json());
  }
  return cache.get(id);
}
/* 離開一個步驟前先銷毀棋盤：棋盤元素被移走之後，Chessground 再畫箭頭會喺 console 出 NaN 錯誤 */
let currentBoard = null;
function clearStage() { if (currentBoard) { try { currentBoard.destroy(); } catch (e) { /* 忽略 */ } currentBoard = null; } stage.textContent = ""; }
const STEPS = ["說明", "示範", "練習"];
const colorName = c => (c === "w" ? "白方" : "黑方");

/* ---------- 課程列表 ---------- */
function home() {
  const s = ST.loadState();
  const done = LL.doneCount(s.lessons);
  clearStage();
  stage.append(el("div", { class: "card score-box" }, [
    el("div", { class: "muted", text: "技巧課" }),
    el("div", { class: "big", id: "lessons-done", text: "已完成 " + done + " / " + LL.LESSONS.length + " 課" }),
    el("p", { class: "muted", text: "每課先看說明，再看示範，然後自己練習 5 題。答對 " + CFG.LESSONS.PASS + " 題或以上就完成這一課。" })]));
  LL.UNITS.forEach(u => {
    const list = LL.lessonsOf(u.id), n = list.filter(l => LL.recordOf(s.lessons, l.id).done).length;
    stage.append(
      el("h2", { class: "section-title", text: u.name + "（" + n + " / " + list.length + "）" }),
      el("p", { class: "muted", text: u.sub }),
      el("div", { class: "tile-grid" }, list.map(l => {
        const r = LL.recordOf(s.lessons, l.id);
        return el("button", { class: "tile lesson-tile", type: "button", "data-lesson": l.id, style: "text-align:left;color:inherit;font:inherit;cursor:pointer", onclick: () => openLesson(l.id) }, [
          el("b", { text: l.title }),
          el("span", { text: l.en }),
          el("span", { class: "rec", text: r.done ? "★ 已完成・最佳 " + r.best + " / 5" : r.plays ? "最佳 " + r.best + " / 5・未完成" : "還沒有開始" })]);
      })));
  });
}

/* ---------- 共用：頂部（固定高度）＋ 棋盤 ---------- */
function header(lesson, stepIdx, statusText, extra) {
  const chips = STEPS.map((t, i) => el("span", { class: "chip" + (i === stepIdx ? " accent" : ""), "data-step": i, text: t }));
  const head = el("div", { class: "lesson-head" }, [el("span", { class: "q-prog", id: "lesson-title", text: lesson.title }), el("span", { class: "lesson-steps" }, chips.concat(extra ? [el("span", { class: "chip gold", id: "lesson-prog", text: extra })] : []))]);
  const status = el("div", { class: "status-line", id: "status", "data-turn": "me", text: statusText });
  return { head, status };
}
/* 謎題：FEN 係「對手走之前」，所以你執嘅顏色同輪走嘅一方相反 */
const solverOrient = fen => (new Chess(fen).turn() === "w" ? "black" : "white");

/* ---------- 1. 說明卡 ---------- */
async function openLesson(id) {
  clearStage(); stage.append(el("p", { class: "muted", text: "載入課程中…" }));
  let lesson;
  try { lesson = await loadLesson(id); } catch (e) { stage.textContent = "載入失敗：" + e.message; return; }
  window.scrollTo(0, 0);
  showCard(lesson);
}

function showCard(lesson) {
  clearStage();
  const { head, status } = header(lesson, 0, "說明：" + lesson.title);
  const wrap = el("div", { id: "board" });
  const b = lesson.card.board;
  stage.append(head, status, wrap,
    el("p", { class: "muted", id: "card-caption", text: b.caption }),
    el("div", { class: "card", id: "card-points" }, [
      el("p", { id: "lesson-goal", style: "margin:0 0 8px;font-weight:700", text: lesson.goal }),
      el("ul", { class: "pts" }, lesson.card.points.map(p => el("li", { text: p })))]));
  const board = currentBoard = createBoard(wrap, { fen: b.fen, orientation: b.orientation, interactive: false });
  board.setShapes(b.shapes || []);
  const row = el("div", { class: "btn-row" }, [
    el("button", { class: "btn", type: "button", id: "back-list", text: "返回課程列表", onclick: home }),
    el("button", { class: "btn primary", type: "button", id: "to-demo", text: "下一步：看示範", onclick: () => { window.scrollTo(0, 0); showDemo(lesson); } })]);
  if (lesson.card.link) row.prepend(el("a", { class: "btn", id: "card-link", href: lesson.card.link.href, text: lesson.card.link.text }));
  stage.append(row);
}

/* ---------- 2. 示範 ---------- */
function showDemo(lesson) {
  clearStage();
  const d = lesson.demo, steps = d.steps, isChoice = lesson.kind === "choice";
  const fen = isChoice ? d.item.fen : d.fen;
  const { head, status } = header(lesson, 1, "示範：按「下一步」開始");
  const wrap = el("div", { id: "board" });
  const text = el("div", { class: "card", id: "demo-text", "aria-live": "polite" }, [el("p", { style: "margin:0", text: isChoice ? "這是示範。按「下一步」，逐個選項看看每一步的想法。" : "這是示範：一個真實局面，App 會逐步走出解法。按「下一步」，看看每一步的想法。" })]);
  const next = el("button", { class: "btn primary", type: "button", id: "demo-next", text: "下一步" });
  stage.append(head, status, wrap, text, el("div", { class: "btn-row" }, [el("button", { class: "btn", type: "button", id: "demo-back", text: "返回說明", onclick: () => showCard(lesson) }), next]));
  const board = currentBoard = createBoard(wrap, { fen, orientation: isChoice ? (d.item.side === "w" ? "white" : "black") : solverOrient(fen), interactive: false });
  let i = 0;
  const spd = CO.Speed.current();
  function advance() {
    if (i >= steps.length) { window.scrollTo(0, 0); runPractice(lesson, lesson.practice, "practice"); return; }
    const s = steps[i];
    if (!isChoice) {
      board.play(parse(s.uci), { duration: spd.anim });
      board.setShapes(i === 1 ? lesson.card.board.shapes : []);            // 關鍵一步：用箭頭同圈標出重點（同說明卡一樣）；其他步驟唔畫
    } else board.setShapes(s.shapes || []);
    status.textContent = "示範：第 " + (i + 1) + " / " + steps.length + " 步";
    text.textContent = "";
    text.append(el("p", { style: "margin:0", id: "demo-line", text: s.text }));
    i++;
    next.textContent = i >= steps.length ? "開始練習" : "下一步";
  }
  next.addEventListener("click", advance);
  window.__chessopsLesson = { board, steps: () => steps.length, shown: () => i };
}

/* ---------- 3. 練習（5 題） ---------- */
async function runPractice(lesson, items, mode) {
  const results = [];
  for (let k = 0; k < items.length; k++) {
    const ctx = { lesson, index: k, total: items.length, mode };
    results.push(await (lesson.kind === "choice" ? runChoice(items[k], ctx) : runPuzzle(items[k], ctx)));
  }
  finishRound(lesson, results, mode);
}

function practiceHead(ctx, status) {
  return header(ctx.lesson, 2, status, (ctx.mode === "more" ? "再練・" : "") + "第 " + (ctx.index + 1) + " / " + ctx.total + " 題");
}

/* 殺法、戰術：Lichess 謎題（規則同戰術謎題一樣；唔計謎題分、冇提示） */
function runPuzzle(row, ctx) {
  return new Promise(resolve => {
    clearStage();
    const [id, fen, movesStr] = row, moves = movesStr.split(" ");
    const playerColor = new Chess(fen).turn() === "w" ? "black" : "white";
    let idx = 0, mistakes = 0, auto = true, finished = false;
    const { head, status } = practiceHead(ctx, "對手先走一步…");
    status.dataset.turn = "opp";
    const wrap = el("div", { id: "board" }), fb = el("div", { id: "fb", "aria-live": "polite" });
    const retryBtn = el("button", { class: "btn hidden", type: "button", id: "retry", text: "再試一次" });
    const nextBtn = el("button", { class: "btn primary hidden", type: "button", id: "next", text: ctx.index === ctx.total - 1 ? "看結果" : "下一題 ›" });
    stage.append(head, status, wrap, fb, el("div", { class: "btn-row" }, [retryBtn, nextBtn]));

    const board = currentBoard = createBoard(wrap, {
      fen, orientation: playerColor, interactive: false, promotion: "ask",
      onMove(move) {
        if (auto || finished) return;
        const uci = move.from + move.to + (move.promotion || "");
        const mate = board.game.isCheckmate();
        if (uci === moves[idx] || mate) {                                  // 最後一步其他將死都算啱
          idx++; board.clearShapes();
          if (mate || idx >= moves.length) return solved();
          board.setInteractive(false);
          const spd = CO.Speed.current();
          status.textContent = "對手回應中…"; status.dataset.turn = "opp";
          setTimeout(() => {
            auto = true; const om = board.play(parse(moves[idx]), { duration: spd.anim }); idx++; auto = false;
            board.setInteractive(playerColor);
            status.textContent = CO.Speed.describeMove(om, "對手"); status.dataset.turn = "me";
          }, CO.Speed.pauseMs(spd));
        } else wrongMove();
      }
    });
    function start() {
      auto = true; idx = 0; finished = false;
      board.load(fen); board.setInteractive(false);
      retryBtn.classList.add("hidden"); nextBtn.classList.add("hidden"); CO.Feedback.clear(fb);
      status.textContent = "對手先走一步…"; status.dataset.turn = "opp";
      const spd = CO.Speed.current();
      setTimeout(() => {
        const om = board.play(parse(moves[0]), { duration: spd.anim }); idx = 1; auto = false;
        board.setInteractive(playerColor);
        status.textContent = CO.Speed.describeMove(om, "對手"); status.dataset.turn = "me";
      }, CO.Speed.pauseMs(spd));
    }
    function solved() {
      finished = true; board.setInteractive(false); board.feedback(true);
      CO.Feedback.show(fb, { ok: true, title: mistakes ? "這次答對了" : "答對了！", text: mistakes ? "這題之前答錯過，不計入答對題數。" : "" });
      status.textContent = "完成"; status.dataset.turn = "over";
      nextBtn.classList.remove("hidden");
    }
    function wrongMove() {
      mistakes++;
      board.undo(); board.setInteractive(false); board.feedback(false);
      board.setShapes([{ orig: moves[idx].slice(0, 2), dest: moves[idx].slice(2, 4), brush: "green" }]);
      CO.Feedback.show(fb, { ok: false, title: "答錯了", text: "綠色箭頭是正確的走法。" });
      retryBtn.classList.remove("hidden"); nextBtn.classList.remove("hidden");
    }
    retryBtn.addEventListener("click", start);
    nextBtn.addEventListener("click", () => { window.scrollTo(0, 0); resolve({ id, ok: mistakes === 0 }); });
    window.__chessopsLesson = { board, item: () => row, expected: () => moves[idx], mistakes: () => mistakes,
      wrongMove: () => { const m = board.game.moves({ verbose: true }).find(x => (x.from + x.to + (x.promotion || "")) !== moves[idx] && !/#/.test(x.san)); return m.from + m.to + (m.promotion || ""); } };
    start();
  });
}

/* 原則：三選一局面題 */
function runChoice(it, ctx) {
  return new Promise(resolve => {
    clearStage();
    const { head, status } = practiceHead(ctx, colorName(it.side) + "走棋：選出最好的一步");
    const wrap = el("div", { id: "board" }), fb = el("div", { id: "fb", "aria-live": "polite" });
    const q = el("p", { id: "choice-q", style: "margin:8px 2px;font-weight:700", text: it.q });
    const btns = it.options.map((o, i) => el("button", { class: "btn opt-btn", type: "button", "data-i": i, id: "opt-" + i, text: LABEL[i] + "．" + o.label + "（" + o.san + "）", onclick: () => pick(i) }));
    const notes = el("div", { id: "opt-notes" });
    const nextBtn = el("button", { class: "btn primary hidden", type: "button", id: "next", text: ctx.index === ctx.total - 1 ? "看結果" : "下一題 ›" });
    stage.append(head, status, wrap, q, el("div", { class: "opt-list" }, btns), fb, notes, el("div", { class: "btn-row" }, [nextBtn]));
    const board = currentBoard = createBoard(wrap, { fen: it.fen, orientation: it.side === "w" ? "white" : "black", interactive: false });
    let ok = false, done = false;
    function pick(i) {
      if (done) return;
      done = true; ok = i === it.answer;
      btns.forEach((b, k) => { b.disabled = true; b.classList.toggle("right", k === it.answer); b.classList.toggle("wrong", k === i && !ok); });
      board.setShapes(it.options.map((o, k) => ({ orig: o.uci.slice(0, 2), dest: o.uci.slice(2, 4), brush: k === it.answer ? "green" : "red" })));
      board.feedback(ok);
      const ans = LABEL[it.answer] + "（" + it.options[it.answer].san + "）";
      CO.Feedback.show(fb, { ok, title: ok ? "答對了！" : "答錯了", text: (ok ? "" : "答案是選項 " + ans + "。") + it.why });
      status.textContent = ok ? "答對了" : "答案：選項 " + LABEL[it.answer]; status.dataset.turn = "over";
      notes.append(el("div", { class: "card opt-notes" }, it.options.map((o, k) => el("p", { style: "margin:6px 0", text: (k === it.answer ? "✓ " : "✗ ") + LABEL[k] + "（" + o.san + "）：" + o.note }))));
      nextBtn.classList.remove("hidden");
    }
    nextBtn.addEventListener("click", () => { window.scrollTo(0, 0); resolve({ id: it.fen, ok }); });
    window.__chessopsLesson = { board, item: () => it, answer: () => it.answer };
  });
}

/* ---------- 4. 結果 ---------- */
function finishRound(lesson, results, mode) {
  const correct = results.filter(r => r.ok).length;
  const s = ST.loadState();
  const r = LL.applyRound(s.lessons, lesson.id, correct, todayStr());
  s.lessons = r.lessons;
  ST.saveState(s);
  CO.Activity.log("mini");                                              // 完成一輪練習（或者「再練 5 題」）：計入每日任務「小練習」
  const rec = LL.recordOf(r.lessons, lesson.id);
  clearStage();
  stage.append(
    el("div", { class: "card score-box", id: "round-result" }, [
      el("div", { class: "muted", text: lesson.title + (mode === "more" ? "・再練 5 題" : "・練習") }),
      el("div", { class: "big", id: "round-score", text: correct + " / " + results.length }),
      el("p", { id: "round-text", text: LL.resultText(correct) }),
      el("div", { class: "stars", id: "round-star", text: r.passed ? "★ 已完成" : "" }),
      el("p", { class: "muted", id: "round-best", text: "這一課的最佳成績：" + rec.best + " / 5" })]),
    el("div", { class: "btn-row" }, [
      el("button", { class: "btn primary", type: "button", id: "more", text: "再練 5 題", onclick: () => { window.scrollTo(0, 0); const cur = LL.recordOf(ST.loadState().lessons, lesson.id); runPractice(lesson, LL.moreRound(lesson.more, cur.plays - 1), "more"); } }),
      el("button", { class: "btn", type: "button", id: "back-list", text: "返回課程列表", onclick: home })]));
  if (!r.passed) stage.append(el("div", { class: "btn-row" }, [el("button", { class: "btn", type: "button", id: "again-card", text: "重看說明卡", onclick: () => showCard(lesson) }),
    el("button", { class: "btn", type: "button", id: "retry-practice", text: "再試這 5 題", onclick: () => runPractice(lesson, lesson.practice, "practice") })]));
}

home();
