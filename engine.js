/* Hold'em Coach — game engine. Pure: no page code, shared by app.js and the tests.
 * Cards are numbers 0..51: rank = card >> 2 (0 = Two .. 12 = Ace), suit = card & 3 (clubs, diamonds, hearts, spades).
 * Dealing uses crypto.getRandomValues with rejection sampling. The coach's quick "what are my chances" simulations use
 * a fast seeded generator (fastRand) — it never deals real cards. */
(function (root) {
  'use strict';
  const RANKS = '23456789TJQKA';
  const SUITS = 'cdhs';
  const SUIT_SYM = ['♣', '♦', '♥', '♠'];
  const RANK_NAME = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
  const RANK_PLURAL = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
  const CATS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  const STREETS = ['preflop', 'flop', 'turn', 'river'];

  const cryptoObj = (typeof globalThis !== 'undefined' && globalThis.crypto) || require('crypto').webcrypto;

  /** Uniform integer in [0, n) from the system's secure random source. */
  function randInt(n) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
    const limit = Math.floor(0x100000000 / n) * n;
    const buf = new Uint32Array(1);
    let x;
    do { cryptoObj.getRandomValues(buf); x = buf[0]; } while (x >= limit);
    return x % n;
  }

  /** Random order of an array's items (Fisher–Yates). */
  function shuffle(arr, rand = randInt) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** Fast seeded generator for simulations only: returns rand(n) -> integer in [0, n). */
  function fastRand(seed) {
    let a = (seed === undefined ? randInt(0xffffffff) : seed) >>> 0;
    return function (n) {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
    };
  }

  const rankOf = (c) => c >> 2;
  const suitOf = (c) => c & 3;
  const cardStr = (c) => RANKS[c >> 2] + SUITS[c & 3];
  function parseCard(s) {
    const r = RANKS.indexOf(s[0].toUpperCase()), u = SUITS.indexOf(s[1].toLowerCase());
    if (r < 0 || u < 0) throw new Error('bad card ' + s);
    return r * 4 + u;
  }
  const parseCards = (s) => s.trim().split(/\s+/).filter(Boolean).map(parseCard);

  // ---------------------------------------------------------------- hand ranking
  // Score = category * 16^5 + up to five tie-break ranks in base 16. Higher is better. Works on 1..7 cards.
  const P = [1048576, 65536, 4096, 256, 16, 1];
  const CNT = new Int8Array(13), SC = new Int8Array(4), SM = new Int32Array(4);

  function straightHigh(mask) {
    for (let hi = 12; hi >= 4; hi--) if (((mask >> (hi - 4)) & 31) === 31) return hi;
    return (mask & 0x100f) === 0x100f ? 3 : -1; // A-2-3-4-5
  }
  function kick(mask, n, idx) {
    let v = 0;
    for (let r = 12; r >= 0 && n > 0; r--) if (mask & (1 << r)) { v += r * P[idx++]; n--; }
    return v;
  }

  function evaluate(cards) {
    CNT.fill(0); SC.fill(0); SM.fill(0);
    let mask = 0;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i], r = c >> 2, s = c & 3;
      CNT[r]++; SC[s]++; SM[s] |= 1 << r; mask |= 1 << r;
    }
    let flush = -1;
    for (let s = 0; s < 4; s++) if (SC[s] >= 5) flush = s;
    if (flush >= 0) {
      const sf = straightHigh(SM[flush]);
      if (sf >= 0) return 8 * P[0] + sf * P[1];
    }
    let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) {
      const n = CNT[r];
      if (n === 4) quad = r;
      else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
      else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
    }
    if (quad >= 0) return 7 * P[0] + quad * P[1] + kick(mask & ~(1 << quad), 1, 2);
    if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * P[0] + t1 * P[1] + Math.max(t2, p1) * P[2];
    if (flush >= 0) return 5 * P[0] + kick(SM[flush], 5, 1);
    const st = straightHigh(mask);
    if (st >= 0) return 4 * P[0] + st * P[1];
    if (t1 >= 0) return 3 * P[0] + t1 * P[1] + kick(mask & ~(1 << t1), 2, 2);
    if (p2 >= 0) return 2 * P[0] + p1 * P[1] + p2 * P[2] + kick(mask & ~(1 << p1) & ~(1 << p2), 1, 3);
    if (p1 >= 0) return 1 * P[0] + p1 * P[1] + kick(mask & ~(1 << p1), 3, 2);
    return kick(mask, 5, 1);
  }

  const category = (score) => Math.floor(score / P[0]);

  /** Plain-English name of a hand score, e.g. "Two pair, Kings and Sevens". */
  function handName(score) {
    const cat = category(score);
    const a = (score >> 16) & 15, b = (score >> 12) & 15;
    switch (cat) {
      case 0: return `${RANK_NAME[a]} high`;
      case 1: return `Pair of ${RANK_PLURAL[a]}`;
      case 2: return `Two pair, ${RANK_PLURAL[a]} and ${RANK_PLURAL[b]}`;
      case 3: return `Three of a kind, ${RANK_PLURAL[a]}`;
      case 4: return `Straight, ${RANK_NAME[a]} high`;
      case 5: return `Flush, ${RANK_NAME[a]} high`;
      case 6: return `Full house, ${RANK_PLURAL[a]} full of ${RANK_PLURAL[b]}`;
      case 7: return `Four of a kind, ${RANK_PLURAL[a]}`;
      default: return a === 12 ? 'Royal flush' : `Straight flush, ${RANK_NAME[a]} high`;
    }
  }

  // ---------------------------------------------------------------- the table
  /** players: [{ name, human, style }]. Everyone starts with `stack` chips. Blinds stay fixed (a cash game). */
  function newTable({ players, stack = 200, sb = 1, bb = 2, level = 'medium' }) {
    if (!Array.isArray(players) || players.length < 2 || players.length > 9) throw new RangeError('2 to 9 players');
    return {
      v: 1, sb, bb, level, startStack: stack, button: -1, handNo: 0, hand: null,
      seats: players.map((p) => ({ name: String(p.name), human: !!p.human, style: p.style || null, stack, rebuys: 0 })),
      reads: { faced: 0, folded: 0, hands: 0, vpip: 0 }, // what the computer players notice about you
      stats: players.map(() => ({ hands: 0, played: 0, raised: 0 })), // everyone's habits, as an online stats tracker would see them
    };
  }

  function nextSeat(t, from, ok) {
    const n = t.seats.length;
    for (let k = 1; k <= n; k++) { const s = (from + k) % n; if (ok(s)) return s; }
    return -1;
  }
  const canAct = (h, i) => !h.ps[i].folded && !h.ps[i].allIn;

  function startHand(t, rand = randInt) {
    if (t.hand && !t.hand.done) throw new Error('hand in progress');
    for (const s of t.seats) if (!s.human && s.stack < t.bb) { s.stack = t.startStack; s.rebuys++; }
    const live = t.seats.map((s, i) => (s.stack > 0 ? i : -1)).filter((i) => i >= 0);
    if (live.length < 2) throw new Error('not enough players with chips');
    t.button = t.button < 0 || t.seats[t.button] === undefined ? live[rand(live.length)] : nextSeat(t, t.button, (i) => t.seats[i].stack > 0);
    const h = {
      street: 'preflop', board: [], deck: shuffle([...Array(52).keys()], rand),
      ps: t.seats.map((s) => ({ hole: [], folded: s.stack <= 0, out: s.stack <= 0, allIn: false, bet: 0, total: 0, acted: false, actedAt: null, start: s.stack })),
      currentBet: 0, minRaise: t.bb, toAct: -1, actions: [], raises: 0, preflopRaiser: -1, lastAggressor: -1,
      sbSeat: -1, bbSeat: -1, done: false, result: null, runout: false, decisions: [],
    };
    t.hand = h;
    const alive = (i) => !h.ps[i].out;
    if (live.length === 2) { h.sbSeat = t.button; h.bbSeat = nextSeat(t, t.button, alive); }
    else { h.sbSeat = nextSeat(t, t.button, alive); h.bbSeat = nextSeat(t, h.sbSeat, alive); }
    put(t, h.sbSeat, Math.min(t.sb, t.seats[h.sbSeat].stack));
    put(t, h.bbSeat, Math.min(t.bb, t.seats[h.bbSeat].stack));
    h.currentBet = t.bb;
    for (let round = 0; round < 2; round++) {
      let s = h.sbSeat;
      for (let k = 0; k < live.length; k++) { h.ps[s].hole.push(h.deck.pop()); s = nextSeat(t, s, alive); }
    }
    h.toAct = nextSeat(t, h.bbSeat, (i) => canAct(h, i));
    t.reads.hands++;
    ensureStats(t);
    h.ps.forEach((p, i) => { if (!p.out) t.stats[i].hands++; });
    if (h.toAct < 0 || roundComplete(h)) advanceStreet(t);
    return h;
  }

  function put(t, i, amt) {
    const h = t.hand, p = h.ps[i], s = t.seats[i];
    amt = Math.max(0, Math.min(amt, s.stack));
    s.stack -= amt; p.bet += amt; p.total += amt;
    if (s.stack === 0) p.allIn = true;
    return amt;
  }

  const potTotal = (h) => h.ps.reduce((a, p) => a + p.total, 0);

  /** What the player to act may do. */
  function legal(t) {
    const h = t.hand, i = h.toAct, p = h.ps[i], stack = t.seats[i].stack;
    const toCall = Math.max(0, h.currentBet - p.bet);
    const others = h.ps.some((q, j) => j !== i && canAct(h, j));
    let minTo = h.currentBet === 0 ? t.bb : h.currentBet + h.minRaise;
    const maxTo = p.bet + stack;
    if (minTo > maxTo) minTo = maxTo;
    // An all-in that is less than a full raise doesn't reopen the betting: if you've already acted
    // and face less than a full raise since then, you may only call or fold.
    const reopened = p.actedAt == null || h.currentBet - p.actedAt >= h.minRaise;
    return {
      seat: i, toCall, callAmt: Math.min(toCall, stack), canCheck: toCall === 0,
      canRaise: stack > toCall && others && reopened, minTo, maxTo, pot: potTotal(h), currentBet: h.currentBet,
      isBet: h.currentBet === 0, myBet: p.bet, stack,
    };
  }

  /** Make the player to act do something: {type:'fold'|'check'|'call'|'raise', to}. `to` = their total bet this round. */
  function act(t, a) {
    const h = t.hand;
    if (!h || h.done) throw new Error('no hand in progress');
    const i = h.toAct, p = h.ps[i], L = legal(t);
    let type = a.type;
    if (type === 'check' && !L.canCheck) type = 'call';
    if (type === 'call' && L.toCall === 0) type = 'check';
    if (type === 'raise' && !L.canRaise) type = L.canCheck ? 'check' : 'call';
    const potBefore = L.pot, betBefore = h.currentBet;
    let rec = { seat: i, street: h.street, type, to: 0, put: 0, toCall: L.toCall, potBefore, allIn: false };

    if (type === 'fold') {
      p.folded = true;
    } else if (type === 'call') {
      rec.put = put(t, i, L.callAmt);
    } else if (type === 'raise') {
      let to = Math.round(Number(a.to) || 0);
      to = Math.max(L.minTo, Math.min(to, L.maxTo));
      rec.put = put(t, i, to - p.bet);
      const size = p.bet - h.currentBet;
      if (size >= h.minRaise) h.minRaise = size;
      if (p.bet > h.currentBet) {
        h.currentBet = p.bet;
        h.ps.forEach((q, j) => { if (j !== i) q.acted = false; });
        h.raises++;
        h.lastAggressor = i;
        if (h.street === 'preflop') h.preflopRaiser = i;
        rec.type = betBefore === 0 ? 'bet' : 'raise';
      } else rec.type = 'call'; // an all-in for less than a call
    }
    p.acted = true;
    p.actedAt = h.currentBet;
    rec.to = p.bet;
    rec.allIn = p.allIn;
    h.actions.push(rec);

    // everyone's habits before the flop: how often they play a hand, and how often they raise
    if (h.street === 'preflop' && t.stats && t.stats[i]) {
      const st = t.stats[i];
      if ((type === 'call' || rec.type === 'raise' || rec.type === 'bet') && !h.ps[i].playedCounted) { h.ps[i].playedCounted = true; st.played++; }
      if ((rec.type === 'raise' || rec.type === 'bet') && !h.ps[i].raisedCounted) { h.ps[i].raisedCounted = true; st.raised++; }
    }
    // what the computer players notice about the human
    if (t.seats[i].human) {
      if (h.street !== 'preflop' && L.toCall > 0) { t.reads.faced++; if (type === 'fold') t.reads.folded++; }
      if (h.street === 'preflop' && (type === 'call' || rec.type === 'raise' || rec.type === 'bet') && !h.ps[i].vpipCounted) {
        h.ps[i].vpipCounted = true; t.reads.vpip++;
      }
    }
    advance(t, i);
    return rec;
  }

  function roundComplete(h) {
    const actors = h.ps.map((p, j) => j).filter((j) => canAct(h, j));
    if (actors.length === 0) return true;
    if (actors.length === 1) {
      const p = h.ps[actors[0]];
      return p.bet >= h.currentBet && (p.acted || h.ps.every((q, j) => j === actors[0] || q.folded || q.bet <= p.bet));
    }
    return actors.every((j) => h.ps[j].acted && h.ps[j].bet === h.currentBet);
  }

  function advance(t, from) {
    const h = t.hand;
    const alive = h.ps.map((p, j) => j).filter((j) => !h.ps[j].folded);
    if (alive.length === 1) return finish(t, alive[0]);
    if (roundComplete(h)) return advanceStreet(t);
    h.toAct = nextSeat(t, from, (j) => canAct(h, j) && (!h.ps[j].acted || h.ps[j].bet < h.currentBet));
  }

  function advanceStreet(t) {
    const h = t.hand;
    for (;;) {
      h.ps.forEach((p) => { p.bet = 0; p.acted = false; p.actedAt = null; });
      h.currentBet = 0; h.minRaise = t.bb;
      const k = STREETS.indexOf(h.street);
      if (k === 3) return showdown(t);
      h.deck.pop(); // burn
      const n = k === 0 ? 3 : 1;
      for (let j = 0; j < n; j++) h.board.push(h.deck.pop());
      h.street = STREETS[k + 1];
      const actors = h.ps.filter((p, j) => canAct(h, j)).length;
      if (actors >= 2) {
        h.toAct = nextSeat(t, t.button, (j) => canAct(h, j));
        return;
      }
      h.runout = true; // everyone left is all in: deal the rest
    }
  }

  function refundUncalled(t) {
    const h = t.hand;
    let top = -1;
    h.ps.forEach((p, j) => { if (top < 0 || p.total > h.ps[top].total) top = j; });
    const second = Math.max(0, ...h.ps.filter((p, j) => j !== top).map((p) => p.total));
    const extra = h.ps[top].total - second;
    if (extra > 0) { h.ps[top].total -= extra; t.seats[top].stack += extra; h.refund = { seat: top, amount: extra }; }
  }

  function finish(t, winner) {
    const h = t.hand;
    refundUncalled(t);
    const amount = potTotal(h);
    t.seats[winner].stack += amount;
    h.result = { showdown: false, pots: [{ amount, winners: [winner], hand: null }], won: { [winner]: amount }, hands: {} };
    endHand(t);
  }

  /** Split the money into a main pot and side pots by how much each player put in. */
  function buildPots(h) {
    const levels = [...new Set(h.ps.filter((p) => !p.folded).map((p) => p.total))].sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const L of levels) {
      const amount = h.ps.reduce((a, p) => a + Math.max(0, Math.min(p.total, L) - Math.min(p.total, prev)), 0);
      const eligible = h.ps.map((p, j) => j).filter((j) => !h.ps[j].folded && h.ps[j].total >= L);
      if (amount > 0) pots.push({ amount, eligible });
      prev = L;
    }
    return pots;
  }

  function showdown(t) {
    const h = t.hand;
    refundUncalled(t);
    const scores = {}, hands = {};
    h.ps.forEach((p, j) => {
      if (!p.folded) { scores[j] = evaluate(p.hole.concat(h.board)); hands[j] = handName(scores[j]); }
    });
    const won = {};
    const pots = buildPots(h).map((pot) => {
      const best = Math.max(...pot.eligible.map((j) => scores[j]));
      // winners in seat order starting left of the button (they get any odd chip)
      const order = [];
      let s = t.button;
      for (let k = 0; k < t.seats.length; k++) { s = (s + 1) % t.seats.length; if (pot.eligible.includes(s) && scores[s] === best) order.push(s); }
      const share = Math.floor(pot.amount / order.length);
      let odd = pot.amount - share * order.length;
      for (const w of order) {
        const amt = share + (odd > 0 ? 1 : 0);
        if (odd > 0) odd--;
        t.seats[w].stack += amt;
        won[w] = (won[w] || 0) + amt;
      }
      return { amount: pot.amount, winners: order, hand: handName(best), eligible: pot.eligible };
    });
    h.result = { showdown: true, pots, won, hands };
    endHand(t);
  }

  function endHand(t) {
    const h = t.hand;
    h.done = true;
    h.toAct = -1;
    h.result.net = h.ps.map((p, j) => t.seats[j].stack - p.start);
    t.handNo++;
  }

  /** Seat labels for teaching: who acts after you before the flop decides how many hands you can play. */
  function position(t, seat) {
    const h = t.hand;
    const live = t.seats.map((s, i) => i).filter((i) => !h.ps[i].out);
    const order = [];
    let s = h.bbSeat;
    for (let k = 0; k < live.length; k++) { s = nextSeat(t, s, (i) => !h.ps[i].out); order.push(s); }
    // order = preflop acting order, ending with the big blind
    const behind = order.length - 1 - order.indexOf(seat);
    let label, group;
    if (live.length === 2) { label = seat === t.button ? 'Button' : 'Big blind'; group = seat === t.button ? 'late' : 'blind'; }
    else if (seat === t.button) { label = 'Button'; group = 'late'; }
    else if (seat === h.sbSeat) { label = 'Small blind'; group = 'blind'; }
    else if (seat === h.bbSeat) { label = 'Big blind'; group = 'blind'; }
    else if (behind === 3) { label = 'Cutoff'; group = 'late'; }
    else if (behind === 4 || (behind === 5 && live.length > 6)) { label = 'Middle'; group = 'middle'; }
    else { label = 'Early'; group = 'early'; }
    return { label, group, behind, players: live.length, headsUp: live.length === 2 };
  }

  /** Tables saved before stats existed get a fresh, empty set. */
  function ensureStats(t) {
    const ok = Array.isArray(t.stats) && t.stats.length === t.seats.length &&
      t.stats.every((x) => x && [x.hands, x.played, x.raised].every((v) => Number.isInteger(v) && v >= 0));
    if (!ok) t.stats = t.seats.map(() => ({ hands: 0, played: 0, raised: 0 }));
    return t.stats;
  }

  function isValidTable(t) {
    return !!(t && t.v === 1 && Array.isArray(t.seats) && t.seats.length >= 2 && t.seats.length <= 9 &&
      t.seats.every((s) => typeof s.stack === 'number' && s.stack >= 0 && typeof s.name === 'string') &&
      t.seats.filter((s) => s.human).length === 1 && typeof t.bb === 'number' &&
      (t.hand === null || (t.hand && Array.isArray(t.hand.ps) && t.hand.ps.length === t.seats.length && Array.isArray(t.hand.deck))));
  }

  const api = {
    RANKS, SUITS, SUIT_SYM, RANK_NAME, RANK_PLURAL, CATS, STREETS,
    randInt, shuffle, fastRand, rankOf, suitOf, cardStr, parseCard, parseCards,
    evaluate, category, handName, straightHigh,
    newTable, startHand, legal, act, potTotal, buildPots, position, nextSeat, isValidTable, ensureStats,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HE = api;
})(this);
