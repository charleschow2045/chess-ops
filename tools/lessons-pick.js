/*
 * 技巧課（第 9 階段）：由暫存檔（tools/lessons-cache.js 產生）揀殺法同戰術謎題，用 chess.js 驗證，供 tools/build-lessons.js 使用。
 * 規則：
 *   - 殺法課（backRankMate、smotheredMate、arabianMate、hookMate）：只用同時係 mateIn1 或 mateIn2 嘅題目（圖案清楚）；
 *     示範用 mateIn1；練習 5 題 = 3 題 mateIn1 + 2 題 mateIn2（由易到難）；再練 24 題 = 12 題 mateIn1 + 12 題 mateIn2（不足就由另一種補足）。
 *   - 戰術課：答案 2–6 個半步（對手 1 步 + 玩家最多 3 步）；唔係將死主題（避免同殺法混淆）；示範用 4 個半步（對手一步、你一步、對手一步、你再走一步）。
 *   - 每題用 chess.js 驗證：FEN 合法、每一步合法；殺法題最後一步確實將死。同一 FEN 只用一次，各課之間唔重複。
 *   - 固定種子隨機（可重現）。分數 400–1200 已經喺 tools/lessons-cache.js 篩好。
 */
"use strict";
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const { Chess } = require(path.join(ROOT, "vendor/chess.js/chess.cjs"));

const PUZZLE_LESSONS = [
  { id: "backrank", theme: "backRankMate", mate: true },
  { id: "smothered", theme: "smotheredMate", mate: true },
  { id: "arabian", theme: "arabianMate", mate: true },
  { id: "hook", theme: "hookMate", mate: true },
  { id: "fork", theme: "fork" },
  { id: "pin", theme: "pin" },
  { id: "skewer", theme: "skewer" },
  { id: "discovered", theme: "discoveredAttack" },
  { id: "capdefender", theme: "capturingDefender" },
  { id: "deflection", theme: "deflection" }
];

function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const LOW_CAP = 2200, HIGH_CAP = 900;
const themesOf = r => r.themes.split(" ");
const plies = r => r.moves.split(" ").length;

/* 驗證一題：回傳 { ok, why, san }（san＝整條解法嘅 SAN，供人手核對） */
function validate(row, needMate) {
  let g;
  try { g = new Chess(row.fen); } catch (e) { return { ok: false, why: "FEN 不合法" }; }
  const ucis = row.moves.split(" ");
  if (ucis.length < 2) return { ok: false, why: "步數太少" };
  const san = [];
  for (const u of ucis) {
    let m;
    try { m = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { return { ok: false, why: "走法不合法：" + u }; }
    if (!m) return { ok: false, why: "走法不合法：" + u };
    san.push(m.san);
  }
  if (needMate && !g.isCheckmate()) return { ok: false, why: "最後一步不是將死" };
  return { ok: true, san };
}

/* 某一課嘅合格候選（已驗證、同一 FEN 只留一題、洗牌）；回傳 { pool, totalQualified, afterTypeFilter } */
function candidates(rows, lesson, seed) {
  const rng = mulberry32(seed);
  const shuffled = rows.filter(r => themesOf(r).includes(lesson.theme));
  for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  const totalQualified = shuffled.length;
  const typed = lesson.mate
    ? shuffled.filter(r => themesOf(r).includes("mateIn1") || themesOf(r).includes("mateIn2"))
    : shuffled.filter(r => !/mateIn/.test(r.themes) && plies(r) >= 2 && plies(r) <= 6 && plies(r) % 2 === 0);
  // 學生分數約 470：偏重較易嘅題目。先取最多 LOW_CAP 題（分數 <= 850），再取最多 HIGH_CAP 題（分數更高），各自已洗牌
  const ordered = typed.filter(r => r.rating <= 850).slice(0, LOW_CAP).concat(typed.filter(r => r.rating > 850).slice(0, HIGH_CAP));
  const seen = new Set(), pool = [];
  for (const r of ordered) {
    if (seen.has(r.fen)) continue;
    const v = validate(r, !!lesson.mate);
    if (!v.ok) continue;
    seen.add(r.fen);
    pool.push(Object.assign({}, r, { san: v.san }));
  }
  return { pool, totalQualified, afterTypeFilter: typed.length };
}

/* 揀 n 題，分數盡量平均分佈喺 [lo, hi]（由易到難排序） */
function spread(list, n, lo, hi) {
  const sel = list.filter(r => r.rating >= lo && r.rating <= hi).sort((a, b) => a.rating - b.rating || a.id.localeCompare(b.id));
  if (sel.length <= n) return sel;
  const out = [];
  for (let k = 0; k < n; k++) out.push(sel[Math.floor((k + 0.5) * sel.length / n)]);
  return out;
}

/*
 * 揀示範以外嘅練習（5）同再練（24）。demo＝已指定嘅示範題；used＝其他課已用嘅 id（唔重複）。
 * 回傳 { practice, more }
 */
function buildSets(pool, lesson, demo, used) {
  const free = pool.filter(r => r.id !== demo.id && !used.has(r.id));
  const mt = (r, t) => themesOf(r).includes(t);
  let practice, more;
  if (lesson.mate) {
    const m1 = free.filter(r => mt(r, "mateIn1")), m2 = free.filter(r => mt(r, "mateIn2") && !mt(r, "mateIn1"));
    // 練習：3 題 mateIn1 + 2 題 mateIn2；mateIn2 不足就用 mateIn1 補足 5 題
    const p1 = spread(m1, 3, 400, 700), p2 = spread(m2, 2, 400, 900);
    const base = p1.concat(p2);
    const have0 = new Set(base.map(r => r.id));
    practice = base.concat(spread(m1.filter(r => !have0.has(r.id)), 5 - base.length, 400, 900)).slice(0, 5).sort((a, b) => a.rating - b.rating);
    const ids = new Set(practice.map(r => r.id));
    // 再練：12 題 mateIn1 + 12 題 mateIn2；不足就由另一種補足 24 題
    const r1 = spread(m1.filter(r => !ids.has(r.id)), 12, 400, 1200), r2 = spread(m2.filter(r => !ids.has(r.id)), 12, 400, 1200);
    more = r1.concat(r2);
    if (more.length < 24) {
      const have = new Set(more.map(r => r.id).concat([...ids]));
      more = more.concat(spread(free.filter(r => !have.has(r.id)), 24 - more.length, 400, 1200));
    }
    more.sort((a, b) => a.rating - b.rating);
  } else {
    practice = spread(free, 5, 400, 800);
    const ids = new Set(practice.map(r => r.id));
    more = spread(free.filter(r => !ids.has(r.id)), 24, 400, 1200);
  }
  return { practice, more };
}

module.exports = { PUZZLE_LESSONS, candidates, buildSets, validate, mulberry32, themesOf, plies };
