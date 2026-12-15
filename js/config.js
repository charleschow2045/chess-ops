/*
 * 可調整數字集中地（Config）
 *
 * ⚠️ 呢度所有數字都係「合理預設值」，因為未有 iPad 實測數據，之後要按實測結果再調。
 *    要調就只改呢個檔案，其他程式（pickmove.js、對電腦下棋、賽後檢討）會自動跟住用。
 *    tests/run-all.js 會檢查呢度嘅數字合理（例如比例隨級別上升、門檻由小到大）。
 *
 * 載入方式：瀏覽器 <script src="js/config.js">（要喺 pickmove.js 之前）；Node 用 require("./config.js")。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.Config = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  return {
    /* ---------- 電腦各級別（js/pickmove.js） ---------- */
    PICKMOVE: {
      // 第 1–6 級：用 Stockfish 最佳步嘅機率（其餘用隨機合法步）。沿用第 0 階段數值。
      P_BEST: { 1: 0.10, 2: 0.20, 3: 0.30, 4: 0.45, 5: 0.60, 6: 0.75 },
      // 第 1–3 級：見到「白食」嘅子（食完對方食唔返，或者淨得益 >= 1 分）會食嘅機率
      P_TAKE_FREE: { 1: 0.85, 2: 0.90, 3: 0.95 },
      // 「最佳步」嘅搜尋設定（Stockfish 19 lite 單執行緒）；depth 越大越強但越慢
      BEST_SEARCH: { depth: 10 },
      // 第 7、8 級：直接用 Stockfish 最低設定
      //   7：Skill Level 0（最低）＋搜尋深度 2；8：UCI_LimitStrength + UCI_Elo 最低值 1320 + 限時（毫秒）
      LOWEST: {
        7: { skill: 0, depth: 2 },
        8: { elo: 1320, movetime: 150 }
      }
    },

    /* ---------- 棋鐘（對電腦下棋嘅「時間」；js/clock-logic.js） ----------
     * base＝每方基本時間（秒）；inc＝每步走完加幾多秒。無限時（none）係預設。
     * LOW_MS：剩餘少過呢個毫秒數變紅；TENTHS_MS：少過呢個毫秒數顯示十分之一秒；TICK_MS：鐘更新間隔；SAVE_MS：計時對局自動保存剩餘時間嘅間隔。 */
    CLOCK: {
      DEFAULT: "none",
      ORDER: ["none", "30m", "15+10", "10+5", "15+5", "50+10"],
      OPTIONS: {
        "none":  { label: "無限時", base: 0, inc: 0 },
        "30m":   { label: "30 分鐘", base: 1800, inc: 0 },
        "15+10": { label: "15 分鐘 + 每步加 10 秒", base: 900, inc: 10 },
        "10+5":  { label: "10 分鐘 + 每步加 5 秒", base: 600, inc: 5 },
        "15+5":  { label: "15 分鐘 + 每步加 5 秒（全港校際快棋賽）", base: 900, inc: 5 },
        "50+10": { label: "50 分鐘 + 每步加 10 秒（香港青少年錦標賽）", base: 3000, inc: 10 }
      },
      LOW_MS: 30000, TENTHS_MS: 10000, TICK_MS: 100, SAVE_MS: 3000
    },

    /* ---------- 教練模式（對電腦下棋，只限無限時對局；js/play.js） ----------
     * 玩家走完一步，電腦回應之前，用引擎快速評估（EVAL_MS 毫秒、最深 EVAL_DEPTH）；勝率跌幅 >= BLUNDER_DROP（大錯）就提醒「再想想」。
     * 超過 SKIP_MS 毫秒仲未評估完就跳過檢查（唔令玩家等太耐）。 */
    COACH: { EVAL_MS: 300, EVAL_DEPTH: 12, BLUNDER_DROP: 0.3, SKIP_MS: 1000 },

    /* ---------- 賽後檢討「自己再想一次」（js/retry-logic.js、js/review-retry.js） ----------
     * ATTEMPTS＝每個位置幾多次機會；ACCEPT_DROP＝試走嘅步同引擎最佳步比較，勝率跌幅 < 呢個數值就當啱（原本有將死就要走出將死）。 */
    RETRY: { ATTEMPTS: 2, ACCEPT_DROP: 0.05 },

    /* ---------- 比賽準備（tournament.html、js/tournament.js、js/tournament-sim.js） ----------
     * RULES_TOTAL＝比賽規則小測總題數（5 組：5＋5＋7＋5＋5；首頁「規則小測最佳 X / N」用，tests 會核對同 data/tournament-rules.js 一致）。
     * SIM（模擬比賽，模仿學界快棋賽一日 7 輪嘅節奏）：ROUNDS＝輪數選項（預設 DEFAULT_ROUNDS）；CLOCKS＝時限選項（預設 DEFAULT_CLOCK）；
     *   MIN_LEVEL／MAX_LEVEL＝對手級別範圍（第一輪用玩家目前級別；之後贏 +1、輸 −1、和不變）；POINTS＝勝／和／負得分；RECENT＝保存最近幾次模擬比賽。 */
    TOURNAMENT: { RULES_TOTAL: 27, SIM: { ROUNDS: [5, 7], DEFAULT_ROUNDS: 7, CLOCKS: ["15+5", "50+10", "10+5"], DEFAULT_CLOCK: "15+5", MIN_LEVEL: 1, MAX_LEVEL: 8, POINTS: { win: 1, draw: 0.5, loss: 0 }, RECENT: 5 } },

    /* ---------- 座標訓練（game-coords.html、js/game-coords.js、js/coords-logic.js；「規則快測與小遊戲」第 5 個小遊戲） ----------
     * SECONDS＝計時輪秒數；FREE_COUNT＝不計時輪題數；OPTIONS＝「說格名」選項數；REVEAL_MS＝答錯之後顯示正確格嘅時間（毫秒，之後自動下一題）。 */
    COORDS: { SECONDS: 30, FREE_COUNT: 20, OPTIONS: 4, REVEAL_MS: 700 },

    /* ---------- 謎題連勝（戰術謎題嘅新模式，js/puzzles.js、js/puzzle-logic.js） ----------
     * START_OFFSET＝起始分數 = 目前謎題分 − 呢個數；MIN_START＝起始分數下限；STEP＝每答啱一題，目標分數加幾多；SKIPS＝每輪跳過次數。
     * 連勝唔影響謎題分（同 Lichess 一樣）；答錯嘅題目照入錯題本；每答啱一題計入每日任務「謎題 5 題」。 */
    STREAK: { START_OFFSET: 300, MIN_START: 400, STEP: 40, SKIPS: 1 },

    /* ---------- 技巧課（lessons.html、js/lessons.js、js/lessons-logic.js） ----------
     * ROUND＝每輪練習題數（練習 5 題、「再練 5 題」）；PASS＝答對幾多題以上算完成本課（⭐）。三個單元共 14 課。
     * 原則課嘅「三選一」題：答案用 Stockfish depth 14 驗證係三個選項之中最好，而且比次好嘅勝率高至少 CHOICE_MARGIN（tools/lessons-principles.js）。
     * 殺法、戰術課嘅題目來自 Lichess 謎題資料庫（CC0）：分數 PUZZLE_MIN–PUZZLE_MAX、RatingDeviation <= 90、Popularity >= 85、NbPlays >= 300。 */
    LESSONS: { ROUND: 5, PASS: 4, CHOICE_DEPTH: 14, CHOICE_MARGIN: 0.05, PUZZLE_MIN: 400, PUZZLE_MAX: 1200, PRACTICE: 5, MORE: 24, MAX_BYTES: 400 * 1024 },

    /* ---------- 電腦出棋速度（設定頁「電腦出棋速度」：慢／中／快，預設慢；js/speed.js） ----------
     * 適用於電腦同 App 自動走嘅對手步（對電腦下棋、殘局、戰術謎題嘅對手步、開局對方步、兵仗、一步將死）。
     * pauseMin／pauseMax＝出棋前停頓（毫秒，隨機）；anim＝對手棋子移動動畫（毫秒）。玩家自己走棋嘅動畫一律 PLAYER_ANIM_MS，唔拖慢。
     * 「快」就係第 3 階段之前嘅速度（同下面 THINK_PAUSE 一致）。 */
    COMPUTER_SPEED: {
      DEFAULT: "slow",
      PLAYER_ANIM_MS: 180,
      LEVELS: {
        slow:   { label: "慢", pauseMin: 1200, pauseMax: 1800, anim: 500 },
        medium: { label: "中", pauseMin: 800,  pauseMax: 1200, anim: 350 },
        fast:   { label: "快", pauseMin: 400,  pauseMax: 800,  anim: 180 }
      }
    },

    /* ---------- 電腦出棋前嘅停頓（毫秒）：令玩家睇得清電腦嘅棋 ---------- */
    THINK_PAUSE: { minMs: 400, maxMs: 800 },

    /* ---------- 「白吃」門檻（淨得益，見 js/tactics.js）：走棋前三問用 1；賽後檢討嘅「送子」「漏吃」原因用 2 ---------- */
    TACTICS: { THREE_MIN_GAIN: 1, REVIEW_MIN_GAIN: 2 },

    /* ---------- 稱號（js/daily.js）：全部由現有數據計出，唔另外儲存進度 ----------
     * 條件 key：puzzle＝謎題分；play＝電腦目前級別（>= N 級）；stars＝殘局星數；routes＝已掌握開局路線數。
     * mode "any"＝任一項達成即可；"all"＝全部達成。稱號要逐級取得（要先達成前一級）。 */
    TITLES: {
      NAMES: ["入門棋手", "俱樂部棋手", "候選大師", "國際棋聯大師", "國際大師", "特級大師"],
      REQ: [
        null,
        { mode: "any", conds: { puzzle: 800, play: 4 } },
        { mode: "all", conds: { puzzle: 950, play: 5 } },
        { mode: "all", conds: { puzzle: 1100, play: 6, stars: 75 } },
        { mode: "all", conds: { puzzle: 1250, play: 7, routes: 8 } },
        { mode: "all", conds: { puzzle: 1400, play: 8, stars: 125 } }
      ]
    },

    /* ---------- 每日任務、連續日數、練習時間（js/daily.js） ---------- */
    DAILY: {
      PUZZLES: 5,                   // 每日要做幾題戰術謎題（任何模式都計）
      PLAY_DAYS: [0, 1, 3, 5],      // 要求「對電腦下一局」嘅星期（0 日、1 一、3 三、5 五）
      KEEP_DAYS: 60,                // 每日紀錄（任務、練習時間、數字）只保留最近幾多日
      IDLE_MS: 120000               // 練習時間：停咗呢段時間冇操作就停止計（2 分鐘）
    },

    /* ---------- 防止紀錄遺失（首頁備份提示、設定頁「上次備份」） ---------- */
    APP: {
      BACKUP_WARN_DAYS: 7,          // 超過幾多日冇備份，首頁頂部顯示一行細提示
      BACKUP_SNOOZE_DAYS: 3         // 關閉提示之後，幾多日內唔再顯示
    },

    /* ---------- 我的對局（js/mygames.js） ---------- */
    MYGAMES: {
      MAX_GAMES: 20,                // 最多讀取幾局
      DAYS: 30,                     // 讀取最近幾多日
      TIME_CLASSES: ["rapid", "blitz"],   // 只取中速棋同快棋
      MAX_PUZZLES: 50,              // 「我的謎題」最多保存幾題
      ACCEPT_DROP: 0.05,            // 其他走法勝率跌幅 < 呢個數值都當答對
      RECENT: 5                     // 只保存最近分析過幾局嘅摘要
    },

    /* ---------- 殘局訓練（js/endgames-logic.js、js/endgames.js） ---------- */
    ENDGAME: {
      CAP_MULT: 2, CAP_ADD: 5, CAP_MAX: 50,   // 殺王課題步數上限 = 引擎最短將死步數 × 2 + 5（最多 50 步）
      STAR3_EXTRA: 3,                         // 3 星：不用提示，而且步數 <= 引擎最短 + 3
      HINT_LIMIT: 3,                          // 每次練習最多提示次數
      DEFENDER: { depth: 14 },                // 黑方（電腦）防守：Stockfish 全力（不降低強度），搜尋深度
      HINT: { depth: 14 },                    // 提示：Stockfish 為白方建議嘅搜尋深度
      HOLD_LOSS_CP: 400,                      // 車殘局「守和」題：黑方分數 >= 呢個數值（或有將死）即係守唔住
      ROOK_DRAW_CP: 50,                       // 車殘局「贏」題：白方分數 <= 呢個數值就提示「可能已經變和棋」（唔即時判失敗）
      WIN_CP: 300                             // 兵升變為后之後，Stockfish 分數（白方角度）>= 呢個數值先當「仍然贏」
    },

    /* ---------- 引擎穩定（js/engine-manager.js）：載入、搜尋逾時，出錯自動重新載入並重試 ---------- */
    ENGINE: {
      initTimeoutMs: 30000,   // 首次載入（下載 + 編譯 wasm）上限；iPad 慢嘅話要加大
      moveTimeoutMs: 10000,   // 一次搜尋冇回應就當出錯
      retries: 1,             // 出錯後重新載入並重試嘅次數
      coolDownMs: 20000       // 全部失敗後，呢段時間內唔再等引擎，直接退回隨機合法步
    },

    /* ---------- 對電腦下棋規則（js/play-logic.js） ---------- */
    PLAY: {
      undoLimit: 3,           // 每局最多悔棋次數（一次退返雙方各一步）
      hintLimit: 3,           // 每局最多提示次數
      winsToLevelUp: 3,       // 同一級連贏幾局自動升一級（用過悔棋或提示嘅勝局唔計入）
      lossesToOfferDrop: 3,   // 同一級連輸幾局就問要唔要降一級（由玩家自己揀）
      minLevel: 1, maxLevel: 8, defaultLevel: 3,
      recentGames: 20         // 保存最近幾局（PGN、結果等；唔存分析過程）
    },

    /* ---------- 提示（對局中問「提示」時，Stockfish 全力計算嘅設定） ---------- */
    HINT: { depth: 12 },

    /* ---------- 賽後檢討（逐步分析） ---------- */
    REVIEW: {
      // 每一步分析嘅時間上限（毫秒）。iPad 上要按實測調整，否則整局分析會太慢
      maxMsPerMove: 300,
      // 分析深度上限（同時受時間上限限制，先到先停）
      maxDepth: 12,
      // 分類用 Lichess 勝率：勝率 wc(cp) = 2 / (1 + exp(−K × cp)) − 1（−1 至 1，玩家角度）；
      // 每步嘅「跌幅」= wc(走之前) − wc(走之後)；跌幅 >= 門檻就標記：疑問手 < 錯著 < 大錯。
      // 已輸局面（例如 −1000 → −1000）跌幅接近 0，唔會再標大錯。
      WIN_CHANCE: { K: 0.00368208, THRESHOLDS: { inaccuracy: 0.1, mistake: 0.2, blunder: 0.3 } },
      // 將殺局面換算成分數用嘅數值（避免「將殺」變無限大）
      MATE_CP: 1000
    }
  };
});
