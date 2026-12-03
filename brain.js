/* Hold'em Coach — the thinking: starting-hand strength, win chances, the coach's advice and grades, and how the
 * computer players decide. Pure: no page code. Neither the coach nor the computer players ever look at anyone
 * else's hidden cards; they reason only from what's on the table and what people have done. */
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.HE;
  const { RANKS, RANK_NAME, RANK_PLURAL, evaluate, category, handName } = E;

  // ================================================================ starting hands
  function handCode(c1, c2) {
    const r1 = c1 >> 2, r2 = c2 >> 2, hi = Math.max(r1, r2), lo = Math.min(r1, r2);
    if (hi === lo) return RANKS[hi] + RANKS[lo];
    return RANKS[hi] + RANKS[lo] + ((c1 & 3) === (c2 & 3) ? 's' : 'o');
  }
  const combos = (code) => (code.length === 2 ? 6 : code[2] === 's' ? 4 : 12);

  /** All 169 starting hands, best first: ranked by how often each wins when played to the river against three
   * random hands (120,000 simulated deals each), with a small bonus for pocket pairs, which win big pots when they
   * make three of a kind. Made by tools/rank_hands.js. It matches the standard published "top 10% / 20% / 30%"
   * ranges at 100% / 99% / 97%, so the "top X%" the coach quotes is the number you'd see on any range chart. */
  const ORDER = `
    AA KK QQ JJ TT 99 AKs AQs 88 AJs AKo KQs ATs AQo KJs 77 KTs QJs AJo KQo A9s QTs 66 ATo JTs KJo A8s K9s QJo
    A7s KTo 55 Q9s A5s A6s QTo J9s T9s A4s K8s A9o JTo A3s K7s A8o Q8s K9o A2s 44 K6s J8s A7o T8s 98s Q9o K5s
    A5o J9o Q7s T9o A6o 33 K4s K8o Q6s A4o J7s T7s K3s 97s 87s K7o A3o Q5s K2s Q8o 22 J8o Q4s K6o T8o A2o Q3s
    J6s 76s 98o T6s 86s 96s J5s Q2s K5o Q7o J4s 65s K4o J7o J3s 75s 97o 85s Q6o T7o 95s T5s 87o K3o J2s T4s
    54s Q5o T3s 64s K2o 74s Q4o J6o T2s 84s 76o 94s 86o T6o 96o 53s 93s J5o 63s Q3o 43s 73s Q2o 92s J4o 65o
    83s 75o 52s 82s J3o 85o T5o 95o 62s 54o 42s J2o T4o 72s 64o 32s T3o 74o 84o T2o 53o 94o 93o 63o 43o 92o
    73o 83o 52o 82o 42o 62o 72o 32o
  `.trim().split(/\s+/);
  /** "Top X%": the share of all starting hands that are this good or better (0 = best, 1 = worst). */
  const PCT = {};
  { let cum = 0; for (const c of ORDER) { cum += combos(c); PCT[c] = cum / 1326; } }
  const pct = (c1, c2) => PCT[handCode(c1, c2)];

  function tier(p) {
    if (p <= 0.05) return { key: 'premium', label: 'Premium', blurb: 'One of the very best starting hands.' };
    if (p <= 0.11) return { key: 'strong', label: 'Strong', blurb: 'A strong hand. Play it from any seat.' };
    if (p <= 0.25) return { key: 'playable', label: 'Playable', blurb: 'Good from late seats; the better ones from middle seats too.' };
    if (p <= 0.42) return { key: 'marginal', label: 'Marginal', blurb: 'Only worth playing from late seats.' };
    return { key: 'weak', label: 'Weak', blurb: 'Fold this before the flop almost every time. From the button, a few are worth a raise when everyone folds to you.' };
  }
  /** "top 3% of starting hands" (the share of hands this good or better) or, for weak hands,
   * "bottom 16% of starting hands" (the share this bad or worse). */
  function rankText(code) {
    const p = PCT[code];
    if (p <= 0.5) return `top ${Math.max(1, Math.round(p * 100))}% of starting hands`;
    const below = 1 - p + combos(code) / 1326;
    return `bottom ${Math.max(1, Math.round(below * 100))}% of starting hands`;
  }
  const SEAT_PHRASE = { Early: 'an early seat', Middle: 'a middle seat', Cutoff: 'the cutoff', Button: 'the button', 'Small blind': 'the small blind', 'Big blind': 'the big blind' };
  const seatPhrase = (label) => SEAT_PHRASE[label] || label.toLowerCase();
  /** Suited connectors (like 7♥6♥) and suited one-gappers rank low on raw strength but play well: they make
   * straights and flushes that win big pots. For decisions the coach treats them as a bit stronger than their rank. */
  function playBonus(code) {
    if (code.length !== 3 || code[2] !== 's') return 0;
    const hi = RANKS.indexOf(code[0]), lo = RANKS.indexOf(code[1]), gap = hi - lo - 1;
    if (lo < 2 || hi > 9) return 0; // from 5-4 suited up to Jack-high (bigger suited cards are already ranked well)
    // the smallest connectors rank lowest on raw win chance but play much like the bigger ones
    if (gap === 0) return [0, 0, 0.15, 0.1, 0.08, 0.06, 0.06, 0.06][lo] || 0.06;
    return gap === 1 ? 0.04 : 0;
  }
  /** Strength used for decisions and the Premium/Strong/... label: the chart rank, minus the bonus above. */
  // Small pairs rank low on raw win chance, but they make three of a kind about 1 time in 8 and then win big pots,
  // so good players open every pair from the cutoff and button.
  const pairCap = (code) => (code.length === 2 ? Math.min(PCT[code], 0.27) : PCT[code]);
  const playPct = (code) => Math.max(0.001, pairCap(code) - playBonus(code));
  const isSpeculative = (code) => code.length === 2 || (code[2] === 's' && (RANKS.indexOf(code[0]) - RANKS.indexOf(code[1]) <= 2 || code[0] === 'A'));

  /** Share of hands to open-raise when everyone before you folded, by how many players still act after you. */
  function openShare(pos) {
    if (pos.headsUp) return pos.label === 'Button' ? 0.62 : 0.3;
    return [0.4, 0.4, 0.46, 0.29, 0.23, 0.19, 0.17, 0.15, 0.13][pos.behind] || 0.13;
  }

  // ================================================================ raising habits
  // How often a solid player raises before the flop, by number of players (measured with tools/tune_levels-style runs).
  const SOLID_PFR = [0, 0, 0.35, 0.3, 0.24, 0.21, 0.18, 0.15, 0.135, 0.12];
  // How each type's raising compares with a solid player's, used until there are enough hands to see for yourself.
  const STYLE_PFR = { rock: 0.45, tag: 1, station: 1, maniac: 1.8, pro: 0.85 };
  const HABIT_PRIOR = 12; // hands' worth of weight on the player-type guess

  /** How often `seat` raises before the flop compared with a solid player (1 = normal, 2 = twice as often).
   * Built from what everyone at the table can see: their past hands, like an online stats tracker. */
  function raiseHabit(t, seat, knowStyle) {
    const h = t.hand;
    const n = h ? h.ps.filter((p) => !p.out).length : t.seats.length;
    const base = SOLID_PFR[Math.min(9, Math.max(2, n))];
    const style = knowStyle && t.seats[seat].style ? (STYLE_PFR[t.seats[seat].style] || 1) : 1;
    const st = t.stats && t.stats[seat];
    const thisHand = h && h.ps[seat];
    // past hands only: leave out the hand being played
    const hands = st ? Math.max(0, st.hands - (thisHand && !thisHand.out ? 1 : 0)) : 0;
    const raised = st ? Math.max(0, st.raised - (thisHand && thisHand.raisedCounted ? 1 : 0)) : 0;
    const rate = (raised + style * base * HABIT_PRIOR) / (hands + HABIT_PRIOR);
    return { factor: Math.max(0.4, Math.min(3, rate / base)), hands, raised, base, style };
  }
  /** The share of hands `seat` is likely raising with from their seat (0.46 = the top 46%). */
  function raiseWidth(t, seat, knowStyle) {
    return Math.min(1, Math.max(0.03, openShare(E.position(t, seat)) * raiseHabit(t, seat, knowStyle).factor));
  }
  /** The weakest kind of hand inside the top `w` share, for "down to hands like K9o". */
  function edgeHand(w) {
    let last = ORDER[0];
    for (const c of ORDER) { if (PCT[c] > w) break; last = c; }
    return last;
  }

  // ================================================================ reading the board
  function hasDraw(hole, board) {
    if (board.length < 3 || board.length > 4) return { flush: false, nutFlush: false, straight: null };
    const all = hole.concat(board);
    let flush = false, nutFlush = false;
    for (let s = 0; s < 4; s++) {
      const n = all.filter((c) => (c & 3) === s).length;
      const mine = hole.filter((c) => (c & 3) === s);
      if (n === 4 && mine.length) {
        flush = true;
        let top = 12;
        while (top >= 0 && all.some((c) => (c & 3) === s && c >> 2 === top && !mine.includes(c))) top--;
        if (mine.some((c) => c >> 2 === top)) nutFlush = true;
      }
    }
    let mask = 0, bmask = 0;
    for (const c of all) mask |= 1 << (c >> 2);
    for (const c of board) bmask |= 1 << (c >> 2);
    let straight = null;
    if (E.straightHigh(mask) < 0) {
      let ways = 0;
      for (let x = 0; x < 13; x++) {
        if (mask & (1 << x)) continue;
        if (E.straightHigh(mask | (1 << x)) >= 0 && E.straightHigh(bmask | (1 << x)) < 0) ways++;
      }
      straight = ways >= 2 ? 'open' : ways === 1 ? 'gutshot' : null;
    }
    return { flush, nutFlush, straight };
  }

  /** Cards still to come that would give you a straight or flush you don't already have. */
  function countOuts(hole, board) {
    if (board.length < 3 || board.length > 4) return { outs: 0, cards: [] };
    const used = new Set(hole.concat(board));
    const now = category(evaluate(hole.concat(board)));
    if (now >= 4) return { outs: 0, cards: [] };
    const cards = [];
    for (let c = 0; c < 52; c++) {
      if (used.has(c)) continue;
      const b2 = board.concat([c]);
      const cat = category(evaluate(hole.concat(b2)));
      if ((cat === 4 || cat === 5 || cat === 8) && category(evaluate(b2)) < cat) cards.push(c);
    }
    return { outs: cards.length, cards };
  }

  /** Exact chance to hit at least one of `outs` by the river: from the flop (two cards to come, 47 unseen) or the
   * turn (one card, 46 unseen). */
  function hitChance(outs, boardLen) {
    if (boardLen === 3) return 1 - ((47 - outs) * (46 - outs)) / (47 * 46);
    if (boardLen === 4) return outs / 46;
    return 0;
  }

  /** Describe your hand in plain words: "Top pair, Ace kicker", "Flush draw", and so on. */
  function describe(hole, board) {
    const all = hole.concat(board);
    const score = evaluate(all);
    const cat = category(score);
    const out = { score, cat, name: handName(score), plain: '', strength: 'weak', draws: hasDraw(hole, board), outs: 0 };
    const o = countOuts(hole, board);
    out.outs = o.outs;
    if (!board.length) { out.plain = handName(score); return out; }
    const bScore = evaluate(board), bCat = category(bScore);
    const br = board.map((c) => c >> 2).sort((a, b) => b - a);
    const hr = hole.map((c) => c >> 2).sort((a, b) => b - a);
    const pocket = hr[0] === hr[1];
    const pr = (score >> 16) & 15;
    if (cat === 0) {
      out.plain = hr[0] > br[0] && hr[1] > br[0] ? 'Two overcards (nothing yet)' : `Nothing yet (${RANK_NAME[hr[0]]} high)`;
    } else if (cat === 1) {
      if (bCat === 1) { out.plain = `Only the board's pair (${RANK_NAME[hr[0]]} high)`; }
      else if (pocket) {
        if (pr > br[0]) { out.plain = `Overpair (${RANK_PLURAL[pr]})`; out.strength = 'good'; }
        else { out.plain = `Pocket ${RANK_PLURAL[pr]}, below the board`; out.strength = 'weak'; }
      } else {
        const uniq = [...new Set(br)];
        const k = hr[0] === pr ? hr[1] : hr[0];
        if (pr === uniq[0]) {
          out.plain = `Top pair, ${RANK_NAME[k]} kicker`;
          out.strength = k >= 9 || (k >= 7 && pr >= 10) ? 'good' : 'medium';
        } else if (pr === uniq[1]) { out.plain = `Middle pair (${RANK_PLURAL[pr]})`; out.strength = 'medium'; }
        else { out.plain = `Bottom pair (${RANK_PLURAL[pr]})`; out.strength = 'weak'; }
      }
    } else if (cat === 2) {
      if (bCat === 2) { out.plain = `The board's two pair (${RANK_NAME[hr[0]]} kicker)`; out.strength = 'weak'; }
      else if (bCat === 1 && !pocket && !hr.includes(pr) && !hr.includes((score >> 12) & 15)) { out.plain = out.name; out.strength = 'weak'; }
      else if (bCat === 1) { out.plain = `${out.name} (one pair is on the board)`; out.strength = 'medium'; }
      else { out.plain = `${out.name} (both cards working)`; out.strength = 'strong'; }
    } else if (cat === 3) {
      if (bCat === 3) { out.plain = `Three of a kind is on the board (${RANK_NAME[hr[0]]} kicker)`; out.strength = 'weak'; }
      else if (pocket) { out.plain = `A set of ${RANK_PLURAL[pr]} (well hidden)`; out.strength = 'strong'; }
      else { out.plain = `Trips, ${RANK_PLURAL[pr]}`; out.strength = 'strong'; }
    } else {
      out.plain = out.name;
      out.strength = 'monster';
      if (board.length === 5 && evaluate(board) === score) { out.plain = `${out.name} (it's all on the board, so everyone has it)`; out.strength = 'weak'; }
    }
    const d = out.draws;
    const extra = [];
    if (d.flush) extra.push(d.nutFlush ? 'best possible flush draw' : 'flush draw');
    if (d.straight === 'open') extra.push('open-ended straight draw');
    else if (d.straight === 'gutshot') extra.push('inside straight draw');
    if (extra.length && cat < 4) out.plain += ` + ${extra.join(' + ')} (${out.outs} outs)`;
    return out;
  }

  function texture(board) {
    if (board.length < 3) return { wet: false, text: '' };
    const suits = [0, 0, 0, 0];
    board.forEach((c) => suits[c & 3]++);
    const maxSuit = Math.max(...suits);
    const r = [...new Set(board.map((c) => c >> 2))].sort((a, b) => a - b);
    let connected = false;
    for (let i = 0; i + 2 < r.length; i++) if (r[i + 2] - r[i] <= 4) connected = true;
    const paired = r.length < board.length;
    // two of a suit only makes a flop wet when the cards are also close together (K-7-2 two-tone is still dry)
    let close = false;
    for (let i = 0; i + 1 < r.length; i++) if (r[i + 1] - r[i] <= 3) close = true;
    const wet = maxSuit >= 3 || connected || (maxSuit === 2 && board.length === 3 && close);
    const bits = [];
    if (maxSuit >= 3) bits.push(`${maxSuit} of one suit, so a flush is possible`);
    else if (maxSuit === 2 && board.length <= 4) bits.push(wet ? 'two of a suit (flush draws around)' : 'two of a suit, but cards far apart');
    if (connected) bits.push('connected cards (straights around)');
    if (paired) bits.push('a pair on the board');
    return { wet, connected, paired, maxSuit, text: wet ? `Wet board: ${bits.join(', ')}.` : `Dry board: ${bits.length ? bits.join(', ') + ', ' : ''}few draws.` };
  }

  // ================================================================ win chances
  // Quick check used while sampling opponents' hands: "would they have something here?"
  function holds(hole, board, bCat) {
    const cat = category(evaluate(hole.concat(board)));
    if (cat > bCat) return true;
    const d = hasDraw(hole, board);
    return d.flush || d.straight === 'open';
  }

  /** Chance `hole` wins against opponents described by ranges: [{ top, need }].
   * top: they'd play only the best `top` share of hands. need: chance they have at least a pair or a good draw. */
  // Every two-card combination, best first, so a range "top X%" is simply the first X% of this list.
  let COMBOS = null;
  function combosByRank() {
    if (COMBOS) return COMBOS;
    const list = [];
    for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) list.push([a, b, PCT[handCode(a, b)]]);
    list.sort((x, y) => x[2] - y[2]);
    COMBOS = { a: Uint8Array.from(list, (x) => x[0]), b: Uint8Array.from(list, (x) => x[1]), pct: Float64Array.from(list, (x) => x[2]) };
    return COMBOS;
  }
  /** How many combinations from the top of the list are inside the top `top` share. */
  function rangeSize(top) {
    const C = combosByRank();
    if (top >= 1) return C.pct.length;
    let lo = 0, hi = C.pct.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (C.pct[m] <= top + 1e-9) lo = m + 1; else hi = m; }
    return Math.max(lo, 6);
  }

  function equity(hole, board, opps, iters = 1000, rand = E.fastRand()) {
    const C = combosByRank();
    const sizes = opps.map((o) => rangeSize(o.top));
    const dead = new Uint8Array(52);
    for (const c of hole) dead[c] = 1;
    for (const c of board) dead[c] = 1;
    const bCat = board.length ? category(evaluate(board)) : -1;
    let win = 0;
    const oh = opps.map(() => [0, 0]);
    const used = [];
    const full = board.slice();
    for (let it = 0; it < iters; it++) {
      used.length = 0;
      for (let k = 0; k < opps.length; k++) {
        const o = opps[k];
        const must = board.length >= 3 && o.need > 0 && rand(1000) < o.need * 1000;
        // draw straight from their range (exact), then, if they've shown strength, keep only hands that hold something
        let a = -1, b = -1;
        for (let tries = 0; tries < 400; tries++) {
          const x = rand(sizes[k]);
          const ca = C.a[x], cb = C.b[x];
          if (dead[ca] || dead[cb]) continue;
          a = ca; b = cb;
          if (must && tries < 200 && !holds([a, b], board, bCat)) continue;
          break;
        }
        if (a < 0) { do { a = rand(52); } while (dead[a]); do { b = rand(52); } while (dead[b] || b === a); }
        dead[a] = 1; dead[b] = 1; used.push(a, b);
        oh[k][0] = a; oh[k][1] = b;
      }
      full.length = board.length;
      while (full.length < 5) { let c; do { c = rand(52); } while (dead[c]); dead[c] = 1; used.push(c); full.push(c); }
      const me = evaluate([hole[0], hole[1], ...full]);
      let best = 0, ties = 0;
      for (let k = 0; k < opps.length; k++) {
        const s = evaluate([oh[k][0], oh[k][1], ...full]);
        if (s > best) best = s;
      }
      if (me > best) win += 1;
      else if (me === best) {
        for (let k = 0; k < opps.length; k++) if (evaluate([oh[k][0], oh[k][1], ...full]) === me) ties++;
        win += 1 / (ties + 1);
      }
      for (const c of used) dead[c] = 0;
    }
    return win / iters;
  }

  // ================================================================ player styles & levels
  const STYLES = {
    rock:    { label: 'Rock', tag: 'Tight & cautious', about: 'Plays few hands and rarely bluffs. When a Rock bets big, believe it.', loose: 0.6, aggr: 0.6, bluff: 0.3, sticky: 0.95, honest: 0.92 },
    tag:     { label: 'Solid', tag: 'Tight & aggressive', about: 'Picks good hands and bets them hard. The style to copy.', loose: 1.0, aggr: 1.25, bluff: 1.0, sticky: 1.0, honest: 0.75 },
    station: { label: 'Caller', tag: 'Calls too much', about: 'Plays lots of hands and calls almost everything. Don\'t bluff them; bet your good hands.', loose: 1.9, aggr: 0.35, bluff: 0.2, sticky: 0.55, honest: 0.85 },
    maniac:  { label: 'Wild', tag: 'Loose & aggressive', about: 'Plays loads of hands and bets constantly. Call them down lighter and let them bluff.', loose: 2.2, aggr: 1.9, bluff: 2.2, sticky: 0.8, honest: 0.45 },
    pro:     { label: 'Pro', tag: 'Balanced & sneaky', about: 'Plays like the coach, mixes in bluffs, and adjusts to how you play.', loose: 1.05, aggr: 1.15, bluff: 1.0, sticky: 0.97, honest: 0.7 },
  };

  const LEVELS = ['beginner', 'easy', 'medium', 'hard', 'expert'];
  // slip: chance a decision is a careless one. bluff: how much the computer players bluff (0 = never).
  // adapt: they notice whether you fold too much and bluff you more (or less) for it.
  const LEVEL = {
    beginner: { mix: ['station', 'rock', 'station', 'rock', 'station', 'rock', 'station', 'rock'], slip: 0.22, bluff: 0, adapt: false, iters: 120,
                hint: 'Careless players who never bluff on purpose. A bet usually means a real hand, but they make random mistakes.' },
    easy:     { mix: ['station', 'rock', 'tag', 'station', 'rock', 'station', 'tag', 'rock'], slip: 0.13, bluff: 0.3, adapt: false, iters: 160,
                hint: 'Loose and passive. Bluffs once in a blue moon.' },
    medium:   { mix: ['tag', 'station', 'rock', 'maniac', 'tag', 'station', 'rock', 'tag'], slip: 0.07, bluff: 0.7, adapt: false, iters: 220,
                hint: 'A mixed table. Some bluffs, a few mistakes.' },
    hard:     { mix: ['tag', 'maniac', 'tag', 'rock', 'tag', 'station', 'tag', 'maniac'], slip: 0.065, bluff: 1, adapt: false, iters: 300,
                hint: 'Mostly solid players who bluff for real.' },
    expert:   { mix: ['pro', 'tag', 'pro', 'pro', 'tag', 'pro', 'maniac', 'rock'], slip: 0, bluff: 1.3, adapt: true, iters: 400,
                hint: 'Sharp players who bluff well and adjust to your habits.' },
  };

  const NAMES = ['Mia', 'Leo', 'Ava', 'Jack', 'Zoe', 'Sam', 'Ivy', 'Max', 'Nora', 'Eli', 'Ruby', 'Owen', 'Lily', 'Cole', 'June', 'Finn'];

  /** Opponents for a new table: names and styles drawn from the level's mix. */
  function makeOpponents(n, level, rand = E.randInt) {
    const lv = LEVEL[level] || LEVEL.medium;
    const names = E.shuffle(NAMES, rand).slice(0, n);
    const styles = E.shuffle(lv.mix.slice(0, Math.max(n, 1)), rand);
    return names.map((name, i) => ({ name, human: false, style: styles[i % styles.length] }));
  }

  // ================================================================ what a player has shown
  function rangeOf(t, seat, knowStyle) {
    const h = t.hand;
    const mine = h.actions.filter((a) => a.seat === seat);
    const pre = mine.filter((a) => a.street === 'preflop');
    let top = 1;
    const raises = pre.filter((a) => a.type === 'raise' || a.type === 'bet').length;
    let fromHabit = false;
    if (raises >= 2) { top = Math.min(0.2, 0.05 * raiseHabit(t, seat, knowStyle).factor); fromHabit = true; }
    else if (raises === 1) {
      const facing = h.actions.indexOf(pre.find((x) => x.type === 'raise'));
      const before = h.actions.slice(0, facing).filter((a) => a.street === 'preflop' && a.type === 'raise').length;
      top = before >= 1 ? Math.min(0.3, 0.07 * raiseHabit(t, seat, knowStyle).factor) : raiseWidth(t, seat, knowStyle);
      fromHabit = true;
    } else if (pre.some((a) => a.type === 'call')) {
      const callIdx = h.actions.indexOf(pre.find((a) => a.type === 'call'));
      const raisedBefore = h.actions.slice(0, callIdx).some((a) => a.street === 'preflop' && a.type === 'raise');
      top = raisedBefore ? 0.3 : 0.55;
    }
    const st = knowStyle ? STYLES[t.seats[seat].style] : null;
    if (st && top < 1 && !fromHabit) top = Math.min(1, top * st.loose);
    const post = mine.filter((a) => a.street !== 'preflop');
    let need = 0;
    if (post.some((a) => a.type === 'bet' || a.type === 'raise')) need = st ? st.honest : 0.72;
    else if (post.some((a) => a.type === 'call')) need = st ? Math.min(st.honest, 0.65) * (st === STYLES.station ? 0.6 : 1) : 0.55;
    return { top, need };
  }

  function opponentsOf(t, seat) {
    return t.hand.ps.map((p, j) => j).filter((j) => j !== seat && !t.hand.ps[j].folded);
  }

  // ================================================================ sizing helpers
  function clampTo(L, to) {
    return Math.max(L.minTo, Math.min(Math.round(to), L.maxTo));
  }
  /** A bet (or raise) of about `frac` of the pot, kept legal. */
  function betTo(t, L, frac) {
    let to = L.currentBet === 0
      ? Math.max(t.bb, Math.round(L.pot * frac))
      : Math.round(L.currentBet + frac * (L.pot + L.toCall));
    to = clampTo(L, to);
    if (L.maxTo - to < L.pot * 0.25) to = L.maxTo; // don't leave a tiny stack behind: just go all in
    return to;
  }
  const money = (n) => '$' + n;

  // ================================================================ before the flop
  function limpersOf(h) {
    return h.actions.filter((a) => a.street === 'preflop' && a.type === 'call').length;
  }

  /** The textbook preflop decision. loose/aggr bend it for computer styles (1 = textbook). */
  function preflopPlan(t, seat, loose = 1, knowStyle = false) {
    const h = t.hand, L = E.legal(t), pos = E.position(t, seat);
    const hole = h.ps[seat].hole, code = handCode(hole[0], hole[1]), p = playPct(code);
    const tr = tier(p);
    const note = playBonus(code) ? 'Suited connected cards play better than their rank: they can make straights and flushes that win big pots.'
      : pairCap(code) < PCT[code] ? 'Small pairs play better than their rank: about 1 time in 8 they make three of a kind and can win a big pot.' : '';
    const stack = L.stack + L.myBet;
    const open = Math.min(1, openShare(pos) * loose);
    const limpers = limpersOf(h);
    let action, to = 0, why, rule, lo, hi, vs = null;
    const ok = [];
    if (h.raises === 0) {
      if (limpers === 0 && !(L.canCheck)) {
        rule = `From ${seatPhrase(pos.label)} with ${pos.behind} player${pos.behind === 1 ? '' : 's'} after you, open-raise the best ${Math.round(open * 100)}% of hands.`;
        lo = hi = open;
        if (p <= open) { action = 'raise'; to = t.bb * 2.5; why = 'Raise first in. Raising gives you two ways to win: everyone folds, or you have the better hand.'; }
        else { action = 'fold'; why = 'Not good enough to play from this seat. Folding weak hands early is how good players save money.'; }
      } else {
        const iso = Math.max(0.06, open * 0.5);
        const behindCall = open * 1.25;
        rule = `${limpers} player${limpers === 1 ? '' : 's'} just called. Raise your best hands; call cheaply with small pairs and suited connectors.`;
        lo = iso; hi = behindCall;
        if (p <= iso) { action = 'raise'; to = t.bb * (3 + limpers); why = 'Raise to punish the players who only called; strong hands want a bigger pot.'; }
        else if (L.canCheck) { action = 'check'; why = 'You already have a bet in. Check and see a free flop.'; }
        else if (p <= behindCall && isSpeculative(code) && L.callAmt <= t.bb) { action = 'call'; why = 'A cheap call with a hand that can make something big (a set, straight or flush).'; }
        else { action = 'fold'; why = 'Too weak to play, even cheaply.'; }
      }
    } else if (h.raises === 1) {
      const raiser = h.preflopRaiser;
      const rpos = E.position(t, raiser);
      const name = t.seats[raiser].name;
      // A raise isn't proof of a good hand: judge it by where they raised from and how often they raise.
      const W = raiseWidth(t, raiser, knowStyle);
      const habit = raiseHabit(t, raiser, knowStyle);
      const callers = h.actions.filter((a) => a.street === 'preflop' && a.type === 'call' && h.actions.indexOf(a) > h.actions.findIndex((x) => x.seat === raiser && x.type === 'raise')).length;
      let three = (0.025 + 0.08 * W) * loose;
      // the big blind already has a blind in and closes the action, so it gets the best price of anyone
      const seatPart = seat === h.bbSeat ? 0.2 + 0.75 * W : seat === h.sbSeat ? 0.03 + 0.3 * W : 0.04 + 0.38 * W;
      let callThr = Math.min(0.75, (seatPart + 0.02 * callers) * loose);
      if (h.currentBet > t.bb * 4 + callers * t.bb) callThr *= 0.75;
      callThr = Math.max(callThr, three);
      // unsuited, unconnected hands play worse than their rank after a raise, so they need to clear a higher bar
      const handP = !isSpeculative(code) && code.length === 3 && code[2] === 'o' ? p * 1.25 : p;
      const deep = h.currentBet >= t.bb * 30;
      const shoveSet = ['AA', 'KK', 'QQ', 'AKs', 'AKo'].concat(habit.factor > 1.3 ? ['JJ', 'TT', 'AQs'] : [], habit.factor > 2 ? ['99', 'AQo', 'AJs', 'KQs'] : []);
      lo = three; hi = callThr;
      const shove = L.toCall >= stack * 0.35;
      const wPct = Math.round(W * 100);
      const loosish = W >= 0.35;
      rule = `${name} raised from ${seatPhrase(rpos.label)}, where they could be raising about the top ${wPct}% of hands (down to hands like ${edgeHand(W)}). Against that, re-raise the top ${Math.round(three * 100)}% and call about the top ${Math.round(callThr * 100)}%.`;
      if (shove && deep) {
        // a big all-in is a different thing from a normal raise: even loose players mostly do it with big hands
        rule = `${name} bet ${money(h.currentBet)}, a huge bet. Even players who raise a lot usually do that with big pairs or Ace-King, so call only with ${habit.factor > 1.3 ? 'good pairs and big Aces' : 'Aces, Kings, Queens or Ace-King'}.`;
        if (shoveSet.includes(code)) { action = L.callAmt >= L.stack ? 'call' : 'raise'; to = L.maxTo; why = 'One of the few hands good enough to get all your chips in against a huge bet.'; }
        else { action = 'fold'; why = 'Fold. A bet this big is rarely a bluff, and calling would risk most of your chips with a hand that\'s usually behind.'; }
      } else if (shove) {
        if (p <= Math.max(three * 1.6, 0.05)) { action = L.callAmt >= L.stack ? 'call' : 'raise'; to = L.maxTo; why = 'The bet is big compared to your chips. With a hand this good, get all your chips in.'; }
        else { action = 'fold'; why = 'This bet would cost a big part of your chips. Save them for a better hand.'; }
      } else if (p <= three) {
        action = 'raise'; to = Math.round(h.currentBet * (pos.group === 'blind' ? 3.5 : 3) + callers * h.currentBet);
        why = loosish ? `Re-raise ("3-bet"). ${name} raises lots of so-so hands from there, and yours beats most of them. Many of those hands will just fold.` : 'Re-raise ("3-bet"). Your hand is better than most of the hands they raise with.';
      } else if (handP <= callThr) {
        action = 'call';
        why = loosish ? `Call. ${name} raises plenty of weak hands from there, so yours is often ahead.`
          : seat === h.bbSeat ? 'Call. You already have a big blind in, so the price is good.' : 'Call and see a flop. Good enough to continue, not strong enough to re-raise.';
      } else if (code.length === 2 && L.callAmt <= stack * 0.06) {
        action = 'call';
        why = 'Call with your pair. About 1 time in 8 you\'ll flop three of a kind, and with deep stacks that can win a big pot. If you miss, give up cheaply.';
      } else {
        action = 'fold';
        why = p > W ? `Fold. ${name} could be bluffing, but even their bluffs and so-so raises are mostly better than your hand.`
          : `Fold. ${name} may well be bluffing, but your hand is in the weaker half of what they raise with, and calling a raise with that loses money over time.`;
      }
      vs = { seat: raiser, name, width: W, habit, style: knowStyle ? t.seats[raiser].style : null };
    } else {
      // even loose players re-raise mostly with good hands, but a wild re-raiser earns a little more respect for your hand
      const rr = h.lastAggressor;
      const f = rr >= 0 && rr !== seat ? Math.sqrt(Math.max(1, Math.min(2.5, raiseHabit(t, rr, knowStyle).factor))) : 1;
      // against re-raises, think in named hands: these spots are about a handful of big hands
      const wide = f > 1.2 || loose > 1.5;
      const four = h.raises >= 3;
      const raiseSet = four ? ['AA', 'KK', 'QQ', 'AKs', 'AKo'] : ['AA', 'KK', 'QQ', 'AKs', 'AKo'];
      const callSet = four ? (wide ? ['JJ', 'TT', 'AQs'] : [])
        : ['JJ', 'TT', '99', '88', 'AQs', 'AJs', 'KQs', 'AQo'].concat(wide ? ['77', 'ATs', 'KJs', 'QJs', 'JTs', 'AJo', 'KQo'] : []);
      const edge = four ? ['QQ', 'AKo', 'AKs'] : ['QQ', 'AKo'];         // fine to just call instead
      const thin = four ? ['JJ', 'TT', 'AQs'] : ['88', 'AJs', 'AQo', '77', 'AJo', 'KQo']; // fine to fold instead
      rule = four
        ? 'Against a re-re-raise ("4-bet"), only Aces, Kings, Queens and Ace-King are good enough. Get your chips in with them.'
        : `After a re-raise ("3-bet"), raise again with Aces, Kings, Queens or Ace-King; call with Jacks down to Eights and big suited Aces${wide ? `. ${t.seats[rr].name} re-raises more than most, so you can call a bit wider` : ''}. Fold the rest.`;
      const goAll = four || h.currentBet * 2.3 > stack * 0.4;
      if (raiseSet.includes(code)) {
        action = 'raise'; to = goAll ? L.maxTo : h.currentBet * 2.3;
        why = goAll ? 'You have one of the top hands. Get all your chips in.' : 'You have one of the top hands. Raise again.';
        if (edge.includes(code)) ok.push('call');
      } else if (callSet.includes(code) && L.toCall <= stack * 0.3) {
        action = 'call'; why = 'Strong enough to call a re-raise and see a flop, not to raise again.';
        if (thin.includes(code)) ok.push('fold');
      } else { action = 'fold'; why = 'Players do bluff with re-raises, but far less often than with a first raise. Fold everything but the strongest hands.'; }
    }
    if (action === 'raise') to = clampTo(L, to);
    // near the line, the neighbouring choice is fine too
    const near = (x) => x !== undefined && Math.abs(p - x) <= 0.025;
    if (action === 'raise' && near(lo)) ok.push(h.raises === 0 && limpers === 0 ? 'fold' : 'call');
    if (action === 'fold' && near(hi)) ok.push(h.raises === 0 && limpers === 0 ? 'raise' : 'call');
    if (action === 'fold' && near(lo) && h.raises === 0 && limpers === 0) ok.push('raise');
    if (action === 'call' && near(lo)) ok.push('raise');
    if (action === 'call' && near(hi)) ok.push('fold');
    if (action === 'check' && p <= lo * 1.5) ok.push('raise');
    if (action === 'raise' && L.canCheck) ok.push('check');
    return { street: 'preflop', action, to, why, rule, code, pct: PCT[code], playPct: p, note, tier: tr, position: pos, ok, L, vs };
  }

  // ================================================================ after the flop
  function postflopPlan(t, seat, opts = {}) {
    const h = t.hand, L = E.legal(t);
    const hole = h.ps[seat].hole, board = h.board;
    const opps = opponentsOf(t, seat);
    const n = opps.length;
    const ranges = opps.map((j) => rangeOf(t, j, opts.knowStyles !== false));
    const eq = equity(hole, board, ranges, opts.iters || 1000, opts.rand || E.fastRand());
    const d = describe(hole, board);
    const tx = texture(board);
    const river = h.street === 'river';
    const draw = !river && (d.draws.flush || d.draws.straight === 'open') && d.cat < 4;
    const pot = L.pot;
    const res = { street: h.street, eq, desc: d, texture: tx, opps: n, L, ok: [], to: 0, pot };
    const pctTxt = (x) => Math.round(x * 100) + '%';
    if (L.toCall > 0) {
      // if you can't cover the whole bet, you can only win what you match: the rest goes back to them
      const winnable = pot - (L.toCall - L.callAmt);
      const needed = L.callAmt / (winnable + L.callAmt);
      const implied = draw && L.stack > L.toCall * 4 ? 0.05 : 0;
      const raiseThr = river ? 0.78 : n === 1 ? 0.7 : 0.78;
      res.needed = needed;
      res.oddsLine = `Calling ${money(L.callAmt)} to win ${money(winnable)}: you need to win ${pctTxt(needed)} of the time.`;
      // on the river only better hands call a raise, so one pair (or a pair on the board plus yours) just calls
      const allCat = category(evaluate(hole.concat(board)));
      const riverRaiseOk = !river || (allCat >= 2 && allCat > category(evaluate(board)));
      if (eq >= raiseThr && L.canRaise && riverRaiseOk) {
        res.action = 'raise'; res.to = betTo(t, L, 0.75);
        res.why = `Raise. You win about ${pctTxt(eq)} of the time here, so build the pot while you're ahead.`;
        res.ok.push('call');
      } else if (eq + implied >= needed) {
        res.action = 'call';
        res.why = implied && eq < needed
          ? `Call. The price is a little high for your ${pctTxt(eq)}, but if you hit your draw you'll likely win more later.`
          : `Call. You need ${pctTxt(needed)} and you win about ${pctTxt(eq)}.`;
        if (eq + implied - needed < 0.05) res.ok.push('fold');
        if (eq >= raiseThr - 0.08 && L.canRaise) res.ok.push('raise');
        if (draw && n === 1 && L.canRaise && opts.allowSemi !== false) res.ok.push('raise');
      } else {
        res.action = 'fold';
        res.why = `Fold. Calling needs ${pctTxt(needed)} and you only win about ${pctTxt(eq)}.`;
        if (needed - eq - implied < 0.05) res.ok.push('call');
      }
    } else {
      const betThr = n === 1 ? 0.55 : n === 2 ? 0.62 : 0.68;
      const wasRaiser = h.preflopRaiser === seat;
      if (eq >= betThr && L.canRaise) {
        const frac = tx.wet ? 0.7 : 0.5;
        res.action = 'raise'; res.to = betTo(t, L, frac);
        res.why = `Bet about ${frac === 0.7 ? 'two thirds of' : 'half'} the pot. You win about ${pctTxt(eq)}, so make worse hands pay${tx.wet && !river ? ' and charge the draws' : ''}.`;
        if (eq < betThr + 0.1) res.ok.push('check');
      } else if (draw && n <= 2 && L.canRaise) {
        res.action = 'raise'; res.to = betTo(t, L, 0.5); res.semi = true;
        res.why = `Bet half the pot as a semi-bluff. They might fold now, and if they call you still have ${d.outs} outs to win.`;
        res.ok.push('check');
      } else if (wasRaiser && h.street === 'flop' && n === 1 && !tx.wet && L.canRaise) {
        res.action = 'raise'; res.to = betTo(t, L, 0.33); res.cbet = true;
        res.why = 'Make a small "continuation bet" (a third of the pot). You raised before the flop, and this dry board misses most hands, so they\'ll often fold.';
        res.ok.push('check');
      } else {
        res.action = 'check';
        res.why = eq >= 0.35 ? `Check. Your hand is middling (about ${pctTxt(eq)} to win), so keep the pot small.` : `Check. You win only about ${pctTxt(eq)}; betting would mostly get called by better hands.`;
        if (eq >= betThr - 0.08 && L.canRaise) res.ok.push('raise');
        if (n === 1 && river && eq < 0.15 && L.canRaise) res.ok.push('raise'); // a lone bluff on the river is a judgement call
      }
    }
    return res;
  }

  /** The coach's advice for whoever is to act (normally the human). */
  function advise(t, opts = {}) {
    const seat = t.hand.toAct;
    const plan = t.hand.street === 'preflop' ? preflopPlan(t, seat, 1, opts.knowStyles !== false) : postflopPlan(t, seat, opts);
    return finishAdvice(t, plan);
  }

  function actionLabel(a, L) {
    if (a === 'raise') return L.isBet ? 'Bet' : 'Raise';
    return { fold: 'Fold', check: 'Check', call: 'Call' }[a];
  }

  function finishAdvice(t, plan) {
    const L = plan.L;
    if (plan.action === 'fold' && L.canCheck) { plan.action = 'check'; plan.why = 'Check. It\'s free, so never fold here.'; }
    let label = actionLabel(plan.action, L);
    if (plan.action === 'raise') label += plan.to >= L.maxTo ? ' all in' : ` to ${money(plan.to)}`;
    if (plan.action === 'call') label += ` ${money(L.callAmt)}`;
    plan.label = label;
    plan.ok = [...new Set(plan.ok)].filter((a) => a !== plan.action && !(a === 'fold' && L.canCheck) && !(a === 'call' && L.canCheck) && !(a === 'check' && !L.canCheck));
    return plan;
  }

  // ================================================================ grading the human
  const MISTAKES = {
    loosePre:   { label: 'Playing weak starting hands', tip: 'Fold more hands before the flop, especially from early seats.' },
    tightPre:   { label: 'Folding good starting hands', tip: 'Play your strong hands, and open wider from the button and cutoff.' },
    passivePre: { label: 'Calling when you should raise first', tip: 'When nobody has raised and you want to play, raise. Don\'t just call.' },
    badCall:    { label: 'Calling without the right price', tip: 'Compare your chance to win with the pot odds before calling.' },
    badFold:    { label: 'Folding when the price was right', tip: 'If your chance to win beats the pot odds, call.' },
    missedValue:{ label: 'Not betting strong hands', tip: 'When you\'re probably ahead, bet. Make them pay to see more cards.' },
    overplay:   { label: 'Betting or raising weak hands', tip: 'Big bets with weak hands get called by better ones. Pick bluffs carefully.' },
    freeFold:   { label: 'Folding when checking was free', tip: 'If nobody has bet, check instead of folding. It costs nothing.' },
  };

  function grade(advice, action) {
    const L = advice.L;
    let type = action.type;
    if (type === 'call' && L.canCheck) type = 'check';
    if (type === 'check' && !L.canCheck) type = 'call';
    const pre = advice.street === 'preflop';
    const res = { verdict: 'good', mistake: null, text: '' };
    if (type === 'fold' && L.canCheck) {
      return { verdict: 'bad', mistake: 'freeFold', text: 'Never fold when you can check for free.' };
    }
    if (type === advice.action) {
      res.text = 'Good play. ' + advice.why;
      if (type === 'raise' && advice.to) {
        const to = action.to || 0;
        if (to < L.maxTo && advice.to < L.maxTo && (to < advice.to * 0.5 || to > advice.to * 2.4)) {
          res.verdict = 'ok';
          res.text = `Right idea, but the size was off. About ${money(advice.to)} would have been better. ${to < advice.to ? 'Tiny bets give opponents a cheap look.' : 'Very big bets risk a lot: weaker hands fold and better hands call.'}`;
        } else if (to >= L.maxTo && advice.to < L.maxTo * 0.5) {
          res.verdict = 'ok';
          res.text = `Right idea, but going all in is far too big here. About ${money(advice.to)} would have been better: an all-in only gets called by hands that beat you, so you win less with your good hands and lose more with the rest.`;
        }
      }
      return res;
    }
    if (advice.ok.includes(type)) {
      return { verdict: 'ok', mistake: null, text: `Close call, so that's fine. The coach slightly prefers: ${advice.label}. ${advice.why}` };
    }
    let m;
    const rank = { fold: 0, check: 1, call: 2, raise: 3 };
    if (pre) {
      if (advice.action === 'fold') m = 'loosePre';
      else if (type === 'fold') m = 'tightPre';
      else if (advice.action === 'raise' && type === 'call') m = 'passivePre';
      else if (advice.action === 'check' && type === 'raise') m = 'loosePre';
      else m = rank[type] > rank[advice.action] ? 'loosePre' : 'tightPre';
    } else {
      if (type === 'fold') m = 'badFold';
      else if (advice.action === 'raise') m = 'missedValue';
      else if (type === 'raise') m = 'overplay';
      else if (advice.action === 'fold' && type === 'call') m = 'badCall';
      else m = 'badCall';
    }
    return { verdict: 'bad', mistake: m, text: `Better: ${advice.label}. ${advice.why}` };
  }

  // ================================================================ computer players
  /** Expert players watch you: if you fold too much they bluff you more; if you call too much they stop
   * bluffing and bet medium hands for value instead. */
  function adaptTo(t) {
    const lv = LEVEL[t.level] || LEVEL.medium;
    const none = { bluff: 1, thin: 0 };
    if (!lv.adapt) return none;
    const human = t.seats.findIndex((s) => s.human);
    if (human < 0 || t.hand.ps[human].folded) return none;
    const r = t.reads;
    if (r.faced < 8) return none;
    const f = r.folded / r.faced;
    if (f > 0.55) return { bluff: 1.7, thin: 0 };
    if (f < 0.3) return { bluff: 0.35, thin: 0.08 };
    return none;
  }

  function slipMove(t, L, rand) {
    const x = rand(100);
    if (L.toCall > 0) {
      if (x < 55) return { type: 'call' };
      if (x < 85) return { type: 'fold' };
      return L.canRaise ? { type: 'raise', to: L.minTo } : { type: 'call' };
    }
    if (x < 70 || !L.canRaise) return { type: 'check' };
    return { type: 'raise', to: betTo(t, L, 0.5) };
  }

  /** How a computer player decides. Returns { type, to }. */
  function botDecide(t, rand = E.randInt, sim = E.fastRand()) {
    const h = t.hand, seat = h.toAct, L = E.legal(t);
    const st = STYLES[t.seats[seat].style] || STYLES.tag;
    const lv = LEVEL[t.level] || LEVEL.medium;
    const chance = (p) => rand(10000) < p * 10000;
    if (lv.slip && chance(lv.slip)) return slipMove(t, L, rand);

    if (h.street === 'preflop') {
      const plan = preflopPlan(t, seat, st.loose);
      let a = plan.action;
      if (a === 'raise' && plan.tier.key !== 'premium' && chance(Math.min(0.9, Math.max(0, 1 - st.aggr) * 1.3))) a = L.canCheck ? 'check' : 'call';
      if (a === 'call' && st.aggr > 1 && L.canRaise && chance((st.aggr - 1) * 0.35)) return { type: 'raise', to: clampTo(L, h.currentBet * 3) };
      if (a === 'fold' && L.toCall > 0 && L.toCall <= t.bb && st.sticky < 0.7 && chance(0.4)) a = 'call'; // callers love a cheap flop
      if (a === 'fold' && L.canCheck) a = 'check';
      return { type: a, to: plan.to };
    }

    const opps = opponentsOf(t, seat);
    const n = opps.length;
    const eq = equity(h.ps[seat].hole, h.board, opps.map((j) => rangeOf(t, j, false)), lv.iters, sim);
    const d = describe(h.ps[seat].hole, h.board);
    const river = h.street === 'river';
    const draw = !river && (d.draws.flush || d.draws.straight === 'open') && d.cat < 4;
    const adapt = adaptTo(t);
    const bluffy = st.bluff * lv.bluff * adapt.bluff;
    const pot = L.pot;
    if (L.toCall > 0) {
      // if you can't cover the whole bet, you can only win what you match: the rest goes back to them
      const winnable = pot - (L.toCall - L.callAmt);
      const needed = L.callAmt / (winnable + L.callAmt);
      const raiseThr = (n === 1 ? 0.72 : 0.8) - 0.08 * (st.aggr - 1) - adapt.thin / 2;
      if (eq >= raiseThr && L.canRaise && chance(0.5 + 0.3 * st.aggr)) return { type: 'raise', to: betTo(t, L, 0.75) };
      if (eq + (draw ? 0.05 : 0) >= needed * st.sticky) return { type: 'call' };
      if (draw && n === 1 && L.canRaise && chance(0.12 * bluffy)) return { type: 'raise', to: betTo(t, L, 0.75) };
      return { type: 'fold' };
    }
    const betThr = (n === 1 ? 0.55 : n === 2 ? 0.63 : 0.7) + 0.06 * (1 - st.aggr) - adapt.thin;
    if (eq >= betThr && L.canRaise && chance(Math.min(1, 0.5 + 0.35 * st.aggr))) return { type: 'raise', to: betTo(t, L, eq > 0.8 ? 0.75 : 0.6) };
    if (draw && n <= 2 && L.canRaise && chance(Math.min(0.9, 0.45 * bluffy))) return { type: 'raise', to: betTo(t, L, 0.5) };
    if (n === 1 && eq < 0.35 && L.canRaise) {
      const wasRaiser = h.preflopRaiser === seat;
      const p = 0.16 * bluffy * (wasRaiser ? 2 : 1) * (river ? 0.8 : 1);
      if (chance(Math.min(0.8, p))) return { type: 'raise', to: betTo(t, L, wasRaiser && h.street === 'flop' ? 0.4 : 0.6) };
    }
    return { type: 'check' };
  }

  const api = {
    handCode, combos, ORDER, PCT, pct, playPct, playBonus, tier, rankText, seatPhrase, isSpeculative, openShare,
    hasDraw, countOuts, hitChance, describe, texture, equity, rangeOf, raiseHabit, raiseWidth, edgeHand, SOLID_PFR,
    STYLES, LEVELS, LEVEL, NAMES, makeOpponents,
    preflopPlan, postflopPlan, advise, grade, MISTAKES, botDecide, betTo, money,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HB = api;
})(this);
