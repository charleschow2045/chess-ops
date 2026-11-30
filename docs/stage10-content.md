# 第 10 階段 A：技巧課微調（供核對）

只改兩樣：殺法、戰術課嘅練習題次序（唔換題，只係重新排同分配）；示範文字入面「吃子步」嘅講法。原則課冇改。

## 1. 示範文字：有吃子嘅步驟（舊 → 新）

### 底線殺（backrank）示範：Lichess HXYm8　`r2qk2r/pb1ppp1p/1p4p1/3P2B1/3Qn3/P1P2N2/5PPP/R3K2R b KQkq - 1 13`

1. 對手 Nxg5 （吃子步：吃掉 g5 的象）　**有改**
   - 舊：對手先走 Nxg5。現在輪到你（白方）。
   - 新：對手先走 Nxg5，吃掉了你的象。現在輪到你（白方）。
2. 你 Qxh8# （吃子步：吃掉 h8 的車）　**有改**
   - 舊：你走 Qxh8#，后沿底線將軍。對方的王被自己的兵（d7、e7、f7）擋住，無處可逃，這就是底線殺。
   - 新：你走 Qxh8#（吃掉 h8 的車），后沿底線將軍。對方的王被自己的兵（d7、e7、f7）擋住，無處可逃，這就是底線殺。

### 悶殺（smothered）示範：Lichess 8Tj8d　`r1bqknr1/pp1pnpQ1/7p/7P/4N3/5N2/PP3PP1/R3KB1R b KQq - 0 14`

1. 對手 Rxg7 （吃子步：吃掉 g7 的后）　**有改**
   - 舊：對手先走 Rxg7。現在輪到你（白方）。
   - 新：對手先走 Rxg7，吃掉了你的后。現在輪到你（白方）。
2. 你 Nf6# （冇吃子）　（冇改）：你走 Nf6#，馬將軍。對方的王四周全部被自己的棋子擋住，沒有逃路，也沒有棋子可以吃掉這枚馬，這就是悶殺。

### 阿拉伯殺（arabian）示範：Lichess 2iYNw　`5r1k/4R1p1/2p2N1Q/p3P3/p7/3P3P/2P3PK/q7 b - - 0 33`

1. 對手 gxh6 （吃子步：吃掉 h6 的后）　**有改**
   - 舊：對手先走 gxh6。現在輪到你（白方）。
   - 新：對手先走 gxh6，吃掉了你的后。現在輪到你（白方）。
2. 你 Rh7# （冇吃子）　（冇改）：你走 Rh7#，車在王旁邊將軍，而馬（f6）保護著車，王不能吃車。王在角落，其他逃路都被封住，這就是阿拉伯殺。

### 鉤殺（hook）示範：Lichess 3CPbi　`6r1/5pN1/2p2Pnk/1p1p1R2/8/6K1/6P1/8 b - - 3 45`

1. 對手 b4 （冇吃子）　（冇改）：對手先走 b4。現在輪到你（白方）。
2. 你 Rh5# （冇吃子）　（冇改）：你走 Rh5#，車將軍。馬（g7）保護著車，而兵（f6）又保護著馬，三枚棋子連成一條「鉤」，王無法吃掉車，也逃不掉，這就是鉤殺。

### 捉雙（fork）示範：Lichess kjJZi　`8/1k3bb1/5p2/5N1p/7K/7P/5PP1/8 b - - 5 41`

1. 對手 Bh8 （冇吃子）　（冇改）：對手先走 Bh8。現在輪到你（白方）。
2. 你 Nd6+ （冇吃子）　（冇改）：你的馬走到 d6，同時攻擊對方的王（b7）和象（f7）。對方一步只能保護其中一個。
3. 對手 Kc6 （冇吃子）　（冇改）：對方走 Kc6。
4. 你 Nxf7 （吃子步：吃掉 f7 的象）　（冇改）：你走 Nxf7，吃掉對方的象。算一算：從你走關鍵一步開始，你淨賺 3 分子力。

### 牽制（pin）示範：Lichess FEfPX　`8/8/1q6/5P1p/5R2/3k2K1/8/8 b - - 3 75`

1. 對手 Qe3+ （冇吃子）　（冇改）：對手先走 Qe3+。現在輪到你（白方）。
2. 你 Rf3 （冇吃子）　（冇改）：你的車（f3）攻擊對方的后（e3），它後面是王。后被釘住了：它一離開，後面的王就會被攻擊。
3. 對手 Qxf3+ （吃子步：吃掉 f3 的車）　（冇改）：對方走 Qxf3+，吃掉了你剛走的車。
4. 你 Kxf3 （吃子步：吃掉 f3 的后）　（冇改）：你走 Kxf3，吃掉對方的后。算一算：從你走關鍵一步開始，你淨賺 4 分子力。

### 串擊（skewer）示範：Lichess 5rLEW　`6k1/6p1/7p/p7/8/2P2P2/PPP4r/2R2K2 w - - 0 28`

1. 對手 c4 （冇吃子）　（冇改）：對手先走 c4。現在輪到你（黑方）。
2. 你 Rh1+ （冇吃子）　（冇改）：你的車（h1）攻擊對方的王（f1），它後面還有車（c1）。王要先閃開，後面的車就保不住了。
3. 對手 Ke2 （冇吃子）　（冇改）：對方走 Ke2。
4. 你 Rxc1 （吃子步：吃掉 c1 的車）　（冇改）：你走 Rxc1，吃掉對方的車。算一算：從你走關鍵一步開始，你淨賺 5 分子力。

### 閃擊（discovered）示範：Lichess vwhSJ　`6k1/1p1q1ppn/p2pr2p/3N4/3Q4/8/PPP2PPP/3R2K1 w - - 4 22`

1. 對手 Qg4 （冇吃子）　（冇改）：對手先走 Qg4。現在輪到你（黑方）。
2. 你 Re1+ （冇吃子）　（冇改）：你的車走開之後，後面的后（d7）攻擊到對方的后（g4）。這就是閃擊：先移開擋路的棋子，讓後面的棋子發揮作用。
3. 對手 Rxe1 （吃子步：吃掉 e1 的車）　（冇改）：對方走 Rxe1，吃掉了你剛走的車。
4. 你 Qxg4 （吃子步：吃掉 g4 的后）　（冇改）：你走 Qxg4，吃掉對方的后。算一算：從你走關鍵一步開始，你淨賺 4 分子力。

### 消除保護者（capdefender）示範：Lichess 1bfPO　`r4b1r/1p6/pkbRP2p/3nP3/4Bp2/1P3N2/P4PPP/2R3K1 w - - 9 27`

1. 對手 Bxd5 （吃子步：吃掉 d5 的馬）　**有改**
   - 舊：對手先走 Bxd5。現在輪到你（黑方）。
   - 新：對手先走 Bxd5，吃掉了你的馬。現在輪到你（黑方）。
2. 你 Bxd6 （吃子步：吃掉 d6 的車）　（冇改）：你的象吃掉對方的車（d6）。這枚車原本保護著對方的象（d5），現在它失去保護，很快就會被吃掉。
3. 對手 exd6 （吃子步：吃掉 d6 的象）　（冇改）：對方走 exd6，吃掉了你剛走的象。
4. 你 Bxd5 （吃子步：吃掉 d5 的象）　（冇改）：你走 Bxd5，吃掉對方的象。算一算：從你走關鍵一步開始，你淨賺 5 分子力。

### 引離（deflection）示範：Lichess uBj2a　`8/8/pp1r4/8/3B1p2/5k2/PP1KR3/8 w - - 2 46`

1. 對手 Kd3 （冇吃子）　（冇改）：對手先走 Kd3。現在輪到你（黑方）。
2. 你 Rxd4+ （吃子步：吃掉 d4 的象）　**有改**
   - 舊：你把車送到 d4，引誘對方的王（d3）離開崗位去吃它。王原本保護著對方的車（e2），離開之後，那枚棋子就沒有保護了。
   - 新：你的車吃掉 d4 的象並將軍，引誘對方的王（d3）離開崗位去吃它。王原本保護著對方的車（e2），離開之後，那枚棋子就沒有保護了。
3. 對手 Kxd4 （吃子步：吃掉 d4 的車）　（冇改）：對方走 Kxd4，吃掉了你剛走的車。
4. 你 Kxe2 （吃子步：吃掉 e2 的車）　（冇改）：你走 Kxe2，吃掉對方的車。算一算：從你走關鍵一步開始，你淨賺 3 分子力。

共 6 句有改、26 句冇改（冇吃子嘅步驟逐字冇變）。

## 2. 練習次序（殺法、戰術課）

規則：示範題唔變；練習 5 題＝該課 29 題（原本嘅練習 5＋再練 24）之中**分數最低**嘅 5 題（同分就答案步數少者先，再按 Lichess id），由易到難；再練 24 題＝其餘題目，同樣由易到難。每輪「再練 5 題」按次序取（第 1 輪＝再練題 1–5，第 2 輪＝6–10 …），所以越練越難。

| 課 | 練習 5 題（分數） | 再練 24 題（分數，由易到難） | 題目集合同舊版一樣？ |
|---|---|---|---|
| 底線殺 | 417／446／462／466／512 | 551／551／555／591／595／610／641／644／662／691／721／740／769／782／800／803／817／836／872／896／968／1032／1049／1149 | 是 |
| 悶殺 | 616／661／673／690／731 | 756／768／792／808／822／836／836／847／886／928／984／1041／1089／1120／1122／1130／1137／1155／1165／1170／1176／1179／1184／1196 | 是 |
| 阿拉伯殺 | 563／572／617／630／648 | 673／685／725／745／772／790／801／841／845／863／891／902／937／957／968／982／1022／1029／1071／1101／1109／1145／1151／1179 | 是 |
| 鉤殺 | 598／655／661／691／731 | 774／783／800／813／859／867／905／931／953／970／979／1008／1009／1045／1061／1072／1105／1107／1133／1141／1150／1170／1176／1189 | 是 |
| 捉雙 | 610／639／663／695／707 | 718／737／745／752／767／774／780／791／794／797／804／811／818／825／832／840／847／897／950／994／1054／1105／1146／1181 | 是 |
| 牽制 | 644／653／722／734／758 | 769／777／790／794／803／814／822／830／838／845／869／938／978／1002／1024／1058／1083／1109／1126／1143／1157／1168／1182／1193 | 是 |
| 串擊 | 613／643／655／681／696 | 699／717／731／731／744／759／763／776／789／792／795／804／813／821／829／838／847／893／954／999／1072／1120／1153／1185 | 是 |
| 閃擊 | 617／648／675／711／720 | 732／748／753／760／773／776／782／789／792／798／806／813／821／828／834／840／847／908／971／1035／1088／1128／1158／1183 | 是 |
| 消除保護者 | 747／768／783／794／798 | 812／847／906／943／973／998／1022／1036／1052／1070／1084／1100／1116／1135／1144／1151／1157／1164／1168／1174／1180／1184／1189／1197 | 是 |
| 引離 | 642／656／708／727／748 | 769／774／794／795／810／821／831／841／872／956／978／1013／1050／1082／1103／1121／1133／1144／1152／1161／1171／1178／1187／1196 | 是 |

### 逐題（新次序）

**底線殺**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [Bq5PW](https://lichess.org/training/Bq5PW) | 417 | （對手）exd5 Rxe8# |
| 練習 | 2 | [OdFdW](https://lichess.org/training/OdFdW) | 446 | （對手）Qf7 Qxd1# |
| 練習 | 3 | [RmLS5](https://lichess.org/training/RmLS5) | 462 | （對手）Rxa2 Rc1# |
| 練習 | 4 | [oIqp5](https://lichess.org/training/oIqp5) | 466 | （對手）Bxe1 Rxe1+ Qf1 Rxf1# |
| 練習 | 5 | [ktfcD](https://lichess.org/training/ktfcD) | 512 | （對手）Qxe5 Rf8# |
| 再練第 1 輪 | 1 | [vbayr](https://lichess.org/training/vbayr) | 551 | （對手）Nxd4 Re1# |
| 再練第 1 輪 | 2 | [yY9EJ](https://lichess.org/training/yY9EJ) | 551 | （對手）fxe5 Qxf1+ Bxf1 Rxf1# |
| 再練第 1 輪 | 3 | [twVcv](https://lichess.org/training/twVcv) | 555 | （對手）Kh1 Rxf1# |
| 再練第 1 輪 | 4 | [m4vMq](https://lichess.org/training/m4vMq) | 591 | （對手）Qxe2 Qxc8+ Bd8 Qxd8# |
| 再練第 1 輪 | 5 | [o5a88](https://lichess.org/training/o5a88) | 595 | （對手）Bxa8 Re8# |
| 再練第 2 輪 | 6 | [6Ruxz](https://lichess.org/training/6Ruxz) | 610 | （對手）dxe4 Qxd1+ Rxd1 Rxd1# |
| 再練第 2 輪 | 7 | [AKFi8](https://lichess.org/training/AKFi8) | 641 | （對手）Rxd6 Re1# |
| 再練第 2 輪 | 8 | [87IAy](https://lichess.org/training/87IAy) | 644 | （對手）Bxg3 Rxf8# |
| 再練第 2 輪 | 9 | [lmkKa](https://lichess.org/training/lmkKa) | 662 | （對手）Rfe1 Qxe1+ Rxe1 Rxe1# |
| 再練第 2 輪 | 10 | [hbAPx](https://lichess.org/training/hbAPx) | 691 | （對手）Rxe8 Rxe8# |
| 再練第 3 輪 | 11 | [9IJ9d](https://lichess.org/training/9IJ9d) | 721 | （對手）Nf6 Rd8+ Ne8 Rxe8# |
| 再練第 3 輪 | 12 | [maW2n](https://lichess.org/training/maW2n) | 740 | （對手）Nxe4 Rxf1# |
| 再練第 3 輪 | 13 | [LeSse](https://lichess.org/training/LeSse) | 769 | （對手）Be5 Ne7+ Kh8 Rf8# |
| 再練第 3 輪 | 14 | [Ns8cG](https://lichess.org/training/Ns8cG) | 782 | （對手）Qxb8 axb8=Q# |
| 再練第 3 輪 | 15 | [jpcUw](https://lichess.org/training/jpcUw) | 800 | （對手）Bc2 Qxf7+ Kh8 Qxe8# |
| 再練第 4 輪 | 16 | [k2qFi](https://lichess.org/training/k2qFi) | 803 | （對手）Nd4 Nd2+ Kg1 Re1# |
| 再練第 4 輪 | 17 | [h6IXP](https://lichess.org/training/h6IXP) | 817 | （對手）Rxc4 Rd8# |
| 再練第 4 輪 | 18 | [x9lBZ](https://lichess.org/training/x9lBZ) | 836 | （對手）Rxh5 Qb1+ Qd1 Qxd1# |
| 再練第 4 輪 | 19 | [j6d8P](https://lichess.org/training/j6d8P) | 872 | （對手）Nxd5 Qe8# |
| 再練第 4 輪 | 20 | [VuaPp](https://lichess.org/training/VuaPp) | 896 | （對手）Kh1 Qd1+ Qf1 Rxf1# |
| 再練第 5 輪 | 21 | [CHW7t](https://lichess.org/training/CHW7t) | 968 | （對手）Bxh6 Qxf2+ Kh1 Qe1# |
| 再練第 5 輪 | 22 | [SPVZ7](https://lichess.org/training/SPVZ7) | 1032 | （對手）Nb4 Ra8# |
| 再練第 5 輪 | 23 | [m9CZA](https://lichess.org/training/m9CZA) | 1049 | （對手）Rf8 Qe6+ Kh8 Rxf8# |
| 再練第 5 輪 | 24 | [KPbw6](https://lichess.org/training/KPbw6) | 1149 | （對手）Rxe3 Qxa1+ Re1 Qxe1# |

**悶殺**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [uXaZS](https://lichess.org/training/uXaZS) | 616 | （對手）Rxf2 Nxf2# |
| 練習 | 2 | [X2vVl](https://lichess.org/training/X2vVl) | 661 | （對手）a6 Nxd6# |
| 練習 | 3 | [C8iYN](https://lichess.org/training/C8iYN) | 673 | （對手）dxe4 Nf2# |
| 練習 | 4 | [725qN](https://lichess.org/training/725qN) | 690 | （對手）Rxg8 Nf7# |
| 練習 | 5 | [qgdzs](https://lichess.org/training/qgdzs) | 731 | （對手）Rxg1 Nf2# |
| 再練第 1 輪 | 1 | [vNQQz](https://lichess.org/training/vNQQz) | 756 | （對手）Rxg1 Nf2# |
| 再練第 1 輪 | 2 | [w20vs](https://lichess.org/training/w20vs) | 768 | （對手）Rxg8 Nf7# |
| 再練第 1 輪 | 3 | [9PtQK](https://lichess.org/training/9PtQK) | 792 | （對手）Rxg1 Nf2# |
| 再練第 1 輪 | 4 | [dZ5Va](https://lichess.org/training/dZ5Va) | 808 | （對手）Rxg8 Nf7# |
| 再練第 1 輪 | 5 | [ZNuv8](https://lichess.org/training/ZNuv8) | 822 | （對手）Nxg8 Nf7# |
| 再練第 2 輪 | 6 | [AnySc](https://lichess.org/training/AnySc) | 836 | （對手）Rxg1 Nf2# |
| 再練第 2 輪 | 7 | [ZuubD](https://lichess.org/training/ZuubD) | 836 | （對手）Rxg8 Nf7# |
| 再練第 2 輪 | 8 | [Wtrgq](https://lichess.org/training/Wtrgq) | 847 | （對手）a6 Nd6# |
| 再練第 2 輪 | 9 | [mbi5c](https://lichess.org/training/mbi5c) | 886 | （對手）Rxg8 Nf7# |
| 再練第 2 輪 | 10 | [QE8di](https://lichess.org/training/QE8di) | 928 | （對手）Bb7 Nxd6# |
| 再練第 3 輪 | 11 | [4NMNp](https://lichess.org/training/4NMNp) | 984 | （對手）Nxg1 Nf2# |
| 再練第 3 輪 | 12 | [unvBO](https://lichess.org/training/unvBO) | 1041 | （對手）Rxd5 Re1+ Ng1 Nf2# |
| 再練第 3 輪 | 13 | [P0DHA](https://lichess.org/training/P0DHA) | 1089 | （對手）Rxe8 Rxe8+ Nf8 Ne7# |
| 再練第 3 輪 | 14 | [9TFrl](https://lichess.org/training/9TFrl) | 1120 | （對手）Ne7 Nxd6# |
| 再練第 3 輪 | 15 | [GWg6Y](https://lichess.org/training/GWg6Y) | 1122 | （對手）Rxc7 Rxf1+ Bg1 Nf2# |
| 再練第 4 輪 | 16 | [rD28V](https://lichess.org/training/rD28V) | 1130 | （對手）Rxf8 Qxf8+ Qg8 Nf7# |
| 再練第 4 輪 | 17 | [NKVlA](https://lichess.org/training/NKVlA) | 1137 | （對手）Bxe7 Qa1+ Nb1 Na2# |
| 再練第 4 輪 | 18 | [Pcbgs](https://lichess.org/training/Pcbgs) | 1155 | （對手）Rxe1 Rxe1+ Bg1 Nf2# |
| 再練第 4 輪 | 19 | [GvCOE](https://lichess.org/training/GvCOE) | 1165 | （對手）Rxe1 Rxe1+ Qg1 Nf2# |
| 再練第 4 輪 | 20 | [ljabG](https://lichess.org/training/ljabG) | 1170 | （對手）Bxd4 Re1+ Bg1 Nf2# |
| 再練第 5 輪 | 21 | [8TJza](https://lichess.org/training/8TJza) | 1176 | （對手）Rxe8 Qxe8+ Qg8 Nf7# |
| 再練第 5 輪 | 22 | [LkfpY](https://lichess.org/training/LkfpY) | 1179 | （對手）Qd5 Qb8+ Rxb8 Nc7# |
| 再練第 5 輪 | 23 | [4fQcp](https://lichess.org/training/4fQcp) | 1184 | （對手）Rxc8 Rxc8+ Ng8 Nf7# |
| 再練第 5 輪 | 24 | [TCBEI](https://lichess.org/training/TCBEI) | 1196 | （對手）Bxd4 Qf1+ Bg1 Nf2# |

**阿拉伯殺**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [34vnC](https://lichess.org/training/34vnC) | 563 | （對手）Nxh7 Rg8# |
| 練習 | 2 | [dNmX8](https://lichess.org/training/dNmX8) | 572 | （對手）Nxh7 Rxh7# |
| 練習 | 3 | [aKbhl](https://lichess.org/training/aKbhl) | 617 | （對手）Bxh7 Rxh7# |
| 練習 | 4 | [JoVxK](https://lichess.org/training/JoVxK) | 630 | （對手）Nxd3 Rxh7# |
| 練習 | 5 | [uTaxi](https://lichess.org/training/uTaxi) | 648 | （對手）Rf1 Rxh2# |
| 再練第 1 輪 | 1 | [R73kR](https://lichess.org/training/R73kR) | 673 | （對手）Rxh7 Rxh7# |
| 再練第 1 輪 | 2 | [HMSgt](https://lichess.org/training/HMSgt) | 685 | （對手）Ka8 Rxa7# |
| 再練第 1 輪 | 3 | [y65Ec](https://lichess.org/training/y65Ec) | 725 | （對手）Qxa5 Rxh2+ Rxh2 Rxh2# |
| 再練第 1 輪 | 4 | [IBGhe](https://lichess.org/training/IBGhe) | 745 | （對手）Rxa2 Rxa2# |
| 再練第 1 輪 | 5 | [BtijQ](https://lichess.org/training/BtijQ) | 772 | （對手）Qxe2 Rxh7+ Nxh7 Rxh7# |
| 再練第 2 輪 | 6 | [1epzW](https://lichess.org/training/1epzW) | 790 | （對手）Rc1 Ra2# |
| 再練第 2 輪 | 7 | [NFk6l](https://lichess.org/training/NFk6l) | 801 | （對手）Ra2 Nf6+ Kh8 Rxh7# |
| 再練第 2 輪 | 8 | [t7wbM](https://lichess.org/training/t7wbM) | 841 | （對手）Nxh2 Rxh2# |
| 再練第 2 輪 | 9 | [wcPrG](https://lichess.org/training/wcPrG) | 845 | （對手）Bf8 Nf6+ Kh8 Rh7# |
| 再練第 2 輪 | 10 | [HSFzj](https://lichess.org/training/HSFzj) | 863 | （對手）gxh6 Nxf6+ Kh8 Rxh7# |
| 再練第 3 輪 | 11 | [wpQAB](https://lichess.org/training/wpQAB) | 891 | （對手）Bf8 Nf6+ Kh8 Rxh7# |
| 再練第 3 輪 | 12 | [Vrhos](https://lichess.org/training/Vrhos) | 902 | （對手）Bxa3 Ra2# |
| 再練第 3 輪 | 13 | [7eDlM](https://lichess.org/training/7eDlM) | 937 | （對手）h5 Nf6+ Kh8 Rh7# |
| 再練第 3 輪 | 14 | [sCK0G](https://lichess.org/training/sCK0G) | 957 | （對手）Nxh7 Rxh7# |
| 再練第 3 輪 | 15 | [cAXdd](https://lichess.org/training/cAXdd) | 968 | （對手）Ka2 Nc3+ Ka1 Rb1# |
| 再練第 4 輪 | 16 | [56sDE](https://lichess.org/training/56sDE) | 982 | （對手）Rxh7 Qxh7+ Qxh7 Rxh7# |
| 再練第 4 輪 | 17 | [vbSdS](https://lichess.org/training/vbSdS) | 1022 | （對手）Rgf1 Rh2+ Bxh2 Rxh2# |
| 再練第 4 輪 | 18 | [ISTRI](https://lichess.org/training/ISTRI) | 1029 | （對手）h5 Rh7# |
| 再練第 4 輪 | 19 | [gT7v3](https://lichess.org/training/gT7v3) | 1071 | （對手）Qxf2 Rg8+ Rxg8 Rxg8# |
| 再練第 4 輪 | 20 | [tKkhV](https://lichess.org/training/tKkhV) | 1101 | （對手）Rxh2 Rxh2# |
| 再練第 5 輪 | 21 | [dSuHJ](https://lichess.org/training/dSuHJ) | 1109 | （對手）Rag8 Rxh7+ Rxh7 Rxg8# |
| 再練第 5 輪 | 22 | [vigPM](https://lichess.org/training/vigPM) | 1145 | （對手）b8=Q Rh2+ Qxh2 Rxh2# |
| 再練第 5 輪 | 23 | [uJAWQ](https://lichess.org/training/uJAWQ) | 1151 | （對手）Bxe3 Rh2# |
| 再練第 5 輪 | 24 | [gUn5d](https://lichess.org/training/gUn5d) | 1179 | （對手）Nxe4 Rh8+ Rh2 Rxh2# |

**鉤殺**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [lJ5iN](https://lichess.org/training/lJ5iN) | 598 | （對手）Bxb3 Rf7# |
| 練習 | 2 | [v5m8Y](https://lichess.org/training/v5m8Y) | 655 | （對手）Nxc4 Re2# |
| 練習 | 3 | [ignkD](https://lichess.org/training/ignkD) | 661 | （對手）Kd6 Rd7# |
| 練習 | 4 | [jd99n](https://lichess.org/training/jd99n) | 691 | （對手）Ka4 Ra5# |
| 練習 | 5 | [f9f7F](https://lichess.org/training/f9f7F) | 731 | （對手）Kxg4 Rg5# |
| 再練第 1 輪 | 1 | [jPQTK](https://lichess.org/training/jPQTK) | 774 | （對手）Be6 Rc8+ Ke7 Re8# |
| 再練第 1 輪 | 2 | [ZYkTE](https://lichess.org/training/ZYkTE) | 783 | （對手）Ke7 Re8# |
| 再練第 1 輪 | 3 | [yEoXZ](https://lichess.org/training/yEoXZ) | 800 | （對手）Ra7 Rc8+ Ke7 Re8# |
| 再練第 1 輪 | 4 | [2pZPd](https://lichess.org/training/2pZPd) | 813 | （對手）Rxc2 Rh2# |
| 再練第 1 輪 | 5 | [GVryY](https://lichess.org/training/GVryY) | 859 | （對手）d4 Rh2# |
| 再練第 2 輪 | 6 | [Y1s5i](https://lichess.org/training/Y1s5i) | 867 | （對手）Rxb2 Rc8+ Ka7 Ra8# |
| 再練第 2 輪 | 7 | [MdLaP](https://lichess.org/training/MdLaP) | 905 | （對手）Ra3 Re8+ Kg7 Rg8# |
| 再練第 2 輪 | 8 | [vhKHf](https://lichess.org/training/vhKHf) | 931 | （對手）Kg6 Rg7# |
| 再練第 2 輪 | 9 | [jJdU2](https://lichess.org/training/jJdU2) | 953 | （對手）Rb7 Nf6+ Kg7 Rxh7# |
| 再練第 2 輪 | 10 | [tPput](https://lichess.org/training/tPput) | 970 | （對手）Re7 Rg2# |
| 再練第 3 輪 | 11 | [rngYA](https://lichess.org/training/rngYA) | 979 | （對手）Ra5 Nf6+ Kg7 Rxh7# |
| 再練第 3 輪 | 12 | [tCttO](https://lichess.org/training/tCttO) | 1008 | （對手）Qb1 Rd2# |
| 再練第 3 輪 | 13 | [ORt3r](https://lichess.org/training/ORt3r) | 1009 | （對手）Rxa3 Rf8+ Kd7 Rd8# |
| 再練第 3 輪 | 14 | [5ReMJ](https://lichess.org/training/5ReMJ) | 1045 | （對手）Kh6 Nf5+ Kg6 Rg7# |
| 再練第 3 輪 | 15 | [7fql5](https://lichess.org/training/7fql5) | 1061 | （對手）Bd5 Rxf2# |
| 再練第 4 輪 | 16 | [fiNOb](https://lichess.org/training/fiNOb) | 1072 | （對手）Kxh6 Rh3+ Kg7 Rh7# |
| 再練第 4 輪 | 17 | [YaWWG](https://lichess.org/training/YaWWG) | 1105 | （對手）Rxe5 Rb1+ Kd2 Rd1# |
| 再練第 4 輪 | 18 | [DcfRG](https://lichess.org/training/DcfRG) | 1107 | （對手）Rc2 Re6# |
| 再練第 4 輪 | 19 | [g75Pp](https://lichess.org/training/g75Pp) | 1133 | （對手）Na3 Rd8+ Kb7 Rb8# |
| 再練第 4 輪 | 20 | [ahZ2u](https://lichess.org/training/ahZ2u) | 1141 | （對手）Kd3 Rd2# |
| 再練第 5 輪 | 21 | [OTY7L](https://lichess.org/training/OTY7L) | 1150 | （對手）Ke4 f5+ Kd4 Rd3# |
| 再練第 5 輪 | 22 | [Y28gI](https://lichess.org/training/Y28gI) | 1170 | （對手）Rxb2 Nf6+ Kg7 Rh7# |
| 再練第 5 輪 | 23 | [c6caz](https://lichess.org/training/c6caz) | 1176 | （對手）Rxf2 Rd7# |
| 再練第 5 輪 | 24 | [rvzM7](https://lichess.org/training/rvzM7) | 1189 | （對手）Kxh2 Rh6+ Kg3 Rh3# |

**捉雙**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [znxlM](https://lichess.org/training/znxlM) | 610 | （對手）Kg2 Ne3+ Kf3 Nxd1 |
| 練習 | 2 | [QoVxh](https://lichess.org/training/QoVxh) | 639 | （對手）Qxe4 Nxf2+ Kg1 Nxe4 |
| 練習 | 3 | [XTb0E](https://lichess.org/training/XTb0E) | 663 | （對手）Kc4 Ne3+ Kd3 Nxg2 |
| 練習 | 4 | [yyrpA](https://lichess.org/training/yyrpA) | 695 | （對手）h4 Ne2+ Kf2 Nxd4 |
| 練習 | 5 | [2klOW](https://lichess.org/training/2klOW) | 707 | （對手）Rg3 Nf2+ Kg1 Nxd1 |
| 再練第 1 輪 | 1 | [ABlPN](https://lichess.org/training/ABlPN) | 718 | （對手）a5 Ng1+ Kg2 Nxe2 |
| 再練第 1 輪 | 2 | [KI64i](https://lichess.org/training/KI64i) | 737 | （對手）h3 Ne2+ Kf2 Nxc3 |
| 再練第 1 輪 | 3 | [R37Tn](https://lichess.org/training/R37Tn) | 745 | （對手）Qe6 Nc5+ Ka7 Nxe6 |
| 再練第 1 輪 | 4 | [TCAuP](https://lichess.org/training/TCAuP) | 752 | （對手）Kd6 Ne4+ Kd5 Nxf2 |
| 再練第 1 輪 | 5 | [3n9k7](https://lichess.org/training/3n9k7) | 767 | （對手）f4 Nf3+ Kf2 Nxd4 |
| 再練第 2 輪 | 6 | [JPezl](https://lichess.org/training/JPezl) | 774 | （對手）Kd7 Nb8+ Kc8 Nxa6 |
| 再練第 2 輪 | 7 | [s0d09](https://lichess.org/training/s0d09) | 780 | （對手）Qxc3 Nxa2+ Kb1 Nxc3+ |
| 再練第 2 輪 | 8 | [nF42V](https://lichess.org/training/nF42V) | 791 | （對手）Qc6 Ne7+ Kf8 Nxc6 |
| 再練第 2 輪 | 9 | [aManQ](https://lichess.org/training/aManQ) | 794 | （對手）Bxc4 Ne5+ Ke7 Nxc4 |
| 再練第 2 輪 | 10 | [Nl2LD](https://lichess.org/training/Nl2LD) | 797 | （對手）Qd2 Rf2+ Qxf2 Bxf2 |
| 再練第 3 輪 | 11 | [G0u58](https://lichess.org/training/G0u58) | 804 | （對手）Bb7 Qxb8+ Kh7 Qxb7 |
| 再練第 3 輪 | 12 | [NvE2x](https://lichess.org/training/NvE2x) | 811 | （對手）Kg2 Ne1+ Kf1 Nxc2 |
| 再練第 3 輪 | 13 | [JAclN](https://lichess.org/training/JAclN) | 818 | （對手）Re8 Nd6+ Kf8 Nxe8 |
| 再練第 3 輪 | 14 | [Y9un3](https://lichess.org/training/Y9un3) | 825 | （對手）Rxd5 Be6+ Kh8 Bxd5 |
| 再練第 3 輪 | 15 | [r0jG8](https://lichess.org/training/r0jG8) | 832 | （對手）Kc4 Rd4+ Kb3 Rxe4 |
| 再練第 4 輪 | 16 | [8ag8v](https://lichess.org/training/8ag8v) | 840 | （對手）Rxh5 Qd1+ Kh2 Qxh5 |
| 再練第 4 輪 | 17 | [6KepV](https://lichess.org/training/6KepV) | 847 | （對手）dxe3 Qa7+ Kd6 Qxb8+ |
| 再練第 4 輪 | 18 | [LQro1](https://lichess.org/training/LQro1) | 897 | （對手）Nf4 Be3+ Kc2 Bxf4 |
| 再練第 4 輪 | 19 | [nyVXj](https://lichess.org/training/nyVXj) | 950 | （對手）e5 Qxf2+ Kh1 Qxe1+ |
| 再練第 4 輪 | 20 | [ek6Cq](https://lichess.org/training/ek6Cq) | 994 | （對手）h5 Qa5+ Qd2 Qxg5 |
| 再練第 5 輪 | 21 | [eEyKW](https://lichess.org/training/eEyKW) | 1054 | （對手）Qf1 Qe8+ Ka7 Qe3+ c5 Qxd2 |
| 再練第 5 輪 | 22 | [Tivsw](https://lichess.org/training/Tivsw) | 1105 | （對手）Qxd4 Rxe4+ Qxe4 Nxe4 |
| 再練第 5 輪 | 23 | [XDR8r](https://lichess.org/training/XDR8r) | 1146 | （對手）Bxa1 Qa5+ Bc3 Qa2+ |
| 再練第 5 輪 | 24 | [wZQIA](https://lichess.org/training/wZQIA) | 1181 | （對手）gxf4 Qh4+ Kg6 gxf4+ |

**牽制**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [1I94t](https://lichess.org/training/1I94t) | 644 | （對手）Ke1 Ra1 Kd2 Rxb1 |
| 練習 | 2 | [HGBkP](https://lichess.org/training/HGBkP) | 653 | （對手）Re8+ Kxe8 Qxd4 Nxd4 |
| 練習 | 3 | [kgJiz](https://lichess.org/training/kgJiz) | 722 | （對手）Rxd7 Ra1 Re7 Rxf1+ |
| 練習 | 4 | [mE6Ey](https://lichess.org/training/mE6Ey) | 734 | （對手）Qc3 Bb4 Qxb4 Nxb4 |
| 練習 | 5 | [fdozZ](https://lichess.org/training/fdozZ) | 758 | （對手）Rc1 Rd8 Rc8 Rxe8+ |
| 再練第 1 輪 | 1 | [rMDz4](https://lichess.org/training/rMDz4) | 769 | （對手）Nd5 Bc4 Kf8 Bxd5 |
| 再練第 1 輪 | 2 | [Oy61h](https://lichess.org/training/Oy61h) | 777 | （對手）Ba6 Nxe6+ Kf7 Nxd8+ |
| 再練第 1 輪 | 3 | [fA6QB](https://lichess.org/training/fA6QB) | 790 | （對手）Nxd4 Nf2+ Kg1 Nxd3 |
| 再練第 1 輪 | 4 | [VKf5x](https://lichess.org/training/VKf5x) | 794 | （對手）Bh6 Nf6+ Kf7 Nxg4 |
| 再練第 1 輪 | 5 | [TPURe](https://lichess.org/training/TPURe) | 803 | （對手）Kh2 Bd6 Qxd6 Qxd6+ |
| 再練第 2 輪 | 6 | [jILbi](https://lichess.org/training/jILbi) | 814 | （對手）Re8 Nxf6+ Qxf6 Rxe8 |
| 再練第 2 輪 | 7 | [IXhy3](https://lichess.org/training/IXhy3) | 822 | （對手）Na4 Nxb3+ Kb1 Nxd2+ |
| 再練第 2 輪 | 8 | [02kXH](https://lichess.org/training/02kXH) | 830 | （對手）Rb8 Nd6+ Ke7 Nxb7 |
| 再練第 2 輪 | 9 | [RfNs8](https://lichess.org/training/RfNs8) | 838 | （對手）Rd4 Nf5+ Kd7 Nxd4 |
| 再練第 2 輪 | 10 | [8UJ37](https://lichess.org/training/8UJ37) | 845 | （對手）Rxd3 Bxc4 Kf2 Bxd3 |
| 再練第 3 輪 | 11 | [yEBUd](https://lichess.org/training/yEBUd) | 869 | （對手）exd4 Bxd4 Qxd4+ Qxd4+ |
| 再練第 3 輪 | 12 | [7hnZk](https://lichess.org/training/7hnZk) | 938 | （對手）Qxe5 Nf6+ Nxf6 Qxe5+ |
| 再練第 3 輪 | 13 | [TMFAh](https://lichess.org/training/TMFAh) | 978 | （對手）Bxc4 Rb4 Kf3 Rxc4 |
| 再練第 3 輪 | 14 | [vB66V](https://lichess.org/training/vB66V) | 1002 | （對手）Qxe3 Bxf4 gxh5 Bxe3+ |
| 再練第 3 輪 | 15 | [ZBmEE](https://lichess.org/training/ZBmEE) | 1024 | （對手）Rc1 Nd3+ exd3 Qxc1+ |
| 再練第 4 輪 | 16 | [4b0r2](https://lichess.org/training/4b0r2) | 1058 | （對手）Ne7 Rb8+ Nc8 Rxa8 |
| 再練第 4 輪 | 17 | [OaMzl](https://lichess.org/training/OaMzl) | 1083 | （對手）Qb4 Nf6+ Kh8 Qxb4 |
| 再練第 4 輪 | 18 | [cFq9J](https://lichess.org/training/cFq9J) | 1109 | （對手）Ng5 Re8 Nxf7 Rxa8 |
| 再練第 4 輪 | 19 | [p7ytc](https://lichess.org/training/p7ytc) | 1126 | （對手）Qf3 Nh4+ Kh3 Nxf3 |
| 再練第 4 輪 | 20 | [W6u2r](https://lichess.org/training/W6u2r) | 1143 | （對手）Nc6 Ra6 Kf5 Rxc6 |
| 再練第 5 輪 | 21 | [sbGwm](https://lichess.org/training/sbGwm) | 1157 | （對手）Qf7 Nh6+ Kh8 Nxf7+ |
| 再練第 5 輪 | 22 | [N5kZz](https://lichess.org/training/N5kZz) | 1168 | （對手）Qc1+ Kh2 Qxg5 hxg5 |
| 再練第 5 輪 | 23 | [V0OhG](https://lichess.org/training/V0OhG) | 1182 | （對手）Rh2 Rg6 Rxh5 Rxg3+ |
| 再練第 5 輪 | 24 | [QxM35](https://lichess.org/training/QxM35) | 1193 | （對手）Nf3 Bb4 Bd2 Bxc3 |

**串擊**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [lNrZ9](https://lichess.org/training/lNrZ9) | 613 | （對手）Rb1 Rh1+ Kf2 Rxb1 |
| 練習 | 2 | [8dhjl](https://lichess.org/training/8dhjl) | 643 | （對手）Qxb3 Rb6+ Kc5 Rxb3 |
| 練習 | 3 | [IawKB](https://lichess.org/training/IawKB) | 655 | （對手）f3 Rg8+ Kf5 Rxg4 |
| 練習 | 4 | [Nk0eM](https://lichess.org/training/Nk0eM) | 681 | （對手）Re5 Ra1+ Kd2 Rxg1 |
| 練習 | 5 | [9yV4K](https://lichess.org/training/9yV4K) | 696 | （對手）Qxe7 Re2+ Kf5 Rxe7 |
| 再練第 1 輪 | 1 | [KiGL9](https://lichess.org/training/KiGL9) | 699 | （對手）Ra5 Re5+ Kd4 Rxa5 |
| 再練第 1 輪 | 2 | [EUNvI](https://lichess.org/training/EUNvI) | 717 | （對手）Kc2 Ra2+ Kb3 Rxg2 |
| 再練第 1 輪 | 3 | [OdGbW](https://lichess.org/training/OdGbW) | 731 | （對手）Nbd5 Ra8+ Ke7 Rxh8 |
| 再練第 1 輪 | 4 | [Ygza9](https://lichess.org/training/Ygza9) | 731 | （對手）Kc3 Rxc2+ Kd4 Rxc8 |
| 再練第 1 輪 | 5 | [mpKlR](https://lichess.org/training/mpKlR) | 744 | （對手）d3 Rg8+ Kf5 Rxg2 |
| 再練第 2 輪 | 6 | [4GGEy](https://lichess.org/training/4GGEy) | 759 | （對手）Kc4 Rc6+ Kb3 Rxc1 |
| 再練第 2 輪 | 7 | [Nu3gI](https://lichess.org/training/Nu3gI) | 763 | （對手）Kd5 Rd2+ Kc6 Rc2+ Kxb6 Rxc8 |
| 再練第 2 輪 | 8 | [8bLwv](https://lichess.org/training/8bLwv) | 776 | （對手）Nxf4 Bg4+ Ke7 Bxd7 |
| 再練第 2 輪 | 9 | [7NHyQ](https://lichess.org/training/7NHyQ) | 789 | （對手）Kf4 Rg4+ Ke5 Rxc4 |
| 再練第 2 輪 | 10 | [8ggnK](https://lichess.org/training/8ggnK) | 792 | （對手）Rd6 Rd1+ Ke3 Rxd6 |
| 再練第 3 輪 | 11 | [uE2a2](https://lichess.org/training/uE2a2) | 795 | （對手）Kf4 Rf7+ Ke5 Re7+ Kd6 Rxe4 |
| 再練第 3 輪 | 12 | [tvRxU](https://lichess.org/training/tvRxU) | 804 | （對手）Rc1 Rh1+ Ke2 Rxc1 |
| 再練第 3 輪 | 13 | [aXDV9](https://lichess.org/training/aXDV9) | 813 | （對手）Kxh3 Rh1+ Kg2 Rxh5 |
| 再練第 3 輪 | 14 | [wnl8p](https://lichess.org/training/wnl8p) | 821 | （對手）Ke5 Rd5+ Kf4 Rxh5 |
| 再練第 3 輪 | 15 | [zjTe7](https://lichess.org/training/zjTe7) | 829 | （對手）Rh2 Bf4+ Kg2 Bxh2 |
| 再練第 4 輪 | 16 | [jYxG8](https://lichess.org/training/jYxG8) | 838 | （對手）Qxg3 Ra3+ Kd4 Rxg3 |
| 再練第 4 輪 | 17 | [BdQre](https://lichess.org/training/BdQre) | 847 | （對手）Bd2 Qxa1+ Ke2 Qxh1 |
| 再練第 4 輪 | 18 | [au1dB](https://lichess.org/training/au1dB) | 893 | （對手）Rxf3 Ra3+ Kd2 Rxf3 |
| 再練第 4 輪 | 19 | [Kt7BN](https://lichess.org/training/Kt7BN) | 954 | （對手）Nxc7 Rh4+ Kg3 Rxe4 |
| 再練第 4 輪 | 20 | [VjQn8](https://lichess.org/training/VjQn8) | 999 | （對手）e6 Qb2+ Kd5 Qxf6 |
| 再練第 5 輪 | 21 | [oEf6u](https://lichess.org/training/oEf6u) | 1072 | （對手）Kf8 Rg8+ Ke7 Rxc8 c1=Q+ Rxc1 |
| 再練第 5 輪 | 22 | [5dXAI](https://lichess.org/training/5dXAI) | 1120 | （對手）Kf5 Qxh5+ Ke4 Qxc5 |
| 再練第 5 輪 | 23 | [vFnbX](https://lichess.org/training/vFnbX) | 1153 | （對手）f5 Bc3 Qc5 Bxh8 |
| 再練第 5 輪 | 24 | [12WBv](https://lichess.org/training/12WBv) | 1185 | （對手）Qxg5+ Qxg5 Rxg5 Rh1+ Kd2 Rxa1 |

**閃擊**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [SEiu0](https://lichess.org/training/SEiu0) | 617 | （對手）Nd2 Rxf1+ Rxf1 Qxg6 |
| 練習 | 2 | [HOsON](https://lichess.org/training/HOsON) | 648 | （對手）Nh4 Bxh7+ Kxh7 Rxd8 Rxd8 Rxd8 |
| 練習 | 3 | [bexAp](https://lichess.org/training/bexAp) | 675 | （對手）Qxe1 Nxf3+ gxf3 Rxe1+ |
| 練習 | 4 | [9yfBt](https://lichess.org/training/9yfBt) | 711 | （對手）Rxf1 Bh6+ Kxh6 Rxf1 |
| 練習 | 5 | [BAZOy](https://lichess.org/training/BAZOy) | 720 | （對手）Rf2 Nf3+ gxf3 Rxd1+ |
| 再練第 1 輪 | 1 | [2qYoD](https://lichess.org/training/2qYoD) | 732 | （對手）Rad1 Nxf3+ gxf3 Rxe1+ |
| 再練第 1 輪 | 2 | [VvnEv](https://lichess.org/training/VvnEv) | 748 | （對手）Kh8 Ng6+ Bxg6 Qxd6 |
| 再練第 1 輪 | 3 | [qkgUb](https://lichess.org/training/qkgUb) | 753 | （對手）Nd2 Bh2+ Kf1 Rxe4 |
| 再練第 1 輪 | 4 | [sxAe9](https://lichess.org/training/sxAe9) | 760 | （對手）Rc1 Ne2+ Qxe2 Qxc1+ |
| 再練第 1 輪 | 5 | [Fx9G0](https://lichess.org/training/Fx9G0) | 773 | （對手）Qxd5 Bxh7+ Kxh7 Qxd5 |
| 再練第 2 輪 | 6 | [FvUeC](https://lichess.org/training/FvUeC) | 776 | （對手）f4 Nf3+ Rxf3 Qxd4+ |
| 再練第 2 輪 | 7 | [ExjFn](https://lichess.org/training/ExjFn) | 782 | （對手）Bc5 Nc6+ bxc6 Rxd8+ |
| 再練第 2 輪 | 8 | [XAf1h](https://lichess.org/training/XAf1h) | 789 | （對手）Nb4 Bxh7+ Kxh7 Rxd8 |
| 再練第 2 輪 | 9 | [FrJt5](https://lichess.org/training/FrJt5) | 792 | （對手）Rb3 Bc1+ Kxc1 Rxa2 |
| 再練第 2 輪 | 10 | [UhD0C](https://lichess.org/training/UhD0C) | 798 | （對手）f5 Nf6+ Bxf6 Qxb7 |
| 再練第 3 輪 | 11 | [6YZGW](https://lichess.org/training/6YZGW) | 806 | （對手）Qd4 Bxh7+ Kxh7 Qxd4 |
| 再練第 3 輪 | 12 | [mDne2](https://lichess.org/training/mDne2) | 813 | （對手）Qxd6 Bh7+ Kxh7 Qxd6 |
| 再練第 3 輪 | 13 | [JUwij](https://lichess.org/training/JUwij) | 821 | （對手）Na5 Bxf7+ Rxf7 Qxd6 |
| 再練第 3 輪 | 14 | [mEP2c](https://lichess.org/training/mEP2c) | 828 | （對手）Kh1 Nf2+ Kg1 Nxd1+ |
| 再練第 3 輪 | 15 | [HWRD8](https://lichess.org/training/HWRD8) | 834 | （對手）c5 Bh7+ Kxh7 Qxd5 |
| 再練第 4 輪 | 16 | [MO7PJ](https://lichess.org/training/MO7PJ) | 840 | （對手）Rxf7 exf7 Qxf7 Rxe8+ Kh7 Rxd8 |
| 再練第 4 輪 | 17 | [6qWDf](https://lichess.org/training/6qWDf) | 847 | （對手）Rad8 Ng6+ Kh7 Rxe8 Rxe8 Rxe8 |
| 再練第 4 輪 | 18 | [Estfz](https://lichess.org/training/Estfz) | 908 | （對手）Qxc3 Bxh7+ Nxh7 Qxc3 |
| 再練第 4 輪 | 19 | [BxJFG](https://lichess.org/training/BxJFG) | 971 | （對手）Qd2 Bxe4 dxe4 d3+ |
| 再練第 4 輪 | 20 | [hIhyZ](https://lichess.org/training/hIhyZ) | 1035 | （對手）O-O Nxe7+ Nxe7 Qxd8 |
| 再練第 5 輪 | 21 | [D6ons](https://lichess.org/training/D6ons) | 1088 | （對手）Qxb2 Bxh7+ Kxh7 Qxb2 |
| 再練第 5 輪 | 22 | [YJ3an](https://lichess.org/training/YJ3an) | 1128 | （對手）g6 Nxg6+ hxg6 Qxe5 |
| 再練第 5 輪 | 23 | [0LuSx](https://lichess.org/training/0LuSx) | 1158 | （對手）Qxc2 Bb7+ Kb8 Be4+ Qxb1+ Bxb1 |
| 再練第 5 輪 | 24 | [inEIS](https://lichess.org/training/inEIS) | 1183 | （對手）Nxb3 Ng6+ fxg6 Qxe7 |

**消除保護者**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [ayP3i](https://lichess.org/training/ayP3i) | 747 | （對手）Qb6 Bxd4 Qxd4 Qxb3+ |
| 練習 | 2 | [IcWgV](https://lichess.org/training/IcWgV) | 768 | （對手）Qd4 Qxd4 exd4 Bxe4 |
| 練習 | 3 | [T2C31](https://lichess.org/training/T2C31) | 783 | （對手）Rxd4 Rxd4 Bxd4 Rxe4 |
| 練習 | 4 | [EbZz5](https://lichess.org/training/EbZz5) | 794 | （對手）Qxe4 Qxe4 Nxe4 Nxf4 |
| 練習 | 5 | [BlgQp](https://lichess.org/training/BlgQp) | 798 | （對手）Qb3 Qxb3 axb3 Rxc3 |
| 再練第 1 輪 | 1 | [iDDxW](https://lichess.org/training/iDDxW) | 812 | （對手）Na3 Bxc4 Nxc4 Rxd3 |
| 再練第 1 輪 | 2 | [jh7Dz](https://lichess.org/training/jh7Dz) | 847 | （對手）Rxd2 cxd2 Rd1 Rxc2 |
| 再練第 1 輪 | 3 | [hik3a](https://lichess.org/training/hik3a) | 906 | （對手）O-O Nxe6 Bxe6 Bxc5 |
| 再練第 1 輪 | 4 | [8yFlb](https://lichess.org/training/8yFlb) | 943 | （對手）Qxg3 Bxg3 hxg3 Qxf3+ |
| 再練第 1 輪 | 5 | [mSQZG](https://lichess.org/training/mSQZG) | 973 | （對手）Be3 Bxe3 fxe3 Qxg5 |
| 再練第 2 輪 | 6 | [PH5p2](https://lichess.org/training/PH5p2) | 998 | （對手）Qc3 Qxc3 bxc3 Rxe3 |
| 再練第 2 輪 | 7 | [JjTH9](https://lichess.org/training/JjTH9) | 1022 | （對手）Qf3 Qxf3 exf3 Rxg4 |
| 再練第 2 輪 | 8 | [itH0J](https://lichess.org/training/itH0J) | 1036 | （對手）Qxd2 Qxd2 Nxd2 Bxe2 |
| 再練第 2 輪 | 9 | [ojhry](https://lichess.org/training/ojhry) | 1052 | （對手）Qd8 Nxc6 bxc6 Bxe5 |
| 再練第 2 輪 | 10 | [7z4V0](https://lichess.org/training/7z4V0) | 1070 | （對手）Qxe3 Qxe3 fxe3 Bxd2 |
| 再練第 3 輪 | 11 | [pxT6p](https://lichess.org/training/pxT6p) | 1084 | （對手）Qf4 Qxf4 exf4 Bxc4 |
| 再練第 3 輪 | 12 | [GCxE3](https://lichess.org/training/GCxE3) | 1100 | （對手）Ne4 Nxe4 Bxe4 Qxg5 |
| 再練第 3 輪 | 13 | [OKH5c](https://lichess.org/training/OKH5c) | 1116 | （對手）Ne6 Bxe6 Qxe6 Rxc7 |
| 再練第 3 輪 | 14 | [Nz8c9](https://lichess.org/training/Nz8c9) | 1135 | （對手）cxd6 Qxd4 Rxd4 Rxc3 |
| 再練第 3 輪 | 15 | [LhZcS](https://lichess.org/training/LhZcS) | 1144 | （對手）h3 Bxf3 Qxf3 Qxg5 |
| 再練第 4 輪 | 16 | [j3Vz6](https://lichess.org/training/j3Vz6) | 1151 | （對手）f4 Nc5+ Kb4 Nxe4 Rxe4 Rxd5 |
| 再練第 4 輪 | 17 | [vSDDo](https://lichess.org/training/vSDDo) | 1157 | （對手）d2 Rh8+ Ke7 Rxd8 Kxd8 Rxd2+ |
| 再練第 4 輪 | 18 | [n2roT](https://lichess.org/training/n2roT) | 1164 | （對手）Qxc3 Qxc3 Rxc3 Rxa5 |
| 再練第 4 輪 | 19 | [zhuuV](https://lichess.org/training/zhuuV) | 1168 | （對手）Nb6 Ra1+ Kc2 Rxd1 Kxd1 Rxd3+ |
| 再練第 4 輪 | 20 | [ZA1dD](https://lichess.org/training/ZA1dD) | 1174 | （對手）h3 Bxf3 Bxf3 Qxg5 |
| 再練第 5 輪 | 21 | [6Lpx1](https://lichess.org/training/6Lpx1) | 1180 | （對手）Bc6 Rxc6 Rxc6 Bxd5+ Kf8 Bxc6 |
| 再練第 5 輪 | 22 | [yt95S](https://lichess.org/training/yt95S) | 1184 | （對手）Bg5 Bxf3 Bxf3 Qxg5 |
| 再練第 5 輪 | 23 | [Vdelj](https://lichess.org/training/Vdelj) | 1189 | （對手）Rg1 Rxf3 gxf3 Qxg1 |
| 再練第 5 輪 | 24 | [1Oy2s](https://lichess.org/training/1Oy2s) | 1197 | （對手）Qf6 Qxf6 Nxf6 Rxd8+ |

**引離**

| 組別 | # | Lichess id | 分數 | 答案（第一步係對手） |
|---|---|---|---|---|
| 練習 | 1 | [WOyjA](https://lichess.org/training/WOyjA) | 642 | （對手）gxh3 Bxh3+ Kg1 Rxe1+ Rxe1 Rxe1+ |
| 練習 | 2 | [2Fqgm](https://lichess.org/training/2Fqgm) | 656 | （對手）Kxf5 Rxf3+ Ke4 Rxf6 |
| 練習 | 3 | [0tmF3](https://lichess.org/training/0tmF3) | 708 | （對手）Rc4 Ne6+ Ke7 Nxc7 |
| 練習 | 4 | [hlDLn](https://lichess.org/training/hlDLn) | 727 | （對手）Nf4 Bxd4+ Kxd4 Kxf4 |
| 練習 | 5 | [gPgQa](https://lichess.org/training/gPgQa) | 748 | （對手）Rbd1 Nxf3+ Rxf3 Rxd1 |
| 再練第 1 輪 | 1 | [mawqW](https://lichess.org/training/mawqW) | 769 | （對手）Nxe7 Qxe7+ Kh6 Qxf8+ |
| 再練第 1 輪 | 2 | [1uV1D](https://lichess.org/training/1uV1D) | 774 | （對手）Re3 Rb2+ Kd3 Rb3+ Kc4 Rxe3 |
| 再練第 1 輪 | 3 | [cM0FR](https://lichess.org/training/cM0FR) | 794 | （對手）Kg2 Qe2+ Kh3 Qxf1+ |
| 再練第 1 輪 | 4 | [Nq8rf](https://lichess.org/training/Nq8rf) | 795 | （對手）Rxc5 c3+ Ke3 Kxc5 |
| 再練第 1 輪 | 5 | [1v7G2](https://lichess.org/training/1v7G2) | 810 | （對手）Kg3 Rg1+ Kf2 Rxg4 |
| 再練第 2 輪 | 6 | [hEAV3](https://lichess.org/training/hEAV3) | 821 | （對手）c5 f4+ Kxf4 Rxd5 |
| 再練第 2 輪 | 7 | [n6hno](https://lichess.org/training/n6hno) | 831 | （對手）f4 Nf3+ Qxf3 Rxe1+ |
| 再練第 2 輪 | 8 | [vQsiG](https://lichess.org/training/vQsiG) | 841 | （對手）Rd3 Re6+ Kg7 Rxe7+ |
| 再練第 2 輪 | 9 | [DfLkG](https://lichess.org/training/DfLkG) | 872 | （對手）Kd5 Be4+ Ke6 Bxc6 |
| 再練第 2 輪 | 10 | [X6qM4](https://lichess.org/training/X6qM4) | 956 | （對手）Kh5 Rh8+ Kg6 Rg8+ Kf7 Rxg5 |
| 再練第 3 輪 | 11 | [vHpH3](https://lichess.org/training/vHpH3) | 978 | （對手）Qf4 Qd4+ Rf2 Qxa1+ |
| 再練第 3 輪 | 12 | [rIncC](https://lichess.org/training/rIncC) | 1013 | （對手）Rd1 Be3+ Qxe3 Qxd1+ |
| 再練第 3 輪 | 13 | [NK0ac](https://lichess.org/training/NK0ac) | 1050 | （對手）Nxd4 Qg6+ Qf7 Nc7+ Kd8 Qxf7 |
| 再練第 3 輪 | 14 | [3BgmV](https://lichess.org/training/3BgmV) | 1082 | （對手）Kd5 Nxf6+ Kd6 Ne8+ Ke7 Nxc7 |
| 再練第 3 輪 | 15 | [9AYjZ](https://lichess.org/training/9AYjZ) | 1103 | （對手）Re6 Ra5+ Kd4 Kxe6 |
| 再練第 4 輪 | 16 | [2YWgO](https://lichess.org/training/2YWgO) | 1121 | （對手）Re1 Qxg4+ Kh2 Qxf3 |
| 再練第 4 輪 | 17 | [SJRfX](https://lichess.org/training/SJRfX) | 1133 | （對手）Nf4 Nb6+ Kb8 Qxd8+ |
| 再練第 4 輪 | 18 | [4lIC5](https://lichess.org/training/4lIC5) | 1144 | （對手）Kb3 Rxa3+ Kxa3 Kxc3 |
| 再練第 4 輪 | 19 | [IuHsd](https://lichess.org/training/IuHsd) | 1152 | （對手）Qe2 Qc1+ Qf1 Bh2+ Kxh2 Qxf1 |
| 再練第 4 輪 | 20 | [7gHp2](https://lichess.org/training/7gHp2) | 1161 | （對手）Qe2 Rg2+ Kxg2 Qxe2+ |
| 再練第 5 輪 | 21 | [eWs0b](https://lichess.org/training/eWs0b) | 1171 | （對手）Rxd7 Rg8+ Kh4 Kxf4 |
| 再練第 5 輪 | 22 | [PrdlE](https://lichess.org/training/PrdlE) | 1178 | （對手）Qg2 Rf1+ Kg4 Qxg2 |
| 再練第 5 輪 | 23 | [jC6bh](https://lichess.org/training/jC6bh) | 1187 | （對手）Be4 Bh4+ g3 Bxg3+ Kf1 Rxd1+ |
| 再練第 5 輪 | 24 | [F4snr](https://lichess.org/training/F4snr) | 1196 | （對手）Rxa5 Qc1+ Qf1 Qxd2 |

