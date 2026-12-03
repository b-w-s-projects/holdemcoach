const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');
const B = require('../brain.js');
const L = require('../learn.js');

test('every lesson has content and a drill', () => {
  assert.strictEqual(L.LESSONS.length, 7);
  for (const l of L.LESSONS) {
    assert.ok(l.title && l.sub && l.sections.length >= 3 && l.takeaways.length >= 2);
    assert.ok(L.DRILLS[l.drill], l.drill);
  }
});

test('the lesson\'s hand groups list exactly the hands the coach puts in each group', () => {
  const both = (x) => [x + 's', x + 'o'];
  const pairs = (a, b) => { const R = E.RANKS, o = []; for (let r = R.indexOf(a); r >= R.indexOf(b); r--) o.push(R[r] + R[r]); return o; };
  const lesson = {
    premium: [...pairs('A', '8'), ...both('AK'), 'AQs', 'AJs'],
    strong: ['77', '66', 'AQo', 'AJo', ...both('KQ'), 'ATs', 'A9s', 'KJs', 'KTs', 'QJs', 'QTs', 'JTs'],
    playable: ['55', '44', 'A8s', 'A7s', 'A6s', 'A5s', 'A4s', 'A3s', 'A2s', 'ATo', 'A9o', 'A8o', 'KJo', 'KTo', 'QJo', 'QTo', 'JTo', ...both('K9'),
      'K8s', 'K7s', 'K6s', 'Q9s', 'Q8s', 'J9s', 'J8s', 'T9s', 'T8s', '98s'],
    marginal: ['33', '22', 'A7o', 'A6o', 'A5o', 'A4o', 'A3o', 'K8o', 'K7o', 'K6o', 'Q9o', 'Q8o', 'J9o', 'J8o', 'T9o',
      'K5s', 'K4s', 'K3s', 'K2s', 'Q7s', 'Q6s', 'Q5s', 'Q4s', 'J7s', 'T7s', '97s', '87s', '76s', '65s'],
  };
  for (const [key, hands] of Object.entries(lesson)) {
    const actual = B.ORDER.filter((c) => B.tier(B.playPct(c)).key === key).sort();
    assert.deepStrictEqual([...hands].sort(), actual, key);
  }
  let weak = 0;
  for (const c of B.ORDER) if (B.tier(B.playPct(c)).key === 'weak') weak += B.combos(c);
  assert.strictEqual(Math.round((100 * weak) / 1326), 58);
});

test('every drill gives 10 well-formed questions, again and again', () => {
  for (const key of Object.keys(L.DRILLS)) {
    for (let round = 0; round < 15; round++) {
      const qs = L.makeDrill(key);
      assert.strictEqual(qs.length, 10);
      for (const q of qs) {
        const keys = q.choices.map((c) => c.key);
        assert.ok(keys.includes(q.answer), `${key}: answer ${q.answer} not in ${keys}`);
        (q.accept || []).forEach((a) => assert.ok(keys.includes(a), `${key}: accept ${a}`));
        assert.ok(q.explain && q.explain.length > 20);
        assert.ok(q.prompt);
        const cards = [...(q.hole || []), ...(q.board || []), ...((q.hands || []).flatMap((x) => x.cards))];
        assert.strictEqual(new Set(cards).size, cards.length, `${key}: repeated card`);
        cards.forEach((c) => assert.ok(c >= 0 && c < 52));
      }
    }
  }
});

test('handwritten spots use real cards with no repeats', () => {
  for (const sc of [...L.VALUE, ...L.BLUFF, ...L.READS]) {
    const cards = [...(sc.hole ? E.parseCards(sc.hole) : []), ...(sc.board ? E.parseCards(sc.board) : [])];
    assert.strictEqual(new Set(cards).size, cards.length, sc.detail);
    (sc.choices || []).forEach((c) => assert.ok(L.CHOICE_LABEL[c], c));
  }
});

test('the showdown drill answer agrees with the hand evaluator', () => {
  for (let k = 0; k < 100; k++) {
    const [q] = L.makeDrill('showdown');
    const a = E.evaluate(q.hands[0].cards.concat(q.board)), b = E.evaluate(q.hands[1].cards.concat(q.board));
    assert.strictEqual(q.answer, a > b ? 'a' : b > a ? 'b' : 'split');
  }
});

test('outs and pot-odds drills do the math right', () => {
  for (let k = 0; k < 60; k++) {
    const [q] = L.makeDrill('outs');
    assert.strictEqual(+q.answer, B.countOuts(q.hole, q.board).outs);
    const [o] = L.makeDrill('odds');
    const m = o.detail.match(/pot has \$(\d+)\. Your one opponent bets \$(\d+).* You have (\d+) outs/);
    const [pot, bet, outs] = m.slice(1).map(Number);
    const need = bet / (pot + 2 * bet), chance = outs / (o.board.length === 4 ? 46 : 47);
    assert.strictEqual(o.answer, chance >= need ? 'call' : 'fold');
  }
});

test('lessons unlock in order by passing the drill before', () => {
  const p = L.newProgress();
  assert.ok(L.lessonUnlocked(p, 0));
  assert.ok(!L.lessonUnlocked(p, 1));
  L.recordDrill(p, 'showdown', 6);
  assert.ok(!L.lessonUnlocked(p, 1));
  L.recordDrill(p, 'showdown', 8);
  L.recordDrill(p, 'showdown', 5); // best score is kept
  assert.strictEqual(p.drills.showdown, 8);
  assert.ok(L.lessonUnlocked(p, 1) && !L.lessonUnlocked(p, 2));
  p.unlockAll = true;
  assert.ok(L.lessonUnlocked(p, 6));
});

test('progress records hands, grades and leaks', () => {
  const p = L.newProgress();
  const t = E.newTable({ players: [{ name: 'You', human: true }, ...B.makeOpponents(3, 'easy')] });
  for (let k = 0; k < 30; k++) {
    if (t.seats[0].stack <= 0) t.seats[0].stack = 200;
    E.startHand(t);
    while (!t.hand.done) {
      if (t.hand.toAct === 0) {
        const a = B.advise(t, { iters: 100 });
        const act = k % 3 === 0 ? { type: 'call' } : { type: a.action, to: a.to };
        const g = B.grade(a, act);
        E.act(t, act);
        t.hand.decisions.push({ street: a.street, verdict: g.verdict, mistake: g.mistake, text: g.text, action: '', best: a.label, board: [] });
      } else E.act(t, B.botDecide(t));
    }
    L.recordHand(p, L.summarizeHand(t, 0));
  }
  assert.strictEqual(p.hands, 30);
  assert.ok(p.history.length === 15);
  const graded = p.grades.good + p.grades.ok + p.grades.bad;
  assert.strictEqual(graded, p.recent.length);
  const st = L.stats(p);
  assert.ok(st.vpip.value >= 0 && st.vpip.value <= 100);
  const lk = L.leaks(p);
  assert.ok(lk.length <= 3);
  lk.forEach((x) => assert.ok(x.label && x.tip));
  assert.ok(L.isValidProgress(p));
  assert.ok(L.isValidProgress(JSON.parse(JSON.stringify(p))));
  for (const junk of [null, {}, { v: 2 }, { v: 1, hands: 'x' }]) assert.ok(!L.isValidProgress(junk));
});
