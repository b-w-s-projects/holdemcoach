const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');
const B = require('../brain.js');
const C = E.parseCards;
const never = (n) => n - 1; // a "random" source where every chance roll fails: no slips, no bluffs
const always = () => 0;     // every chance roll succeeds

function table(n, level = 'medium', styles) {
  const t = E.newTable({ level, players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, human: i === 0, style: i ? (styles ? styles[i - 1] : 'tag') : null })) });
  return t;
}
// Start a hand with seat 0 on the button (so seat 0 acts last after the flop).
function deal(t, buttonSeat = 0) {
  t.button = (buttonSeat - 1 + t.seats.length) % t.seats.length;
  E.startHand(t, () => 0);
  return t.hand;
}
// Replace cards in the hand so they don't repeat anywhere.
function rig(h, seat, hole, board) {
  const take = new Set([...(hole || []), ...(board || [])]);
  if (hole) h.ps[seat].hole = hole;
  h.ps.forEach((p, j) => { if (j !== seat) p.hole = p.hole.map((c) => (take.has(c) ? h.deck.find((d) => !take.has(d) && !h.ps.some((q) => q.hole.includes(d))) : c)); });
  h.deck = h.deck.filter((c) => !take.has(c));
  if (board) h.board = board;
}

test('starting hands: 169 of them, best to worst', () => {
  assert.strictEqual(B.ORDER.length, 169);
  assert.strictEqual(new Set(B.ORDER).size, 169);
  assert.strictEqual(B.ORDER[0], 'AA');
  assert.ok(B.PCT['72o'] > 0.98, 'Seven-Two is among the very worst');
  const total = B.ORDER.reduce((a, c) => a + B.combos(c), 0);
  assert.strictEqual(total, 1326);
  assert.ok(Math.abs(B.PCT[B.ORDER[168]] - 1) < 1e-9);
  assert.strictEqual(B.tier(B.PCT.AKs).key, 'premium');
  assert.strictEqual(B.tier(B.PCT.J2o).key, 'weak');
  assert.ok(B.PCT.KQs < B.PCT.KQo && B.PCT.QQ < B.PCT['22']);
  assert.strictEqual(B.handCode(E.parseCard('2h'), E.parseCard('Jd')), 'J2o');
});

// Expand range shorthand like "77+, A9s+, KQo" into hand codes.
function expand(spec) {
  const R = E.RANKS, out = new Set();
  for (const t of spec.split(/,\s*/)) {
    const m = t.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)(\+?)$/);
    const a = R.indexOf(m[1]), b = R.indexOf(m[2]);
    if (a === b) for (let r = a; r <= (m[4] ? 12 : a); r++) out.add(R[r] + R[r]);
    else for (let r = b; r <= (m[4] ? a - 1 : b); r++) out.add(R[a] + R[r] + m[3]);
  }
  return out;
}

test('"top X%" matches the standard published ranges', () => {
  const refs = {
    10: '77+, A9s+, KTs+, QTs+, AJo+, KQo',
    20: '55+, A3s+, K7s+, Q8s+, J9s+, T9s, A9o+, KTo+, QTo+, JTo',
    30: '33+, A2s+, K4s+, Q6s+, J7s+, T7s+, 98s, A7o+, A5o, K9o+, Q9o+, J9o+, T9o',
  };
  for (const [pc, spec] of Object.entries(refs)) {
    const ref = expand(spec);
    const refCombos = [...ref].reduce((a, c) => a + B.combos(c), 0);
    const ours = B.ORDER.filter((c) => B.PCT[c] <= refCombos / 1326 + 1e-9);
    const hit = ours.filter((c) => ref.has(c)).reduce((a, c) => a + B.combos(c), 0);
    assert.ok(hit / refCombos >= 0.95, `top ${pc}%: only ${Math.round((100 * hit) / refCombos)}% match`);
  }
  // pairs and suited hands rank in order
  const R = E.RANKS;
  for (let r = 12; r > 0; r--) assert.ok(B.PCT[R[r] + R[r]] < B.PCT[R[r - 1] + R[r - 1]], 'pairs in order');
  for (let r = 11; r > 0; r--) assert.ok(B.PCT['A' + R[r] + 's'] < B.PCT['A' + R[r] + 'o'], 'suited beats offsuit');
  assert.strictEqual(B.tier(B.playPct('AKo')).key, 'premium');
  assert.strictEqual(B.rankText('AA'), 'top 1% of starting hands');
  assert.strictEqual(B.rankText('72o'), 'bottom 2% of starting hands');
  assert.strictEqual(B.rankText('32o'), 'bottom 1% of starting hands');
});

test('exact chances to hit a draw', () => {
  assert.strictEqual(Math.round(B.hitChance(9, 3) * 1000), 350); // flush draw on the flop: 35.0%
  assert.strictEqual(Math.round(B.hitChance(8, 3) * 1000), 315);
  assert.strictEqual(Math.round(B.hitChance(9, 4) * 1000), 196);
});

test('describe names made hands and draws', () => {
  assert.match(B.describe(C('Ks Jd'), C('Kc 7h 2s')).plain, /^Top pair, Jack kicker/);
  assert.match(B.describe(C('Qs Qd'), C('Tc 7h 2s')).plain, /^Overpair/);
  assert.match(B.describe(C('7s 7d'), C('7c Kh 2s')).plain, /^A set of Sevens/);
  const fd = B.describe(C('As 6s'), C('Ks 9s 2c'));
  assert.ok(fd.draws.flush && fd.draws.nutFlush);
  assert.strictEqual(fd.outs, 9);
  const oe = B.describe(C('9h 8d'), C('7c 6s 2h'));
  assert.strictEqual(oe.draws.straight, 'open');
  assert.strictEqual(oe.outs, 8);
  const gut = B.describe(C('9h 5d'), C('7c 6s 2h'));
  assert.strictEqual(gut.draws.straight, 'gutshot');
  assert.strictEqual(gut.outs, 4);
  const combo = B.describe(C('9h 8h'), C('7h 6h 2c'));
  assert.strictEqual(combo.outs, 15); // 9 hearts + 6 more straight cards
  assert.match(B.describe(C('2c 3d'), C('As Ks Qs Js Ts')).plain, /all on the board/);
});

test('equity: Aces win about 85% heads-up against any hand', () => {
  const eq = B.equity(C('As Ah'), [], [{ top: 1, need: 0 }], 6000, E.fastRand(7));
  assert.ok(eq > 0.82 && eq < 0.88, String(eq));
  const vsTwo = B.equity(C('As Ah'), [], [{ top: 1, need: 0 }, { top: 1, need: 0 }], 4000, E.fastRand(7));
  assert.ok(vsTwo > 0.69 && vsTwo < 0.77, String(vsTwo));
  // a made flush on the river against a random hand
  assert.ok(B.equity(C('As 2s'), C('Ks 9s 4s 7d 3c'), [{ top: 1, need: 0 }], 2000, E.fastRand(1)) > 0.95);
});

test('the coach never looks at other players\' hidden cards', () => {
  const t = table(4);
  const h = deal(t, 1);
  // play to the flop: everyone calls
  while (h.street === 'preflop') E.act(t, { type: h.toAct === h.bbSeat ? 'check' : 'call' });
  while (h.toAct !== 0) E.act(t, { type: 'check' });
  const a1 = B.advise(t, { rand: E.fastRand(42), iters: 400 });
  // swap everyone else's cards for different ones and ask again with the same random seed
  const others = h.ps.filter((p, j) => j !== 0);
  const pool = h.deck.slice(0, others.length * 2);
  h.deck = h.deck.slice(others.length * 2).concat(others.flatMap((p) => p.hole));
  others.forEach((p, k) => (p.hole = pool.slice(k * 2, k * 2 + 2)));
  const a2 = B.advise(t, { rand: E.fastRand(42), iters: 400 });
  assert.strictEqual(a1.eq, a2.eq);
  assert.strictEqual(a1.action, a2.action);
});

test('preflop advice: fold junk early, raise premium hands, check a free big blind', () => {
  const t = table(6);
  let h = deal(t, 3); // seat 0 is first to act (button 3, blinds 4 and 5)
  assert.strictEqual(h.toAct, 0);
  rig(h, 0, C('Jc 2d'));
  let a = B.advise(t);
  assert.strictEqual(a.action, 'fold');
  assert.strictEqual(a.position.label, 'Early');
  rig(h, 0, C('As Ad'));
  a = B.advise(t);
  assert.strictEqual(a.action, 'raise');
  assert.ok(a.to >= 4 && a.to <= 8);
  // big blind with junk after a limp: check for free
  const t2 = table(3);
  const h2 = deal(t2, 1); // button 1, SB 2, BB 0
  E.act(t2, { type: 'call' }); E.act(t2, { type: 'call' });
  assert.strictEqual(h2.toAct, 0);
  rig(h2, 0, C('7c 2d'));
  assert.strictEqual(B.advise(t2).action, 'check');
});

test('preflop advice tightens against a raise and opens wider on the button', () => {
  const t = table(6);
  let h = deal(t, 0); // seat 0 on the button; three players act first
  rig(h, 0, C('Kd 9s'));
  while (h.toAct !== 0) E.act(t, { type: 'fold' });
  assert.strictEqual(B.advise(t).action, 'raise', 'K9o is an open from the button');
  const t2 = table(6);
  h = deal(t2, 0);
  rig(h, 0, C('Kd 9s'));
  E.act(t2, { type: 'raise', to: 5 });
  while (h.toAct !== 0) E.act(t2, { type: 'fold' });
  assert.strictEqual(B.advise(t2).action, 'fold', 'K9o folds to an early raise');
});

test('postflop advice: bet the nuts, fold nothing to a big river bet', () => {
  const t = table(2);
  const h = deal(t, 0); // seat 0 is the button
  E.act(t, { type: 'call' }); E.act(t, { type: 'check' });
  rig(h, 0, C('As 5s'), C('Ks 9s 2s'));
  while (h.toAct !== 0) E.act(t, { type: 'check' });
  const a = B.advise(t, { rand: E.fastRand(3) });
  assert.strictEqual(a.action, 'raise');
  assert.ok(a.eq > 0.85);

  const t2 = table(2);
  const h2 = deal(t2, 0);
  E.act(t2, { type: 'call' }); E.act(t2, { type: 'check' });
  rig(h2, 0, C('3c 4d'), C('Ks Qs Jd 9h 8c'));
  h2.street = 'river';
  E.act(t2, { type: 'raise', to: 30 }); // big blind bets big
  assert.strictEqual(h2.toAct, 0);
  const b = B.advise(t2, { rand: E.fastRand(3) });
  assert.strictEqual(b.action, 'fold');
  assert.ok(b.needed > 0.4);
});

test('grading: matching the coach is good, folding for free is a mistake', () => {
  const t = table(2);
  const h = deal(t, 0);
  E.act(t, { type: 'call' });
  rig(h, 1, C('7c 2d'));
  // seat 1 (big blind) to act with a free check
  const a = B.advise(t);
  assert.strictEqual(a.action, 'check');
  assert.strictEqual(B.grade(a, { type: 'check' }).verdict, 'good');
  const g = B.grade(a, { type: 'fold' });
  assert.strictEqual(g.verdict, 'bad');
  assert.strictEqual(g.mistake, 'freeFold');
  // calling junk from early position is a "loose" mistake
  const t2 = table(6);
  const h2 = deal(t2, 3);
  rig(h2, 0, C('Jc 2d'));
  const a2 = B.advise(t2);
  assert.strictEqual(B.grade(a2, { type: 'call' }).mistake, 'loosePre');
  assert.strictEqual(B.grade(a2, { type: 'fold' }).verdict, 'good');
});

test('grading: a raise of the wrong size is only "close"', () => {
  const t = table(6);
  const h = deal(t, 3);
  rig(h, 0, C('As Ad'));
  const a = B.advise(t);
  assert.strictEqual(B.grade(a, { type: 'raise', to: a.to }).verdict, 'good');
  assert.strictEqual(B.grade(a, { type: 'raise', to: 60 }).verdict, 'ok');
});

test('beginner players never bluff: with nothing, they check', () => {
  const t = table(2, 'beginner', ['station']);
  const h = deal(t, 1); // computer is the button
  E.act(t, { type: 'call' }); E.act(t, { type: 'check' });
  rig(h, 1, C('3c 2d'), C('Ks Qh 9d'));
  E.act(t, { type: 'check' }); // human checks; the computer (seat 1) decides
  for (let k = 0; k < 20; k++) assert.strictEqual(B.botDecide(t, never, E.fastRand(k)).type, 'check');
  for (let k = 0; k < 20; k++) {
    const d = B.botDecide(t, always, E.fastRand(k));
    // with every roll "succeeding", a beginner can only bet by slipping, never by bluffing on purpose
    assert.ok(['check', 'raise'].includes(d.type));
  }
});

test('expert players do bluff when it makes sense', () => {
  const t = table(2, 'expert', ['pro']);
  const h = deal(t, 1);
  E.act(t, { type: 'raise', to: 5 }); // computer raises from the button
  E.act(t, { type: 'call' });
  rig(h, 1, C('3c 2d'), C('Ks Qh 9d'));
  E.act(t, { type: 'check' });
  const d = B.botDecide(t, always, E.fastRand(1));
  assert.strictEqual(d.type, 'raise');
});

test('computer decisions are always legal at every level and table size', () => {
  for (const level of B.LEVELS) for (const n of [2, 4, 9]) {
    const t = E.newTable({ level, players: [{ name: 'You', human: true }, ...B.makeOpponents(n - 1, level)] });
    for (let k = 0; k < 15; k++) {
      if (t.seats[0].stack <= 0) t.seats[0].stack = 200;
      E.startHand(t);
      let guard = 0;
      while (!t.hand.done) {
        const L = E.legal(t);
        const d = t.hand.toAct === 0 ? (({ action, to }) => ({ type: action, to }))(B.advise(t, { iters: 150 })) : B.botDecide(t);
        assert.ok(['fold', 'check', 'call', 'raise'].includes(d.type));
        if (d.type === 'raise') assert.ok(d.to >= L.minTo && d.to <= L.maxTo, `${d.to} outside ${L.minTo}-${L.maxTo}`);
        if (d.type === 'check') assert.ok(L.canCheck);
        E.act(t, d);
        assert.ok(++guard < 300);
      }
    }
  }
});

test('opponents get unique names and styles from the level', () => {
  for (const level of B.LEVELS) {
    const o = B.makeOpponents(8, level);
    assert.strictEqual(new Set(o.map((x) => x.name)).size, 8);
    o.forEach((x) => assert.ok(B.LEVEL[level].mix.includes(x.style)));
  }
  assert.ok(B.makeOpponents(8, 'beginner').every((x) => x.style === 'station' || x.style === 'rock'));
});

// Human (seat 0) in the big blind; seat 4 (the button) raises and everyone else folds.
function buttonRaise(styles, hole, stats) {
  const t = table(6, 'medium', styles);
  if (stats) t.stats = stats;
  const h = deal(t, 4);
  assert.strictEqual(h.bbSeat, 0);
  rig(h, 0, C(hole));
  for (const s of [1, 2, 3]) E.act(t, { type: 'fold' });
  E.act(t, { type: 'raise', to: 5 });
  E.act(t, { type: 'fold' });
  assert.strictEqual(h.toAct, 0);
  return { t, plan: B.preflopPlan(t, 0, 1, true) };
}

test('a raise is judged by seat and habits, not treated as proof of a good hand', () => {
  // big blind defends a button raise with a normal hand
  assert.strictEqual(buttonRaise(null, 'Kh 9d').plan.action, 'call');
  assert.strictEqual(buttonRaise(null, 'Qs 8s').plan.action, 'call');
  assert.strictEqual(buttonRaise(null, '7h 2d').plan.action, 'fold');
  // the same middling hand: call a Wild raiser, fold to a Rock
  const wild = buttonRaise(['tag', 'tag', 'tag', 'maniac', 'tag'], 'Qd 7c').plan;
  const rock = buttonRaise(['tag', 'tag', 'tag', 'rock', 'tag'], 'Qd 7c').plan;
  assert.strictEqual(wild.action, 'call');
  assert.strictEqual(rock.action, 'fold');
  assert.ok(wild.vs.width > rock.vs.width * 2);
  assert.match(wild.rule, /top \d+% of hands \(down to hands like/);
  // watched habits outweigh the type guess once there are enough hands
  const stats = Array.from({ length: 6 }, () => ({ hands: 40, played: 10, raised: 6 }));
  stats[4] = { hands: 40, played: 30, raised: 25 };
  const seen = buttonRaise(null, 'Qd 7c', stats).plan;
  assert.ok(seen.vs.habit.factor > 2, 'raising 25 of 40 hands is far more than normal');
  assert.strictEqual(seen.vs.habit.hands, 40, 'the hand being played is not counted');
  assert.strictEqual(seen.action, 'call');
  assert.doesNotMatch(seen.why, /probably have a good hand/);
});

test('everyone\'s play-and-raise counts are tracked, and old saves get fresh counts', () => {
  const t = table(6);
  for (let k = 0; k < 60; k++) { t.seats.forEach((s) => (s.stack = 200)); E.startHand(t); let g = 0; while (!t.hand.done && g++ < 200) E.act(t, B.botDecide(t)); }
  for (const st of t.stats) {
    assert.strictEqual(st.hands, 60);
    assert.ok(st.raised <= st.played && st.played <= st.hands);
  }
  delete t.stats; t.hand.done = true;
  E.startHand(t);
  assert.ok(t.stats.every((s) => s.hands === 1));
});

// Fold around until `seat` is to act.
const foldTo = (t, seat) => { while (t.hand.toAct !== seat) E.act(t, { type: 'fold' }); };

test('re-raises: Ace-King always continues, weak hands don\'t call a 4-bet', () => {
  const vs3 = (hole) => { const t = table(6); const h = deal(t, 1); foldTo(t, 0); rig(h, 0, C(hole)); E.act(t, { type: 'raise', to: 5 }); E.act(t, { type: 'raise', to: 15 }); foldTo(t, 0); return B.preflopPlan(t, 0, 1, true); };
  assert.strictEqual(vs3('Ah Kd').action, 'raise');
  assert.strictEqual(vs3('Ks Qs').action, 'call');
  assert.strictEqual(vs3('7h 2d').action, 'fold');
  const vs4 = (hole) => { const t = table(6); const h = deal(t, 0); rig(h, 0, C(hole)); foldTo(t, 5); E.act(t, { type: 'raise', to: 5 }); E.act(t, { type: 'raise', to: 15 }); foldTo(t, 5); E.act(t, { type: 'raise', to: 35 }); return B.preflopPlan(t, 0, 1, true); };
  assert.notStrictEqual(vs4('Ah Kd').action, 'fold');
  assert.notStrictEqual(vs4('Qh Qd').action, 'fold');
  assert.strictEqual(vs4('8h 8d').action, 'fold');
  assert.strictEqual(vs4('As Js').action, 'fold');
});

test('the big blind defends widely against a button raise; small pairs open from late seats', () => {
  for (const c of ['Ah 4d', '2h 2d', '6s 5s', 'Kh 7d']) assert.strictEqual(buttonRaise(null, c).plan.action, 'call', c);
  for (const c of ['7h 2d', 'Qh 3d']) assert.strictEqual(buttonRaise(null, c).plan.action, 'fold', c);
  const open = (hole, btn) => { const t = table(6); const h = deal(t, btn); foldTo(t, 0); rig(h, 0, C(hole)); return B.preflopPlan(t, 0).action; };
  assert.strictEqual(open('2h 2d', 1), 'raise', 'cutoff opens 22');
  assert.strictEqual(open('5s 4s', 0), 'raise', 'button opens 54s');
});

test('a 100-big-blind all-in is called only with big hands', () => {
  const shove = (hole) => { const t = table(6); const h = deal(t, 4); foldTo(t, 1); E.act(t, { type: 'raise', to: 200 }); rig(h, 0, C(hole)); foldTo(t, 0); return B.preflopPlan(t, 0, 1, true); };
  for (const c of ['Ks Qs', 'As Ts', '8h 8d']) assert.strictEqual(shove(c).action, 'fold', c);
  for (const c of ['Qh Qd', 'Ah Kd']) assert.notStrictEqual(shove(c).action, 'fold', c);
});

test('after the flop: no one-pair raise on the river, honest pot odds when short, dry two-tone boards', () => {
  const t = table(2, 'medium', ['station']);
  const h = deal(t, 0);
  rig(h, 0, C('As Kd'));
  E.act(t, { type: 'raise', to: 6 }); E.act(t, { type: 'call' });
  E.act(t, { type: 'check' }); E.act(t, { type: 'raise', to: 8 }); E.act(t, { type: 'call' });
  E.act(t, { type: 'check' }); E.act(t, { type: 'raise', to: 20 }); E.act(t, { type: 'call' });
  assert.strictEqual(h.street, 'river');
  const board = C('Kh 8c 3s 2d 5h');
  h.board = []; rig(h, 0, C('As Kd'), board);
  E.act(t, { type: 'raise', to: 41 });
  const a = B.advise(t, { iters: 2000, rand: E.fastRand(3) });
  assert.strictEqual(a.action, 'call', 'one pair just calls a river bet');

  assert.strictEqual(B.texture(C('Ks 7s 2d')).wet, false);
  assert.strictEqual(B.texture(C('Ks Qs 2d')).wet, true);
  assert.strictEqual(B.texture(C('9h 8h 7c')).wet, true);
});

test('pot odds count only what you can actually win when you are short', () => {
  const t = table(2);
  const h = deal(t, 0);
  E.act(t, { type: 'call' }); E.act(t, { type: 'check' });          // $4 pot on the flop
  t.seats[0].stack = 28;
  E.act(t, { type: 'raise', to: 100 });                              // big blind bets $100, more than we have
  const a = B.postflopPlan(t, 0, { iters: 200 });
  assert.ok(Math.abs(a.needed - 28 / 60) < 1e-9, `needed ${a.needed}`);
  assert.match(a.oddsLine, /to win \$32/);
});

test('drills never call a made hand a draw', () => {
  const L = require('../learn.js');
  for (const q of [...L.VALUE, ...L.BLUFF, ...L.READS]) {
    if (/straight draw|flush draw/.test(q.detail) && q.board) {
      assert.ok(E.category(E.evaluate(C(q.hole + ' ' + q.board))) < 4, q.detail);
    }
  }
});
