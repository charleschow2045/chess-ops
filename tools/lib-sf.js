/*
 * Node 版 Stockfish 19（vendor 入面嗰個 WASM lite 版本，用 child process 以 UCI 溝通；唔使瀏覽器）。
 *   const sf = new Stockfish(); await sf.ready();
 *   const r = await sf.evalFen(fen, 14);   // { cp, mate, best }（輪到走棋方角度；cp／mate 其中一個有值）
 *   sf.quit();
 * 只供建置工具用（tools/build-lessons.js）。唔會讀 Stockfish 檔案內容，只係執行佢。
 */
"use strict";
const { spawn } = require("child_process");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");

class Stockfish {
  constructor() {
    this.p = spawn(process.execPath, [path.join(ROOT, "vendor/stockfish/stockfish-19-lite-single.js")], { stdio: ["pipe", "pipe", "ignore"] });
    this.buf = ""; this.waiters = [];
    this.p.stdout.on("data", d => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) { const line = this.buf.slice(0, i).replace(/\r$/, ""); this.buf = this.buf.slice(i + 1); this.waiters = this.waiters.filter(w => !w(line)); }
    });
    this.queue = Promise.resolve();
    this.send("uci");
    this._ready = this.waitFor(l => l === "uciok").then(() => { this.send("setoption name Hash value 64"); this.send("isready"); return this.waitFor(l => l === "readyok"); });
  }
  send(s) { this.p.stdin.write(s + "\n"); }
  waitFor(pred) { return new Promise(res => { this.waiters.push(line => { if (pred(line)) { res(line); return true; } return false; }); }); }
  ready() { return this._ready; }
  /* 評估一個局面（輪到走棋方角度）。固定深度，所以結果可重現 */
  evalFen(fen, depth) {
    const run = async () => {
      await this._ready;
      let last = null;
      const done = new Promise(res => { this.waiters.push(line => {
        if (line.startsWith("info ") && / depth \d+ /.test(line) && / score (cp|mate) /.test(line) && !/ (lowerbound|upperbound)/.test(line)) last = line;
        if (line.startsWith("bestmove")) { res({ line, best: line.split(" ")[1] }); return true; }
        return false;
      }); });
      this.send("ucinewgame"); this.send("position fen " + fen); this.send("go depth " + depth);
      const r = await done;
      const m = last && last.match(/ score (cp|mate) (-?\d+)/);
      const out = { cp: null, mate: null, best: r.best === "(none)" ? null : r.best };
      if (m) { if (m[1] === "cp") out.cp = +m[2]; else out.mate = +m[2]; }
      return out;
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }
  quit() { try { this.send("quit"); } catch (e) { /* 忽略 */ } setTimeout(() => this.p.kill(), 300); }
}
module.exports = { Stockfish };
