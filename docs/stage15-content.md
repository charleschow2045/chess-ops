# 第 15 階段內容清單

由 `node tools/gen-stage15-content.js` 產生。

## 車殘局

### 切斷王

用車把對方的王擋在通路兵遠處

**說明卡**

1. 用車佔住一條直行（或橫行），讓對方的王不能越過這條線，走不到兵的前面。
2. 對方的王被擋得離兵越遠越好：相隔兩條直行或以上，通常就能勝出。
3. 車放好之後不要急於移動，先讓自己的王走到兵的前面或旁邊，護送兵前進。
4. 對方的車從旁邊或後面將軍時，王要靠近兵，或者走向對方的車，避免被趕開。
5. 每走一步先檢查：對方的王能否越過車控制的線？兵和車有沒有保護？

課題：切斷王。「距離」＝殘局庫將死步數；贏題上限 = 距離 × 2 + 5（最多 50）。

| 題 | 任務 | 殘局庫結果 | 距離 | 上限／守住 | FEN（白先走） |
| --- | --- | --- | --- | --- | --- |
| rcut-1 | 贏 | 白勝 | 25 | 50 步 | `r7/7k/8/8/3KP3/8/8/6R1 w - - 0 1` |
| rcut-2 | 贏 | 白勝 | 28 | 50 步 | `r7/8/7k/8/3P4/3K4/8/5R2 w - - 0 1` |
| rcut-3 | 贏 | 白勝 | 29 | 50 步 | `r7/6k1/8/8/2P5/2K5/8/4R3 w - - 0 1` |
| rcut-4 | 贏 | 白勝 | 31 | 50 步 | `8/r7/6k1/8/8/2KP4/8/5R2 w - - 0 1` |
| rcut-5 | 贏 | 白勝 | 34 | 50 步 | `r7/5k2/8/8/2P5/2K5/8/3R4 w - - 0 1` |

### 盧塞納局面（搭橋）

兵在第七橫行、王在升變格：用車搭橋

**說明卡**

1. 局面特徵：自己的兵在第七橫行，王在升變格上，對方的王被車擋在另一邊（邊兵不適用）。
2. 先用車在直行上將軍，把對方的王再趕遠一些。
3. 把車走到第四橫行，預備「搭橋」。
4. 王從升變格走出來；對方的車不斷將軍時，王一步步走向對方的車，最後用車擋在中間，這就是「橋」。
5. 將軍被擋住之後，兵便可以升變。

課題：盧塞納局面（搭橋）。「距離」＝殘局庫將死步數；贏題上限 = 距離 × 2 + 5（最多 50）。

| 題 | 任務 | 殘局庫結果 | 距離 | 上限／守住 | FEN（白先走） |
| --- | --- | --- | --- | --- | --- |
| rluc-1 | 贏 | 白勝 | 12 | 29 步 | `5K2/2k2P2/8/8/8/8/6r1/4R3 w - - 0 1` |
| rluc-2 | 贏 | 白勝 | 17 | 39 步 | `4K3/4P1k1/8/8/8/8/3r4/5R2 w - - 0 1` |
| rluc-3 | 贏 | 白勝 | 17 | 39 步 | `3K4/1k1P4/8/8/8/8/4r3/2R5 w - - 0 1` |
| rluc-4 | 贏 | 白勝 | 20 | 45 步 | `2K5/2P1k3/8/8/8/8/1r6/3R4 w - - 0 1` |
| rluc-5 | 贏 | 白勝 | 20 | 45 步 | `1K6/1P2k3/8/8/8/8/r7/3R4 w - - 0 1` |
| rluc-6 | 贏 | 白勝 | 21 | 47 步 | `1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1` |

### 菲利道爾防守

守和：車守第三橫行，之後到後面將軍

**說明卡**

1. 守方的王要留在兵的前面（升變格或附近）。
2. 兵未走到你的第三橫行之前，把車放在第三橫行（由你這邊計），不讓對方的王向前。
3. 兵一旦走到你的第三橫行，車立即走到遠端的底線（對方那一側），從後面將軍。
4. 這時對方的王再沒有兵作掩護，避不開不斷的將軍，結果是和棋。
5. 不要太早移走車，也不要讓自己的王離開兵的前面。

課題：菲利道爾防守。「距離」＝殘局庫將死步數；贏題上限 = 距離 × 2 + 5（最多 50）。

| 題 | 任務 | 殘局庫結果 | 距離 | 上限／守住 | FEN（白先走） |
| --- | --- | --- | --- | --- | --- |
| rphi-1 | 守和 | 和棋 | — | 15 步 | `7r/8/8/8/3kp3/R7/8/4K3 w - - 0 1` |
| rphi-2 | 守和 | 和棋 | — | 15 步 | `r7/8/8/8/3pk3/7R/8/3K4 w - - 0 1` |
| rphi-3 | 守和 | 和棋 | — | 15 步 | `7r/8/8/8/2kp4/R7/8/3K4 w - - 0 1` |
| rphi-4 | 守和 | 和棋 | — | 15 步 | `r7/8/8/8/4pk2/7R/8/4K3 w - - 0 1` |
| rphi-5 | 守和 | 和棋 | — | 15 步 | `7r/8/8/8/2pk4/R7/8/2K5 w - - 0 1` |
| rphi-6 | 守和 | 和棋 | — | 15 步 | `r7/8/8/8/4kp2/1R6/8/5K2 w - - 0 1` |

### 車在通路兵後面

自己的兵和對方的兵，車都從後面盯住

**說明卡**

1. 處理通路兵時，車最好放在兵的後面，不論那是自己的兵還是對方的兵。
2. 自己的兵：車在後面，兵每前進一步，車能活動的範圍就大一些。
3. 對方的車若要擋在兵的前面，活動空間會越來越小；這時讓自己的王上前把它趕走。
4. 對方的兵：車從後面盯住它，同時讓王趕回來幫忙防守。
5. 這是常用原則，不是必然：走之前仍要先看有沒有將軍、吃子或切斷王的機會。

課題：車在通路兵後面。「距離」＝殘局庫將死步數；贏題上限 = 距離 × 2 + 5（最多 50）。

| 題 | 任務 | 殘局庫結果 | 距離 | 上限／守住 | FEN（白先走） |
| --- | --- | --- | --- | --- | --- |
| rbeh-1 | 贏 | 白勝 | 25 | 50 步 | `2r5/7k/8/2P5/8/8/5K2/2R5 w - - 0 1` |
| rbeh-2 | 贏 | 白勝 | 31 | 50 步 | `3r4/8/8/3P4/6k1/8/2K5/3R4 w - - 0 1` |
| rbeh-3 | 贏 | 白勝 | 32 | 50 步 | `1r6/8/5k2/8/1P6/1K6/8/1R6 w - - 0 1` |
| rbeh-4 | 守和 | 和棋 | — | 15 步 | `R7/8/4k3/p7/8/1r6/5K2/8 w - - 0 1` |
| rbeh-5 | 守和 | 和棋 | — | 15 步 | `R7/5k2/8/8/p7/1r6/5K2/8 w - - 0 1` |
| rbeh-6 | 守和 | 和棋 | — | 15 步 | `3R4/8/5k2/8/3p4/r7/6K1/8 w - - 0 1` |

## 計算訓練題目來源

全部來自 Lichess 公開謎題（CC0），分數 400–1200；原局面 `https://lichess.org/training/<id>`。「列出的步」由表中起始局面開始。

### 棋子在哪裡・1 個回合（60 題）

| Lichess id | 分數 | 列出的步 | 答案 |
| --- | --- | --- | --- |
| pwX63 | 481 | 1…Nxb4 2.Qd8# | 黑方的馬：b4 |
| t6krM | 481 | 1.Qe7 Qxf1# | 黑方的后：f1 |
| zPSfF | 496 | 1…Kxg7 2.h8=Q+ | 黑方的王：g7 |
| NQF70 | 497 | 1.Rc8+ Rd8 | 黑方的車：d8 |
| pB533 | 527 | 1…Rb1+ 2.Bd1 | 白方的象：d1 |
| qFvWa | 534 | 1.Rb8+ Bc8 | 白方的車：b8 |
| FkXK8 | 560 | 1.Ng4 Re1# | 原本在 e3 的白方馬：g4 |
| l0hzA | 570 | 1.Rc1 Qxc1# | 黑方的后：c1 |
| fvkF7 | 583 | 1…Bxf3 2.Qxg7# | 白方的后：g7 |
| 5GLkW | 589 | 1…Rc1+ 2.Kb4 | 白方的王：b4 |
| 12AwL | 596 | 1…Qc1+ 2.Rd1 | 原本在 d2 的白方車：d1 |
| LD6K4 | 597 | 1…Ra1+ 2.Re1 | 黑方的車：a1 |
| 0KstB | 598 | 1.Nf6+ gxf6 | 原本在 g7 的黑方兵：f6 |
| 0kQoW | 647 | 1…Rxd1+ 2.Rxd1 | 白方的車：d1 |
| DgRBg | 651 | 1.Ne7+ Kf7 | 黑方的王：f7 |
| HGBkP | 653 | 1…Kxe8 2.Qxd4 | 白方的后：d4 |
| 21tP4 | 658 | 1.Bxf7+ Kxf7 | 黑方的王：f7 |
| 3w4Sh | 662 | 1.Bxf7+ Kxf7 | 黑方的王：f7 |
| 901Hy | 665 | 1.Rf1 Qxg2# | 黑方的后：g2 |
| tA4ji | 681 | 1…Nf3+ 2.Bxf3 | 原本在 d5 的白方象：f3 |
| 18938 | 693 | 1.Qf1 Rxf1# | 原本在 a1 的黑方車：f1 |
| 3Zsdz | 693 | 1…Bc5 2.Kf1 | 白方的王：f1 |
| tH30W | 697 | 1.Qxa8+ Rf8 | 白方的后：a8 |
| Uyfqp | 733 | 1…Rxf7 2.Re8# | 原本在 f8 的黑方車：f7 |
| 2iXrQ | 737 | 1…Rxf7 2.Rd8# | 白方的車：d8 |
| 9IVVt | 743 | 1.Ra8+ Ke7 | 黑方的王：e7 |
| Jy8jC | 756 | 1.Rd8+ Re8 | 原本在 d1 的白方車：d8 |
| inGeH | 785 | 1.Ne5+ Kg7 | 白方的馬：e5 |
| QzFFH | 788 | 1.Nh6+ Kh8 | 黑方的王：h8 |
| JGEbF | 794 | 1.Nb6+ Kd6 | 黑方的王：d6 |
| wwRi3 | 808 | 1…Kh8 2.Rxf8# | 黑方的王：h8 |
| vbnnX | 817 | 1.Ng6+ Kg8 | 白方的馬：g6 |
| U7tBp | 859 | 1…Nh3+ 2.Kf3 | 白方的王：f3 |
| Iggxh | 880 | 1…Nxa8 2.Rxa8# | 原本在 a3 的白方車：a8 |
| h6sjI | 882 | 1.Rxd7 Rxd7 | 黑方的車：d7 |
| cBbSS | 888 | 1…Qh3+ 2.Kg1 | 白方的王：g1 |
| epV44 | 897 | 1.Ng6+ hxg6 | 原本在 h7 的黑方兵：g6 |
| 8yFW2 | 944 | 1…Bxe3+ 2.Kh1 | 白方的王：h1 |
| h0XHA | 950 | 1.Nxa4 Qxe1 | 白方的馬：a4 |
| UDeCF | 964 | 1…Kh8 2.Qxh6# | 白方的后：h6 |
| OdIz7 | 966 | 1…Rf6 2.Qg8# | 黑方的車：f6 |
| E9amC | 973 | 1.Rh5+ Ke6 | 白方的車：h5 |
| z8zsD | 976 | 1.Re8+ Rf8 | 白方的車：e8 |
| y0vzK | 989 | 1…Bb3+ 2.Kd2 | 黑方的象：b3 |
| vylYF | 1002 | 1…Qg6 2.Nh6# | 白方的馬：h6 |
| 2g0h7 | 1004 | 1…Rh4+ 2.Kg3 | 黑方的車：h4 |
| dDDvb | 1016 | 1…Rxf2+ 2.Ke1 | 黑方的車：f2 |
| hUAUF | 1035 | 1…Nc3+ 2.Kc1 | 白方的王：c1 |
| Nwa7z | 1041 | 1…Bxh6 2.Rxh6# | 原本在 d6 的白方車：h6 |
| h4IDN | 1048 | 1…Rxf2+ 2.Kg3 | 白方的王：g3 |
| fFkbT | 1085 | 1.Bxg5+ Kg6 | 白方的象：g5 |
| 8l61u | 1088 | 1…Nxc3+ 2.Kd2 | 黑方的馬：c3 |
| rjkQ0 | 1105 | 1…Ng6 2.Qh7# | 白方的后：h7 |
| vubF8 | 1156 | 1…Kd8 2.Qe8# | 白方的后：e8 |
| 3nLqu | 1157 | 1…cxd5 2.Qxf7# | 白方的后：f7 |
| KH7iy | 1170 | 1…Rf2+ 2.Ke3 | 白方的王：e3 |
| CE9rp | 1172 | 1.Nxa7+ Kd7 | 黑方的王：d7 |
| 5ffHj | 1174 | 1…Nxf3+ 2.Kf1 | 黑方的馬：f3 |
| fNPg2 | 1181 | 1…Bxe3+ 2.Kf1 | 黑方的象：e3 |
| Fxmt2 | 1197 | 1…Bd4 2.Bb2 | 黑方的象：d4 |

### 棋子在哪裡・2 個回合（60 題）

| Lichess id | 分數 | 列出的步 | 答案 |
| --- | --- | --- | --- |
| qdNIW | 400 | 1.Rd8+ Re8 2.Rxe8+ Rf8 | 黑方的車：f8 |
| 0WL2F | 480 | 1.Rxf1 Rxf1+ 2.Rxf1 Rxf1# | 黑方的車：f1 |
| iwv7p | 481 | 1.Rxd4 Re1+ 2.Rd1 Rxd1# | 黑方的車：d1 |
| 5fN9j | 496 | 1…Qxc7 2.Ne6+ Ke7 3.Nxc7 | 白方的馬：c7 |
| 0tcBo | 524 | 1.Kh1 Rxf1+ 2.Rxf1 Rxf1# | 白方的王：h1 |
| DJeB5 | 550 | 1…Be5 2.Rf8+ Rxf8 3.Rxf8# | 黑方的象：e5 |
| SBa2w | 560 | 1.Qxc2 Qxd1+ 2.Qxd1 Rxd1# | 黑方的車：d1 |
| UnzZl | 562 | 1…Kd5 2.Rxe5+ Kc4 3.Rxa5 | 白方的車：a5 |
| vKhNw | 577 | 1…f6 2.Nxe6+ Kf7 3.Nxc5 | 原本在 f7 的黑方兵：f6 |
| v6rqG | 583 | 1…Qxc4 2.Qd8+ Re8 3.Qxe8# | 黑方的后：c4 |
| 2vXSK | 590 | 1…Re6 2.Nc7+ Kb7 3.Nxe6 | 黑方的王：b7 |
| DpRFG | 598 | 1…Rf6 2.Qd8+ Rf8 3.Qxf8# | 白方的后：f8 |
| 3zgWh | 614 | 1…Rc7 2.Bxh7+ Kxh7 3.Rxd8 | 黑方的車：c7 |
| wI9CB | 617 | 1…Rxf1 2.Qxe8+ Qf8 3.Qxf8# | 黑方的車：f1 |
| OteDT | 643 | 1…Rf1 2.Rf8+ Ke6 3.Rxf1 | 白方的車：f1 |
| pkpcc | 685 | 1.Rxe2 Qb1+ 2.Re1 Qxe1# | 黑方的后：e1 |
| 3Zsdz | 693 | 1.Rxd4 Bc5 2.Kf1 Bxd4 | 白方的王：f1 |
| u5knu | 715 | 1.Rb1 Rc1+ 2.Rxc1 Qxd3 | 白方的車：c1 |
| 5LcKu | 720 | 1…Bd3 2.Nxd3 Rxf1+ 3.Kxf1 | 白方的馬：d3 |
| gCBiW | 736 | 1.Rb2 Rh2+ 2.Kf3 Rxb2 | 黑方的車：b2 |
| 2GXBS | 750 | 1…Qf5 2.Nd6+ Kb8 3.Nxf5 | 黑方的王：b8 |
| ByF8x | 767 | 1.Rc3 Nd5+ 2.Ke6 Nxc3 | 白方的王：e6 |
| um9Dh | 770 | 1.Nxf6+ Bxf6 2.Rxe8+ Bxe8 | 原本在 d7 的黑方象：e8 |
| naqIl | 774 | 1…Qxd4 2.Bh7+ Kxh7 3.Qxd4 | 白方的后：d4 |
| 86zzS | 776 | 1…Kg7 2.Nxe6+ fxe6 3.Rxc8 | 原本在 f7 的黑方兵：e6 |
| mafY3 | 788 | 1…Rxc2 2.Qxg6+ Kh8 3.Qxg7# | 原本在 c8 的黑方車：c2 |
| PnFmw | 795 | 1.d3 Ng3+ 2.Kf2 Nxe2 | 原本在 d2 的白方兵：d3 |
| SOQvt | 803 | 1…Rxg4 2.Rxg7+ Kf6 3.Rxg4 | 黑方的王：f6 |
| tEOin | 817 | 1…Ke5 2.Bc7+ Ke4 3.Bxg3 | 白方的象：g3 |
| TJlGq | 850 | 1.Rxf3 Qh4+ 2.Kg2 Qh2# | 黑方的后：h2 |
| da9mY | 856 | 1.Re4 Qxa1+ 2.Re1 Qxe1# | 黑方的后：e1 |
| 4eRNB | 884 | 1…Rg2+ 2.Kf4 Rf2+ 3.Ke3 | 黑方的車：f2 |
| ItZVe | 887 | 1.Nd5+ Kc4 2.Nxf4 a2 | 黑方的兵：a2 |
| W4OKl | 887 | 1…Qxg2 2.Rg6+ Kf4 3.Rxg2 | 白方的車：g2 |
| cBbSS | 888 | 1.Kxh1 Qh3+ 2.Kg1 Qg2# | 黑方的后：g2 |
| PHjqu | 907 | 1.Bxc6 Nb4+ 2.Kd2 Nxc6 | 黑方的馬：c6 |
| UhKNb | 908 | 1.Nxh4 Rxh2+ 2.Qxh2 Rxh2# | 黑方的車：h2 |
| OcJDC | 926 | 1…Qd3+ 2.Bf5 Kc3 3.Bxd3 | 黑方的王：c3 |
| 0nvXh | 945 | 1…g5 2.Nf6+ Kd8 3.Nxd5 | 黑方的王：d8 |
| f5jiN | 961 | 1…Kd4 2.Rd1+ Kc4 3.Rxd8 | 黑方的王：c4 |
| z8zsD | 976 | 1…Rf7 2.Re8+ Rf8 3.Qxf8# | 白方的車：e8 |
| SlAgP | 1007 | 1.Rxb3 Re1+ 2.Rg1 Rxg1# | 白方的車：b3 |
| fmyzV | 1008 | 1.Qe3 Bc5 2.Qxc5 Qxc5+ | 黑方的后：c5 |
| mq067 | 1037 | 1…Rxe1 2.Rc8+ Re8 3.Rxe8# | 白方的車：e8 |
| GVbFV | 1052 | 1…Kb7 2.Ra7+ Kc6 3.Rxe7 | 白方的車：e7 |
| z2311 | 1052 | 1.Nd5 Rc6+ 2.Kd3 Rxc1 | 白方的馬：d5 |
| 8Toy9 | 1064 | 1…Kg8 2.Qd8+ Kg7 3.Qxd4 | 白方的后：d4 |
| 6WhdB | 1067 | 1.Nxc5 Qa5+ 2.Bd2 Qxc5 | 黑方的后：c5 |
| BxySx | 1069 | 1.Qe4 Qc5+ 2.d4 Qxb6 | 白方的后：e4 |
| iRNzf | 1077 | 1.Rg2 Rh6+ 2.Bh4 Rxh4# | 黑方的車：h4 |
| IPoq6 | 1082 | 1.Rh6 Nf5+ 2.Kf4 Nxh6 | 黑方的馬：h6 |
| gmQIJ | 1097 | 1…Rb2 2.Ra1+ Ra2 3.Rxa2# | 白方的車：a2 |
| ggkCD | 1115 | 1.Kxc4 Ra4+ 2.Kd3 Rxh4 | 白方的王：d3 |
| LxDlZ | 1124 | 1…Kc7 2.Qc3+ Kd8 3.Qxe1 | 白方的后：e1 |
| E26iO | 1126 | 1…Rxd4 2.Qxd8+ Rxd8 3.Rxd8# | 原本在 d1 的白方車：d8 |
| 6F9EN | 1148 | 1…Kb8 2.d7+ Ka8 3.Nc7+ | 原本在 d6 的白方兵：d7 |
| BiLYT | 1160 | 1.Bxb5 Qa5+ 2.Bd2 Qxb5 | 白方的象：d2 |
| yLvOo | 1186 | 1.Qe2 Rxh2+ 2.Kxh2 Qh4# | 黑方的后：h4 |
| cmArQ | 1189 | 1.Qb8+ Qf8 2.Rh8+ Kxh8 | 黑方的王：h8 |
| drXDU | 1197 | 1…Qg3+ 2.Kd2 Qg2+ 3.Kc1 | 白方的王：c1 |

### 棋子在哪裡・3 個回合（60 題）

| Lichess id | 分數 | 列出的步 | 答案 |
| --- | --- | --- | --- |
| UtgNW | 563 | 1…e5 2.Ne6+ fxe6 3.Rxd7 Rxd7 4.Rxd7 | 原本在 f7 的黑方兵：e6 |
| jPg5r | 572 | 1.Rxe1 Rxe1+ 2.Bxe1 Qxe1+ 3.Qf1 Qxf1# | 黑方的后：f1 |
| PjbJP | 591 | 1.Kf1 Nxe3+ 2.fxe3 Rxd2 3.Rxd2 Rxd2 | 原本在 f2 的白方兵：e3 |
| EQjUf | 610 | 1.Bxh7+ Kxh7 2.Qh5+ Kg8 3.Bxe7 Qxe7 | 白方的后：h5 |
| GK6c2 | 636 | 1.Qxb7 Rxb7 2.Re8+ Qg8 3.Rxg8+ Kxg8 | 黑方的車：b7 |
| 0ZJKz | 661 | 1…Nf6 2.Nxf6+ gxf6 3.Rxd8 Rxd8 4.Rxd8 | 原本在 g7 的黑方兵：f6 |
| bpNME | 762 | 1…Ra5 2.Rh4+ Kd5 3.Rh5+ Kc6 4.Rxa5 | 黑方的王：c6 |
| AEQur | 776 | 1…f6 2.Nf7+ Rxf7 3.Rxg8+ Nxg8 4.Rxg8# | 白方的車：g8 |
| 1QVOf | 782 | 1.Rxe5 Rxd1+ 2.Bxd1 Rc1 3.Kh2 Rxd1 | 黑方的車：d1 |
| BA4QA | 789 | 1…d4 2.Qxh7+ Kf8 3.Qh8+ Ke7 4.Qxc8 | 黑方的王：e7 |
| tTFTx | 802 | 1…Bf5 2.Nxf6+ Qxf6 3.Qxf5 Qxf5 4.Bxf5 | 白方的象：f5 |
| ky8Sd | 811 | 1…Nf3 2.Rxe7 Kxe7 3.Bxf3 gxf3+ 4.Kxf3 | 白方的王：f3 |
| giaQ4 | 813 | 1…Rb8 2.Qh8+ Qxh8 3.Rxh8+ Kg7 4.Rxb8 | 黑方的王：g7 |
| c9fPU | 824 | 1.Qf3+ Kxf3 2.h6 g2 3.h7 g1=Q | 黑方的王：f3 |
| iMrse | 831 | 1…Rxg2+ 2.Rxg2 Rxg2+ 3.Kxg2 Qc2+ 4.Kg1 | 白方的王：g1 |
| VOEh9 | 834 | 1…Ke6 2.Rh6+ Kd7 3.Rh7+ Kc6 4.Rxa7 | 黑方的王：c6 |
| k1Oxu | 845 | 1…Ng6 2.Nc6+ Kc7 3.Nxe7 Rxd1+ 4.Bxd1 | 原本在 e2 的白方象：d1 |
| IxtD4 | 849 | 1…Kxf3 2.Ke5 Kg2 3.Ke4 Kxh2 4.Kf3 | 黑方的王：h2 |
| HmWz3 | 856 | 1.Rb1 Qxh2+ 2.Kf1 Qh1+ 3.Ke2 Qxb1 | 黑方的后：b1 |
| h6sjI | 882 | 1…Re7 2.Rxd7 Rxd7 3.Nf8+ Kg8 4.Nxd7 | 白方的馬：d7 |
| fvy6P | 889 | 1.Rxd4 Rg3+ 2.Ke4 Rg4+ 3.Kf5 Rxd4 | 白方的王：f5 |
| pDGTT | 918 | 1.bxc3 Rxc3 2.Qd1 Rc1 3.O-O Rxd1 | 白方的車：f1 |
| lG5QA | 920 | 1.Rd6 Rd1+ 2.Kh2 Be5+ 3.g3 Bxd6 | 黑方的象：d6 |
| 0TXFh | 938 | 1…Ke6 2.Rxe5+ Kxe5 3.Re3+ Kd4 4.Rxe8 | 黑方的王：d4 |
| Ilwib | 940 | 1.Kc3 Rxc4+ 2.Kxc4 Rc8+ 3.Kb3 Rxc1 | 白方的王：b3 |
| 0QZgl | 948 | 1…Ke6 2.Rxe5+ Kxe5 3.Re1+ Kf6 4.Rxe8 | 白方的車：e8 |
| w3V3V | 967 | 1.Kc5 Rc6+ 2.Kd4 Rxc1 3.c8=Q+ Rxc8 | 白方的王：d4 |
| ohzEW | 974 | 1…Kh8 2.Nf7+ Qxf7 3.Rxd8+ Qg8 4.Rgxg8# | 原本在 g3 的白方車：g8 |
| 399gK | 978 | 1…Rg6 2.Ra8+ Bxa8 3.Rxa8+ Kb7 4.Rxh8 | 白方的車：h8 |
| 9ZeWm | 980 | 1…e6 2.Qa8+ Bf8 3.Bh6 Qa1+ 4.Kh2 | 白方的后：a8 |
| LYROO | 980 | 1.Bf4 Bc5+ 2.Kg2 Be4+ 3.Kg3 Bxb7 | 原本在 a3 的黑方象：c5 |
| Gj2Hf | 991 | 1…Na4 2.Nxa4 a2 3.Kb2 a1=Q+ 4.Kxa1 | 白方的馬：a4 |
| fZGC3 | 998 | 1…d3 2.R4h7+ Kf6 3.Rf8+ Kg5 4.Rxf5+ | 原本在 h8 的白方車：f5 |
| MKJxn | 1002 | 1…Rxb5 2.cxb5 a3 3.b6 Kg7 4.b7 | 黑方的王：g7 |
| QyGFP | 1030 | 1…Rd8 2.Rxd8+ Nxd8 3.Rb8 Rxa5 4.Rxd8+ | 白方的車：d8 |
| uLT1M | 1072 | 1…Kf4 2.Rf2+ Kg3 3.Rxf7 d2 4.Rf1 | 黑方的王：g3 |
| thbEJ | 1075 | 1.Kd2 Re2+ 2.Kd1 Rxa2 3.a8=Q Rxa8 | 白方的王：d1 |
| fFkbT | 1085 | 1…g5 2.Bxg5+ Kg6 3.Qh6+ Kf7 4.Qf6# | 白方的后：f6 |
| Dv3Dh | 1089 | 1…Nf5 2.Nxf6+ Qxf6 3.Bxf5 Qxf5 4.Qxd5 | 白方的后：d5 |
| 3xU7P | 1118 | 1.Qd3 Rxf4 2.Qxe3 Rf1+ 3.Rxf1 Qxe3 | 黑方的后：e3 |
| AyDQB | 1123 | 1…Rxe5 2.Rh6+ Kf5 3.Rh5+ Kg4 4.Rxe5 | 白方的車：e5 |
| CZkm7 | 1128 | 1.Qxf3 gxf3 2.Rxg5+ Qxg5 3.Rxg5+ Kxg5 | 黑方的王：g5 |
| Ln1zo | 1131 | 1.Rhf2 Re3+ 2.Kh2 g3+ 3.Kxh3 gxf2+ | 原本在 g4 的黑方兵：f2 |
| BrzTz | 1137 | 1…Qg5 2.Nxe6+ fxe6 3.Rxd8+ Qxd8 4.Qxd8+ | 原本在 f7 的黑方兵：e6 |
| zh1zt | 1140 | 1.Re1 Nf3+ 2.gxf3 Qxe1+ 3.Kg2 Qxc1 | 原本在 g2 的白方兵：f3 |
| 01DJq | 1146 | 1.Re1 Rxe1+ 2.Kxe1 Bc3+ 3.Kd1 Bxa5 | 黑方的象：a5 |
| PUh96 | 1149 | 1…Qxf5 2.Bh3 Qxh3 3.Rxh3 Nxg5 4.Rxh8 | 原本在 h5 的白方車：h8 |
| nsYEr | 1162 | 1…Rc7 2.Qf8+ Kf6 3.Qh8+ Kf5 4.Qxd4 | 黑方的王：f5 |
| dlWYO | 1170 | 1.Qxf1 Qxg3+ 2.Qg2 Qxg2+ 3.Kxg2 Rxd8 | 黑方的車：d8 |
| JK1wE | 1177 | 1.a8=Q Rxe7+ 2.Ne4 Rxe4+ 3.Qxe4 Bxe4 | 黑方的象：e4 |
| jaD9w | 1180 | 1…Qc5 2.Nxd6+ Qxd6 3.Bb5+ axb5 4.Rxd6 | 原本在 d1 的白方車：d6 |
| AdsmN | 1187 | 1.Qf3+ Qxf3 2.gxf3 Re1+ 3.Kg2 Rxb1 | 白方的王：g2 |
| 8z1zV | 1188 | 1.Kxh3 Qh4+ 2.Kg2 Qh2+ 3.Kf3 Qxc2 | 白方的王：f3 |
| Lo40j | 1188 | 1…Qxh2 2.Qxh2 e2+ 3.Ke1 Rg1+ 4.Qxg1 | 白方的后：g1 |
| zTHLo | 1188 | 1…a4 2.Kxg5 f3 3.Bxf3 a3 4.Bd5 | 原本在 a5 的黑方兵：a3 |
| DLX6g | 1189 | 1…Kf5 2.g4+ Kg6 3.f5+ Kh7 4.fxe6 | 原本在 f4 的白方兵：e6 |
| tWY7w | 1191 | 1…Qxd6 2.g6+ Kh6 3.Nf7+ Kxg6 4.Nxd6 | 白方的馬：d6 |
| WO0cR | 1191 | 1…Rxb8 2.Rxb8+ Kf7 3.Rf8+ Ke6 4.Rxf3 | 原本在 b1 的白方車：f3 |
| EUg6c | 1194 | 1.Ng5 Rd1+ 2.Kh2 Be5+ 3.g3 Rxh6 | 原本在 d8 的黑方車：d1 |
| iAeiD | 1198 | 1…Be5 2.Qxe4 Bxg3+ 3.Nxg3 Rxe4 4.Nxe4 | 原本在 e2 的白方馬：e4 |

### 最後一擊・1 個回合（60 題）

| Lichess id | 分數 | 列出的步 | 答案 |
| --- | --- | --- | --- |
| NlKqc | 475 | 1…Re1+ 2.Rxe1 | Rxe1#（將死；任何將死步都算對） |
| 00CFp | 477 | 1…Qd1+ 2.Qf1 | Qxf1#（將死；任何將死步都算對） |
| iwv7p | 481 | 1…Re1+ 2.Rd1 | Rxd1#（將死；任何將死步都算對） |
| Pnkot | 499 | 1…Rd1+ 2.Ne1 | Rxe1#（將死；任何將死步都算對） |
| K3muX | 530 | 1…Ne4+ 2.Bxe4 | Rxd2+ |
| 0E0md | 569 | 1.Ne6+ Kf6 | Nxd8 |
| 62xIw | 570 | 1…Rh1+ 2.Kc2 | Rxa1 |
| ULRm2 | 576 | 1.Nd6+ Kc7 | Nxf7 |
| lrMrA | 578 | 1…Rd1+ 2.Re1 | Rxe1#（將死；任何將死步都算對） |
| uWpg6 | 580 | 1…Ra1+ 2.Rb1 | Rxb1#（將死；任何將死步都算對） |
| bdPHO | 591 | 1.Ra8+ Kb7 | Rxa4 |
| WAl2p | 596 | 1…Bxc5+ 2.Kh1 | Qxe6 |
| aVvzZ | 623 | 1.Ra8+ Bc8 | Rxc8#（將死；任何將死步都算對） |
| gs0Re | 658 | 1…Rh7+ 2.Kd6 | Rxa7 |
| tlT42 | 671 | 1.Rxh7+ Kxh7 | Rh4#（將死；任何將死步都算對） |
| ZtSeW | 690 | 1…Rd1+ 2.Rxd1 | Rxd1#（將死；任何將死步都算對） |
| tef7h | 722 | 1…Nxf3+ 2.gxf3 | Qxh4+ |
| m3zyB | 769 | 1…Qxa2+ 2.Kc1 | Qa1#（將死；任何將死步都算對） |
| rMDz4 | 769 | 1.Bc4 Kf8 | Bxd5 |
| 86zzS | 776 | 1.Nxe6+ fxe6 | Rxc8 |
| Aj1JS | 778 | 1.Re8+ Rxe8 | Rxe8#（將死；任何將死步都算對） |
| BNCoL | 788 | 1.Bd8+ Kxd8 | Rxb7 |
| 8Q6Z7 | 814 | 1…Ng3+ 2.Kf3 | Nxf1 |
| Zdxtq | 818 | 1…Rb5 2.Qxb5+ | Kxb5 |
| ftHQm | 824 | 1…Rf2+ 2.Ke5 | Rxf7 |
| z9ioV | 833 | 1…Qb1+ 2.Qd1 | Qxd1#（將死；任何將死步都算對） |
| VaFcC | 845 | 1…Nxf3+ 2.Bxf3 | Qxf4 |
| 8x58F | 853 | 1.Re8+ Rxe8 | Rxe8#（將死；任何將死步都算對） |
| kRG9h | 867 | 1…Rb7 2.Kc2 | Rxb4 |
| feKbw | 878 | 1.Nf6+ Kh8 | Rd8#（將死；任何將死步都算對） |
| VPGqV | 884 | 1.Qxe6+ Kd8 | Qe7#（將死；任何將死步都算對） |
| lwZ8r | 893 | 1…Rb1+ 2.Kh2 | Qxc3 |
| ZfC8b | 896 | 1…Qh4+ 2.Qh3 | Qxh3#（將死；任何將死步都算對） |
| oBMIF | 912 | 1…Re1+ 2.Qxe1 | Qxe1+ |
| JW2yy | 923 | 1.Qxh6+ Qh7 | Qxf8#（將死；任何將死步都算對） |
| CVTei | 931 | 1.Qxf7+ Kh8 | Qxh7#（將死；任何將死步都算對） |
| wdEeV | 932 | 1…Qe1+ 2.Rxe1 | Rxe1#（將死；任何將死步都算對） |
| zLiVi | 957 | 1…Nxf3+ 2.Bxf3 | Bxd4 |
| AacvP | 965 | 1.Ng5+ Ke8 | Qxg4 |
| HeeRC | 976 | 1…Bh4 2.Nf3 | Bxg3+ |
| MdmAH | 990 | 1…Nd3+ 2.Ke3 | Nxb2 |
| x54cg | 992 | 1.Bd6+ Kd7 | Bxb8 |
| 3AGse | 1023 | 1…Qa1+ 2.Nb1 | Qxb2#（將死；任何將死步都算對） |
| yuxO0 | 1027 | 1.Qg8+ Kh5 | Qxg2 |
| uuQFJ | 1033 | 1…Bxb5 2.Qxb5 | Qxd2 |
| 6RzRo | 1039 | 1…g5 2.Qh5 | gxf4 |
| nxSKT | 1052 | 1…Qd4+ 2.Rf2 | Qxa1+ |
| LLxvU | 1060 | 1.Bxg7+ Kxg7 | Qh6#（將死；任何將死步都算對） |
| W7b5m | 1062 | 1.Bxf7+ Rxf7 | Qxb4 |
| nrGZg | 1078 | 1…Qc5+ 2.Kh1 | Qxg5 |
| BrLxE | 1084 | 1…Qd1+ 2.Kf2 | Qxh5 |
| Njke5 | 1085 | 1.Qh5+ Bh6 | Qxh6#（將死；任何將死步都算對） |
| 9KsXt | 1089 | 1.Rxh7+ Kxh7 | Qg7#（將死；任何將死步都算對） |
| pd7mw | 1114 | 1.Bh7+ Kxh7 | Rxd5 |
| N27Yz | 1130 | 1…Bb2+ 2.Kb1 | Rxd1#（將死；任何將死步都算對） |
| Db8EN | 1132 | 1.Ne7+ Kb8 | Nxc6+ |
| VPsyy | 1139 | 1.Bb1+ Kd5 | Bxh7 |
| oqFjx | 1164 | 1…Bxd4+ 2.cxd4 | Rxg6 |
| zUdpj | 1170 | 1.Nxd2 Qxf3 | Nxf3 |
| 7ptK0 | 1177 | 1.Qxe6+ Kf8 | Qf7#（將死；任何將死步都算對） |

### 最後一擊・2 個回合（60 題）

| Lichess id | 分數 | 列出的步 | 答案 |
| --- | --- | --- | --- |
| UtgNW | 563 | 1.Ne6+ fxe6 2.Rxd7 Rxd7 | Rxd7 |
| b7TTv | 569 | 1.Nxe6+ fxe6 2.Rxd8+ Rxd8 | Rxd8+ |
| Ra0at | 622 | 1.Nxd5+ exd5 2.Rxc7+ Rxc7 | Rxc7+ |
| GK6c2 | 636 | 1…Rxb7 2.Re8+ Qg8 3.Rxg8+ | Kxg8 |
| ZnF1Q | 756 | 1…Nf3+ 2.gxf3 Rxe1+ 3.Rxe1 | Rxe1+ |
| bpNME | 762 | 1.Rh4+ Kd5 2.Rh5+ Kc6 | Rxa5 |
| lXU6t | 774 | 1.Ng5+ hxg5 2.Rxf7+ Rxf7 | Rxf7+ |
| tTFTx | 802 | 1.Nxf6+ Qxf6 2.Qxf5 Qxf5 | Bxf5 |
| k1Oxu | 845 | 1.Nc6+ Kc7 2.Nxe7 Rxd1+ | Bxd1 |
| YUbFh | 849 | 1…Qh1+ 2.Bxh1 Rxh1+ 3.Kg2 | Rxe1 |
| HmWz3 | 856 | 1…Qxh2+ 2.Kf1 Qh1+ 3.Ke2 | Qxb1 |
| Dsf2G | 857 | 1…Qxc1+ 2.Nxc1 d3+ 3.Kf1 | dxe2+ |
| 0NJhw | 876 | 1.Rxh7 Kf8 2.Rh8+ Ke7 | Rxa8 |
| Muanz | 885 | 1…Ng3+ 2.hxg3 Rxf1+ 3.Rxf1 | Rxf1+ |
| u2eLf | 893 | 1…Rxa5 2.bxa5 Rb1+ 3.Kd2 | Rxh1 |
| FSf5U | 915 | 1.Ra8+ Kh7 2.Bd3+ g6 | Bxc2 |
| lG5QA | 920 | 1…Rd1+ 2.Kh2 Be5+ 3.g3 | Bxd6 |
| ncPMt | 922 | 1.Qxa7+ Kc8 2.Qa8+ Kd7 | Qxg8 |
| 0TXFh | 938 | 1.Rxe5+ Kxe5 2.Re3+ Kd4 | Rxe8 |
| rgGJN | 942 | 1.Qxe3 Rf7 2.Rxf4 Rxf4 | Qxf4 |
| w3V3V | 967 | 1…Rc6+ 2.Kd4 Rxc1 3.c8=Q+ | Rxc8 |
| WRWvy | 972 | 1…Rd1+ 2.Kf2 Ne4+ 3.Ke3 | Rxd7 |
| ohzEW | 974 | 1.Nf7+ Qxf7 2.Rxd8+ Qg8 | Rgxg8#（將死；任何將死步都算對） |
| LYROO | 980 | 1…Bc5+ 2.Kg2 Be4+ 3.Kg3 | Bxb7 |
| jautZ | 983 | 1.c7 Kf8 2.Rb8 Ke7 | Rxc8 |
| UlUUI | 985 | 1…Nxd4+ 2.exd4 Rxc3 3.Rxc3 | Rxc3 |
| Gj2Hf | 991 | 1.Nxa4 a2 2.Kb2 a1=Q+ | Kxa1 |
| x220v | 1006 | 1…Qxa4+ 2.Kxa4 Ra8+ 3.Kb3 | Rxa1 |
| m2WTG | 1010 | 1.Rxf7 Rxf7 2.Rxf7 Qxf7 | Qxf7+ |
| PKRLI | 1017 | 1…Rh2+ 2.Ke1 Rh1+ 3.Kd2 | Rxb1 |
| rB6iG | 1017 | 1…Kxh5 2.Rxg7 Rg1+ 3.Kf4 | Rxg7 |
| NpVU3 | 1019 | 1.Rb8+ Kd7 2.Rd8+ Ke6 | Rxd4 |
| FMH7n | 1042 | 1…Re1+ 2.Kd2 Rd1+ 3.Kc3 | Rxd5 |
| nDjID | 1046 | 1…Rxg3+ 2.Kd2 e3+ 3.Kxd3 | exf2+ |
| f4GL9 | 1047 | 1…Rc2+ 2.Kb4 Rb2+ 3.Kc5 | Rxb8 |
| CsuLM | 1054 | 1…Ra6+ 2.Kc5 Ra5+ 3.Kb4 | Rxd5 |
| otkHe | 1057 | 1.Rf7+ Kg6 2.Rg7+ Kf5 | Rxg3 |
| thbEJ | 1075 | 1…Re2+ 2.Kd1 Rxa2 3.a8=Q | Rxa8 |
| fFkbT | 1085 | 1.Bxg5+ Kg6 2.Qh6+ Kf7 | Qf6#（將死；任何將死步都算對） |
| Dv3Dh | 1089 | 1.Nxf6+ Qxf6 2.Bxf5 Qxf5 | Qxd5 |
| z78I5 | 1094 | 1…Qf3+ 2.Qg2 Qxd1+ 3.Qf1 | Qxf1#（將死；任何將死步都算對） |
| 0TL5l | 1095 | 1.Rb8+ Kf7 2.Rf8+ Ke6 | Rxf2 |
| pI9AZ | 1098 | 1.Rxd8+ Kg7 2.h6+ Kg6 | Rg8#（將死；任何將死步都算對） |
| 1saEK | 1115 | 1.Kxh2 Qxe4 2.Nf6+ Kg7 | Nxe4 |
| CZkm7 | 1128 | 1…gxf3 2.Rxg5+ Qxg5 3.Rxg5+ | Kxg5 |
| UKDWv | 1128 | 1.Nxc8 a2 2.Kb2 a1=Q+ | Kxa1 |
| zh1zt | 1140 | 1…Nf3+ 2.gxf3 Qxe1+ 3.Kg2 | Qxc1 |
| BbsdJ | 1145 | 1.Rxc7+ Kd2 2.Rg7 g1=Q+ | Rxg1 |
| k1hQr | 1149 | 1.Qf7+ Kh8 2.Qf8+ Rxf8 | Rxf8#（將死；任何將死步都算對） |
| N805Q | 1153 | 1…Rf4+ 2.Ke1 Rg1+ 3.Kd2 | Rxb1 |
| Wmrau | 1155 | 1…Rb6+ 2.Ka4 Rxa6+ 3.Kb3 | Rxa1 |
| 1LOL4 | 1159 | 1.Rh7 Rxh7 2.Qxh7+ Kf8 | Qxc7 |
| 7i25z | 1167 | 1.Nf7 Rhf8 2.Nd6+ Kd7 | Nxe8 |
| po3qR | 1172 | 1.Qxg6+ Kd8 2.Nf7+ Kc8 | Nxh8 |
| p0RA5 | 1174 | 1…Rh8+ 2.Kg5 Rg8+ 3.Kf4 | Rxg2 |
| O0xiH | 1188 | 1.Rxf1+ Rf6 2.Rxf6+ Qxf6 | Nxf6 |
| DLX6g | 1189 | 1.g4+ Kg6 2.f5+ Kh7 | fxe6 |
| WO0cR | 1191 | 1.Rxb8+ Kf7 2.Rf8+ Ke6 | Rxf3 |
| EUg6c | 1194 | 1…Rd1+ 2.Kh2 Be5+ 3.g3 | Rxh6 |
| sVxxF | 1196 | 1.Rxc4+ Kxc4 2.Bd3+ Kd4 | Bxe2+ |

### 最後一擊・3 個回合（12 題）

| Lichess id | 分數 | 列出的步 | 答案 |
| --- | --- | --- | --- |
| MGlqT | 707 | 1…Kxg7 2.Nxd2 Rxc1+ 3.Bxc1 Ne2+ 4.Kf1 | Nxc1 |
| YAuIp | 872 | 1.Qxf8+ Rxf8 2.Rxf8+ Kd7 3.Rd8+ Ke6 | Rxd5 |
| ItZVe | 887 | 1.Nd5+ Kc4 2.Nxf4 a2 3.Kb2 a1=R | Kxa1 |
| QE277 | 961 | 1…Nc3+ 2.Kc2 Nxe2 3.Nxe6+ fxe6 4.Rxd8+ | Bxd8 |
| tzEn6 | 1056 | 1…Rxh3+ 2.Kg1 Nf3+ 3.Kg2 Rh2+ 4.Kxf3 | Rxf2+ |
| YmqKF | 1078 | 1.Qxe8+ Kg7 2.Qf8+ Kf6 3.e8=Q Qf1+ | Kxf1 |
| vxNEC | 1090 | 1.Rc8+ Kh7 2.Nf8+ Kg8 3.Ng6+ Kf7 | Nxe7 |
| oi6Qg | 1188 | 1…Rxh4+ 2.Kg1 Qh2+ 3.Kf2 Rf4 4.Qxf4+ | Qxf4+ |
| MBpyg | 1190 | 1.Bh3+ Kxe5 2.Bxd7 g2 3.Kf2 g1=Q+ | Kxg1 |
| drXDU | 1197 | 1…Qg3+ 2.Kd2 Qg2+ 3.Kc1 Qxf1+ 4.Kc2 | Qxa1 |
| mWwiG | 1198 | 1.R2e6+ Kh5 2.Rh7+ Kg5 3.Rg7+ Kf4 | Rxg4+ |
| usw8N | 1198 | 1…Rc1+ 2.Qg1 Rxg1+ 3.Kxg1 Ne2+ 4.Kg2 | Nxd4 |

