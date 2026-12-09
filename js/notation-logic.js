/*
 * 比賽準備：讀譜、記譜嘅純邏輯（唔使 DOM、唔直接用 chess.js；tests/run-all.js 會測試）。
 *
 * 記譜判斷規則（根據國際棋聯 Laws of Chess 2023 附錄 C 代數記譜法核實）：
 *   一定要寫（漏咗就錯）：
 *     - 棋子字母 K Q R B N（C.2）；兵唔寫字母（C.4，寫 P 係錯）；
 *     - 到達格（C.8）；
 *     - 兵吃子要寫出發嘅直行（C.9.3，例如 exd5 或 ed5）；
 *     - 兩枚相同棋子可以走到同一格時要消除歧義（C.10：同一橫行寫出發直行、同一直行寫出發橫行；兩樣都唔同時「首選」直行，寫橫行亦接受）；
 *     - 升變要寫新棋子（C.11，例如 d8Q）；易位 0-0／0-0-0（C.13.1、C.13.2；用英文字母 O-O 亦接受）。
 *   可以省略（C.13.3–C.13.6 明文寫 optional）：x（吃子）、+（將軍）、# 或 ++（將死）、e.p.（吃過路兵）。
 *   升變嘅「=」：附錄 C 用 d8Q（冇「=」），chess.js 標準寫法用 e8=Q；唔肯定，所以寫唔寫「=」都接受。
 *   包含出發格嘅長寫法（例如 Ng1f3、e2e4、e5xd4）係 C.8 明文接受嘅。
 *   但寫咗嘅符號要啱：唔係吃子寫 x、唔係將軍寫 +、唔係將死寫 # 都當錯。
 *   冇需要嘅消除歧義（例如唔需要時寫 Ngf3）：附錄 C 冇講可唔可以（第 12 階段決定），當啱，但提示「正確，不過這裡不需要寫 g」；必要嘅消除歧義漏寫仍然當錯；寫錯直行／橫行（唔係呢枚棋子嘅位置）當錯。
 *   標準寫法（答完顯示）：升變用附錄 C.11 嘅寫法（新棋子字母緊接喺後面，冇「=」，例如 e8Q、exf8N），另外提示 chess.com 會寫作 e8=Q；其餘用 chess.js 嘅 SAN。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.NotationLogic = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var LEVELS = [1, 2, 3];
  var LEVEL_NAME = { 1: "初級", 2: "中級", 3: "高級" };
  var LEVEL_DESC = { 1: "普通走法（例如 e4、Nf3）", 2: "加入吃子（x）、將軍（+）、易位（O-O、O-O-O）", 3: "加入消除歧義（例如 Nbd2、R1e2）、升變（e8=Q）、吃過路兵" };
  var ROUND = 10;
  var PIECE_LETTER = { k: "K", q: "Q", r: "R", b: "B", n: "N", p: "" };

  /* ---------- 資料 ---------- */
  /* data/notation.js 嘅一行 → { src:{kind,id}, fen, ucis[], sans[], feats[]（每步特徵字串，"" 即普通） } */
  function parseSeg(row) {
    return { src: { kind: row[0] === "o" ? "opening" : "lichess", id: row[1] }, fen: row[2], ucis: row[3].split(" "), sans: row[4].split(" "),
      feats: row[5].split(" ").map(function (f) { return f === "-" ? "" : f; }) };
  }
  function featIndex(seg, ch) { for (var i = 0; i < seg.feats.length; i++) if (seg.feats[i].indexOf(ch) >= 0) return i; return -1; }

  /*
   * 一輪 n 步（預設 10）：回傳 [{ seg, count }]（每段由開始局面走 count 步）。高級一定包括消除歧義（D）同升變（P），有吃過路兵例子就包括（E）；
   * 中級一定包括吃子（x）同將軍（+）。特徵步一定喺取用嘅步數之內。rng 用嚟隨機揀段。
   */
  function buildRound(segs, level, rng, n) {
    rng = rng || Math.random; n = n || ROUND;
    var need = level === 3 ? ["E", "D", "P"] : level === 2 ? ["x", "+"] : [];
    for (var attempt = 0; attempt < 200; attempt++) {
      var pool = segs.slice();
      for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
      var parts = [], total = 0, used = {};
      var ok = true;
      for (var k = 0; k < need.length; k++) {
        var ch = need[k];
        if (parts.some(function (p) { var fi = featIndex(p.seg, ch); return fi >= 0 && fi < p.count; })) continue;
        var cand = pool.filter(function (s, idx) { return !used[idx] && featIndex(s, ch) >= 0 && featIndex(s, ch) < n - total; });
        if (!cand.length) { if (ch === "E") continue; ok = false; break; }
        var s = cand[0], idx2 = pool.indexOf(s);
        used[idx2] = true;
        var c = Math.min(s.ucis.length, n - total);
        parts.push({ seg: s, count: c }); total += c;
      }
      if (!ok) continue;
      for (var q = 0; q < pool.length && total < n; q++) {
        if (used[q]) continue;
        var c2 = Math.min(pool[q].ucis.length, n - total);
        parts.push({ seg: pool[q], count: c2 }); used[q] = true; total += c2;
      }
      if (total === n) return parts;
    }
    throw new Error("無法組成一輪");
  }
  /* 一輪入面全部步數：[{ part, index（段內第幾步）, san, uci, feat }] */
  function roundMoves(parts) {
    var out = [];
    parts.forEach(function (p, pi) { for (var i = 0; i < p.count; i++) out.push({ part: pi, index: i, san: p.seg.sans[i], uci: p.seg.ucis[i], feat: p.seg.feats[i] }); });
    return out;
  }

  /* ---------- 記譜顯示：加步數（例如 1.e4 e5 2.Nf3；黑方先走就 12...Nc6） ---------- */
  function numbered(fen, sans) {
    var parts = fen.split(" "), white = parts[1] === "w", num = Number(parts[5]) || 1, out = [];
    sans.forEach(function (s, i) {
      var label = white ? num + "." : (i === 0 ? num + "..." : "");
      out.push({ label: label, san: s });
      if (!white) num++;
      white = !white;
    });
    return out;
  }
  function numberedText(fen, sans) { return numbered(fen, sans).map(function (x) { return x.label + x.san; }).join(" "); }

  /* 標準寫法（答完顯示）：升變去掉「=」（附錄 C.11：e8Q）；其餘同 chess.js SAN */
  function standard(d) { return d.promotion ? d.san.replace("=", "") : d.san; }
  /* 升變時額外提示 chess.js／chess.com 嘅寫法（e8=Q）；非升變回傳 "" */
  function standardAlt(d) { return d.promotion ? d.san : ""; }

  /* ---------- 記譜判斷 ---------- */
  /*
   * 由 chess.js 嘅 verbose move 同走之前全部合法步，整理判斷需要嘅資料：
   *   { san, piece, from, to, capture, promotion, castle（"k"｜"q"｜null）, check, mate, ep, ambig（其他同類棋子可以走到同一格嘅出發格） }
   */
  function describe(m, legalBefore) {
    var ambig = m.piece === "p" ? [] : (legalBefore || []).filter(function (x) { return x.piece === m.piece && x.to === m.to && x.from !== m.from; }).map(function (x) { return x.from; });
    var uniq = []; ambig.forEach(function (a) { if (uniq.indexOf(a) < 0) uniq.push(a); });
    return { san: m.san, piece: m.piece, from: m.from, to: m.to, capture: !!m.captured, promotion: m.promotion || null,
      castle: m.flags.indexOf("k") >= 0 ? "k" : m.flags.indexOf("q") >= 0 ? "q" : null,
      check: /[+#]$/.test(m.san), mate: /#$/.test(m.san), ep: m.flags.indexOf("e") >= 0, ambig: uniq };
  }

  /*
   * 判斷玩家寫嘅記譜 input 係咪正確記錄咗呢一步 d（describe 嘅結果）。
   * 回傳 { ok, standard（標準寫法）, notes（正確但寫法唔同：說明可省略嘅地方）, reason（錯嘅原因） }
   */
  function judge(input, d) {
    var res = { ok: false, standard: standard(d), alt: standardAlt(d), notes: [], hint: "", reason: "" };
    var raw = String(input || "").replace(/\s+/g, "");
    if (!raw) { res.reason = "沒有輸入"; return res; }
    var s = raw.replace(/e\.?p\.?$/, function () { res.notes.push("e.p.（吃過路兵）可寫可不寫"); return ""; });
    var suffix = "", mm = /(\+\+|#|\+)$/.exec(s);
    if (mm) { suffix = mm[1]; s = s.slice(0, -suffix.length); }
    // 符號要啱
    if (suffix === "+" && !d.check) { res.reason = "這步不是將軍，不應寫 +"; return res; }
    if ((suffix === "#" || suffix === "++") && !d.mate) { res.reason = "這步不是將死，不應寫 " + suffix; return res; }
    var castle = /^([O0])-\1(-\1)?$/.exec(s);
    if (castle) {
      var side = castle[2] ? "q" : "k";
      if (d.castle !== side) { res.reason = d.castle ? "易位的方向不對（王翼是 O-O，后翼是 O-O-O）" : "這步不是易位"; return res; }
      if (castle[1] === "0") res.notes.push("記錄紙上寫 0-0 或 O-O 都可以");
    } else {
      if (d.castle) { res.reason = "這步是易位，要寫 " + (d.castle === "k" ? "O-O" : "O-O-O"); return res; }
      if (/^P/.test(s)) { res.reason = "兵不用寫字母 P，只寫到達的格（兵吃子寫出發的直行）"; return res; }
      var p = /^([KQRBN])?([a-h]?[1-8]?)(x)?([a-h][1-8])(=)?([QRBN])?$/.exec(s);
      if (!p) { res.reason = "寫法不符合代數記譜法"; return res; }
      var letter = p[1] || "", dis = p[2] || "", x = !!p[3], to = p[4], eq = !!p[5], promo = p[6] || "";
      if (letter !== PIECE_LETTER[d.piece]) { res.reason = d.piece === "p" ? "這步是兵走的，不用寫棋子字母" : "棋子字母不對（應該是 " + PIECE_LETTER[d.piece] + "）"; return res; }
      if (to !== d.to) { res.reason = "到達的格不對（應該是 " + d.to + "）"; return res; }
      if (x && !d.capture) { res.reason = "這步沒有吃子，不應寫 x"; return res; }
      if (d.promotion) {
        if (!promo) { res.reason = "升變要寫出新棋子（例如 =Q 或 Q）"; return res; }
        if (promo !== d.promotion.toUpperCase()) { res.reason = "升變的棋子不對"; return res; }
        if (!eq) res.notes.push("升變的「=」可寫可不寫");
      } else if (promo || eq) { res.reason = "這步不是升變"; return res; }
      // 出發格／消除歧義
      if (d.piece === "p") {
        if (d.capture) {
          if (dis !== d.from[0] && dis !== d.from) { res.reason = "兵吃子要寫出發的直行（例如 " + d.from[0] + "x" + d.to + "）"; return res; }
        } else if (dis && dis !== d.from) { res.reason = "兵走棋只寫到達的格"; return res; }
        if (dis === d.from) res.notes.push("寫出完整的出發格（長寫法）也可以");
      } else {
        var cands = [d.from].concat(d.ambig);
        if (dis === d.from) { if (dis.length === 2) res.notes.push("寫出完整的出發格（長寫法）也可以"); }
        else if (!dis) { if (d.ambig.length) { res.reason = "要消除歧義：另一枚相同的棋子也可以走到 " + d.to; return res; } }
        else if (!d.ambig.length) {
          // 唔需要消除歧義：寫咗嘅直行／橫行要係呢枚棋子自己嘅位置先算（只係多餘），否則當錯
          if (dis !== d.from[0] && dis !== d.from[1]) { res.reason = "消除歧義寫錯了"; return res; }
          res.hint = "正確，不過這裡不需要寫 " + dis;
        } else {
          var byFile = /^[a-h]$/.test(dis), byRank = /^[1-8]$/.test(dis);
          var match = cands.filter(function (c) { return byFile ? c[0] === dis : byRank ? c[1] === dis : false; });
          if (!(byFile || byRank) || match.length !== 1 || match[0] !== d.from) { res.reason = "消除歧義寫錯了"; return res; }
        }
      }
      if (!x && d.capture) res.notes.push("吃子的 x 可寫可不寫");
    }
    if (d.check && !suffix) res.notes.push(d.mate ? "將死的 # 可寫可不寫" : "將軍的 + 可寫可不寫");
    if (d.mate && suffix === "+") res.notes.push("將死可以寫 #（寫 + 也表示將軍）");
    res.ok = true;
    return res;
  }

  /* ---------- 記譜：選擇題嘅錯誤選項（常見錯誤，而且一定係錯嘅寫法） ---------- */
  var SWAP = { N: "B", B: "N", R: "Q", Q: "R", K: "Q" };
  function distractors(d, rng, n) {
    rng = rng || Math.random; n = n || 3;
    var san = standard(d), base = san.replace(/[+#]$/, ""), suf = san.slice(base.length), out = [];
    var add = function (s, kind) { if (s && s !== san && out.every(function (o) { return o.text !== s; }) && !judge(s, d).ok) out.push({ text: s, kind: kind }); };
    var pri = [], sec = [];
    if (d.castle) { pri.push([(d.castle === "k" ? "O-O-O" : "O-O") + suf, "易位方向錯"]); pri.push(["K" + d.to + suf, "易位寫成王走一步"]); }
    else if (d.piece === "p") {
      pri.push(["P" + base + suf, "兵寫了字母 P"]);
      if (d.capture) pri.push([base.replace(/^[a-h]/, "") + suf, "兵吃子漏寫出發直行"]);
      if (d.promotion) pri.push([base.replace(/=?[QRBN]$/, "") + suf, "升變漏寫新棋子"]);
    } else {
      pri.push([SWAP[base[0]] + base.slice(1) + suf, "棋子字母錯"]);
      if (/^[KQRBN][a-h1-8]{1,2}x?[a-h][1-8]/.test(base)) pri.push([base[0] + base.replace(/^[KQRBN][a-h1-8]{1,2}(x?[a-h][1-8].*)$/, "$1") + suf, "漏寫消除歧義"]);
    }
    if (!d.castle) {
      var dest = /([a-h])([1-8])(=?[QRBN])?$/.exec(base);
      if (dest) {
        var mirror = base.slice(0, dest.index) + dest[1] + (9 - Number(dest[2])) + (dest[3] || "");
        sec.push([mirror + suf, "橫行數字倒轉（黑方視角常見錯誤）"]);
        var f = "abcdefgh".indexOf(dest[1]), f2 = f === 7 ? 6 : f + 1;
        sec.push([base.slice(0, dest.index) + "abcdefgh"[f2] + dest[2] + (dest[3] || "") + suf, "直行寫錯"]);
      }
      if (!d.capture) sec.push([base.replace(/([a-h][1-8](=?[QRBN])?)$/, "x$1") + suf, "沒有吃子卻寫了 x"]);
    }
    if (!d.check) sec.push([base + "+", "沒有將軍卻寫了 +"]);
    else if (!d.mate) sec.push([base + "#", "只是將軍卻寫了 #"]);
    pri.forEach(function (c) { add(c[0], c[1]); });
    for (var i = sec.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = sec[i]; sec[i] = sec[j]; sec[j] = t; }
    sec.forEach(function (c) { add(c[0], c[1]); });
    return out.slice(0, n);
  }
  /* 4 個選項（標準寫法＋3 個錯誤），洗牌；回傳 { options:[字串], answer, kinds } */
  function choiceOptions(d, rng) {
    rng = rng || Math.random;
    var ds = distractors(d, rng, 3);
    var list = [{ text: standard(d), kind: "標準寫法" }].concat(ds);
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = list[i]; list[i] = list[j]; list[j] = t; }
    return { options: list.map(function (x) { return x.text; }), kinds: list.map(function (x) { return x.kind; }), answer: list.findIndex(function (x) { return x.text === standard(d); }) };
  }

  /* ---------- 記譜鍵盤 ---------- */
  var KEY_ROWS = [["K", "Q", "R", "B", "N"], ["a", "b", "c", "d", "e", "f", "g", "h"], ["1", "2", "3", "4", "5", "6", "7", "8"], ["x", "+", "#", "=", "O-O", "O-O-O", "⌫"]];
  /* 按一個鍵：tokens＝已輸入嘅鍵（陣列），「⌫」刪除最後一個鍵；回傳新陣列（唔改動傳入物件） */
  function pressKey(tokens, key) {
    var t = tokens.slice();
    if (key === "⌫") { t.pop(); return t; }
    if (t.join("").length >= 12) return t;
    t.push(key);
    return t;
  }
  function keyText(tokens) { return tokens.join(""); }

  /* ---------- 成績 ---------- */
  function readRecordId(level) { return "read-" + level; }
  function writeRecordId(mode, level) { return "write-" + mode + "-" + level; }
  var RECORD_IDS = ["read-1", "read-2", "read-3", "write-choice-1", "write-choice-2", "write-choice-3", "write-keys-1", "write-keys-2", "write-keys-3"];

  return { LEVELS: LEVELS, LEVEL_NAME: LEVEL_NAME, LEVEL_DESC: LEVEL_DESC, ROUND: ROUND, parseSeg: parseSeg, featIndex: featIndex, buildRound: buildRound, roundMoves: roundMoves,
    numbered: numbered, numberedText: numberedText, describe: describe, judge: judge, standard: standard, standardAlt: standardAlt, distractors: distractors, choiceOptions: choiceOptions,
    KEY_ROWS: KEY_ROWS, pressKey: pressKey, keyText: keyText, readRecordId: readRecordId, writeRecordId: writeRecordId, RECORD_IDS: RECORD_IDS };
});
