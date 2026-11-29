/*
 * 賽後檢討「自己再想一次」（參考 chess.com Retry、Lichess「從錯誤中學習」）。對電腦下棋嘅檢討同「我的對局」分析共用呢一套。
 *  - 逐個大錯、錯著（包括漏殺、漏吃、送子、被將死）顯示走錯之前嘅局面，畀玩家自己試走，唔即刻講答案。
 *  - 判斷（js/retry-logic.js）：同引擎最佳步比較，勝率跌幅 < config.RETRY.ACCEPT_DROP 就當啱；原本有將死，要走出將死先算啱。
 *  - 每個位置 config.RETRY.ATTEMPTS（2）次機會；2 次都錯先用箭頭同說明顯示較好走法；可以「跳過」。
 *  - 完成後顯示「重試成績：X / Y」；重試失敗嘅局面可以「加入我的謎題」（最多 50 題）；然後去完整檢討清單（onDone）。
 *  - 版面：棋盤上方只有固定高度嘅標題行同狀態行（「正在檢查…」固定喺狀態行），所以試走、檢查、回饋時棋盤唔會移位。
 *
 *   runRetry({ stage, mgr, items, color, date, onDone })
 *     items＝RT.pickItems(res.moves)（每項有 fenBefore、bestUci、bestSan、evalBefore、uci、san、cls、reason、lossCp、moveNo）
 */
import { createBoard } from "./board.js";

const CO = window.ChessOps;
const { el } = CO.Util;
const RT = CO.RetryLogic, RV = CO.ReviewLogic, CFG = CO.Config, MG = CO.MyGames, ST = CO.State;
const uciOf = m => m.from + m.to + (m.promotion || "");

function lossText(loss) { return loss >= CFG.REVIEW.MATE_CP ? "涉及將死" : "損失約 " + (loss / 100).toFixed(1) + " 兵"; }

/* 加入我的謎題：回傳 "added"｜"dup"｜"full"｜"none" */
export function addToMyPuzzles(m, color, date) {
  const puz = MG.puzzleFromMove(m, color, date);
  if (!puz) return "none";
  let status = "none";
  const s = ST.loadState();
  const r = MG.addPuzzle(s.mygames.puzzles, puz);
  status = r.status;
  if (r.status === "added") { s.mygames.puzzles = r.list; ST.saveState(s); }
  return status;
}
const ADD_TEXT = {
  added: n => "已加入我的謎題（現在有 " + n + " / " + CFG.MYGAMES.MAX_PUZZLES + " 題）。",
  dup: () => "這題已經在我的謎題內。",
  full: () => "我的謎題已滿 " + CFG.MYGAMES.MAX_PUZZLES + " 題，請先到戰術謎題頁面練習並移除不需要的題目。",
  none: () => "沒有引擎建議，無法加入。"
};

export function runRetry(opts) {
  const { stage, mgr, items, color, date, onDone } = opts;
  const recs = items.map(() => RT.newRecord());
  let i = 0;
  const side = color === "w" ? "白方" : "黑方";

  function showItem() {
    const m = items[i];
    stage.textContent = "";
    let busy = false, board;
    const status = el("div", { class: "status-line", id: "rt-status", "data-turn": "me", text: side + "走棋：找出最好的一步" });
    const fb = el("div", { id: "fb", "aria-live": "polite" });
    const wrap = el("div", { id: "board" });
    const tries = el("span", { class: "chip gold", id: "rt-tries" });
    const skipBtn = el("button", { class: "btn", id: "rt-skip", type: "button", text: "跳過", onclick: doSkip });
    const nextBtn = el("button", { class: "btn primary hidden", id: "rt-next", type: "button", text: i === items.length - 1 ? "看重試成績" : "下一題 ›", onclick: () => { i++; window.scrollTo(0, 0); i < items.length ? showItem() : showScore(); } });
    const addBtn = el("button", { class: "btn hidden", id: "rt-add", type: "button", text: "加入我的謎題", onclick() {
      const st = addToMyPuzzles(m, color, date);
      CO.Feedback.show(fb, { ok: st === "added" || st === "dup", title: st === "added" ? "已加入" : st === "dup" ? "已經加入" : "無法加入", text: ADD_TEXT[st](ST.loadState().mygames.puzzles.length) });
      if (st === "added" || st === "dup") addBtn.disabled = true;
    } });
    const exitBtn = el("button", { class: "btn", id: "rt-exit", type: "button", text: "略過重試，直接看檢討", onclick: () => onDone() });
    stage.append(
      el("div", { class: "meta-row" }, [el("span", { class: "q-prog", id: "rt-prog", text: "自己再想一次・第 " + (i + 1) + " / " + items.length + " 題" }), tries]),
      status, wrap, fb,
      el("div", { class: "btn-row" }, [skipBtn, nextBtn, addBtn]),
      el("div", { class: "btn-row" }, [exitBtn]));

    const paintTries = () => { tries.textContent = "還有 " + Math.max(0, CFG.RETRY.ATTEMPTS - recs[i].tries) + " 次機會"; };
    const setStatus = (text, turn) => { status.textContent = text; status.dataset.turn = turn; };
    paintTries();

    board = createBoard(wrap, { fen: m.fenBefore, orientation: color === "w" ? "white" : "black", interactive: "turn", promotion: "ask", onMove });
    window.__chessopsRetry = { board, item: () => items[i], recs: () => recs };

    function lockDone() { board.setInteractive(false); skipBtn.classList.add("hidden"); nextBtn.classList.remove("hidden"); }

    async function onMove(move) {
      if (busy || recs[i].done) return;
      busy = true; board.lock(); setStatus("正在檢查…", "opp");
      const uci = uciOf(move), mate = board.game.isCheckmate();
      let afterOpp = null;
      if (!mate) {
        if (board.game.isGameOver()) afterOpp = { cp: 0, mate: null };                 // 和棋終局
        else if (uci !== m.bestUci) {
          try { const r = await mgr.run(board.game.fen(), { movetime: CFG.REVIEW.maxMsPerMove, depth: CFG.REVIEW.maxDepth }); afterOpp = { cp: r.info.cp, mate: r.info.mate }; } catch (e) { afterOpp = null; }
        }
      }
      const j = RT.judgeMove(m, uci, mate, afterOpp);
      const st = RT.step(recs[i], j.correct);
      recs[i] = st.rec; paintTries();
      busy = false;
      if (st.action === "correct") {
        board.unlock(); board.feedback(true); lockDone(); setStatus("答對了！", "over");
        CO.Feedback.show(fb, { ok: true, title: "答對了！", text: j.reason === "close" ? "你走的不是引擎最佳步，但勝率差別很小（少於 " + Math.round(CFG.RETRY.ACCEPT_DROP * 100) + "%），也算答對。" : j.reason === "keepmate" ? "你保持了將死的機會，答對了。" : "這是引擎認為最好的一步。" });
        return;
      }
      board.undo(); board.unlock(); board.feedback(false);
      if (st.action === "retry") {
        setStatus(side + "走棋：再想一次", "me");
        CO.Feedback.show(fb, { ok: false, title: "這步不是最好的", text: (j.reason === "noeval" ? "引擎暫時無法檢查，只接受引擎最佳步。" : j.reason === "lostmate" ? "原本有將死的機會，這步沒有保持將死。" : "還有一次機會，再想想。") });
        return;
      }
      // 用晒機會：先公佈答案（綠色箭頭）同說明
      board.setInteractive(false);
      board.setShapes([{ orig: m.bestUci.slice(0, 2), dest: m.bestUci.slice(2, 4), brush: "green" }]);
      lockDone(); addBtn.classList.remove("hidden"); setStatus("較好的走法：" + (m.bestSan || ""), "over");
      CO.Feedback.show(fb, { ok: false, title: "兩次機會都用完了", text: (m.bestSan ? "較好的走法是 " + m.bestSan + "（綠色箭頭）。" : "") + (m.reason ? "原因：" + RV.REASON_TEXT[m.reason] + "。" : "") + "你原來走的是 " + m.san + "，" + lossText(m.lossCp) + "。" });
    }

    function doSkip() {
      if (busy || recs[i].done) return;
      recs[i] = RT.skip(recs[i]);
      i++; window.scrollTo(0, 0);
      i < items.length ? showItem() : showScore();
    }
  }

  function showScore() {
    stage.textContent = "";
    const failed = items.map((m, k) => ({ m, k, rec: recs[k] })).filter(x => !x.rec.correct);
    const sc = RT.score(recs);
    stage.append(
      el("div", { class: "card score-box", id: "rt-result" }, [
        el("div", { class: "muted", text: "自己再想一次" }),
        el("div", { class: "big", id: "rt-score", text: RT.scoreText(recs) }),
        el("p", { class: "muted", text: sc.correct === sc.total ? "全部答對，很好！" : "答不到的位置可以加入「我的謎題」，之後再練習。" })]));
    if (failed.length) {
      stage.append(el("h2", { class: "section-title", text: "沒有答對的位置" }));
      failed.forEach(({ m, rec }) => {
        const msg = el("span", { class: "muted", "data-msg": "1" });
        const b = el("button", { class: "btn", type: "button", "data-act": "add", text: "加入我的謎題", onclick() {
          const st = addToMyPuzzles(m, color, date);
          msg.textContent = ADD_TEXT[st](ST.loadState().mygames.puzzles.length);
          if (st === "added" || st === "dup") b.disabled = true;
        } });
        stage.append(el("div", { class: "card", style: "margin-top:10px", "data-k": m.moveNo }, [
          el("div", { text: "第 " + m.moveNo + " 步・" + RV.CLASS_NAME[m.cls] + "：你走了 " + m.san + (m.bestSan ? "，較好的是 " + m.bestSan : "") + "（" + (rec.skipped ? "跳過" : "未答對") + "）" }),
          el("div", { class: "btn-row" }, [b]), msg]));
      });
    }
    stage.append(el("div", { class: "btn-row" }, [el("button", { class: "btn primary", id: "rt-to-review", type: "button", text: "查看完整檢討", onclick: () => onDone() })]));
  }

  if (!items.length) { onDone(); return; }
  showItem();
}
