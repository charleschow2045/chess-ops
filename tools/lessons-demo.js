/*
 * 技巧課（第 9 階段）：示範同說明卡示意棋盤嘅自動產生。
 * 每個示範由 Lichess 真實謎題（對手第一步 → 你嘅關鍵步 → …）產生；每一步嘅解釋同箭頭／圈，都由 chess.js 喺該局面「計出來」，
 * 唔係憑記憶寫，所以句子描述嘅棋子同位置一定同局面一致。揀示範時，圖案偵測唔成立嘅題目會自動跳過（換下一題）。
 *   detect[themeId](before, move, after, ctx) → null（唔符合）｜{ text, targets:[sq], shapes:[…], facts }
 *     before＝你走關鍵步之前嘅局面（chess.js）；move＝關鍵步（verbose）；after＝走完之後。
 */
"use strict";
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME = { p: "兵", n: "馬", b: "象", r: "車", q: "后", k: "王" };
const SIDE = { w: "白", b: "黑" };
const SQS = []; for (const f of "abcdefgh") for (const r of "12345678") SQS.push(f + r);
const other = c => (c === "w" ? "b" : "w");
const pn = p => NAME[p.type];                                                   // 棋子名
const desc = (p, sq) => pn(p) + "（" + sq + "）";
/* 你嘅關鍵步有吃子：講明吃咗咩（第 10 階段）。capNote＝「（吃掉 d4 的車）」附加喺 SAN 後面；capVerb＝「吃掉 d4 的車」 */
const capVerb = mv => "吃掉 " + mv.to + " 的" + NAME[mv.captured];
const capNote = mv => (mv.captured ? "（" + capVerb(mv) + "）" : "");

const attacksFrom = (g, from) => { const p = g.get(from); return p ? SQS.filter(sq => g.attackers(sq, p.color).includes(from)) : []; };

/* 滑動棋子（象、車、后）沿直線射線：回傳 [{ S, X, Y }]（S 攻擊敵方 X，X 後面緊接敵方 Y） */
const DIRS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]], q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] };
function lines(g, color) {
  const out = [];
  for (const s of SQS) {
    const S = g.get(s);
    if (!S || S.color !== color || !DIRS[S.type]) continue;
    for (const [df, dr] of DIRS[S.type]) {
      let f = s.charCodeAt(0) - 97 + df, r = Number(s[1]) - 1 + dr, first = null;
      while (f >= 0 && f < 8 && r >= 0 && r < 8) {
        const sq = "abcdefgh"[f] + (r + 1), p = g.get(sq);
        if (p) {
          if (p.color === color) break;
          if (!first) first = { sq, p }; else { out.push({ s, S, x: first.sq, X: first.p, y: sq, Y: p }); break; }
        }
        f += df; r += dr;
      }
    }
  }
  return out;
}
const lineKey = l => l.s + l.x + l.y;

const detect = {
  fork(before, mv, after) {
    const M = after.get(mv.to), enemy = other(mv.color);
    const targets = attacksFrom(after, mv.to).filter(sq => {
      const t = after.get(sq);
      if (!t || t.color !== enemy || t.type === "p") return false;
      return t.type === "k" || VAL[t.type] > VAL[M.type] || after.attackers(sq, enemy).length === 0;
    });
    if (targets.length < 2) return null;
    const names = targets.slice(0, 3).map(sq => desc(after.get(sq), sq));
    return { targets, text: "你的" + pn(M) + (mv.captured ? capVerb(mv) : "走到 " + mv.to) + "，同時攻擊對方的" + names.join("和") + "。對方一步只能保護其中一個。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }].concat(targets.map(sq => ({ orig: mv.to, dest: sq, brush: "red" }))) };
  },
  pin(before, mv, after) {
    const old = new Set(lines(before, mv.color).map(lineKey));
    const L = lines(after, mv.color).filter(l => !old.has(lineKey(l)) && VAL[l.Y.type] > VAL[l.X.type] && l.X.type !== "k");
    if (!L.length) return null;
    const l = L.find(x => x.s === mv.to) || L[0];
    const behind = l.Y.type === "k" ? "王" : pn(l.Y) + "（" + l.y + "）";
    return { targets: [l.x, l.y], text: "你的" + pn(l.S) + "（" + l.s + "）攻擊對方的" + desc(l.X, l.x) + "，它後面是" + behind + "。" + pn(l.X) + "被釘住了：它一離開，後面的" + (l.Y.type === "k" ? "王" : pn(l.Y)) + "就會被攻擊。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: l.s, dest: l.x, brush: "red" }, { orig: l.x, dest: l.y, brush: "yellow" }] };
  },
  skewer(before, mv, after) {
    const old = new Set(lines(before, mv.color).map(lineKey));
    const L = lines(after, mv.color).filter(l => !old.has(lineKey(l)) && VAL[l.X.type] > VAL[l.Y.type] && VAL[l.Y.type] >= 3);
    if (!L.length) return null;
    const l = L.find(x => x.s === mv.to) || L[0];
    return { targets: [l.x, l.y], text: "你的" + pn(l.S) + "（" + l.s + "）攻擊對方的" + desc(l.X, l.x) + "，它後面還有" + desc(l.Y, l.y) + "。" + pn(l.X) + "要先閃開，後面的" + pn(l.Y) + "就保不住了。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: l.s, dest: l.x, brush: "red" }, { orig: l.x, dest: l.y, brush: "yellow" }] };
  },
  discovered(before, mv, after) {
    const enemy = other(mv.color);
    const found = [];
    for (const s of SQS) {
      const R = after.get(s);
      if (!R || R.color !== mv.color || !DIRS[R.type] || s === mv.to) continue;
      const was = new Set(attacksFrom(before, s)), now = attacksFrom(after, s);
      const gain = now.filter(sq => !was.has(sq) && after.get(sq) && after.get(sq).color === enemy && (VAL[after.get(sq).type] >= 3));
      gain.forEach(t => found.push({ s, R, t, T: after.get(t) }));
    }
    if (!found.length) return null;
    const f = found.find(x => x.T.type === "k") || found.sort((a, b) => VAL[b.T.type] - VAL[a.T.type])[0];
    const M = after.get(mv.to);
    return { targets: [f.t], text: "你的" + pn(M) + (mv.captured ? capVerb(mv) + "，離開原位之後" : "走開之後") + "，後面的" + desc(f.R, f.s) + "攻擊到對方的" + (f.T.type === "k" ? "王（將軍）" : desc(f.T, f.t)) + "。這就是閃擊：先移開擋路的棋子，讓後面的棋子發揮作用。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: f.s, dest: f.t, brush: "red" }] };
  },
  capdefender(before, mv, after, ctx) {
    if (!mv.captured) return null;
    const enemy = other(mv.color);
    // X＝被吃嘅棋子；Y＝X 原本保護、而之後你吃咗嘅棋子（ctx.finalDest）
    const T = ctx.finalDest && before.get(ctx.finalDest);
    if (!T || T.color !== enemy || ctx.finalDest === mv.to) return null;
    if (!before.attackers(ctx.finalDest, enemy).includes(mv.to)) return null;       // X 原本有保護 Y
    return { targets: [mv.to, ctx.finalDest], text: "你的" + pn(after.get(mv.to)) + "吃掉對方的" + pn({ type: mv.captured }) + "（" + mv.to + "）。這枚" + pn({ type: mv.captured }) + "原本保護著對方的" + desc(T, ctx.finalDest) + "，現在它失去保護，很快就會被吃掉。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: mv.to, dest: ctx.finalDest, brush: "red" }] };
  },
  deflection(before, mv, after, ctx) {
    // 你嘅關鍵步犧牲／引誘；對手用某枚棋子（D）吃咗；D 原本保護 finalDest 嘅棋子，之後你吃咗佢
    const enemy = other(mv.color);
    if (!ctx.reply || !ctx.finalDest) return null;
    const T = after.get(ctx.finalDest);
    if (!T || T.color !== enemy) return null;
    if (!ctx.reply.captured || ctx.reply.to !== mv.to) return null;                 // 對手吃咗你剛走嘅棋子
    if (!before.attackers(ctx.finalDest, enemy).includes(ctx.reply.from)) return null;   // 吃子嘅棋子原本保護目標
    const D = { type: ctx.reply.piece };
    return { targets: [ctx.reply.from, ctx.finalDest], text: (mv.captured ? "你的" + pn(after.get(mv.to)) + capVerb(mv) + (/[+#]/.test(mv.san) ? "並將軍" : "") : "你把" + pn(after.get(mv.to)) + "送到 " + mv.to) + "，引誘對方的" + pn(D) + "（" + ctx.reply.from + "）離開崗位去吃它。" + pn(D) + "原本保護著對方的" + desc(T, ctx.finalDest) + "，離開之後，那枚棋子就沒有保護了。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: ctx.reply.from, dest: ctx.finalDest, brush: "red" }] };
  }
};

/* 殺法：關鍵步就係將死。回傳 { text, targets, shapes } 或 null（圖案偵測唔成立） */
const mateDetect = {
  backrank(before, mv, after) {
    const enemy = other(mv.color);
    const ks = SQS.find(s => { const p = after.get(s); return p && p.type === "k" && p.color === enemy; });
    const rank = ks[1];
    if (!(rank === "1" || rank === "8") || !(mv.piece === "r" || mv.piece === "q") || mv.to[1] !== rank) return null;
    const files = "abcdefgh".indexOf(ks[0]);
    const nbr = [-1, 0, 1].map(d => files + d).filter(f => f >= 0 && f < 8).map(f => "abcdefgh"[f] + (rank === "1" ? "2" : "7"));
    const blockers = nbr.filter(sq => { const p = after.get(sq); return p && p.color === enemy; });
    if (blockers.length < 2) return null;
    return { targets: [ks], text: "你走 " + mv.san + capNote(mv) + "，" + pn(after.get(mv.to)) + "沿底線將軍。對方的王被自己的兵（" + blockers.join("、") + "）擋住，無處可逃，這就是底線殺。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: ks, brush: "red" }].concat(blockers.map(sq => ({ orig: sq, brush: "yellow" }))) };
  },
  smothered(before, mv, after) {
    const enemy = other(mv.color);
    const ks = SQS.find(s => { const p = after.get(s); return p && p.type === "k" && p.color === enemy; });
    if (mv.piece !== "n") return null;
    const adj = SQS.filter(s => Math.abs(s.charCodeAt(0) - ks.charCodeAt(0)) <= 1 && Math.abs(Number(s[1]) - Number(ks[1])) <= 1 && s !== ks);
    if (!adj.every(s => { const p = after.get(s); return p && p.color === enemy; })) return null;
    return { targets: [ks], text: "你走 " + mv.san + capNote(mv) + "，馬將軍。對方的王四周全部被自己的棋子擋住，沒有逃路，也沒有棋子可以吃掉這枚馬，這就是悶殺。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: ks, brush: "red" }].concat(adj.map(sq => ({ orig: sq, brush: "yellow" }))) };
  },
  arabian(before, mv, after) {
    const enemy = other(mv.color);
    const ks = SQS.find(s => { const p = after.get(s); return p && p.type === "k" && p.color === enemy; });
    if (mv.piece !== "r" || !["a1", "h1", "a8", "h8"].includes(ks)) return null;
    const N = SQS.find(s => { const p = after.get(s); return p && p.type === "n" && p.color === mv.color && after.attackers(mv.to, mv.color).includes(s); });
    if (!N) return null;
    return { targets: [ks], text: "你走 " + mv.san + capNote(mv) + "，車在王旁邊將軍，而馬（" + N + "）保護著車，王不能吃車。王在角落，其他逃路都被封住，這就是阿拉伯殺。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: N, dest: mv.to, brush: "yellow" }, { orig: ks, brush: "red" }] };
  },
  hook(before, mv, after) {
    const enemy = other(mv.color);
    const ks = SQS.find(s => { const p = after.get(s); return p && p.type === "k" && p.color === enemy; });
    if (mv.piece !== "r") return null;
    const N = SQS.find(s => { const p = after.get(s); return p && p.type === "n" && p.color === mv.color && after.attackers(mv.to, mv.color).includes(s); });
    if (!N) return null;
    const P = SQS.find(s => { const p = after.get(s); return p && p.type === "p" && p.color === mv.color && after.attackers(N, mv.color).includes(s); });
    if (!P) return null;
    return { targets: [ks], text: "你走 " + mv.san + capNote(mv) + "，車將軍。馬（" + N + "）保護著車，而兵（" + P + "）又保護著馬，三枚棋子連成一條「鉤」，王無法吃掉車，也逃不掉，這就是鉤殺。",
      shapes: [{ orig: mv.from, dest: mv.to, brush: "green" }, { orig: N, dest: mv.to, brush: "yellow" }, { orig: P, dest: N, brush: "yellow" }, { orig: ks, brush: "red" }] };
  }
};

/*
 * 為一題謎題產生示範。row＝{ id, fen, moves, rating, san[] }；lessonId＝課 id；isMate＝殺法課。
 * 回傳 null（偵測唔成立）或 { id, fen, moves, rating, steps:[{ uci, san, text, who }], card:{ fen, shapes, text } }
 *   card.fen＝對手第一步之後嘅局面（你要走嘅局面）；card.shapes＝關鍵步箭頭同目標。
 */
function buildDemo(row, lessonId, isMate) {
  const ucis = row.moves.split(" ");
  const g = new Chess(row.fen);
  const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const m0 = g.move(parse(ucis[0]));
  const before = new Chess(g.fen());
  const m1 = g.move(parse(ucis[1]));
  const after = new Chess(g.fen());
  let det;
  if (isMate) {
    if (ucis.length !== 2) return null;
    det = mateDetect[lessonId](before, m1, after);
  } else {
    if (ucis.length !== 4) return null;
    const g2 = new Chess(g.fen()), m2 = g2.move(parse(ucis[2])), m3p = new Chess(g2.fen()).move(parse(ucis[3]));
    det = detect[lessonId](before, m1, after, { reply: m2 && { from: m2.from, to: m2.to, piece: m2.piece, captured: m2.captured }, finalDest: m3p.to });
    if (!det) return null;
    if (!m3p.captured) return null;                                              // 最後一步要吃子，贏得子力
  }
  if (!det) return null;
  const steps = [{ uci: ucis[0], san: m0.san, who: "opp", text: "對手先走 " + m0.san + (m0.captured ? "，吃掉了你的" + NAME[m0.captured] : "") + "。現在輪到你（" + SIDE[m1.color] + "方）。" }];
  steps.push({ uci: ucis[1], san: m1.san, who: "me", text: det.text });
  if (!isMate) {
    const m2 = g.move(parse(ucis[2])), m3 = g.move(parse(ucis[3]));
    const gain = (m1.captured ? VAL[m1.captured] : 0) + (m3.captured ? VAL[m3.captured] : 0) - (m2.captured ? VAL[m2.captured] : 0);
    if (gain < 2) return null;                                                   // 示範一定要係淨賺子力嘅（用子力價值計）
    steps.push({ uci: ucis[2], san: m2.san, who: "opp", text: "對方走 " + m2.san + (m2.captured ? "，吃掉了你剛走的" + NAME[m2.captured] + "。" : "。") });
    steps.push({ uci: ucis[3], san: m3.san, who: "me", text: "你走 " + m3.san + "，吃掉對方的" + NAME[m3.captured] + "。算一算：從你走關鍵一步開始，你淨賺 " + gain + " 分子力。" });
  }
  return { id: row.id, fen: row.fen, moves: row.moves, rating: row.rating, steps, card: { fen: before.fen(), shapes: det.shapes, side: m1.color } };
}

module.exports = { buildDemo, detect, mateDetect, NAME, VAL, SIDE, SQS, attacksFrom, other };
