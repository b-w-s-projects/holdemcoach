/* Hold'em Coach — lessons, drills and progress. Pure: no page code. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.HE;
  const B = node ? require('./brain.js') : root.HB;
  const C = E.parseCards;

  // ================================================================ lessons
  const LESSONS = [
    {
      id: 'basics', title: 'How a hand works', sub: 'The flow of a hand and what beats what', drill: 'showdown',
      sections: [
        { h: 'The flow', p: [
          'Everyone gets two private cards. Five shared cards come out in the middle, in three steps: the flop (3 cards), the turn (1) and the river (1).',
          'There is a round of betting before the flop and after each step. Your hand is the best five cards out of your two plus the five shared ones.',
          'Two players post forced bets before the cards are dealt: the small blind and the big blind. They give everyone something to play for. The dealer button moves one seat to the left every hand.',
        ] },
        { h: 'Your choices', list: [
          'Fold: give up the hand.',
          'Check: pass without betting (only when there\'s nothing for you to call).',
          'Call: match the current bet.',
          'Bet or raise: put in more and make others match it.',
        ] },
        { h: 'What beats what (best first)', list: [
          'Straight flush: five in a row, all one suit.',
          'Four of a kind.',
          'Full house: three of a kind plus a pair.',
          'Flush: any five of one suit.',
          'Straight: five in a row (Ace can be high or low).',
          'Three of a kind.',
          'Two pair.',
          'One pair.',
          'High card.',
        ] },
        { h: 'Ties', p: ['If two players have the same kind of hand, the higher cards win, then the side cards ("kickers"). If the best five cards are exactly equal, the pot is split.'] },
      ],
      takeaways: ['A flush beats a straight; a full house beats a flush.', 'Kickers break ties between equal pairs.', 'You use your best five of seven cards, which can be all five on the board.'],
    },
    {
      id: 'starting', title: 'Starting hands & your seat', sub: 'Which hands to play, and which to fold', drill: 'preflop',
      sections: [
        { h: 'Most hands are folds', p: [
          'The biggest leak for new players is playing too many hands. Good players fold about three hands out of four before the flop.',
          'Hands like Jack-Two or Nine-Four look playable because of one big card, but when they make a pair, someone often has the same pair with a better kicker.',
        ] },
        { h: 'Your seat matters', p: [
          'Players who act after you get to see what you did. The earlier you act, the more players can wake up with a better hand, so you need stronger cards.',
          'Early seats: play only your best hands: about the top 13% at a full table, or 19% with six players. The cutoff and button (the last seats to act) can play much wider: about the top 29% and 46%.',
          'The button is the best seat at the table: after the flop you act last on every round.',
        ] },
        { h: 'Hand groups', list: [
          'Premium (top 5%, raise from any seat): pairs from AA down to 88, Ace-King, and suited Ace-Queen and Ace-Jack.',
          'Strong (play from any seat): 77 and 66, Ace-Queen, Ace-Jack, King-Queen, and suited A10, A9, KJ, K10, QJ, Q10 and J10.',
          'Playable (late seats, and the better ones from middle seats): 55 and 44, the other suited Aces, unsuited Ace-Ten to Ace-Eight, unsuited KJ, K10, QJ, Q10 and J10, K9 either way, plus suited K8, K7, K6, Q9, Q8, J9, J8, 10-9, 10-8 and 9-8.',
          'Marginal (late seats only): 33 and 22, unsuited A7 to A3, K8 to K6, Q9, Q8, J9, J8 and 10-9, plus the rest of the suited Kings and suited Q7 to Q4, J7, 10-7, 9-7, 8-7, 7-6 and 6-5.',
          'Weak (fold): everything else, which is more than half of all hands (58%). Low unsuited cards and big gaps, like J2, 9-4 or Q3. The one exception: when everyone folds to you on the button, a few of the better ones are worth a raise.',
        ] },
        { h: 'Raise or fold, don\'t just call', p: [
          'When nobody has raised yet and you want to play, raise (about 2.5 times the big blind). Raising can win the pot right away, and it shows strength.',
          'When someone else has raised, play tighter. Re-raise your very best hands, call with good ones, and fold the rest.',
          'But a raise isn\'t proof of a good hand. Players raise far more hands from the cutoff and button than from early seats, and loose players raise lots of weak hands. The wider they raise, the more hands you can call or re-raise with.',
          'From the big blind you already have money in, so you get a good price. Call a raise there with more hands than from any other seat.',
        ] },
      ],
      takeaways: ['Fold most hands, especially from early seats.', 'Play more hands from the button and cutoff.', 'If you\'re first in, raise rather than call.'],
    },
    {
      id: 'board', title: 'Reading the board', sub: 'What you have, what you could make, and counting outs', drill: 'outs',
      sections: [
        { h: 'Made hands', p: [
          'Top pair means you paired the highest card on the board. Your other card (the kicker) matters: Ace-King on a King-high board is much better than King-Four.',
          'An overpair is a pocket pair bigger than every card on the board. A set is a pocket pair that hit a third card. Sets are strong and well hidden.',
        ] },
        { h: 'Draws', p: [
          'A draw is a hand that needs one more card. A flush draw has four cards of a suit; an open-ended straight draw has four in a row that can finish at either end.',
          'An inside straight draw ("gutshot") needs one exact rank in the middle, so it hits far less often.',
        ] },
        { h: 'Outs', p: [
          'Outs are the cards left in the deck that complete your hand. A flush draw has 9 outs (13 of the suit minus the 4 you can see). An open-ended straight draw has 8. A gutshot has 4.',
          'In these drills we count only the cards that give you a straight or a flush.',
        ] },
        { h: 'The rule of 2 and 4', p: [
          'Multiply your outs by 2 to get roughly your chance of hitting on the next card. On the flop, if you\'ll see both the turn and the river, multiply by 4.',
          'Flush draw on the flop: 9 × 4 = about 36% by the river, or 9 × 2 = about 18% on the next card.',
        ] },
        { h: 'Board texture', p: [
          'A "dry" board like K-7-2 in three suits has few draws. A "wet" board like 9-8-7 with two hearts has lots of draws, so strong hands should bet to make the draws pay.',
        ] },
      ],
      takeaways: ['Flush draw = 9 outs, open-ended straight = 8, gutshot = 4.', 'Outs × 2 ≈ your chance on the next card.', 'Kickers decide most top-pair battles.'],
    },
    {
      id: 'odds', title: 'Pot odds: should I call?', sub: 'The one bit of math that matters most', drill: 'odds',
      sections: [
        { h: 'The idea', p: [
          'When you call, you\'re buying a chance to win the pot. If the price is lower than your chance of winning, calling makes money in the long run, even when you lose this hand.',
        ] },
        { h: 'Working it out', p: [
          'Divide what you have to call by the total pot after you call. That\'s the share of the time you need to win.',
          'Example: the pot is $60 and someone bets $20. The pot is now $80, and you call $20 to win it, so the total is $100. $20 ÷ $100 = 20%. You need to win at least 20% of the time.',
        ] },
        { h: 'Putting it together', p: [
          'With a flush draw on the turn (9 outs), your chance on the river is about 9 × 2 = 18%. If you need 20%, it\'s a fold. If they bet small and you need 15%, it\'s a call.',
          'Bigger bets need a stronger hand to call. A half-pot bet asks you to win 25% of the time; a full pot bet asks for 33%.',
        ] },
        { h: 'Extra money later', p: [
          'If you hit, you can often win more chips on later bets ("implied odds"). That lets you call a little lighter with draws when everyone still has lots of chips. It doesn\'t help on the river: there are no more cards.',
        ] },
      ],
      takeaways: ['Need = call ÷ (pot after you call).', 'Half-pot bet → you need 25%. Pot-size bet → 33%.', 'Call when your chance beats what you need.'],
    },
    {
      id: 'value', title: 'When to bet strong', sub: 'Making your good hands pay', drill: 'value',
      sections: [
        { h: 'Bet for value', p: [
          'A value bet is one that worse hands will call. If you probably have the best hand, betting makes you the most money. Checking lets everyone see free cards and gives you nothing.',
          'New players often check good hands, scared of scaring people away. Most of the time, bet.',
        ] },
        { h: 'Protect your hand', p: [
          'On wet boards (lots of draws), bet with your strong hands so the draws pay to chase. A bet of about two thirds of the pot makes most draws pay too much.',
        ] },
        { h: 'Sizing', list: [
          'Dry board, good hand: about half the pot.',
          'Wet board, good hand: about two thirds to the full pot.',
          'Before the flop: raise to about 2.5× the big blind when you\'re first in. If players have just called, raise to about 3×, plus one more big blind for each caller.',
        ] },
        { h: 'When to slow down', p: [
          'Against many players, you need a stronger hand to bet, because someone is more likely to have you beat.',
          'When a quiet, careful player suddenly raises big, your one pair is often no good. Be willing to fold.',
        ] },
      ],
      takeaways: ['Probably best? Bet.', 'Bet bigger on wet boards.', 'One pair is worth less against lots of players or a big raise.'],
    },
    {
      id: 'bluff', title: 'Bluffing', sub: 'When a bluff works, and when it doesn\'t', drill: 'bluff',
      sections: [
        { h: 'What a bluff needs', p: ['A bluff works only if your opponents fold often enough. Pick spots where folding is likely.'] },
        { h: 'Good bluffing spots', list: [
          'Few opponents: one is best, two at most.',
          'You raised before the flop and the flop is dry, like A-7-2 or K-8-3. It probably missed them (a "continuation bet").',
          'You have a draw: a semi-bluff wins if they fold, and you can still hit if they call.',
          'Your opponent is careful and folds a lot.',
          'Stealing the blinds from the button or cutoff when everyone folds to you.',
        ] },
        { h: 'Bad bluffing spots', list: [
          'Three or more opponents: someone usually has something.',
          'Against players who call everything. Bet your good hands against them instead.',
          'When you\'ve just been caught bluffing and the table is watching.',
          'When a player is nearly out of chips, because a cheap call is easy for them.',
          'Wet boards where people are calling with draws.',
        ] },
        { h: 'Keep it honest', p: ['Most of your bets should be with good hands. Bluff now and then so people can\'t read you, but don\'t make it your main plan.'] },
      ],
      takeaways: ['Bluff one or two players, not a crowd.', 'Semi-bluff with draws.', 'Never bluff a player who calls everything.'],
    },
    {
      id: 'reads', title: 'Reading players', sub: 'Spot the four player types and beat each one', drill: 'reads',
      sections: [
        { h: 'Two questions', p: ['How many hands do they play: few (tight) or lots (loose)? And when they play, do they mostly call (passive) or bet and raise (aggressive)?'] },
        { h: 'The four types', list: [
          'Rock (tight & cautious): plays few hands. Steal their blinds, but fold when they bet big.',
          'Caller (calls too much): plays lots of hands and calls everything. Never bluff them; bet your good hands bigger.',
          'Wild (loose & aggressive): bets everything. Let them bluff, and call them down with decent hands.',
          'Solid (tight & aggressive): good hands, played hard. Respect them, and copy them.',
        ] },
        { h: 'No faces? Read habits', p: ['Online, and against the computer, there\'s no body language to read. Good players read habits instead: how often someone plays a hand, and how often they raise. A solid player plays about 20–25% of hands. Someone who raises half their hands is raising plenty of junk, so call and re-raise them more. Someone who raises once an hour has a real hand.'] },
        { h: 'In this game', p: ['With coaching on, each computer player shows a style tag. The menu\'s Player types page also shows how often each player plays and raises. Watch the numbers and see whether you can spot the type before you look.'] },
      ],
      takeaways: ['Tight or loose? Passive or aggressive?', 'No tells online: watch how often they raise.', 'Bet for value against Callers, bluff Rocks.', 'Copy the Solid style: few hands, played hard.'],
    },
  ];

  // ================================================================ drills
  const shuffleR = (a, rand) => E.shuffle(a, rand);
  const cardsTxt = (cs) => cs.map(E.cardStr).join(' ');

  function drawHand(rand, used = new Set()) {
    let c;
    do { c = rand(52); } while (used.has(c));
    used.add(c);
    return c;
  }
  function deal(rand, n, used) { const out = []; for (let i = 0; i < n; i++) out.push(drawHand(rand, used)); return out; }

  function showdownQ(rand) {
    for (let tries = 0; ; tries++) {
      const used = new Set();
      const board = deal(rand, 5, used), a = deal(rand, 2, used), b = deal(rand, 2, used);
      const sa = E.evaluate(a.concat(board)), sb = E.evaluate(b.concat(board));
      const ca = E.category(sa), cb = E.category(sb);
      if (tries < 40 && (Math.abs(ca - cb) > 1 || (ca === 0 && cb === 0))) continue;
      const ans = sa > sb ? 'a' : sb > sa ? 'b' : 'split';
      return {
        kind: 'showdown', prompt: 'Which hand wins?', board, hands: [{ label: 'Hand A', cards: a }, { label: 'Hand B', cards: b }],
        choices: [{ key: 'a', label: 'Hand A' }, { key: 'b', label: 'Hand B' }, { key: 'split', label: 'Split pot' }],
        answer: ans, accept: [],
        explain: `Hand A: ${E.handName(sa)}. Hand B: ${E.handName(sb)}. ${ans === 'split' ? 'Their best five cards are equal, so they split the pot.' : `${ans === 'a' ? 'Hand A' : 'Hand B'} wins.`}`,
      };
    }
  }

  function preflopQ(rand) {
    for (;;) {
      const players = 6;
      const t = E.newTable({ players: Array.from({ length: players }, (_, i) => ({ name: i === 0 ? 'You' : B.NAMES[i], human: i === 0, style: 'tag' })) });
      t.button = rand(players) - 1;
      if (t.button < 0) t.button = players - 1;
      E.startHand(t, rand);
      const h = t.hand;
      const facing = rand(100) < 40;
      // everyone before you folds, or one of them raises
      const before = [];
      for (let s = h.toAct, k = 0; s !== 0 && k < players; s = E.nextSeat(t, s, () => true), k++) before.push(s);
      if (!before.length && facing) continue;
      const raiser = facing ? before[rand(before.length)] : -1;
      let ok = true;
      while (h.toAct !== 0 && !h.done) {
        if (h.toAct === raiser) E.act(t, { type: 'raise', to: t.bb * 2.5 });
        else E.act(t, { type: 'fold' });
      }
      if (h.done) ok = false;
      if (!ok) continue;
      // pick a hand: half the time any hand, half the time from the better half of hands
      let a, b;
      for (;;) {
        const used = new Set(h.ps.slice(1).flatMap((p) => p.hole).concat(h.board));
        a = drawHand(rand, used); b = drawHand(rand, used);
        if (rand(2) === 0 || B.pct(a, b) <= 0.5) break;
      }
      h.ps[0].hole = [a, b];
      const plan = B.preflopPlan(t, 0);
      const L = plan.L;
      const pos = plan.position;
      const choices = L.toCall > t.bb || facing
        ? [{ key: 'fold', label: 'Fold' }, { key: 'call', label: 'Call' }, { key: 'raise', label: 'Re-raise' }]
        : L.canCheck ? [{ key: 'check', label: 'Check' }, { key: 'raise', label: 'Raise' }]
        : [{ key: 'fold', label: 'Fold' }, { key: 'call', label: 'Just call' }, { key: 'raise', label: 'Raise' }];
      const situation = facing ? `${t.seats[raiser].name} raised to $${t.bb * 2.5} and everyone else folded to you.` : 'Everyone before you folded.';
      return {
        kind: 'preflop', prompt: 'What do you do?', hole: [a, b],
        detail: `6 players. You're in ${B.seatPhrase(pos.label)}. ${situation}`,
        choices, answer: plan.action, accept: plan.ok,
        explain: `${plan.code} is ${plan.tier.label.toLowerCase()} (${B.rankText(plan.code)}). ${plan.note ? plan.note + ' ' : ''}${plan.rule} ${plan.why}`,
      };
    }
  }

  function drawSpot(rand, street) {
    for (;;) {
      const used = new Set();
      const hole = deal(rand, 2, used), board = deal(rand, street === 'turn' ? 4 : 3, used);
      const d = B.describe(hole, board);
      if (d.outs >= 4 && d.cat <= 1 && (d.draws.flush || d.draws.straight)) return { hole, board, d };
    }
  }

  function outsQ(rand) {
    const { hole, board, d } = drawSpot(rand, rand(3) === 0 ? 'turn' : 'flop');
    const pool = [4, 8, 9, 12, 15];
    const choices = new Set([d.outs]);
    for (const x of shuffleR(pool, rand)) if (choices.size < 4) choices.add(x);
    while (choices.size < 4) choices.add(d.outs + choices.size * 2 + 1);
    const opts = [...choices].sort((x, y) => x - y);
    const what = [d.draws.flush && 'a flush draw (9 outs)', d.draws.straight === 'open' && 'an open-ended straight draw (8 outs)', d.draws.straight === 'gutshot' && 'an inside straight draw (4 outs)'].filter(Boolean);
    const cards = board.length === 3 ? 'two cards to come' : 'one card to come';
    const exact = Math.round(B.hitChance(d.outs, board.length) * 100);
    const chance = board.length === 3 ? `${exact}% (rule of 4: ${d.outs} × 4 ≈ ${d.outs * 4}%)` : `${exact}% (rule of 2: ${d.outs} × 2 ≈ ${d.outs * 2}%)`;
    return {
      kind: 'outs', prompt: 'How many outs do you have to a straight or flush?', hole, board,
      choices: opts.map((n) => ({ key: String(n), label: String(n) })), answer: String(d.outs), accept: [],
      explain: `You have ${what.join(' and ')}${what.length > 1 ? '. Some cards complete both, so they only count once' : ''}: ${d.outs} outs in total. With ${cards}, your chance to hit is ${chance}.`,
    };
  }

  function oddsQ(rand) {
    for (;;) {
      const street = rand(2) ? 'turn' : 'flop';
      const { hole, board, d } = drawSpot(rand, street);
      const pot = 20 + rand(11) * 10;
      const frac = [1 / 3, 1 / 2, 2 / 3, 1][rand(4)];
      const bet = Math.max(5, Math.round((pot * frac) / 5) * 5);
      const need = bet / (pot + 2 * bet);
      const unseen = street === 'turn' ? 46 : 47;
      const chance = d.outs / unseen;
      if (Math.abs(chance - need) < 0.025) continue;
      const ans = chance >= need ? 'call' : 'fold';
      const pc = (x) => Math.round(x * 100) + '%';
      return {
        kind: 'odds', prompt: 'Call or fold?', hole, board,
        detail: `The pot has $${pot}. Your one opponent bets $${bet} and you'll only look at the next card. You have ${d.outs} outs.`,
        choices: [{ key: 'fold', label: 'Fold' }, { key: 'call', label: 'Call' }], answer: ans, accept: [],
        explain: `You call $${bet} to win $${pot + bet}, so the total is $${pot + 2 * bet}: you need ${pc(need)}. Your chance on the next card is ${d.outs} of ${unseen} unseen cards ≈ ${pc(chance)} (rule of 2: ${d.outs * 2}%). ${ans === 'call' ? 'The price is right: call.' : 'Too expensive: fold.'}`,
      };
    }
  }

  // Hand-written spots. cards are written like "As Kd".
  const VALUE = [
    { hole: 'As Kd', board: 'Kc 7d 2s', detail: 'One opponent checks to you.', choices: ['check', 'bet'], answer: 'bet', explain: 'Top pair with the best kicker on a dry board. Worse Kings, Sevens and pocket pairs will call. Bet about half the pot.' },
    { hole: '7h 7c', board: '7s Kd 2c', detail: 'Two opponents check to you.', choices: ['check', 'bet'], answer: 'bet', accept: ['check'], explain: 'A set is a monster. Anyone with a King will happily call. Betting builds the pot. Checking once to trap is OK, but betting is usually better.' },
    { hole: 'Qh Jh', board: 'Ad Kc 4s', detail: 'Three opponents check to you.', choices: ['check', 'bet'], answer: 'check', explain: 'You only have an inside straight draw. Bluffing three players rarely works because someone usually has an Ace or a King. Take the free card.' },
    { hole: '9c 9d', board: 'Ks Qs Jd', detail: 'Three opponents check to you.', choices: ['check', 'bet'], answer: 'check', explain: 'Every card on the board is higher than your Nines, and the board is full of straight and flush draws. Against three players, your hand is weak. Check.' },
    { hole: 'Ah Qh', board: 'Ac 9d 5s 3c 2h', detail: 'River. Your opponent called your bets on the flop and turn, and now checks.', choices: ['check', 'bet'], answer: 'bet', accept: ['check'], explain: 'They called twice, often with a weaker Ace or a Nine. Top pair with a Queen kicker is usually best: make a medium value bet.' },
    { hole: 'Kd Kh', board: 'Ac 8s 3d', detail: 'The player who raised before the flop bets half the pot.', choices: ['fold', 'call', 'raise'], answer: 'call', explain: 'The Ace hurts: raisers often hold an Ace. Your Kings are still good often enough to call, but raising only gets called by hands that beat you.' },
    { hole: 'Ah 5h', board: 'Kh 9h 2c 7h', detail: 'One opponent bets half the pot.', choices: ['fold', 'call', 'raise'], answer: 'raise', explain: 'You have the best possible flush. Raise to win as much as you can; a King with a heart or two pair will pay you.' },
    { hole: 'Tc 9c', board: '8d 7s 2h Jc', detail: 'Turn: you just made a Jack-high straight. One opponent checks.', choices: ['check', 'bet'], answer: 'bet', explain: 'You have a straight. Bet to get paid by two pair, sets and Jacks, and make anyone chasing a better hand pay to see the river.' },
    { hole: 'Ad Ac', board: '9h 8h 7c', detail: 'One opponent checks to you.', choices: ['check', 'bet'], answer: 'bet', explain: 'Aces are good now but this board is very wet: straight and flush draws everywhere. Bet about two thirds of the pot so the draws pay to chase.' },
    { hole: '5s 5d', board: 'As Kc Qd', detail: 'One opponent bets.', choices: ['fold', 'call', 'raise'], answer: 'fold', explain: 'Three big cards, and your Fives beat almost nothing that would bet here. Fold.' },
    { hole: 'Js Jc', board: '4d 4c 2h', detail: 'Two opponents check to you.', choices: ['check', 'bet'], answer: 'bet', explain: 'An overpair on a low, dry board is very likely the best hand. Bet for value; smaller pairs and Aces will call.' },
    { hole: 'Ks Qd', board: 'Kh Tc 6d 2s', detail: 'Turn. You bet the flop and got called. Your opponent checks again.', choices: ['check', 'bet'], answer: 'bet', explain: 'Top pair with a good kicker. They called the flop, so they likely have a weaker King, a Ten or a draw. Keep betting.' },
  ];

  const BLUFF = [
    { hole: 'Kh Qh', board: 'Ac 7d 2s', detail: 'You raised before the flop. One careful opponent called and now checks.', answer: 'yes', explain: 'A great spot for a small continuation bet. This dry Ace-high board misses most calling hands, and they expect you to have an Ace.' },
    { hole: '6c 5c', board: '9h 8h 2d', detail: 'Four opponents are still in. It\'s checked to you.', answer: 'no', explain: 'Four opponents is too many. On a board like this, someone has a pair or a draw and will call.' },
    { hole: 'Jd Td', board: 'Ad 8c 3s 4h 2c', detail: 'River. You missed. Your one opponent is a Caller who calls almost every bet.', answer: 'no', explain: 'Never bluff a Caller. They call with anything, so a bluff just loses more chips.' },
    { hole: 'Ah 6h', board: 'Kh 9h 3c', detail: 'One opponent checks to you on the flop.', answer: 'yes', explain: 'A semi-bluff with the best possible flush draw. They may fold now, and if they call you still have 9 outs.' },
    { hole: '8d 7d', board: '', detail: 'Everyone folds to you on the button. Only the two blinds are left.', answer: 'yes', explain: 'A blind steal. Two players who haven\'t chosen their hands yet will usually fold. Raising from the button with a playable hand prints money.' },
    { hole: '8s 7s', board: 'Kd Qc 4h', detail: 'You were caught bluffing twice in the last few hands, and the table has started calling you.', answer: 'no', explain: 'When people are calling you, stop bluffing and bet your good hands. They\'ll pay you off.' },
    { hole: 'Qc Jc', board: 'Ks 7h 2d', detail: 'Your opponent has folded to a bet 7 of the last 10 times.', answer: 'yes', explain: 'Someone who folds that much is a bluffing target. A bet here wins often enough to show a profit.' },
    { hole: '6h 5h', board: '8c 7d 2s', detail: 'You have an open-ended straight draw. Three opponents are behind you.', answer: 'no', explain: 'With three players left, a bet rarely makes everyone fold. Your draw is good, so take a free card if you can.' },
    { hole: 'Ac 2d', board: 'Kh Jh 9c', detail: 'You have nothing. The pot is $80 and your opponent has only $10 left.', answer: 'no', explain: 'With $10 left in a pot of $80, they\'ll call with almost anything. You can\'t bluff someone who\'s nearly out of chips.' },
    { hole: 'Tc 9c', board: 'Jh 5s 2c 3d', detail: 'You bet the flop as a bluff, and your opponent raised you big.', answer: 'no', explain: 'A raise means real strength, and you have almost nothing. Bluffing again usually just loses more money. Fold.' },
    { hole: 'Kd Jc', board: '8h 7h 6d', detail: 'Two opponents both called your flop bet. You have nothing.', answer: 'no', explain: 'Two callers on a board this connected usually have pairs and draws. Another bet into both of them rarely gets folds.' },
    { hole: 'As Qd', board: 'Td 6c 2s 2h', detail: 'You raised before the flop and bet the flop. One Rock called the flop and now checks.', answer: 'yes', explain: 'A cautious player who just called is often holding a medium pair or less. A second bet can make them fold, and an Ace or Queen can still win if they call.' },
  ];

  const READS = [
    { detail: 'Mia has played 8 of the last 10 hands and calls almost every bet but rarely raises. What type is she?', choices: ['rock', 'station', 'maniac', 'tag'], answer: 'station', explain: 'Loose (plays lots of hands) and passive (calls, doesn\'t raise) is a Caller. Bet your good hands for value and don\'t bluff her.' },
    { hole: 'Ac Td', board: 'Ts 8c 4d 3h 2s', detail: 'Leo has played 2 of the last 20 hands. On the river he suddenly raises your bet big. You have top pair.', choices: ['fold', 'call'], answer: 'fold', explain: 'A Rock who raises big on the river nearly always has a strong hand. Top pair isn\'t enough. Fold and save chips.' },
    { hole: 'Kc 9d', board: 'Qh 9s 4c 2d 7h', detail: 'Zoe bets or raises almost every hand, even with weak cards. She bets big on the river. You have middle pair.', choices: ['fold', 'call'], answer: 'call', explain: 'A Wild player bluffs a lot, so her big bets are often nothing. Middle pair is good enough to call.' },
    { hole: 'Ah Kc', board: 'Ks 8d 5c 3h 2s', detail: 'A Caller checks to you on the river. You have top pair, best kicker.', choices: ['check', 'bet'], answer: 'bet', explain: 'Callers call with worse hands. Bet, even a bit bigger than usual, and get paid.' },
    { hole: '7s 6s', board: 'As Kd 2s 9h Qc', detail: 'You missed your flush draw. A Caller checks to you on the river.', choices: ['check', 'bet'], answer: 'check', explain: 'Don\'t bluff a Caller. They call with any pair, and you have nothing. Check and give up.' },
    { hole: 'Qd Js', board: 'Kc 7h 2d', detail: 'A Rock calls your raise before the flop and checks this flop to you. Rocks fold a lot when they miss.', choices: ['check', 'bet'], answer: 'bet', explain: 'Rocks fold when they miss, and this King-high board misses most of their hands. A small bet often wins the pot right away.' },
    { detail: 'Which style is best for most players to copy?', choices: ['rock', 'station', 'maniac', 'tag'], answer: 'tag', explain: 'Solid (tight and aggressive): play few hands, but bet and raise when you do. It wins in almost every game.' },
    { hole: 'Ad Jc', board: '', detail: 'A Wild player raises before the flop for the third hand in a row. You\'re on the button.', choices: ['fold', 'call', 'raise'], answer: 'raise', accept: ['call'], explain: 'A Wild player raises with lots of weak hands, and Ace-Jack is well ahead of those. Re-raise (or at least call); don\'t fold.' },
    { hole: 'Kd Jc', board: '', detail: 'A Rock raises from the earliest seat.', choices: ['fold', 'call', 'raise'], answer: 'fold', explain: 'A Rock raising from early has a premium hand: big pairs or Ace-King. King-Jack is way behind. Fold.' },
    { detail: 'Two players are left: a Caller and a Rock. Who is the better player to bluff?', choices: ['station', 'rock'], answer: 'rock', explain: 'Rocks fold when they don\'t have much. Callers call. Bluff the Rock; bet your good hands against the Caller.' },
    { detail: 'A player plays almost every hand but rarely raises. What\'s the best way to beat them?', choices: ['bluffs', 'value'], answer: 'value', explain: 'Against Callers, bet your good hands and keep betting. They pay you off. Bluffs are wasted on them.' },
    { detail: 'A player raises almost every hand, even with weak cards, then often folds when someone re-raises. What type are they?', choices: ['rock', 'maniac'], answer: 'maniac', explain: 'Lots of raising with weak hands is Wild. Re-raising them with strong hands, and calling down lighter, punishes them.' },
  ];

  const CHOICE_LABEL = {
    check: 'Check', bet: 'Bet', fold: 'Fold', call: 'Call', raise: 'Raise', yes: 'Yes, bluff', no: 'No, don\'t',
    rock: 'Rock (tight & cautious)', station: 'Caller (calls too much)', maniac: 'Wild (loose & aggressive)', tag: 'Solid (tight & aggressive)',
    bluffs: 'Bluff them often', value: 'Bet good hands for value',
  };

  function fromScenario(kind, prompt, sc) {
    const choices = (sc.choices || ['yes', 'no']).map((k) => ({ key: k, label: CHOICE_LABEL[k] }));
    return {
      kind, prompt, detail: sc.detail, hole: sc.hole ? C(sc.hole) : null, board: sc.board ? C(sc.board) : [],
      choices, answer: sc.answer, accept: sc.accept || [], explain: sc.explain,
    };
  }

  const DRILLS = {
    showdown: { title: 'Which hand wins?', gen: showdownQ },
    preflop: { title: 'Play or fold?', gen: preflopQ },
    outs: { title: 'Count your outs', gen: outsQ },
    odds: { title: 'Pot odds', gen: oddsQ },
    value: { title: 'Bet or check?', pool: VALUE, prompt: 'What\'s the best play?' },
    bluff: { title: 'Good spot to bluff?', pool: BLUFF, prompt: 'Is this a good spot to bluff?' },
    reads: { title: 'Read the player', pool: READS, prompt: 'What\'s your read?' },
  };
  const DRILL_LEN = 10, PASS = 7;

  /** A fresh set of 10 questions for a drill. */
  function makeDrill(key, rand = E.randInt) {
    const d = DRILLS[key];
    if (!d) throw new Error('no drill ' + key);
    if (d.gen) return Array.from({ length: DRILL_LEN }, () => d.gen(rand));
    return shuffleR(d.pool, rand).slice(0, DRILL_LEN).map((sc) => fromScenario(key, d.prompt, sc));
  }
  const isRight = (q, key) => key === q.answer || (q.accept || []).includes(key);

  // ================================================================ progress
  function newProgress() {
    return {
      v: 1, hands: 0, vpip: 0, pfr: 0, sawFlop: 0, won: 0, net: 0, bigPot: 0, postAggr: 0, postCalls: 0,
      grades: { good: 0, ok: 0, bad: 0 }, mistakes: {}, recent: [], drills: {}, unlockAll: false, history: [],
    };
  }
  function isValidProgress(p) {
    return !!(p && p.v === 1 && typeof p.hands === 'number' && p.grades && typeof p.grades.good === 'number' &&
      p.mistakes && typeof p.mistakes === 'object' && Array.isArray(p.recent) && p.drills && Array.isArray(p.history));
  }

  /** Summarise a finished hand for the human seat. */
  function summarizeHand(t, seat) {
    const h = t.hand;
    const mine = h.actions.filter((a) => a.seat === seat);
    const pre = mine.filter((a) => a.street === 'preflop');
    const vpip = pre.some((a) => a.type === 'call' || a.type === 'raise' || a.type === 'bet');
    const pfr = pre.some((a) => a.type === 'raise' || a.type === 'bet');
    const sawFlop = h.board.length >= 3 && !h.actions.some((a) => a.seat === seat && a.type === 'fold' && a.street === 'preflop');
    const net = h.result.net[seat];
    const post = mine.filter((a) => a.street !== 'preflop');
    return {
      handNo: t.handNo, vpip, pfr, sawFlop, won: net > 0, net, pot: h.result.pots.reduce((a, p) => a + p.amount, 0),
      postAggr: post.filter((a) => a.type === 'bet' || a.type === 'raise').length, postCalls: post.filter((a) => a.type === 'call').length,
      decisions: h.decisions.map((d) => ({ street: d.street, verdict: d.verdict, mistake: d.mistake, text: d.text, action: d.action, best: d.best, board: d.board })),
      hole: h.ps[seat].hole, board: h.board, showdown: h.result.showdown,
      shown: h.result.showdown ? Object.keys(h.result.hands).map(Number).filter((j) => j !== seat).map((j) => ({ name: t.seats[j].name, hole: h.ps[j].hole, hand: h.result.hands[j] })) : [],
      winners: h.result.pots.map((p) => ({ amount: p.amount, names: p.winners.map((w) => t.seats[w].name), hand: p.hand })),
    };
  }

  function recordHand(p, s) {
    p.hands++;
    if (s.vpip) p.vpip++;
    if (s.pfr) p.pfr++;
    if (s.sawFlop) p.sawFlop++;
    if (s.won) { p.won++; p.bigPot = Math.max(p.bigPot, s.pot); }
    p.net += s.net;
    p.postAggr += s.postAggr; p.postCalls += s.postCalls;
    for (const d of s.decisions) {
      p.grades[d.verdict] = (p.grades[d.verdict] || 0) + 1;
      if (d.mistake) p.mistakes[d.mistake] = (p.mistakes[d.mistake] || 0) + 1;
      p.recent.push(d.verdict === 'bad' ? 0 : 1);
    }
    if (p.recent.length > 300) p.recent.splice(0, p.recent.length - 300);
    p.history.unshift(s);
    if (p.history.length > 15) p.history.length = 15;
    return p;
  }

  function recordDrill(p, key, score) {
    p.drills[key] = Math.max(p.drills[key] || 0, score);
    return p;
  }

  function lessonUnlocked(p, i) {
    if (i === 0 || p.unlockAll) return true;
    return (p.drills[LESSONS[i - 1].drill] || 0) >= PASS;
  }

  /** Your biggest leaks, most common first. */
  function leaks(p) {
    const total = Object.values(p.mistakes).reduce((a, b) => a + b, 0);
    return Object.entries(p.mistakes).sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([k, n]) => ({ key: k, count: n, share: total ? n / total : 0, ...B.MISTAKES[k] }));
  }

  /** Headline numbers with the range good players aim for. */
  function stats(p) {
    const pc = (a, b) => (b ? Math.round((100 * a) / b) : null);
    const graded = p.grades.good + p.grades.ok + p.grades.bad;
    const last = p.recent.slice(-50);
    return {
      hands: p.hands,
      vpip: { value: pc(p.vpip, p.hands), lo: 18, hi: 28, label: 'Hands played', about: 'How often you put money in before the flop. Good players: about 18–28%.' },
      pfr: { value: pc(p.pfr, p.hands), lo: 14, hi: 22, label: 'Raised first', about: 'How often you raise before the flop. Should be close to hands played.' },
      aggr: { value: p.postCalls ? Math.round((p.postAggr / p.postCalls) * 10) / 10 : (p.postAggr ? p.postAggr : null), lo: 1.5, hi: 3.5, label: 'Bets per call', about: 'After the flop, how many bets and raises you make for every call. Good players: about 1.5–3.5.' },
      good: pc(p.grades.good + p.grades.ok, graded),
      recentGood: last.length >= 10 ? pc(last.reduce((a, b) => a + b, 0), last.length) : null,
      graded, won: p.won, net: p.net, bigPot: p.bigPot,
    };
  }

  const api = { LESSONS, DRILLS, DRILL_LEN, PASS, makeDrill, isRight, newProgress, isValidProgress, summarizeHand, recordHand, recordDrill, lessonUnlocked, leaks, stats, VALUE, BLUFF, READS, CHOICE_LABEL };
  if (node) module.exports = api;
  else root.HL = api;
})(this);
