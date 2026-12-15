/* 計算訓練「最後一擊」嘅收題規則（tools/build-calc.js 同 tools/build-calc-l3.js 共用）。 */
"use strict";
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));
const CL = require(path.join(ROOT, "js/calc-logic.js"));
const T = require(path.join(ROOT, "js/tactics.js"));

const after = (fen, ucis) => { const g = new Chess(fen); ucis.forEach(u => g.move(CL.toMove(u))); return g; };
const balance = (g, color) => { let s = 0; g.board().forEach(r => r.forEach(p => { if (p) s += (p.color === color ? 1 : -1) * T.VALUE[p.type]; })); return s; };

/* p = { id, fen（對手走之前）, moves[], rating }；n＝回合數。合格就回傳 data/calc.js 嘅一行，否則 null；步唔合法就擲錯。 */
function lastRow(p, n) {
  if (p.moves.length !== 2 * n + 2) return null;
  const start = after(p.fen, p.moves.slice(0, 1)), solver = start.turn();
  const listed = p.moves.slice(1, 2 * n + 1), answer = p.moves[2 * n + 1];
  const g = after(start.fen(), listed);
  const m = g.moves({ verbose: true }).find(x => x.from === answer.slice(0, 2) && x.to === answer.slice(2, 4) && (x.promotion || "") === (answer[4] || ""));
  if (!m) throw new Error(p.id + " 解法不合法");
  const done = new Chess(g.fen()); done.move(CL.toMove(answer));
  if (!done.isCheckmate()) {
    if (!m.captured || T.VALUE[m.captured] < 3) return null;
    const risk = done.moves({ verbose: true }).some(x => x.to === m.to && x.captured) ? T.VALUE[m.piece] : 0;
    if (T.VALUE[m.captured] - risk < 2 || balance(done, solver) - risk - balance(start, solver) < 2) return null;
  }
  return [p.id, p.rating, start.fen(), listed.join(" "), answer];
}

module.exports = { lastRow, after };
