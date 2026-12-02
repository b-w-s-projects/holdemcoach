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
    if (p <= 0.25) return { key: 'playable', label: 'Playable', blurb: 'Good from middle and late seats.' };
    if (p <= 0.42) return { key: 'marginal', label: 'Marginal', blurb: 'Only worth playing from late seats.' };
    return { key: 'weak', label: 'Weak', blurb: 'Fold this before the flop almost every time.' };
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
    if (lo < 3 || hi > 9) return 0; // from 5-4 suited up to Jack-high (bigger suited cards are already ranked well)
    return gap === 0 ? 0.06 : gap === 1 ? 0.04 : 0;
  }
  /** Strength used for decisions and the Premium/Strong/... label: the chart rank, minus the bonus above. */
  const playPct = (code) => Math.max(0.001, PCT[code] - playBonus(code));
  const isSpeculative = (code) => code.length === 2 || (code[2] === 's' && (RANKS.indexOf(code[0]) - RANKS.indexOf(code[1]) <= 2 || code[0] === 'A'));

  /** Share of hands to open-raise when everyone before you folded, by how many players still act after you. */
  function openShare(pos) {
    if (pos.headsUp) return pos.label === 'Button' ? 0.62 : 0.3;
    return [0.4, 0.4, 0.46, 0.29, 0.23, 0.19, 0.17, 0.15, 0.13][pos.behind] || 0.13;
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
    const wet = maxSuit >= 2 && board.length === 3 || maxSuit >= 3 || connected;
    const bits = [];
    if (maxSuit >= 3) bits.push(`${maxSuit} of one suit, so a flush is possible`);
    else if (maxSuit === 2 && board.length <= 4) bits.push('two of a suit (flush draws around)');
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
  function equity(hole, board, opps, iters = 1000, rand = E.fastRand()) {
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
        let a, b, tries = 0;
        for (;;) {
          do { a = rand(52); } while (dead[a]);
          do { b = rand(52); } while (dead[b] || b === a);
          tries++;
          if (tries > 60) break;
          if (PCT[handCode(a, b)] > o.top) continue;
          if (must && !holds([a, b], board, bCat)) continue;
          break;
        }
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
                hint: 'Careless players who never bluff. A bet always means a real hand.' },
    easy:     { mix: ['station', 'rock', 'tag', 'station', 'rock', 'station', 'tag', 'rock'], slip: 0.13, bluff: 0.3, adapt: false, iters: 160,
                hint: 'Loose and passive. Bluffs once in a blue moon.' },
    medium:   { mix: ['tag', 'station', 'rock', 'maniac', 'tag', 'station', 'rock', 'tag'], slip: 0.07, bluff: 0.7, adapt: false, iters: 220,
                hint: 'A mixed table. Some bluffs, a few mistakes.' },
    hard:     { mix: ['tag', 'maniac', 'tag', 'rock', 'tag', 'station', 'tag', 'maniac'], slip: 0.05, bluff: 1, adapt: false, iters: 300,
                hint: 'Mostly solid players who bluff for real.' },
    expert:   { mix: ['pro', 'tag', 'pro', 'pro', 'tag', 'pro', 'maniac', 'rock'], slip: 0, bluff: 1, adapt: true, iters: 400,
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
    if (raises >= 2) top = 0.05;
    else if (raises === 1) {
      const facing = h.actions.indexOf(pre.find((x) => x.type === 'raise'));
      const before = h.actions.slice(0, facing).filter((a) => a.street === 'preflop' && a.type === 'raise').length;
      top = before >= 1 ? 0.07 : 0.22;
    } else if (pre.some((a) => a.type === 'call')) {
      const callIdx = h.actions.indexOf(pre.find((a) => a.type === 'call'));
      const raisedBefore = h.actions.slice(0, callIdx).some((a) => a.street === 'preflop' && a.type === 'raise');
      top = raisedBefore ? 0.3 : 0.55;
    }
    const st = knowStyle ? STYLES[t.seats[seat].style] : null;
    if (st && top < 1) top = Math.min(1, top * st.loose);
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
  function preflopPlan(t, seat, loose = 1) {
    const h = t.hand, L = E.legal(t), pos = E.position(t, seat);
    const hole = h.ps[seat].hole, code = handCode(hole[0], hole[1]), p = playPct(code);
    const tr = tier(p);
    const note = playBonus(code) ? 'Suited connected cards play better than their rank: they can make straights and flushes that win big pots.' : '';
    const stack = L.stack + L.myBet;
    const open = Math.min(1, openShare(pos) * loose);
    const limpers = limpersOf(h);
    let action, to = 0, why, rule, lo, hi;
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
      const rOpen = openShare(rpos);
      const callers = h.actions.filter((a) => a.street === 'preflop' && a.type === 'call' && h.actions.indexOf(a) > h.actions.findIndex((x) => x.seat === raiser && x.type === 'raise')).length;
      let three = (0.025 + 0.06 * rOpen) * loose;
      let callThr = (0.04 + 0.35 * rOpen + (seat === h.bbSeat ? 0.1 : seat === h.sbSeat ? 0.02 : 0) + 0.02 * callers) * loose;
      if (h.currentBet > t.bb * 4 + callers * t.bb) callThr *= 0.75;
      if (!isSpeculative(code) && code.length === 3 && code[2] === 'o') callThr *= 0.8;
      lo = three; hi = callThr;
      const shove = L.toCall >= stack * 0.35;
      rule = `${t.seats[raiser].name} raised from ${seatPhrase(rpos.label)}. Re-raise the top ${Math.round(three * 100)}%, call about the top ${Math.round(callThr * 100)}%.`;
      if (shove) {
        if (p <= Math.max(three * 1.6, 0.05)) { action = L.callAmt >= L.stack ? 'call' : 'raise'; to = L.maxTo; why = 'The bet is big compared to your chips. With a hand this good, get all your chips in.'; }
        else { action = 'fold'; why = 'This bet would cost a big part of your chips. Save them for a better hand.'; }
      } else if (p <= three) { action = 'raise'; to = Math.round(h.currentBet * (pos.group === 'blind' ? 3.5 : 3) + callers * h.currentBet); why = 'Re-raise ("3-bet"). Your hand is better than the hands most players raise with.'; }
      else if (p <= callThr) { action = 'call'; why = seat === h.bbSeat ? 'Call. You already have a big blind in, so the price is good.' : 'Call and see a flop. Good enough to continue, not strong enough to re-raise.'; }
      else { action = 'fold'; why = 'Someone raised, so they probably have a good hand. Yours isn\'t strong enough to take them on.'; }
    } else {
      const four = 0.02 * loose, flat = 0.045 * loose;
      lo = four; hi = flat;
      rule = 'After a re-raise, keep playing only the very best hands: big pairs and Ace-King.';
      if (p <= four) { action = 'raise'; to = h.currentBet * 2.3 > stack * 0.4 ? L.maxTo : h.currentBet * 2.3; why = 'You have one of the top hands. Raise again, or go all in if your chips are short.'; }
      else if (p <= flat && L.toCall <= stack * 0.3) { action = 'call'; why = 'Strong enough to call a re-raise, not to raise again.'; }
      else { action = 'fold'; why = 'Two raises means someone has a big hand. Fold everything but the very best.'; }
    }
    if (action === 'raise') to = clampTo(L, to);
    // near the line, the neighbouring choice is fine too
    const ok = [];
    const near = (x) => x !== undefined && Math.abs(p - x) <= 0.025;
    if (action === 'raise' && near(lo)) ok.push(h.raises === 0 && limpers === 0 ? 'fold' : 'call');
    if (action === 'fold' && near(hi)) ok.push(h.raises === 0 && limpers === 0 ? 'raise' : 'call');
    if (action === 'fold' && near(lo) && h.raises === 0 && limpers === 0) ok.push('raise');
    if (action === 'call' && near(lo)) ok.push('raise');
    if (action === 'call' && near(hi)) ok.push('fold');
    if (action === 'check' && p <= lo * 1.5) ok.push('raise');
    if (action === 'raise' && L.canCheck) ok.push('check');
    return { street: 'preflop', action, to, why, rule, code, pct: PCT[code], playPct: p, note, tier: tr, position: pos, ok, L };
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
      const needed = L.toCall / (pot + L.toCall);
      const implied = draw && L.stack > L.toCall * 4 ? 0.05 : 0;
      const raiseThr = river ? 0.78 : n === 1 ? 0.7 : 0.78;
      res.needed = needed;
      res.oddsLine = `Calling ${money(L.callAmt)} to win ${money(pot)}: you need to win ${pctTxt(needed)} of the time.`;
      if (eq >= raiseThr && L.canRaise) {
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
        res.why = `Bet about ${frac === 0.7 ? 'two thirds of' : 'half'} the pot. You win about ${pctTxt(eq)}, so make worse hands pay${tx.wet ? ' and charge the draws' : ''}.`;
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
    const plan = t.hand.street === 'preflop' ? preflopPlan(t, seat) : postflopPlan(t, seat, opts);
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
          res.text = `Right idea, but the size was off. About ${money(advice.to)} would have been better. ${to < advice.to ? 'Tiny bets give opponents a cheap look.' : 'Huge bets only get called by better hands.'}`;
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
      if (a === 'raise' && plan.tier.key !== 'premium' && chance(Math.max(0, 1 - st.aggr) * 0.8)) a = L.canCheck ? 'check' : 'call';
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
      const needed = L.toCall / (pot + L.toCall);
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
    hasDraw, countOuts, hitChance, describe, texture, equity, rangeOf,
    STYLES, LEVELS, LEVEL, NAMES, makeOpponents,
    preflopPlan, postflopPlan, advise, grade, MISTAKES, botDecide, betTo, money,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HB = api;
})(this);
