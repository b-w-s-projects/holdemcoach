/* Ranks all 169 starting hands by how often they win against random hands (all-in to the river), plus a small
 * bonus for pocket pairs (bigger for small pairs: they flop sets and win big pots). With 3 opponents and
 * PAIR_BONUS = 0.0375 this matches the standard published top 10% / 20% / 30% ranges at 100% / 99% / 97%.
 * Run: node tools/rank_hands.js [opponents=3] [iterations=120000]. Prints JSON (order best-first, raw win rates). */
const PAIR_BONUS = 0.0375;
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const path = require('path');
if (isMainThread) {
  const B = require(path.join(__dirname, '..', 'brain.js'));
  const opps = +process.argv[2] || 3, iters = +process.argv[3] || 120000;
  const hands = B.ORDER.slice();
  const cores = Math.max(1, os.cpus().length - 1);
  const chunks = Array.from({ length: cores }, (_, i) => hands.filter((_, k) => k % cores === i));
  const eq = {};
  let done = 0;
  for (const chunk of chunks) {
    const w = new Worker(__filename, { workerData: { chunk, opps, iters } });
    w.on('message', (m) => Object.assign(eq, m));
    w.on('exit', () => {
      if (++done < cores) return;
      const R = '23456789TJQKA';
      const val = (c) => eq[c] + (c.length === 2 ? PAIR_BONUS * (1 - R.indexOf(c[0]) / 12) : 0);
      const order = hands.slice().sort((a, b) => val(b) - val(a));
      process.stdout.write(JSON.stringify({ opps, iters, order, eq }) + '\n');
    });
  }
} else {
  const E = require(path.join(__dirname, '..', 'engine.js'));
  const B = require(path.join(__dirname, '..', 'brain.js'));
  const { chunk, opps, iters } = workerData;
  const out = {};
  const R = E.RANKS;
  for (const code of chunk) {
    const hi = R.indexOf(code[0]), lo = R.indexOf(code[1]);
    const hole = [hi * 4, code[2] === 's' ? lo * 4 : lo * 4 + 1];
    out[code] = B.equity(hole, [], Array(opps).fill({ top: 1, need: 0 }), iters, E.fastRand(hi * 131 + lo * 7 + (code[2] === 's' ? 1 : 0)));
  }
  parentPort.postMessage(out);
}
