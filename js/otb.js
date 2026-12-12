/*
 * 輸入實體比賽棋局（第 14 階段；放喺 mygames.html「我的對局」入面）
 *  - 資料表單 → 輸入棋步（棋盤輸入／記譜輸入，隨時切換；退回上一步；每步自動存草稿）→ 完成／記錄到此為止 → 賽後檢討
 *  - 實體比賽紀錄：最多 30 局、統計、重新分析、複製 PGN、刪除
 *  純邏輯喺 js/otb-logic.js；賽後檢討由 mygames.js 嘅 analyze() 做。
 *  對手名稱只存喺本機。
 */
import { createBoard } from "./board.js";
import { Chess } from "../vendor/chess.js/chess.esm.js";

const CO = window.ChessOps;
const { el } = CO.Util;
const OT = CO.OtbLogic, NL = CO.NotationLogic, ST = CO.State, Dialog = CO.Dialog, RV = CO.ReviewLogic;
const ROUTES = CO.Openings.ROUTES;
const getS = () => ST.loadState();
function update(fn) { const s = ST.loadState(); fn(s); return ST.saveState(s); }
const RES = { win: "勝", loss: "負", draw: "和" };
const colorName = c => (c === "w" ? "白" : "黑");
const today = () => CO.Daily.dateKey(new Date());

async function copyPgn(pgn) {
  try { await navigator.clipboard.writeText(pgn); await Dialog.show({ title: "已複製 PGN", text: "可以貼到其他棋類程式或網站分析。", buttons: [{ key: "ok", label: "好", primary: true }] }); }
  catch (e) { await Dialog.show({ title: "請手動複製 PGN", text: "長按下面的文字全選後複製。", textarea: pgn, buttons: [{ key: "ok", label: "關閉", primary: true }] }); }
}

export function createOtb({ stage, backLink, home, analyze }) {
  const page = stage.closest(".page");
  let mode = "board";                       // 輸入方法：board 棋盤｜keys 記譜
  let board = null;

  /* 清畫面：拆走舊棋盤、移除輸入畫面專用嘅闊版面 */
  function clear() {
    if (board) { board.destroy(); board = null; }
    page.classList.remove("otb-wide");
    stage.textContent = "";
  }
  function goHome() { clear(); home(); }
  /* 左上角返回鍵：返回「我的對局」首頁（重新載入頁面；草稿每步已儲存） */
  function setBack(label) { backLink.href = "mygames.html"; backLink.textContent = label || "‹ 離開"; }

  /* ---------- 「我的對局」首頁嘅卡 ---------- */
  function homeCard() {
    const o = getS().otb, d = o.draft;
    const rows = [
      el("b", { style: "font-size:18px", text: "實體比賽" }),
      el("p", { class: "muted", text: "比賽後照記錄紙把棋局輸入這裡，再做檢討。棋局和對手名稱只儲存在這部裝置。" })];
    if (d) rows.push(el("p", { id: "otb-draft-info", text: "有一局未完成的草稿：" + (d.date || "") + "・" + (d.event || "未填比賽名稱") + "・已輸入 " + OT.splitMoves(d.moves).length + " 步（雙方合共）" }),
      el("div", { class: "btn-row" }, [
        el("button", { class: "btn primary", type: "button", id: "otb-resume", text: "繼續輸入", onclick: () => entry() }),
        el("button", { class: "btn", type: "button", id: "otb-discard", text: "放棄草稿", onclick: discardDraft })]));
    rows.push(el("div", { class: "btn-row" }, [
      el("button", { class: "btn" + (d ? "" : " primary"), type: "button", id: "otb-new", text: "輸入實體棋局", onclick: () => form(null) }),
      el("button", { class: "btn", type: "button", id: "otb-records", text: "實體比賽紀錄（" + o.games.length + " / " + OT.MAX_GAMES + " 局）", onclick: records })]));
    return el("div", { class: "card", id: "otb-card", style: "margin-bottom:14px" }, rows);
  }
  async function discardDraft() {
    const k = await Dialog.show({ title: "放棄這份草稿？", text: "已輸入的棋步會刪除。", buttons: [{ key: "yes", label: "放棄", danger: true }, { key: "no", label: "保留", primary: true }] });
    if (k === "yes") { update(s => { s.otb.draft = null; }); goHome(); }
  }

  /* ---------- 棋局資料 ---------- */
  const field = (label, node) => el("label", { class: "otb-field" }, [el("span", { text: label }), node]);
  const textInput = (id, value, placeholder, max) => el("input", { id, type: "text", value: value || "", placeholder, maxlength: String(max), autocomplete: "off", class: "otb-input" });
  function choice(id, options, value, onPick) {
    const row = el("div", { class: "seg-row", id, role: "group" }, options.map(([v, label]) => el("button", { class: "btn", type: "button", "data-v": v, "aria-pressed": String(v === value), text: label, onclick() {
      row.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
      onPick(v);
    } })));
    return row;
  }
  /* editing＝而家嘅草稿（修改資料）；null＝新一局 */
  function form(editing) {
    clear(); setBack();
    const v = Object.assign({ date: today(), event: "", color: "w", opp: "", result: "", clock: "15+5" }, editing || {});
    const msg = el("p", { class: "muted bad", id: "otb-form-msg", "aria-live": "polite" });
    const date = el("input", { id: "otb-date", type: "date", value: v.date, class: "otb-input" });
    const event = textInput("otb-event", v.event, "例如：校際快棋賽 第 3 輪", 40);
    const opp = textInput("otb-opp", v.opp, "可以留空", 20);
    stage.append(
      el("h2", { class: "section-title", text: editing ? "修改棋局資料" : "輸入實體棋局" }),
      el("div", { class: "card" }, [
        field("日期", date), field("比賽名稱", event),
        el("div", { class: "otb-field" }, [el("span", { text: "你執" }), choice("otb-color", [["w", "白方"], ["b", "黑方"]], v.color, x => { v.color = x; })]),
        field("對手名稱（只儲存在這部裝置）", opp),
        el("div", { class: "otb-field" }, [el("span", { text: "結果" }), choice("otb-result", OT.RESULTS.map(r => [r, OT.RESULT_LABEL[r]]), v.result, x => { v.result = x; })]),
        el("div", { class: "otb-field" }, [el("span", { text: "時限" }), choice("otb-clock", OT.CLOCKS.map(c => [c, OT.CLOCK_LABEL[c]]), v.clock, x => { v.clock = x; })]),
        msg,
        el("div", { class: "btn-row" }, [
          el("button", { class: "btn primary", type: "button", id: "otb-start", text: editing ? "返回輸入棋步" : "開始輸入棋步", async onclick() {
            if (!v.result) { msg.textContent = "請先選擇結果。"; return; }
            const old = getS().otb.draft;
            if (!editing && old && old.moves) {
              const k = await Dialog.show({ title: "取代未完成的草稿？", text: "目前的草稿已輸入雙方合共 " + OT.splitMoves(old.moves).length + " 步，開始新的一局會刪除它。", buttons: [{ key: "yes", label: "取代", danger: true }, { key: "no", label: "保留草稿", primary: true }] });
              if (k !== "yes") return;
            }
            update(s => { s.otb.draft = { date: date.value, event: event.value, color: v.color, opp: opp.value, result: v.result, clock: v.clock, moves: editing ? editing.moves : "" }; });
            entry();
          } }),
          el("button", { class: "btn", type: "button", id: "otb-cancel", text: "返回", onclick: () => (editing ? entry() : goHome()) })])]));
  }

  /* ---------- 輸入棋步 ---------- */
  function entry() {
    const draft = getS().otb.draft;
    if (!draft) return goHome();
    clear(); setBack("‹ 離開（草稿會保留）");
    page.classList.add("otb-wide");
    window.scrollTo(0, 0);
    let tokens = [], cands = [];

    const wrap = el("div", { id: "board" });
    const status = el("div", { class: "status-line", id: "otb-status" });
    const list = el("div", { class: "movelist-box", id: "otb-moves", "aria-label": "已輸入的棋譜" });
    const display = el("div", { class: "kbd-display", id: "kbd-display", "aria-live": "polite" });
    const msg = el("div", { class: "otb-msg", id: "otb-msg", "aria-live": "polite" });
    const okBtn = el("button", { class: "btn primary", type: "button", id: "kbd-ok", text: "確定", onclick: submit });
    const keys = el("div", { class: "kbd", id: "kbd" }, NL.KEY_ROWS.map(row => el("div", { class: "kbd-row" }, row.map(key =>
      el("button", { class: "btn kbd-key", type: "button", "data-key": key, text: key, onclick() { clearCands(); msg.textContent = ""; tokens = NL.pressKey(tokens, key); paintDisplay(); } })))));
    const notationPanel = el("div", { id: "otb-keys-panel" }, [display, msg, keys, el("div", { class: "btn-row" }, [okBtn])]);
    const boardHint = el("p", { class: "muted", id: "otb-board-hint", text: "照記錄紙在棋盤上走出雙方的棋步（點選棋子，再點選目的格，或者拖動）。" });
    const modeRow = choice("otb-mode", [["board", "棋盤輸入"], ["keys", "記譜輸入"]], mode, x => { mode = x; tokens = []; msg.textContent = ""; clearCands(); paintMode(); });
    const undoBtn = el("button", { class: "btn", type: "button", id: "otb-undo", text: "退回上一步", onclick() { msg.textContent = ""; clearCands(); tokens = []; if (board.game.history().length) { board.undo(); persist(); paint(); } } });

    const grid = el("div", { class: "otb-grid" });
    stage.append(
      el("div", { class: "meta-row" }, [el("span", { class: "q-prog", id: "otb-meta", text: (draft.event || "實體比賽") + "・你執" + colorName(draft.color) + "・" + draft.result.replace("1/2-1/2", "½-½") })]),
      modeRow, status, grid);
    grid.append(
        el("div", {}, [wrap]),
        el("div", { class: "otb-side" }, [
          list, boardHint, notationPanel,
          el("div", { class: "btn-row" }, [undoBtn, el("button", { class: "btn", type: "button", id: "otb-save", text: "儲存草稿", onclick: () => { persist(); goHome(); } }),
            el("button", { class: "btn", type: "button", id: "otb-edit", text: "修改資料", onclick: () => form(getS().otb.draft) })]),
          el("div", { class: "btn-row" }, [
            el("button", { class: "btn primary", type: "button", id: "otb-done", text: "完成輸入", onclick: () => finish(false) }),
            el("button", { class: "btn", type: "button", id: "otb-partial", text: "記錄到此為止", onclick: () => finish(true) })]),
          el("p", { class: "muted", text: "記錄紙不完整時，按「記錄到此為止」，只分析已輸入的部分。每走一步都會自動儲存草稿。" })]));

    board = createBoard(wrap, { orientation: draft.color === "w" ? "white" : "black", interactive: false, promotion: "ask", onMove() { tokens = []; msg.textContent = ""; clearCands(); persist(); paint(); } });
    const sans = OT.splitMoves(draft.moves);
    const g = OT.replay(Chess, sans);
    board.loadMoves(g ? OT.uciList(Chess, sans) : []);
    window.__chessopsOtb = { board, parse: s => OT.parseNotation(Chess, board.game.fen(), s) };

    /* 記譜模式：兩枚棋子都可以走到同一格時，可以直接在棋盤上點選圈出的棋子 */
    wrap.addEventListener("pointerup", e => {
      if (!cands.length) return;
      const b = wrap.querySelector("cg-board").getBoundingClientRect(), size = b.width / 8, black = draft.color === "b";
      let f = Math.floor((e.clientX - b.left) / size), r = 7 - Math.floor((e.clientY - b.top) / size);
      if (black) { f = 7 - f; r = 7 - r; }
      const hit = cands.find(m => m.from === "abcdefgh"[f] + (r + 1));
      if (hit) accept(hit, "");
    });

    function persist() { update(s => { if (s.otb.draft) s.otb.draft.moves = board.game.history().join(" "); }); }
    function paintDisplay() { display.textContent = NL.keyText(tokens) || "　"; display.classList.remove("wrong"); }
    function clearCands() { if (cands.length) { cands = []; board.clearShapes(); } }
    function paintMode() {
      grid.classList.toggle("keys", mode === "keys");
      notationPanel.classList.toggle("hidden", mode !== "keys");
      boardHint.classList.toggle("hidden", mode !== "board");
      board.setInteractive(mode === "board" ? "turn" : false);
    }
    function paint() {
      const hist = board.game.history(), turn = board.game.turn(), no = Math.floor(hist.length / 2) + 1;
      status.textContent = board.game.isCheckmate() ? "將死，棋局結束" : board.game.isStalemate() ? "逼和，棋局結束" : "輸入第 " + no + " 步：" + colorName(turn) + "方走" + (board.game.inCheck() ? "（被將軍）" : "");
      list.textContent = "";
      if (!hist.length) list.append(el("span", { class: "muted", text: "還沒有輸入棋步。" }));
      NL.numbered("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", hist).forEach((x, i) => {
        if (x.label) list.append(el("span", { class: "no", text: x.label }));
        list.append(el("span", { class: "mv" + (i === hist.length - 1 ? " cur" : ""), text: x.san }));
      });
      list.scrollTop = list.scrollHeight;
      undoBtn.disabled = !hist.length;
      paintDisplay();
    }
    function accept(move, hint) {
      clearCands(); tokens = [];
      const san = move.san;
      board.play({ from: move.from, to: move.to, promotion: move.promotion }, { duration: 150 });
      msg.textContent = hint ? san + "：" + hint : "";
    }
    function submit() {
      clearCands();
      const r = OT.parseNotation(Chess, board.game.fen(), NL.keyText(tokens));
      if (r.type === "ok") return accept(r.move, r.hint);
      display.classList.add("wrong"); msg.textContent = "";
      msg.append(el("div", { class: "otb-reason", id: "otb-reason", text: r.reason }));
      if (r.type === "ambiguous") {
        cands = r.candidates;
        board.setShapes(cands.map(m => ({ orig: m.from, brush: "yellow" })));
        msg.append(el("div", { class: "seg-row", id: "otb-cands" }, cands.map(m => el("button", { class: "btn", type: "button", "data-from": m.from, text: m.from + " 的" + OT.PIECE_NAME[m.piece], onclick: () => accept(m, "") }))));
      }
    }

    async function finish(partial) {
      const d = getS().otb.draft, moves = board.game.history();
      if (!OT.canFinish(moves, d.color)) { await Dialog.show({ title: "棋步太少", text: "最少要輸入雙方合共 2 步（而且你自己走過一步），才可以分析。", buttons: [{ key: "ok", label: "好", primary: true }] }); return; }
      let result = d.result;
      if (board.game.isCheckmate() || board.game.isStalemate()) {
        const mate = board.game.isCheckmate(), right = !mate ? "1/2-1/2" : board.game.turn() === "w" ? "0-1" : "1-0";
        if (right !== result) {
          const k = await Dialog.show({ title: "結果和棋盤不一致", text: "棋盤上是" + (mate ? "將死" : "逼和") + "，結果應該是 " + right.replace("1/2-1/2", "½-½") + "，資料填的是 " + result.replace("1/2-1/2", "½-½") + "。", buttons: [{ key: "fix", label: "改為 " + right.replace("1/2-1/2", "½-½"), primary: true }, { key: "back", label: "返回檢查棋步" }] });
          if (k !== "fix") return;
          result = right; update(s => { s.otb.draft.result = right; });
        }
      }
      const full = getS().otb.games.length >= OT.MAX_GAMES;
      const k = await Dialog.show({ title: partial ? "記錄到此為止？" : "完成輸入？",
        text: "雙方合共 " + moves.length + " 步，結果 " + result.replace("1/2-1/2", "½-½") + "。儲存後會開始分析你自己的步。" + (full ? "紀錄已有 " + OT.MAX_GAMES + " 局，儲存這局會移除最舊的一局。" : ""),
        buttons: [{ key: "yes", label: "儲存並分析", primary: true }, { key: "no", label: "繼續輸入" }] });
      if (k !== "yes") return;
      const game = { id: OT.newId(Date.now()), added: today(), date: d.date, event: d.event, color: d.color, opp: d.opp, result, clock: d.clock, partial, moves: moves.join(" "),
        opening: OT.compareOpening(moves, d.color, ROUTES), review: null };
      update(s => { s.otb.games = OT.addGame(s.otb.games, game).list; s.otb.draft = null; });
      analyzeGame(game.id);
    }

    paintMode(); paint();
  }

  /* ---------- 分析一局紀錄 ---------- */
  const findGame = id => getS().otb.games.find(g => g.id === id);
  function analyzeGame(id) {
    const g = findGame(id);
    if (!g) return records();
    const sans = OT.splitMoves(g.moves);
    if (!OT.replay(Chess, sans)) { Dialog.show({ title: "無法分析", text: "這局的棋步紀錄不完整或已損壞。", buttons: [{ key: "ok", label: "好", primary: true }] }); return; }
    clear();
    analyze({ ucis: OT.uciList(Chess, sans), color: g.color, otbId: id, back: records, meta: { date: g.date, opp: g.opp, tc: "other", result: OT.outcome(g.result, g.color) } });
  }
  /* 分析完成：存檢討摘要 */
  function saveReview(id, res) { update(s => { const g = s.otb.games.find(x => x.id === id); if (g) g.review = OT.reviewSummary(res); }); }
  /* 分析結果畫面下面嘅開局對照同按鈕 */
  function resultExtras(id) {
    const g = findGame(id);
    if (!g) return [];
    return [
      el("div", { class: "card", id: "otb-opening", style: "margin-top:12px" }, [el("b", { text: "開局對照" }), el("p", { style: "margin:6px 0 0", text: OT.openingText(g.opening, ROUTES) })]),
      el("div", { class: "btn-row" }, [
        el("button", { class: "btn", type: "button", id: "otb-copy", text: "複製 PGN", onclick: () => copyPgn(OT.buildPgn(g)) }),
        el("button", { class: "btn primary", type: "button", id: "otb-to-records", text: "實體比賽紀錄", onclick: records })])];
  }

  /* ---------- 紀錄同統計 ---------- */
  const reasonText = r => (r ? RV.REASON_TEXT[r] : "沒有找到明確原因");
  function statsCard(games) {
    const st = OT.stats(games, ROUTES);
    const line = (name, t) => name + "：" + t.games + " 局（勝 " + t.w + "・和 " + t.d + "・負 " + t.l + "）";
    return el("div", { class: "card", id: "otb-stats" }, [
      el("p", { id: "otb-all", style: "margin:0 0 6px;font-weight:800", text: line("合共", st.all) }),
      el("p", { id: "otb-white", style: "margin:0 0 6px", text: line("執白", st.white) }),
      el("p", { id: "otb-black", style: "margin:0 0 6px", text: line("執黑", st.black) }),
      el("p", { id: "otb-avg", style: "margin:0 0 10px", text: st.analyzed ? "每局平均大錯：" + st.avgBlunders + " 個（已分析 " + st.analyzed + " 局）" : "每局平均大錯：—（還沒有分析過的棋局）" }),
      el("p", { class: "muted", style: "margin:0 0 4px", text: "大錯和錯著的原因：" }),
      el("ul", { id: "otb-reasons", style: "margin:0 0 10px;padding-left:20px" }, OT.REASONS.map(k => el("li", { "data-reason": k, text: RV.REASON_TEXT[k] + "：" + st.reasons[k] + " 次" }))),
      el("p", { id: "otb-left", style: "margin:0", text: st.left.length ? "最常離開路線的開局：" + st.left.map(x => x.name + "（" + x.count + " 次）").join("、") : "最常離開路線的開局：暫時沒有" })]);
  }
  function gameCard(g) {
    const outcome = OT.outcome(g.result, g.color);
    const top = g.review ? OT.topReason(g.review.reasons) : "";
    return el("div", { class: "card otb-game", "data-otb": g.id, style: "margin-top:10px" }, [
      el("b", { text: (g.date || "—") + "・" + (g.event || "實體比賽") }),
      el("p", { style: "margin:4px 0", text: "執" + colorName(g.color) + "・對 " + (g.opp || "—") + "・" + g.result.replace("1/2-1/2", "½-½") + "（" + RES[outcome] + "）・雙方合共 " + OT.splitMoves(g.moves).length + " 步" + (g.partial ? "（記錄到此為止）" : "") }),
      el("p", { class: "muted otb-review", style: "margin:4px 0", text: g.review ? "大錯 " + g.review.blunders + "・最常見原因：" + (g.review.blunders + g.review.mistakes ? reasonText(top) : "—") : "尚未分析" }),
      el("p", { class: "muted otb-open-text", style: "margin:4px 0", text: OT.openingText(g.opening, ROUTES) }),
      el("div", { class: "btn-row" }, [
        el("button", { class: "btn primary", type: "button", "data-act": "analyze", text: g.review ? "重新檢討" : "分析這局", onclick: () => analyzeGame(g.id) }),
        el("button", { class: "btn", type: "button", "data-act": "pgn", text: "複製 PGN", onclick: () => copyPgn(OT.buildPgn(g)) }),
        el("button", { class: "btn danger", type: "button", "data-act": "delete", text: "刪除", async onclick() {
          const k = await Dialog.show({ title: "刪除這局紀錄？", text: (g.date || "") + "・" + (g.event || "實體比賽") + "。刪除後不能復原。", buttons: [{ key: "yes", label: "刪除", danger: true }, { key: "no", label: "保留", primary: true }] });
          if (k === "yes") { update(s => { s.otb.games = OT.removeGame(s.otb.games, g.id); }); records(); }
        } })])]);
  }
  function records() {
    clear(); setBack();
    window.scrollTo(0, 0);
    const games = getS().otb.games;
    stage.append(el("h2", { class: "section-title", text: "實體比賽紀錄（" + games.length + " / " + OT.MAX_GAMES + " 局）" }));
    if (!games.length) stage.append(el("div", { class: "card" }, [el("p", { id: "otb-empty", text: "還沒有紀錄。比賽後按「輸入實體棋局」，照記錄紙輸入。" })]));
    else { stage.append(statsCard(games)); games.forEach(g => stage.append(gameCard(g))); }
    stage.append(el("div", { class: "btn-row" }, [el("button", { class: "btn primary", type: "button", id: "otb-home", text: "返回我的對局", onclick: goHome })]));
  }

  return { homeCard, form, entry, records, saveReview, resultExtras, clear };
}
