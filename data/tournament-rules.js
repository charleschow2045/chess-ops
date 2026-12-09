/* 比賽準備：比賽規則說明卡同小測（25 題，5 題一組）。
 * 內容根據國際棋聯（FIDE）2023 年 1 月 1 日起生效嘅 Laws of Chess 官方英文全文（國際棋聯手冊 https://handbook.fide.com/chapter/E012023）逐題對照。
 * law＝條文編號；quote＝條文原文摘錄（只用嚟核對同產生 docs/stage11-content.md，App 畫面唔顯示）。
 * type：tf 是非題（options 固定「是」「不是」）、mc3 三選一、scene 情境題（三選一）。answer＝正確選項 index。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.ChessOps = root.ChessOps || {}; root.ChessOps.TournamentRules = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var TF = ["是", "不是"];
  var GROUPS = [
    {
      id: "touch", title: "摸子走子", desc: "摸了棋子要走、要吃；擺正棋子要先講；易位的摸子次序；放手就不能改",
      card: [
        "輪到你走時，有意走棋而摸了自己的棋子，就必須走第一枚摸到、而又可以走的棋子。",
        "有意吃子而摸了對方的棋子，就必須吃第一枚摸到、而又可以吃的棋子。",
        "只想把棋子擺正，要先講「j'adoube」或「I adjust」，而且只可以在輪到自己走時才擺。",
        "先摸王、再摸車：如果合法，就必須在那一邊易位。故意先摸車、再摸王：這一步不可以在那一邊易位。",
        "棋子放在新的格子並且手已經離開，就不可以再改。"
      ],
      questions: [
        { type: "scene", q: "輪到你走。你摸了自己的馬，然後發現走馬會送子。這匹馬有合法的走法。你可以改走象嗎？",
          options: ["可以，只要馬還沒有放下", "不可以，必須走這匹馬", "可以，只要先講「I adjust」"], answer: 1,
          explain: "有意走棋而摸了自己的棋子，就必須走第一枚摸到、而又可以走的棋子；事後才講「I adjust」也沒有用。",
          law: "4.3.1", quote: "if the player having the move touches on the chessboard, with the intention of moving or capturing: … one or more of his/her own pieces, he/she must move the first piece touched that can be moved." },
        { type: "tf", q: "輪到你走時，你想把歪了的棋子擺正，要先講「j'adoube」或「I adjust」。", options: TF, answer: 0,
          explain: "只有輪到走的一方可以擺正棋子，而且要先表明意思，例如講「j'adoube」或「I adjust」。",
          law: "4.2.1", quote: "Only the player having the move may adjust one or more pieces on their squares, provided that he/she first expresses his/her intention (for example by saying “j’adoube” or “I adjust”)." },
        { type: "mc3", q: "輪到你走。你有意吃子，摸了對方的象，而你有合法的走法可以吃掉這枚象。你必須怎樣做？",
          options: ["吃掉這枚象", "可以改走其他棋子", "只要講「I adjust」就沒事"], answer: 0,
          explain: "有意吃子而摸了對方的棋子，就必須吃掉第一枚摸到、而又可以被吃的棋子。",
          law: "4.3.2", quote: "one or more of his/her opponent’s pieces, he/she must capture the first piece touched that can be captured." },
        { type: "mc3", q: "輪到你走。你先摸了王，再摸了王翼的車，而王翼易位是合法的。你必須怎樣做？",
          options: ["可以改走其他棋子", "只要走王或者走車其中一枚就可以", "在王翼易位"], answer: 2,
          explain: "先摸王、再摸車，而那一邊易位是合法的，就必須在那一邊易位。",
          law: "4.4.1", quote: "touches his/her king and a rook he/she must castle on that side if it is legal to do so" },
        { type: "tf", q: "你故意先摸了車，再摸王，這一步仍然可以在那一邊易位。", options: TF, answer: 1,
          explain: "故意先摸車、再摸王，這一步不可以在那一邊易位，而要按摸子規則走那枚車。",
          law: "4.4.2", quote: "deliberately touches a rook and then his/her king he/she is not allowed to castle on that side on that move and the situation shall be governed by Article 4.3.1." }
      ]
    },
    {
      id: "clock", title: "走棋和按鐘", desc: "放手不能改、用同一邊的手按鐘、雙手走棋或不走棋就按鐘都算違例、升變沒有換棋子",
      card: [
        "走完一步，要用走棋的同一邊的手按鐘；不可以把手指一直放在鐘上。",
        "用雙手走一步（例如易位、吃子、升變）然後按鐘，會當作違例走法處罰。",
        "沒有走棋就按鐘，也會當作違例走法處罰。",
        "兵走到底線後沒有換上新棋子就按鐘，這一步算違例，兵會換成同色的后。"
      ],
      questions: [
        { type: "scene", q: "你把馬放到 f3，手已經離開棋子，但還沒有按鐘。你可以把馬改放到 d2 嗎？",
          options: ["可以，因為還沒有按鐘", "不可以，棋子放下並且手離開了就不能改", "可以，只要對手同意"], answer: 1,
          explain: "棋子放在新的格子並且手已經離開，這一步就不可以再改去其他格子。",
          law: "4.7", quote: "When, as a legal move or part of a legal move, a piece has been released on a square, it cannot be moved to another square on this move." },
        { type: "tf", q: "你用右手走棋，然後用左手按鐘。這樣是可以的。", options: TF, answer: 1,
          explain: "按鐘必須用走棋的同一邊的手。",
          law: "6.2.3", quote: "A player must press his/her clock with the same hand with which he/she made his/her move. It is forbidden for a player to keep his/her finger on the clock or to ‘hover’ over it." },
        { type: "scene", q: "你易位時，用左手拿王、右手拿車，然後按鐘。這樣會怎樣？",
          options: ["沒有問題", "當作違例走法處罰", "要重新走過，但不會被處罰"], answer: 1,
          explain: "用雙手走一步（例如易位、吃子或升變）然後按鐘，會當作違例走法處罰。",
          law: "7.5.4", quote: "If a player uses two hands to make a single move (for example in case of castling, capturing or promotion) and pressed the clock, it shall be considered and penalised as if an illegal move." },
        { type: "mc3", q: "你還沒有走棋，就不小心按了鐘。這樣會怎樣？",
          options: ["當作違例走法處罰", "沒有問題，再按一次就可以", "直接判負"], answer: 0,
          explain: "沒有走棋就按鐘，會當作違例走法處罰。",
          law: "7.5.3", quote: "If the player presses the clock without making a move, it shall be considered and penalised as if an illegal move." },
        { type: "scene", q: "你的兵走到底線，手邊找不到后，你沒有換上新棋子就按了鐘。結果會怎樣？",
          options: ["兵留在底線，等下一步才換", "這一步算違例，兵會換成同色的后", "可以自由選擇換成任何棋子，不會被處罰"], answer: 1,
          explain: "兵到了底線但沒有換上新棋子就按鐘，這一步算違例，兵會換成同色的后，並按違例走法處罰。",
          law: "7.5.2", quote: "If the player has moved a pawn to the furthest distant rank, pressed the clock, but not replaced the pawn with a new piece, the move is illegal. The pawn shall be replaced by a queen of the same colour as the pawn." }
      ]
    },
    {
      id: "illegal", title: "違例走法和超時", desc: "第一次違例對方加時間、第二次判負；快棋加 1 分鐘，而且要在自己走下一步之前提出；超時判負，但對方無法將死就判和",
      card: [
        "違例走法（已經按鐘）：先恢復到違例之前的局面。",
        "同一盤棋第一次違例，對方加 2 分鐘；第二次違例就判負。",
        "快棋比賽中，這類處罰的加時是 1 分鐘，不是 2 分鐘。",
        "時間用完就判負；但如果對方無論怎樣走都不可能將死你，就判和。",
        "在大部分學界快棋賽，如果裁判沒有看到對手走了違例步，你要在自己走下一步之前舉手告訴裁判；你走了下一步，違例步就算數。"
      ],
      questions: [
        { type: "mc3", q: "一般（慢棋）比賽中，你第一次完成違例走法（已經按鐘），裁判會怎樣處理？",
          options: ["恢復局面，對方加 2 分鐘", "直接判你輸", "不用理會，繼續下棋"], answer: 0,
          explain: "第一次完成違例走法，先恢復到違例之前的局面，然後對方加 2 分鐘。",
          law: "7.5.5", quote: "for the first completed illegal move by a player, the arbiter shall give two minutes extra time to his/her opponent" },
        { type: "scene", q: "同一盤棋，你第二次完成違例走法，而對方仍然有可能將死你。結果會怎樣？",
          options: ["對方再加 2 分鐘", "你判負", "和棋"], answer: 1,
          explain: "同一盤棋第二次完成違例走法就判負；只有對方無論怎樣走都不可能將死你，才會判和。",
          law: "7.5.5", quote: "for the second completed illegal move by the same player the arbiter shall declare the game lost by this player. However, the game is drawn if the position is such that the opponent cannot checkmate the player’s king by any possible series of legal moves." },
        { type: "mc3", q: "快棋比賽中，你第一次完成違例走法，對方會加多少時間？",
          options: ["不會加時間", "2 分鐘", "1 分鐘"], answer: 2,
          explain: "快棋比賽中，違例走法的處罰改為 1 分鐘，不是 2 分鐘。",
          law: "A.3", quote: "The penalties mentioned in Articles 7 and 9 of the Competitive Rules of Play shall be one minute instead of two minutes." },
        { type: "scene", q: "你的時間用完了，對方只剩下王。結果會怎樣？",
          options: ["你判負", "和棋", "你勝出"], answer: 1,
          explain: "時間用完本來判負，但對方只剩下王，無論怎樣走都不可能將死你，所以判和。",
          law: "6.9", quote: "if a player does not complete the prescribed number of moves in the allotted time, the game is lost by that player. However, the game is drawn if the position is such that the opponent cannot checkmate the player’s king by any possible series of legal moves." },
        { type: "tf", q: "你的時間用完了，對方還有王、車和幾枚兵。你會判負。", options: TF, answer: 0,
          explain: "時間用完就判負；對方有車，有可能將死你，所以不會判和。",
          law: "6.9", quote: "if a player does not complete the prescribed number of moves in the allotted time, the game is lost by that player." },
        { type: "scene", q: "快棋賽中，對手走了違例步，裁判沒有看到。你已經走了下一步，還可以提出嗎？",
          options: ["可以，隨時都可以提出", "不可以，違例步已經算數，比賽繼續", "可以，但只限比賽結束之前"], answer: 1,
          explain: "對手走了違例步之後，你要在自己走下一步之前提出；你走了下一步，違例步就算數，比賽繼續。",
          law: "A.5.2", quote: "If the opponent does not claim and the arbiter does not intervene, the illegal move shall stand and the game shall continue. Once the opponent has made his/her next move, an illegal move cannot be corrected unless this is agreed by the players without intervention of the arbiter." },
        { type: "scene", q: "快棋賽中，一名裁判要看很多盤棋。對手走了違例步，裁判沒有看到，而你還沒有走下一步。你應該怎樣做？",
          options: ["先走下一步，再告訴裁判", "舉手告訴裁判，要在自己走下一步之前提出", "不用理會，裁判一定會發現"], answer: 1,
          explain: "裁判沒有介入時，你有權提出，但只限在自己走下一步之前。",
          law: "A.5.2", quote: "If the arbiter does not intervene, the opponent is entitled to claim, provided the opponent has not made his/her next move." }
      ]
    },
    {
      id: "score", title: "記譜和快棋", desc: "一般比賽要記譜、不可以預先寫棋步、快棋不用記譜、怎樣分辨快棋",
      card: [
        "一般（慢棋）比賽中，雙方都要把自己和對方的每一步，用代數記譜法寫在記錄紙上。",
        "不可以預先把棋步寫下來（只有申請和棋時例外）。",
        "可以先回應對方的一步，再補記；但走下一步之前，要先記好上一步。",
        "快棋：每方時間加上 60 倍的每步加秒，多於 10 分鐘而少於 60 分鐘。快棋不用記譜。",
        "全港校際快棋賽每方 15 分鐘＋每步 5 秒：15 分鐘＋60×5 秒＝20 分鐘，屬於快棋。"
      ],
      questions: [
        { type: "tf", q: "一般（慢棋）比賽中，雙方都要把自己和對方的每一步記在記錄紙上。", options: TF, answer: 0,
          explain: "一般比賽中，每位棋手都要記錄自己和對方的每一步，而且要寫得清楚。",
          law: "8.1.1", quote: "In the course of play each player is required to record his/her own moves and those of his/her opponent in the correct manner, move after move, as clearly and legibly as possible" },
        { type: "scene", q: "你想先把下一步寫在記錄紙上，想清楚了才走。這樣可以嗎？",
          options: ["可以，這是好習慣", "不可以，不能預先記錄棋步（申請和棋時例外）", "可以，只要不給對手看"], answer: 1,
          explain: "比賽規則禁止預先記錄棋步，只有按規則申請和棋時才例外。",
          law: "8.1.2", quote: "It is forbidden to record the moves in advance, unless the player is claiming a draw according to Article 9.2, or 9.3 or adjourning a game" },
        { type: "tf", q: "對方走了一步之後，你可以先走自己的一步，再補記對方那一步。", options: TF, answer: 0,
          explain: "可以先回應對方的一步再記錄，但在走下一步之前，要先記好上一步。",
          law: "8.1.3", quote: "A player may reply to his/her opponent’s move before recording it, if he/she so wishes. He/She must record his/her previous move before making another." },
        { type: "mc3", q: "快棋比賽中，你要記譜嗎？",
          options: ["一定要記", "不用記譜，但可以隨時向裁判要記錄紙", "只記自己的棋步"], answer: 1,
          explain: "快棋不用記譜，但仍然可以隨時向裁判要記錄紙來記錄。",
          law: "A.2", quote: "Players do not need to record the moves, but do not lose their rights to claims normally based on a scoresheet. The player can, at any time, ask the arbiter to provide him/her with a scoresheet, in order to write the moves." },
        { type: "mc3", q: "每方 15 分鐘，每步加 5 秒（全港校際快棋賽的時限），屬於哪一類？",
          options: ["快棋", "超快棋（閃電棋）", "一般（慢棋）"], answer: 0,
          explain: "15 分鐘加 60×5 秒（即 5 分鐘）＝20 分鐘，多於 10 分鐘而少於 60 分鐘，所以是快棋。",
          law: "A.1", quote: "A ‘Rapid chess’ game is one where either all the moves must be completed in a fixed time of more than 10 minutes but less than 60 minutes for each player; or the time allotted plus 60 times any increment is of more than 10 minutes but less than 60 minutes for each player." }
      ]
    },
    {
      id: "draw", title: "和棋", desc: "三次重複和 50 步要自己申請；五次重複和 75 步自動和棋",
      card: [
        "同一局面出現第三次：不會自動和棋，要由輪到走的一方向裁判申請。",
        "雙方各 50 步都沒有走兵、也沒有吃子：同樣要自己向裁判申請和棋。",
        "同一局面出現第五次，或者雙方各 75 步都沒有走兵、也沒有吃子：自動和棋。",
        "注意：這個 App 和 chess.com 會在三次重複時自動判和；實體比賽不會，要自己申請。"
      ],
      questions: [
        { type: "mc3", q: "實體比賽中，同一局面第三次出現，而現在輪到你走。會怎樣？",
          options: ["自動和棋", "不會自動和棋，你可以向裁判申請和棋", "對方要換一步走"], answer: 1,
          explain: "三次重複不會自動和棋，要由輪到走的一方向裁判正確申請，才會判和。",
          law: "9.2", quote: "The game is drawn, upon a correct claim by a player having the move, when the same position for at least the third time (not necessarily by a repetition of moves)" },
        { type: "tf", q: "實體比賽中，雙方各 50 步都沒有走兵、也沒有吃子，比賽就會自動和棋。", options: TF, answer: 1,
          explain: "50 步規則要由輪到走的一方向裁判申請；自動和棋的是 75 步。",
          law: "9.3", quote: "The game is drawn, upon a correct claim by a player having the move, if: … the last 50 moves by each player have been completed without the movement of any pawn and without any capture." },
        { type: "mc3", q: "同一局面出現了第五次。會怎樣？",
          options: ["自動和棋", "要申請才和棋", "繼續下，直到有人申請"], answer: 0,
          explain: "同一局面出現五次，比賽自動和棋，不用申請。",
          law: "9.6.1", quote: "If one or both of the following occur(s) then the game is drawn: … the same position has appeared, as in 9.2.2 at least five times." },
        { type: "scene", q: "雙方各走了 75 步，都沒有走兵，也沒有吃子，而最後一步不是將死。結果會怎樣？",
          options: ["要申請才和棋", "時間較多的一方勝出", "自動和棋"], answer: 2,
          explain: "雙方各 75 步都沒有走兵、也沒有吃子，就自動和棋；如果最後一步是將死，則以將死為準。",
          law: "9.6.2", quote: "any series of at least 75 moves have been made by each player without the movement of any pawn and without any capture. If the last move resulted in checkmate, that shall take precedence." },
        { type: "tf", q: "這個 App 和 chess.com 在三次重複時會自動判和，實體比賽也一樣會自動判和。", options: TF, answer: 1,
          explain: "實體比賽中，三次重複要由輪到走的一方向裁判申請；只有出現五次才自動和棋。",
          law: "9.2、9.6.1", quote: "The game is drawn, upon a correct claim by a player having the move, when the same position for at least the third time (not necessarily by a repetition of moves) … the same position has appeared, as in 9.2.2 at least five times." }
      ]
    }
  ];
  return { GROUPS: GROUPS, SOURCE: "FIDE Laws of Chess taking effect from 1 January 2023（國際棋聯手冊）" };
});
