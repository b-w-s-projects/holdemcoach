const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');
const C = E.parseCards;
const score = (s) => E.evaluate(C(s));
// Deterministic "random" source: cycles through the given values.
const fixed = (...vals) => { let k = 0; return (n) => vals[k++ % vals.length] % n; };

test('hand categories rank in the right order', () => {
  const hands = [
    'As Ks Qs Js Ts 2c 3d', // royal flush
    '9h 8h 7h 6h 5h Ac Ad', // straight flush
    'Qc Qd Qh Qs 2c 3d 4h', // quads
    'Jc Jd Jh 4s 4c 2d 3h', // full house
    'Ac 9c 7c 4c 2c Kd Qh', // flush
    'Tc 9d 8h 7s 6c 2d 2h', // straight
    '8c 8d 8h Ks 2c 4d 6h', // trips
    'Kc Kd 5h 5s 2c 9d 3h', // two pair
    'Ac Ad 9h 7s 4c 3d 2h', // pair
    'Ac Qd 9h 7s 4c 3d 2h', // high card
  ].map(score);
  for (let i = 0; i + 1 < hands.length; i++) assert.ok(hands[i] > hands[i + 1], `hand ${i} should beat hand ${i + 1}`);
  assert.deepStrictEqual(hands.map(E.category), [8, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
});

test('ace-low straight is the lowest straight; ace-high wins', () => {
  const wheel = score('Ac 2d 3h 4s 5c Kd Kh');
  const six = score('2d 3h 4s 5c 6c Kd Kh');
  const broadway = score('Ac Kd Qh Js Tc 2d 2h');
  assert.strictEqual(E.category(wheel), 4);
  assert.ok(six > wheel && broadway > six);
  assert.strictEqual(E.handName(wheel), 'Straight, Five high');
});

test('kickers break ties and identical hands split', () => {
  assert.ok(score('Ac Kd 9h 7s 2c 4d 5h') > score('Ac Qd 9h 7s 2c 4d 5h'));
  assert.ok(score('Kc Kd Ah 7s 2c 4d 5h') > score('Kc Kd Qh 7s 2c 4d 5h'));
  // both play the board
  assert.strictEqual(score('2c 3d Ah Kh Qh Jh Th'), score('4c 5d Ah Kh Qh Jh Th'));
  // the best five of seven: a third pair doesn't count, the higher card plays as kicker
  assert.strictEqual(score('Kc Kd 5h 5s 3c 3d Ah'), score('Kc Kd 5h 5s 2c 2d Ah'));
  assert.ok(score('Kc Kd 5h 5s 3c 3d Ah') > score('Kc Kd 5h 5s 3c 3d Qh'));
});

test('full house picks the best trips and pair', () => {
  assert.strictEqual(E.handName(score('9c 9d 9h 4s 4c 4d 2h')), 'Full house, Nines full of Fours');
  assert.strictEqual(E.handName(score('Ac Ad 9h 9s 9c Kd Kh')), 'Full house, Nines full of Aces');
});

test('hand names read naturally', () => {
  assert.strictEqual(E.handName(score('Kc Kd 7h 7s 2c 9d 3h')), 'Two pair, Kings and Sevens');
  assert.strictEqual(E.handName(score('As Ks Qs Js Ts')), 'Royal flush');
  assert.strictEqual(E.handName(score('Ac Qd 9h 7s 4c')), 'Ace high');
});

test('randInt stays in range and is roughly uniform (chi-square)', () => {
  const n = 6, N = 60000, counts = Array(n).fill(0);
  for (let i = 0; i < N; i++) counts[E.randInt(n)]++;
  const exp = N / n;
  const chi = counts.reduce((a, c) => a + ((c - exp) ** 2) / exp, 0);
  assert.ok(chi < 20.5, `chi-square ${chi}`); // p ≈ 0.001 for 5 degrees of freedom
  assert.throws(() => E.randInt(0));
});

test('shuffles are permutations and produce many different orders', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const d = E.shuffle([...Array(52).keys()]);
    assert.deepStrictEqual([...d].sort((a, b) => a - b), [...Array(52).keys()]);
    seen.add(d.slice(0, 5).join(','));
  }
  assert.ok(seen.size > 1990);
  // first card of a 52-card deck is uniform
  const counts = Array(52).fill(0), N = 52000;
  for (let i = 0; i < N; i++) counts[E.shuffle([...Array(52).keys()])[0]]++;
  const chi = counts.reduce((a, c) => a + ((c - 1000) ** 2) / 1000, 0);
  assert.ok(chi < 90, `chi-square ${chi}`); // 51 degrees of freedom, p ≈ 0.001
});

function table(n, stacks) {
  const t = E.newTable({ players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, human: i === 0, style: i ? 'tag' : null })) });
  if (stacks) stacks.forEach((s, i) => (t.seats[i].stack = s));
  return t;
}
const chips = (t) => t.seats.reduce((a, s) => a + s.stack, 0) + (t.hand && !t.hand.done ? E.potTotal(t.hand) : 0);

test('a hand deals 2 unique cards each and posts the blinds', () => {
  const t = table(6);
  const h = E.startHand(t);
  const all = h.ps.flatMap((p) => p.hole).concat(h.deck);
  assert.strictEqual(new Set(all).size, 52);
  h.ps.forEach((p) => assert.strictEqual(p.hole.length, 2));
  assert.strictEqual(h.ps[h.sbSeat].bet, 1);
  assert.strictEqual(h.ps[h.bbSeat].bet, 2);
  assert.strictEqual(h.sbSeat, (t.button + 1) % 6);
  assert.strictEqual(h.bbSeat, (t.button + 2) % 6);
  assert.strictEqual(h.toAct, (t.button + 3) % 6);
  assert.strictEqual(chips(t), 1200);
});

test('heads-up: the button posts the small blind, acts first before the flop and last after', () => {
  const t = table(2);
  const h = E.startHand(t, fixed(0));
  assert.strictEqual(h.sbSeat, t.button);
  assert.strictEqual(h.toAct, t.button);
  E.act(t, { type: 'call' });
  assert.strictEqual(h.toAct, h.bbSeat);
  E.act(t, { type: 'check' });
  assert.strictEqual(h.street, 'flop');
  assert.strictEqual(h.board.length, 3);
  assert.strictEqual(h.toAct, h.bbSeat);
});

test('the button moves one live seat each hand', () => {
  const t = table(4);
  E.startHand(t); const b0 = t.button;
  while (!t.hand.done) E.act(t, { type: 'fold' });
  E.startHand(t);
  assert.strictEqual(t.button, (b0 + 1) % 4);
});

test('everyone folding gives the pot to the last player without a showdown', () => {
  const t = table(3);
  const h = E.startHand(t);
  E.act(t, { type: 'fold' }); // button
  E.act(t, { type: 'fold' }); // small blind
  assert.ok(h.done);
  assert.strictEqual(h.result.showdown, false);
  assert.strictEqual(t.seats[h.bbSeat].stack, 201);
  assert.strictEqual(chips(t), 600);
});

test('a raise reopens the action and the minimum raise is enforced', () => {
  const t = table(3);
  const h = E.startHand(t);
  const first = h.toAct;
  assert.strictEqual(E.legal(t).minTo, 4);
  E.act(t, { type: 'raise', to: 3 }); // too small: bumped to the minimum
  assert.strictEqual(h.ps[first].bet, 4);
  E.act(t, { type: 'raise', to: 12 }); // SB re-raises
  assert.strictEqual(E.legal(t).minTo, 20);
  E.act(t, { type: 'call' }); // BB
  assert.strictEqual(h.toAct, first, 'the first raiser must act again');
  E.act(t, { type: 'call' });
  assert.strictEqual(h.street, 'flop');
  assert.strictEqual(E.potTotal(h), 36);
});

test('side pots: the short stack can only win what it could match', () => {
  // seat 0: 50 chips, seat 1: 100, seat 2: 200. Everyone all in.
  const t = table(3, [50, 100, 200]);
  t.button = 2; // next hand: button = 0, SB = 1, BB = 2
  const h = E.startHand(t, fixed(0));
  assert.strictEqual(t.button, 0);
  // rig the cards: seat 0 has the best hand, seat 1 the second best
  h.ps[0].hole = C('As Ad'); h.ps[1].hole = C('Ks Kd'); h.ps[2].hole = C('2c 7h');
  h.deck = C('Th 6s 2d 5h 3c Qd Jc 8h 9s 4c').reverse(); // dealt from the end: burn, flop, burn, turn, burn, river
  E.act(t, { type: 'raise', to: 50 }); // seat 0 all in
  E.act(t, { type: 'raise', to: 100 }); // seat 1 all in
  E.act(t, { type: 'call' }); // seat 2 calls 100
  assert.ok(h.done && h.result.showdown);
  const pots = h.result.pots;
  assert.strictEqual(pots.length, 2);
  assert.strictEqual(pots[0].amount, 150);
  assert.deepStrictEqual(pots[0].winners, [0]);
  assert.strictEqual(pots[1].amount, 100);
  assert.deepStrictEqual(pots[1].winners, [1]);
  assert.deepStrictEqual(t.seats.map((s) => s.stack), [150, 100, 100]);
  assert.strictEqual(h.refund, undefined);
});

test('an uncalled bet goes back to the bettor', () => {
  const t = table(2, [200, 50]);
  const h = E.startHand(t, fixed(0));
  // make the deep stack shove into the short one, who calls
  while (!h.done) {
    if (h.toAct === 0) E.act(t, { type: 'raise', to: 200 });
    else E.act(t, { type: 'call' });
  }
  assert.ok(h.refund && h.refund.seat === 0 && h.refund.amount === 150);
  assert.strictEqual(chips(t), 250);
  assert.strictEqual(E.potTotal(h), 100);
});

test('chips are never created or lost over thousands of random hands', () => {
  for (const n of [2, 3, 5, 9]) {
    const t = table(n);
    for (let k = 0; k < 300; k++) {
      if (t.seats[0].stack <= 0) t.seats[0].stack = 200;
      const before = t.seats.reduce((a, s, i) => a + (i > 0 && s.stack < 2 ? 200 : s.stack), 0);
      E.startHand(t);
      let guard = 0;
      while (!t.hand.done) {
        const L = E.legal(t), x = E.randInt(10);
        if (x < 2) E.act(t, { type: 'fold' });
        else if (x < 6 || !L.canRaise) E.act(t, { type: L.canCheck ? 'check' : 'call' });
        else E.act(t, { type: 'raise', to: L.minTo + E.randInt(L.maxTo - L.minTo + 1) });
        assert.ok(++guard < 500, 'hand never ended');
      }
      assert.strictEqual(chips(t), before);
      t.seats.forEach((s) => assert.ok(s.stack >= 0 && Number.isInteger(s.stack)));
      if (t.hand.result.showdown) assert.strictEqual(t.hand.board.length, 5);
    }
  }
});

test('seat labels follow the button', () => {
  const t = table(6);
  t.button = 5; E.startHand(t, fixed(0)); // button -> seat 0
  const labels = [0, 1, 2, 3, 4, 5].map((s) => E.position(t, s).label);
  assert.deepStrictEqual(labels, ['Button', 'Small blind', 'Big blind', 'Early', 'Middle', 'Cutoff']);
  assert.strictEqual(E.position(t, 3).behind, 5);
  assert.strictEqual(E.position(t, 5).behind, 3);
});

test('busted computer players buy back in; the table needs two players with chips', () => {
  const t = table(3, [200, 0, 0]);
  E.startHand(t);
  assert.strictEqual(t.seats[1].stack + t.hand.ps[1].total, 200);
  assert.strictEqual(t.seats[1].rebuys, 1);
  const t2 = table(2, [200, 0]);
  t2.seats[1].human = true; // only computer players buy back in automatically
  assert.throws(() => E.startHand(t2), /not enough players/);
});

test('isValidTable rejects junk and accepts a real table', () => {
  assert.ok(E.isValidTable(table(4)));
  for (const junk of [null, 5, {}, { v: 1, seats: [] }, { ...table(3), seats: [{ name: 'x', stack: -1 }] }]) assert.ok(!E.isValidTable(junk));
});

test('an all-in for less than a full raise does not reopen the betting', () => {
  const t = E.newTable({ players: [0, 1, 2, 3].map((i) => ({ name: 'P' + i, human: i === 0 })) });
  t.button = 2; // next hand: button 3, small blind 0, big blind 1, first to act 2
  E.startHand(t, () => 0);
  const h = t.hand;
  t.seats[3].stack = 9;
  assert.strictEqual(h.toAct, 2);
  E.act(t, { type: 'raise', to: 6 });          // full raise to $6
  E.act(t, { type: 'raise', to: 9 });          // button all in for $9: only $3 more, less than a full raise
  assert.ok(E.legal(t).canRaise, 'the small blind has not acted yet, so may raise');
  E.act(t, { type: 'fold' });
  E.act(t, { type: 'call' });                  // big blind just calls
  assert.strictEqual(h.toAct, 2);
  const L = E.legal(t);
  assert.strictEqual(L.canRaise, false, 'the first raiser faces only an incomplete raise');
  const rec = E.act(t, { type: 'raise', to: 30 }); // treated as a call
  assert.strictEqual(rec.type, 'call');
  assert.strictEqual(h.ps[2].total, 9);
});

test('a full raise after you act lets you raise again', () => {
  const t = E.newTable({ players: [0, 1, 2].map((i) => ({ name: 'P' + i, human: i === 0 })) });
  t.button = 1; // button 2, small blind 0, big blind 1
  E.startHand(t, () => 0);
  E.act(t, { type: 'raise', to: 6 });  // button raises
  E.act(t, { type: 'raise', to: 18 }); // small blind re-raises fully
  E.act(t, { type: 'fold' });
  assert.ok(E.legal(t).canRaise);
});
