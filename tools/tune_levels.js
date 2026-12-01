/* Measures each level against two stand-in players at a 6-player table. Run: node tools/tune_levels.js
 * careful = follows the coach exactly.  casual = plays ~45% of hands, calls too much, never bluffs.
 * Reports each stand-in's result in big blinds won per 100 hands (bb/100). Goal: every level up is a clear step
 * harder for the careful player — big wins at Beginner, about break-even or a little worse at Expert.
 * Env: N (hands per level and player, default 4000), PLAYERS (default 6), LEVELS (comma list). */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const path = require('path');

if (isMainThread) {
  const N = +process.env.N || 4000;
  const PLAYERS = +process.env.PLAYERS || 6;
  const LEVELS = (process.env.LEVELS || 'beginner,easy,medium,hard,expert').split(',');
  const cores = Math.max(1, os.cpus().length - 1);
  const jobs = [];
  for (const level of LEVELS) for (const hero of ['careful', 'casual']) {
    const per = Math.ceil(N / cores);
    for (let w = 0; w < cores; w++) jobs.push({ level, hero, hands: per, players: PLAYERS });
  }
  const res = {};
  let running = 0, next = 0;
  const t0 = Date.now();
  const launch = () => {
    while (running < cores && next < jobs.length) {
      const job = jobs[next++];
      running++;
      const w = new Worker(__filename, { workerData: job });
      w.on('message', (m) => {
        const k = job.level + '|' + job.hero;
        res[k] = res[k] || { net: 0, hands: 0, sq: 0 };
        res[k].net += m.net; res[k].hands += m.hands; res[k].sq += m.sq;
      });
      w.on('exit', () => { running--; if (next < jobs.length) launch(); else if (running === 0) report(); });
    }
  };
  const report = () => {
    console.log(`${N} hands per row, ${PLAYERS} players, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    for (const level of LEVELS) {
      const row = ['careful', 'casual'].map((hero) => {
        const r = res[level + '|' + hero];
        const mean = r.net / r.hands, sd = Math.sqrt(r.sq / r.hands - mean * mean);
        const se = (sd / Math.sqrt(r.hands)) * 100;
        return `${hero} ${(mean * 100).toFixed(0).padStart(4)} ±${se.toFixed(0)} bb/100`;
      });
      console.log(level.padEnd(9), row.join('   |   '));
    }
  };
  launch();
} else {
  const E = require(path.join(__dirname, '..', 'engine.js'));
  const B = require(path.join(__dirname, '..', 'brain.js'));
  const { level, hero, hands, players } = workerData;
  const t = E.newTable({ level, players: [{ name: 'Hero', human: true }, ...B.makeOpponents(players - 1, level)] });
  const sim = E.fastRand();
  function casual() {
    const h = t.hand, L = E.legal(t), seat = h.toAct, hole = h.ps[seat].hole;
    if (h.street === 'preflop') {
      const p = B.pct(hole[0], hole[1]);
      if (p <= 0.04 && L.canRaise) return { type: 'raise', to: Math.min(L.maxTo, Math.max(L.minTo, h.currentBet * 3)) };
      if (L.canCheck) return { type: 'check' };
      if (p <= 0.45 && L.toCall <= 12 * t.bb) return { type: 'call' };
      return { type: 'fold' };
    }
    const opps = h.ps.map((q, j) => j).filter((j) => j !== seat && !h.ps[j].folded);
    const eq = B.equity(hole, h.board, opps.map((j) => B.rangeOf(t, j, false)), 250, sim);
    if (L.toCall > 0) return eq >= (L.toCall / (L.pot + L.toCall)) * 0.7 ? { type: 'call' } : { type: 'fold' };
    if (eq > 0.7 && L.canRaise) return { type: 'raise', to: B.betTo(t, L, 0.5) };
    return { type: 'check' };
  }
  function careful() {
    const a = B.advise(t, { iters: 300, rand: sim });
    return { type: a.action, to: a.to };
  }
  let net = 0, sq = 0;
  for (let k = 0; k < hands; k++) {
    for (const st of t.seats) st.stack = t.startStack; // everyone starts each hand with 100 big blinds (keeps the numbers steady)
    const before = t.seats[0].stack;
    E.startHand(t);
    while (!t.hand.done) E.act(t, t.hand.toAct === 0 ? (hero === 'careful' ? careful() : casual()) : B.botDecide(t, E.randInt, sim));
    const bb = (t.seats[0].stack - before) / t.bb;
    net += bb; sq += bb * bb;
  }
  parentPort.postMessage({ net, hands, sq });
}
