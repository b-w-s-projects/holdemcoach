(function () {
  'use strict';
  const E = window.HE, B = window.HB, L = window.HL;
  const KEYS = { table: 'hc-table-v1', setup: 'hc-setup-v1', progress: 'hc-progress-v1' };
  const BOT_DELAY = 800, FAST_DELAY = 280, STREET_DELAY = 650;
  const $ = (id) => document.getElementById(id);

  function load(key, ok) {
    try { const v = JSON.parse(localStorage.getItem(key)); return ok(v) ? v : null; } catch (_) { return null; }
  }
  function store(key, v) {
    try { v ? localStorage.setItem(key, JSON.stringify(v)) : localStorage.removeItem(key); } catch (_) {}
  }

  let table = load(KEYS.table, E.isValidTable);
  let setup = load(KEYS.setup, (v) => v && typeof v === 'object') || {};
  let prog = load(KEYS.progress, L.isValidProgress) || L.newProgress();
  if (!Number.isInteger(setup.players) || setup.players < 2 || setup.players > 9) setup.players = 6;
  if (!B.LEVELS.includes(setup.level)) setup.level = 'easy';
  if (!['live', 'review', 'off'].includes(setup.coach)) setup.coach = 'live';
  if (typeof setup.name !== 'string') setup.name = '';
  if (table && !['live', 'review', 'off'].includes(table.coach)) table.coach = 'live';

  const saveTable = () => store(KEYS.table, table);
  const saveProg = () => store(KEYS.progress, prog);
  const saveSetup = () => store(KEYS.setup, setup);

  let timer = null;
  let advice = null, adviceKey = '';
  let shownBoard = table && table.hand ? table.hand.board.length : 0;
  let drawnBoard = shownBoard;
  let raiseOpen = false, raiseTo = 0, detailOpen = false;
  let toastTimer = null;
  let screen = 'home';

  // ---------------------------------------------------------------- helpers
  function esc(t) {
    return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const money = (n) => '$' + n;
  const signed = (n) => (n > 0 ? '+$' + n : n < 0 ? '−$' + -n : '$0');
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function cardHTML(c, cls = '') {
    const r = E.RANKS[c >> 2], s = c & 3;
    return `<span class="card c-${E.SUITS[s]} ${cls}"><b>${r === 'T' ? '10' : r}</b><i>${E.SUIT_SYM[s]}</i></span>`;
  }
  const backHTML = (cls = '') => `<span class="card back ${cls}"></span>`;
  const cardsHTML = (cs, cls = '') => cs.map((c) => cardHTML(c, cls)).join('');
  function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} }
  const me = () => table.seats.findIndex((s) => s.human);
  const coachMode = () => (table ? table.coach : setup.coach);

  // ---------------------------------------------------------------- navigation
  const SCREENS = ['home', 'setup', 'table', 'learn', 'lesson', 'drill', 'progress'];
  function go(name) {
    screen = name;
    SCREENS.forEach((s) => ($(s).hidden = s !== name));
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
    if (name === 'setup') renderSetup();
    if (name === 'table') renderTable();
    if (name === 'learn') renderLearn();
    if (name === 'progress') renderProgress();
  }
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));

  // ---------------------------------------------------------------- sheets
  const sheet = $('sheet');
  function openSheet(html, bind) {
    $('sheetBody').innerHTML = html;
    sheet.hidden = false;
    sheet.querySelector('.sheet').scrollTop = 0;
    if (bind) bind($('sheetBody'));
  }
  function closeSheet() { sheet.hidden = true; $('sheetBody').innerHTML = ''; }
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  function confirmSheet(title, text, yes, onYes, danger = true) {
    openSheet(`<h2>${esc(title)}</h2><p class="lead">${esc(text)}</p><div class="stack">
      <button class="btn ${danger ? 'danger' : 'primary'}" data-yes type="button">${esc(yes)}</button>
      <button class="btn ghost" data-no type="button">Cancel</button></div>`, (root) => {
      root.querySelector('[data-yes]').addEventListener('click', () => { closeSheet(); onYes(); });
      root.querySelector('[data-no]').addEventListener('click', closeSheet);
    });
  }

  // ---------------------------------------------------------------- home
  function renderHome() {
    $('continueBtn').hidden = !table;
    $('playLabel').textContent = table ? 'New table' : 'Play';
    if (table) {
      const s = table.seats[me()];
      const base = table.startStack * (1 + s.rebuys);
      const net = (table.hand && !table.hand.done ? table.hand.ps[me()].start : s.stack) - base;
      $('continueInfo').textContent = `${table.seats.length} players · ${cap(table.level)} · ${plural(table.handNo, 'hand')} · ${signed(net)}`;
    }
    const passed = L.LESSONS.filter((l) => (prog.drills[l.drill] || 0) >= L.PASS).length;
    $('learnInfo').textContent = passed ? `${passed} of ${L.LESSONS.length} lessons passed` : `${L.LESSONS.length} short lessons with practice drills`;
    const st = L.stats(prog);
    $('progressInfo').textContent = st.hands ? `${plural(st.hands, 'hand')} played${st.good !== null ? ` · ${st.good}% good decisions` : ''}` : 'Your stats and biggest leaks';
  }
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  $('continueBtn').addEventListener('click', () => { go('table'); resume(); });
  $('playBtn').addEventListener('click', () => {
    if (table) confirmSheet('Start a new table?', 'Your current table will end. Your progress and stats are kept.', 'New table', () => go('setup'));
    else go('setup');
  });
  $('learnBtn').addEventListener('click', () => go('learn'));
  $('progressBtn').addEventListener('click', () => go('progress'));

  // ---------------------------------------------------------------- setup
  const COACH_HINTS = {
    live: 'The coach suggests a play before every decision and explains why.',
    review: 'Play on your own. After each hand, see how each decision rated.',
    off: 'Straight-up poker. No tips. Your decisions still count toward Progress.',
  };
  const countSeg = $('countSeg');
  for (let n = 2; n <= 9; n++) {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.count = n; b.textContent = n;
    b.addEventListener('click', () => { setup.players = n; saveSetup(); renderSetup(); });
    countSeg.appendChild(b);
  }
  function renderSetup() {
    document.querySelectorAll('[data-count]').forEach((b) => b.setAttribute('aria-checked', +b.dataset.count === setup.players));
    document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-checked', b.dataset.level === setup.level));
    document.querySelectorAll('[data-coach]').forEach((b) => b.setAttribute('aria-checked', b.dataset.coach === setup.coach));
    $('levelHint').textContent = B.LEVEL[setup.level].hint;
    $('coachHint').textContent = COACH_HINTS[setup.coach];
    if (document.activeElement !== $('nameInput')) $('nameInput').value = setup.name;
  }
  document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { setup.level = b.dataset.level; saveSetup(); renderSetup(); }));
  document.querySelectorAll('[data-coach]').forEach((b) => b.addEventListener('click', () => { setup.coach = b.dataset.coach; saveSetup(); renderSetup(); }));
  $('nameInput').addEventListener('input', () => { setup.name = $('nameInput').value; saveSetup(); });
  $('setupForm').addEventListener('submit', (e) => {
    e.preventDefault();
    document.activeElement && document.activeElement.blur();
    setup.name = $('nameInput').value.trim().slice(0, 14);
    saveSetup();
    const opps = B.makeOpponents(setup.players - 1, setup.level);
    table = E.newTable({ players: [{ name: setup.name || 'You', human: true }, ...opps], level: setup.level });
    table.coach = setup.coach;
    newHand();
  });

  // ---------------------------------------------------------------- the game loop
  function newHand() {
    clearTimeout(timer);
    advice = null; adviceKey = ''; raiseOpen = false; detailOpen = false;
    E.startHand(table);
    shownBoard = 0; drawnBoard = 0;
    saveTable();
    go('table');
    step();
  }

  function resume() {
    if (!table) return go('home');
    shownBoard = drawnBoard = table.hand ? table.hand.board.length : 0;
    if (!table.hand) { newHand(); return; }
    renderTable();
    step();
  }

  const humanIdle = () => { const h = table.hand, p = h.ps[me()]; return p.folded || p.allIn || p.out; };

  function step() {
    clearTimeout(timer);
    if (!table || screen !== 'table') return;
    const h = table.hand;
    if (shownBoard < h.board.length) {
      timer = setTimeout(() => {
        shownBoard = shownBoard < 3 ? 3 : shownBoard + 1;
        renderTable();
        step();
      }, h.done || humanIdle() ? STREET_DELAY : 420);
      return;
    }
    if (h.done) return handDone();
    if (h.toAct === me()) return humanTurn();
    renderTable();
    timer = setTimeout(() => {
      if (!table || table.hand !== h || h.done || h.toAct === me()) return;
      E.act(table, B.botDecide(table));
      saveTable();
      renderTable();
      step();
    }, humanIdle() ? FAST_DELAY : BOT_DELAY);
  }

  function decisionKey() { const h = table.hand; return table.handNo + ':' + h.actions.length + ':' + h.street; }

  function humanTurn() {
    renderTable();
    const key = decisionKey();
    if (adviceKey !== key) {
      advice = null;
      renderCoach();
      setTimeout(() => {
        if (!table || decisionKey() !== key || table.hand.toAct !== me()) return;
        advice = B.advise(table, { knowStyles: coachMode() !== 'off' });
        adviceKey = key;
        renderTable();
      }, 40);
    }
  }

  function describeRec(rec) {
    const all = rec.allIn ? ' (all in)' : '';
    switch (rec.type) {
      case 'fold': return 'You folded';
      case 'check': return 'You checked';
      case 'call': return `You called ${money(rec.put)}${all}`;
      case 'bet': return `You bet ${money(rec.to)}${all}`;
      default: return `You raised to ${money(rec.to)}${all}`;
    }
  }

  function humanAct(type, to) {
    const h = table && table.hand;
    if (!h || h.done || h.toAct !== me()) return;
    if (adviceKey !== decisionKey() || !advice) { advice = B.advise(table, { knowStyles: coachMode() !== 'off' }); adviceKey = decisionKey(); }
    const g = B.grade(advice, { type, to });
    const board = h.board.slice();
    const rec = E.act(table, { type, to });
    h.decisions.push({ street: rec.street, verdict: g.verdict, mistake: g.mistake, text: g.text, action: describeRec(rec), best: advice.label, board });
    advice = null; adviceKey = ''; raiseOpen = false; detailOpen = false;
    if (table.coach === 'live') showToast(g);
    buzz(8);
    saveTable();
    renderTable();
    step();
  }

  function handDone() {
    const h = table.hand;
    if (!h.recorded) {
      h.recorded = true;
      L.recordHand(prog, L.summarizeHand(table, me()));
      saveProg();
      saveTable();
    }
    renderTable();
    if (table.coach === 'review' && h.decisions.length && !h.reviewShown) {
      h.reviewShown = true;
      saveTable();
      timer = setTimeout(() => { if (screen === 'table' && sheet.hidden) openReview(prog.history[0]); }, 1100);
    }
  }

  function showToast(g) {
    const t = $('toast');
    const head = g.verdict === 'good' ? '✅ Good play' : g.verdict === 'ok' ? '🟡 Close call' : '❌ Not the best play';
    t.className = 'toast ' + g.verdict;
    t.innerHTML = `<b>${head}.</b> ${esc(g.verdict === 'good' ? '' : g.text)}`;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), g.verdict === 'good' ? 1600 : 5200);
  }
  $('toast').addEventListener('click', () => ($('toast').hidden = true));

  // ---------------------------------------------------------------- table render
  function seatPos(i, n, mine) {
    const k = (i - mine + n) % n;
    const a = ((90 + (k * 360) / n) * Math.PI) / 180;
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  function lastAction(h, i) {
    const acts = h.actions.filter((a) => a.seat === i && a.street === h.street);
    const a = acts[acts.length - 1];
    if (!a) return null;
    const all = a.allIn ? ' all in' : '';
    switch (a.type) {
      case 'fold': return { t: 'Fold' };
      case 'check': return { t: 'Check' };
      case 'call': return { t: a.allIn ? 'All in' : 'Call' };
      case 'bet': return { t: a.allIn ? 'All in' : 'Bet ' + money(a.to), hot: true };
      default: return { t: a.allIn ? 'All in' : 'Raise ' + money(a.to), hot: true };
    }
  }

  function renderTable() {
    if (!table || !table.hand) return;
    const t = table, h = t.hand, mine = me(), n = t.seats.length, coach = t.coach;
    const s = t.seats[mine];
    const base = t.startStack * (1 + s.rebuys);
    const net = (h.done ? s.stack : h.ps[mine].start) - base;
    $('handNo').textContent = `Hand ${h.done ? t.handNo : t.handNo + 1}`;
    const nt = $('tableNet');
    nt.textContent = net === 0 ? 'Even' : `${signed(net)} this table`;
    nt.className = net > 0 ? 'up' : net < 0 ? 'down' : '';

    const showAll = h.done && h.result.showdown && shownBoard >= h.board.length;
    const finished = h.done && shownBoard >= h.board.length;
    const won = finished ? h.result.won : {};

    // seats
    let html = '';
    t.seats.forEach((seat, i) => {
      const p = h.ps[i];
      const pos = seatPos(i, n, mine);
      if (i !== mine) {
        const x = 50 + pos.x * 41, y = 50 + pos.y * 41;
        const cls = ['seat'];
        if (p.out) cls.push('out');
        else if (p.folded) cls.push('folded');
        if (!h.done && h.toAct === i && shownBoard >= h.board.length) cls.push('acting');
        if (won[i]) cls.push('winner');
        let cards = '';
        if (!p.out && !p.folded) cards = showAll ? cardsHTML(p.hole, 'up') : backHTML() + backHTML();
        const la = finished ? null : lastAction(h, i);
        const st = coach !== 'off' && seat.style ? `<span class="style ${seat.style}">${esc(B.STYLES[seat.style].label)}</span>` : '';
        const bits = [];
        if (won[i]) bits.push('+' + money(won[i]));
        if (showAll && !p.folded) bits.push(shortHand(h.result.hands[i]));
        const shown = bits.length ? `<span class="showname ${won[i] ? 'won' : ''}">${esc(bits.join(' · '))}</span>` : '';
        html += `<div class="${cls.join(' ')}" style="left:${x}%;top:${y}%">
          ${la ? `<span class="act-pill ${la.hot ? 'hot' : ''}">${esc(la.t)}</span>` : ''}
          <div class="cards ${showAll && !p.folded && !p.out ? 'showing' : ''}">${cards}</div>
          <div class="plate"><span class="nm">${esc(seat.name)}</span><span class="st">${p.out ? 'Out' : money(seat.stack)}</span>${st ? '<br>' + st : ''}
            ${t.button === i ? '<span class="dealer">D</span>' : ''}</div>${shown}</div>`;
      }
      if (p.bet > 0 && !h.done) {
        const f = i === mine ? 0.5 : 0.56;
        const x = 50 + pos.x * 41 * f, y = 50 + pos.y * 41 * f + (i === mine ? 4 : 0);
        html += `<span class="bet-chip" style="left:${x}%;top:${y}%">${money(p.bet)}</span>`;
      }
    });
    $('seats').innerHTML = html;

    // pot, board, result line
    const inFront = h.done ? 0 : h.ps.reduce((a, p) => a + p.bet, 0);
    const pot = E.potTotal(h) - inFront;
    $('pot').textContent = pot > 0 ? `Pot ${money(finished ? h.result.pots.reduce((a, p) => a + p.amount, 0) : pot)}` : '';
    let b = '';
    for (let k = 0; k < 5; k++) {
      if (k < shownBoard) b += cardHTML(h.board[k], k >= drawnBoard ? 'deal' : '');
      else b += '<span class="card slot"></span>';
    }
    $('board').innerHTML = b;
    drawnBoard = shownBoard;
    const rb = $('resultBanner');
    rb.hidden = !finished;
    if (finished) {
      const mineNet = h.result.net[mine];
      rb.className = 'result-banner' + (won[mine] ? ' win' : '');
      rb.innerHTML = `${esc(resultText(h))}${mineNet ? `<small>${mineNet > 0 ? 'You won' : 'You lost'} ${money(Math.abs(mineNet))} this hand.</small>` : ''}`;
    }

    // you
    const p = h.ps[mine];
    const hero = $('hero');
    hero.classList.toggle('acting', !h.done && h.toAct === mine && shownBoard >= h.board.length);
    hero.classList.toggle('winner', !!won[mine]);
    $('heroCards').innerHTML = p.hole.length ? cardsHTML(p.hole, p.folded ? 'dim' : '') : '';
    $('heroName').textContent = s.name;
    $('heroDealer').hidden = t.button !== mine;
    const posInfo = p.out ? null : E.position(t, mine);
    $('heroPos').textContent = posInfo ? posInfo.label : '';
    $('heroPos').hidden = !posInfo;
    $('heroStack').textContent = money(s.stack) + (p.bet && !h.done ? ` · ${money(p.bet)} in` : '');
    $('heroHand').textContent = heroHandText(h, p);
    $('heroBet').textContent = '';

    renderCoach();
    renderActions();
  }

  const shortHand = (name) => name.replace('Three of a kind', 'Trips').replace('Four of a kind', 'Quads').replace(/ full of .*/, ' full').replace('Two pair, ', '2 pair, ');

  function resultText(h) {
    const r = h.result, t = table;
    const nm = (i) => (t.seats[i].human ? 'You' : t.seats[i].name);
    return r.pots.map((pot, k) => {
      const who = pot.winners.map(nm);
      const names = who.length === 1 ? who[0] : who.slice(0, -1).join(', ') + ' and ' + who[who.length - 1];
      const verb = who.length === 1 ? (who[0] === 'You' ? 'win' : 'wins') : 'split';
      const label = r.pots.length > 1 ? (k === 0 ? 'Main pot: ' : r.pots.length > 2 ? `Side pot ${k}: ` : 'Side pot: ') : '';
      if (!r.showdown) return `Everyone folded. ${names} ${verb} ${money(pot.amount)}.`;
      return `${label}${names} ${verb} ${money(pot.amount)} with ${pot.hand.charAt(0).toLowerCase() + pot.hand.slice(1)}.`;
    }).join(' ');
  }

  function heroHandText(h, p) {
    if (!p.hole.length) return '';
    const board = h.board.slice(0, shownBoard);
    if (board.length >= 3) {
      if (table.coach === 'off') return E.handName(E.evaluate(p.hole.concat(board)));
      return B.describe(p.hole, board).plain;
    }
    if (table.coach === 'off') return '';
    const code = B.handCode(p.hole[0], p.hole[1]);
    const tr = B.tier(B.playPct(code));
    return `${code} · ${tr.label} starting hand`;
  }

  function renderCoach() {
    const c = $('coach');
    const h = table && table.hand;
    const show = h && table.coach === 'live' && !h.done && h.toAct === me() && shownBoard >= h.board.length;
    c.hidden = !show;
    if (!show) return;
    c.classList.toggle('thinking', !advice);
    if (!advice) {
      $('coachRec').textContent = 'Thinking…';
      $('coachWhy').textContent = '';
      $('coachDetail').hidden = true;
      $('coachMore').hidden = true;
      return;
    }
    $('coachMore').hidden = false;
    $('coachMore').textContent = detailOpen ? 'Less' : 'Why?';
    $('coachRec').textContent = advice.label;
    $('coachWhy').textContent = advice.why;
    const d = [];
    if (advice.street === 'preflop') {
      d.push(`<b>Your hand:</b> ${esc(advice.code)}, ${esc(advice.tier.label.toLowerCase())} (${B.rankText(advice.code)}). ${esc(advice.tier.blurb)}`);
      if (advice.note) d.push(`<b>Note:</b> ${esc(advice.note)}`);
      d.push(`<b>Your seat:</b> ${esc(advice.position.label)}${advice.position.headsUp && advice.position.label === 'Button' ? ' (with two players, the button posts the small blind)' : ''}, with ${plural(advice.position.behind, 'player')} acting after you before the flop.`);
      d.push(`<b>Rule of thumb:</b> ${esc(advice.rule)}`);
      if (advice.vs) d.push(`<b>Their habits:</b> ${esc(habitLine(advice.vs))}`);
    } else {
      d.push(`<b>You have:</b> ${esc(advice.desc.plain)}.`);
      d.push(`<b>Chance to win:</b> about ${Math.round(advice.eq * 100)}% against ${plural(advice.opps, 'player')}, based on how they've played.`);
      if (advice.oddsLine) d.push(`<b>Pot odds:</b> ${esc(advice.oddsLine)}`);
      if (advice.desc.outs && advice.street !== 'river') {
        const o = advice.desc.outs, flop = advice.street === 'flop';
        const exact = Math.round(B.hitChance(o, flop ? 3 : 4) * 100);
        d.push(`<b>Outs:</b> ${o} cards make your straight or flush: a ${exact}% chance to hit by the river (rule of ${flop ? 4 : 2}: ${o} × ${flop ? 4 : 2} ≈ ${o * (flop ? 4 : 2)}%).`);
      }
      if (advice.texture.text) d.push(`<b>Board:</b> ${esc(advice.texture.text)}`);
    }
    if (advice.ok.length) d.push(`<b>Also fine:</b> ${advice.ok.map((a) => ({ fold: 'fold', check: 'check', call: 'call', raise: advice.L.isBet ? 'bet' : 'raise' }[a])).join(', ')}. It's close.`);
    $('coachDetail').innerHTML = d.map((x) => `<div>${x}</div>`).join('');
    $('coachDetail').hidden = !detailOpen;
  }
  /** Plain words on how often the raiser raises: the online version of reading a player. */
  function habitLine(vs) {
    const hb = vs.habit, typeName = vs.style ? B.STYLES[vs.style].label : null;
    const solid = Math.round(hb.base * 100);
    if (hb.hands < 15) {
      return `Too few hands to judge ${vs.name} yet, so the coach ${typeName ? `goes by their type (${typeName})` : 'assumes a normal player'}. A solid player at a table this size raises about ${solid}% of hands.`;
    }
    const rate = Math.round((hb.raised / hb.hands) * 100);
    const verdict = hb.factor >= 1.3 ? `${vs.name} raises a lot, so plenty of those raises are weak hands or bluffs.`
      : hb.factor <= 0.75 ? `${vs.name} rarely raises, so when they do, believe it.` : 'That\'s about normal.';
    return `${vs.name} has raised before the flop in ${hb.raised} of ${hb.hands} hands (${rate}%). A solid player at a table this size raises about ${solid}%. ${verdict}`;
  }
  $('coachMore').addEventListener('click', () => { detailOpen = !detailOpen; renderCoach(); });

  // ---------------------------------------------------------------- actions
  function presets(Lg) {
    const h = table.hand;
    const list = [];
    if (h.street === 'preflop') {
      const unit = Lg.currentBet <= table.bb ? table.bb : Lg.currentBet;
      const mults = Lg.currentBet <= table.bb ? [2.5, 3, 4] : [2.5, 3, 4];
      for (const m of mults) list.push({ label: `${m}×`, to: Math.round(unit * m) });
    } else {
      for (const [label, f] of [['½ pot', 0.5], ['¾ pot', 0.75], ['Pot', 1]]) {
        const to = Lg.currentBet === 0 ? Math.round(Lg.pot * f) : Math.round(Lg.currentBet + f * (Lg.pot + Lg.toCall));
        list.push({ label, to });
      }
    }
    list.push({ label: 'All in', to: Lg.maxTo });
    return list.map((x) => ({ ...x, to: Math.max(Lg.minTo, Math.min(Lg.maxTo, x.to)) }));
  }

  function renderActions() {
    const h = table.hand, mine = me();
    const finished = h.done && shownBoard >= h.board.length;
    const busted = finished && table.seats[mine].stack <= 0;
    $('nextRow').hidden = !finished || busted;
    $('bustRow').hidden = !busted;
    $('reviewBtn').hidden = !(finished && h.decisions.length && table.coach !== 'off');
    $('actRow').hidden = h.done;
    const myTurn = !h.done && h.toAct === mine && shownBoard >= h.board.length;
    const p = h.ps[mine];
    $('waiting').hidden = h.done || myTurn || !(p.folded || p.allIn || p.out);
    if (!$('waiting').hidden) $('waiting').textContent = p.allIn ? "You're all in. Let's see the cards…" : 'You folded. Watching the hand…';
    if (p.folded || p.allIn || p.out) $('actRow').hidden = true;
    ['foldBtn', 'callBtn', 'raiseBtn'].forEach((id) => { $(id).disabled = !myTurn; $(id).classList.remove('rec'); });
    $('raiseBox').hidden = !(myTurn && raiseOpen);
    if (!myTurn) {
      $('callBtn').textContent = 'Check';
      $('raiseBtn').textContent = 'Raise';
      return;
    }
    const Lg = E.legal(table);
    $('callBtn').innerHTML = Lg.canCheck ? 'Check' : `Call ${money(Lg.callAmt)}${Lg.callAmt >= Lg.stack ? '<small>All in</small>' : ''}`;
    $('raiseBtn').disabled = !Lg.canRaise;
    const verb = Lg.isBet ? 'Bet' : 'Raise';
    if (raiseOpen && Lg.canRaise) {
      raiseTo = Math.max(Lg.minTo, Math.min(Lg.maxTo, raiseTo));
      $('raiseBtn').innerHTML = `${verb} ${raiseTo >= Lg.maxTo ? 'all in' : (Lg.isBet ? '' : 'to ') + money(raiseTo)}<small>Tap to confirm</small>`;
      const r = $('raiseRange');
      r.min = Lg.minTo; r.max = Lg.maxTo; r.step = 1; r.value = raiseTo;
      $('raisePresets').innerHTML = presets(Lg).map((x) => `<button type="button" data-to="${x.to}" class="${x.to === raiseTo ? 'on' : ''}">${esc(x.label)}</button>`).join('');
    } else {
      $('raiseBtn').textContent = Lg.canRaise ? (Lg.minTo >= Lg.maxTo ? 'All in' : verb + '…') : verb;
    }
    if (table.coach === 'live' && advice) {
      const id = advice.action === 'fold' ? 'foldBtn' : advice.action === 'raise' ? 'raiseBtn' : 'callBtn';
      $(id).classList.add('rec');
    }
  }

  $('foldBtn').addEventListener('click', () => humanAct('fold'));
  $('callBtn').addEventListener('click', () => { const Lg = E.legal(table); humanAct(Lg.canCheck ? 'check' : 'call'); });
  $('raiseBtn').addEventListener('click', () => {
    const Lg = E.legal(table);
    if (!Lg.canRaise) return;
    if (Lg.minTo >= Lg.maxTo) return humanAct('raise', Lg.maxTo); // only an all-in is possible
    if (!raiseOpen) {
      raiseOpen = true;
      raiseTo = table.coach === 'live' && advice && advice.action === 'raise' ? advice.to : presets(Lg)[0].to;
      renderActions();
      return;
    }
    humanAct('raise', raiseTo);
  });
  $('raisePresets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-to]');
    if (!b) return;
    raiseTo = +b.dataset.to;
    renderActions();
  });
  $('raiseRange').addEventListener('input', (e) => { raiseTo = +e.target.value; renderActions(); });
  function nudge(dir) {
    const Lg = E.legal(table);
    const stepAmt = Math.max(table.bb / 2, Math.round(Lg.pot * 0.05));
    raiseTo = Math.max(Lg.minTo, Math.min(Lg.maxTo, raiseTo + dir * stepAmt));
    renderActions();
  }
  $('raiseMinus').addEventListener('click', () => nudge(-1));
  $('raisePlus').addEventListener('click', () => nudge(1));
  $('nextBtn').addEventListener('click', () => newHand());
  $('reviewBtn').addEventListener('click', () => openReview(prog.history[0]));
  $('rebuyBtn').addEventListener('click', () => {
    const s = table.seats[me()];
    s.stack = table.startStack; s.rebuys++;
    newHand();
  });
  $('bustLeave').addEventListener('click', endTable);
  $('leaveBtn').addEventListener('click', () => { clearTimeout(timer); go('home'); });
  function endTable() {
    confirmSheet('End this table?', 'The table closes. Your progress and stats are kept.', 'End table', () => {
      clearTimeout(timer); table = null; saveTable(); go('home');
    });
  }

  // ---------------------------------------------------------------- menu
  $('menuBtn').addEventListener('click', () => {
    const modes = [['live', 'Tips'], ['review', 'Review'], ['off', 'Off']];
    openSheet(`<h2>Table menu</h2><p class="lead">${esc(cap(table.level))} table · ${table.seats.length} players</p>
      <div class="sheet-section"><h3>Coaching</h3>
        <div class="seg" role="radiogroup">${modes.map(([k, l]) => `<button type="button" role="radio" data-mode="${k}" aria-checked="${table.coach === k}">${l}</button>`).join('')}</div>
        <p class="hint" data-hint>${esc(COACH_HINTS[table.coach])}</p></div>
      <div class="stack">
        <button class="menu-item" data-chart type="button">📊 Starting-hand chart</button>
        ${prog.history.length ? '<button class="menu-item" data-review type="button">🔍 Review last hand</button>' : ''}
        <button class="menu-item" data-styles type="button">🧠 Player types</button>
        <button class="menu-item" data-home type="button">🏠 Leave table (keep it for later)</button>
        <button class="menu-item danger" data-end type="button">End table</button>
      </div>`, (root) => {
      root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
        table.coach = b.dataset.mode; setup.coach = table.coach; saveTable(); saveSetup();
        root.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-checked', x === b));
        root.querySelector('[data-hint]').textContent = COACH_HINTS[table.coach];
        if (table.coach === 'live' && table.hand && !table.hand.done && table.hand.toAct === me()) humanTurn(); else renderTable();
      }));
      root.querySelector('[data-chart]').addEventListener('click', () => openChart());
      const rv = root.querySelector('[data-review]');
      if (rv) rv.addEventListener('click', () => openReview(prog.history[0]));
      root.querySelector('[data-styles]').addEventListener('click', openStyles);
      root.querySelector('[data-home]').addEventListener('click', () => { closeSheet(); clearTimeout(timer); go('home'); });
      root.querySelector('[data-end]').addEventListener('click', endTable);
    });
  });

  function openStyles() {
    const used = [...new Set(table.seats.filter((s) => s.style).map((s) => s.style))];
    openSheet(`<h2>Player types</h2><p class="lead">Spot how each player plays, then adjust. With coaching on, each seat shows its type.</p>
      ${Object.entries(B.STYLES).map(([k, st]) => `<div class="sheet-section"><span class="style ${k}" style="font-size:11px;padding:2px 7px;border-radius:5px;font-weight:700;text-transform:uppercase">${esc(st.label)}</span>
        <b style="margin-left:6px">${esc(st.tag)}</b>${used.includes(k) ? ' <span class="tag">At this table</span>' : ''}
        <p style="margin:6px 0 0;color:var(--muted);font-size:14.5px;line-height:1.4">${esc(st.about)}</p></div>`).join('')}
      ${tableHabits()}`);
  }

  /** Everyone's habits so far: there are no faces to read online, so good players watch these numbers. */
  function tableHabits() {
    const stats = E.ensureStats(table);
    const showType = coachMode() !== 'off';
    const rows = table.seats.map((s, i) => ({ s, st: stats[i] })).filter((x) => !x.s.human).map(({ s, st }) => {
      const pc = (x) => (st.hands ? Math.round((x / st.hands) * 100) + '%' : '–');
      const type = showType && s.style ? ` <span class="style ${s.style}" style="font-size:10px;padding:1px 6px;border-radius:5px;font-weight:700;text-transform:uppercase">${esc(B.STYLES[s.style].label)}</span>` : '';
      return `<div class="habit-row"><b>${esc(s.name)}</b>${type}<span>plays ${pc(st.played)} · raises ${pc(st.raised)}</span></div>`;
    }).join('');
    return `<div class="sheet-section"><h3>Habits at this table</h3>
      <p style="margin:0 0 8px;color:var(--muted);font-size:14.5px;line-height:1.4">Online there are no faces to read, so watch habits instead. A solid player plays about 20–25% of hands and raises most of them. Someone who raises far more often is raising lots of weak hands.</p>
      ${rows}<p class="hint" style="text-align:left;margin-top:6px">Counted from the hands you've played at this table. Numbers settle down after 20 or so hands.</p></div>`;
  }

  // ---------------------------------------------------------------- starting hand chart
  let chartPos = null, chartMode = 'open';
  const CHART_POS = [
    { key: 'Early', pos: { behind: 8, headsUp: false } }, { key: 'Middle', pos: { behind: 5, headsUp: false } },
    { key: 'Cutoff', pos: { behind: 3, headsUp: false } }, { key: 'Button', pos: { behind: 2, headsUp: false } },
    { key: 'Small blind', pos: { behind: 1, headsUp: false } },
  ];
  function cellCode(a, b) {
    const R = E.RANKS;
    if (a === b) return R[12 - a] + R[12 - a];
    return a < b ? R[12 - a] + R[12 - b] + 's' : R[12 - b] + R[12 - a] + 'o';
  }
  function openChart() {
    let mineCode = null;
    if (table && table.hand && table.hand.ps[me()].hole.length === 2) {
      const ho = table.hand.ps[me()].hole;
      mineCode = B.handCode(ho[0], ho[1]);
      if (!chartPos) {
        const lbl = E.position(table, me()).label;
        chartPos = CHART_POS.some((c) => c.key === lbl) ? lbl : lbl === 'Big blind' ? 'Small blind' : 'Middle';
      }
    }
    if (!chartPos) chartPos = 'Button';
    const draw = (root) => {
      const cp = CHART_POS.find((c) => c.key === chartPos) || CHART_POS[3];
      const open = B.openShare(cp.pos);
      // same lines the coach uses against a raise from a middle seat (they raise about the top 19%)
      const W = 0.19;
      const vsRaise = { three: 0.025 + 0.08 * W, call: chartPos === 'Small blind' ? 0.03 + 0.3 * W : 0.04 + 0.38 * W };
      const bbCall = Math.round((0.2 + 0.75 * W) * 100);
      let cells = '';
      for (let a = 0; a < 13; a++) for (let b = 0; b < 13; b++) {
        const code = cellCode(a, b), p = B.playPct(code);
        const offBig = code.length === 3 && code[2] === 'o' && !B.isSpeculative(code); // unsuited hands need a bit more after a raise
        let cls = '';
        if (chartMode === 'open') cls = p <= open ? 'raise' : '';
        else cls = p <= vsRaise.three ? 'raise' : (offBig ? p * 1.25 : p) <= vsRaise.call ? 'call' : '';
        if (code === mineCode) cls += ' mine';
        cells += `<div class="${cls}">${code.length === 2 ? code : code.slice(0, 2) + (code[2] === 's' ? 's' : '')}</div>`;
      }
      root.querySelector('[data-grid]').innerHTML = cells;
      root.querySelectorAll('[data-cpos]').forEach((x) => x.setAttribute('aria-checked', x.dataset.cpos === chartPos));
      root.querySelectorAll('[data-cmode]').forEach((x) => x.setAttribute('aria-checked', x.dataset.cmode === chartMode));
      root.querySelector('[data-legend]').innerHTML = chartMode === 'open'
        ? `<span class="lr">Raise</span><span>Fold</span>`
        : `<span class="lr">Re-raise</span><span class="lc">Call</span><span>Fold</span>`;
      root.querySelector('[data-note]').textContent = chartMode === 'open'
        ? `Everyone folded to you in the ${chartPos.toLowerCase()} seat at a full table: raise the green hands (the best ${Math.round(open * 100)}%), fold the rest. With fewer players, open a bit wider.`
        : `Someone raised from a middle seat: re-raise green, call gold, fold the rest. From the big blind you get a better price, so call much wider (about the top ${bbCall}%). Against players who raise a lot, call wider too.`;
    };
    openSheet(`<h2>Starting-hand chart</h2>
      <div class="seg chart-seg">${[['open', 'Folded to you'], ['raise', 'Facing a raise']].map(([k, l]) => `<button type="button" data-cmode="${k}">${l}</button>`).join('')}</div>
      <div class="seg chart-seg">${CHART_POS.map((c) => `<button type="button" data-cpos="${c.key}">${c.key === 'Small blind' ? 'SB' : c.key}</button>`).join('')}</div>
      <div class="chart" data-grid></div>
      <div class="legend" data-legend></div>
      <p class="hint" data-note style="text-align:left"></p>
      <p class="hint" style="text-align:left">Top-right half: suited (s). Bottom-left half: offsuit. Diagonal: pairs.${mineCode ? ` Your hand (${mineCode}) is outlined.` : ''}</p>
      <button class="btn ghost" data-close type="button" style="margin-top:8px">Close</button>`, (root) => {
      root.querySelectorAll('[data-cpos]').forEach((b) => b.addEventListener('click', () => { chartPos = b.dataset.cpos; draw(root); }));
      root.querySelectorAll('[data-cmode]').forEach((b) => b.addEventListener('click', () => { chartMode = b.dataset.cmode; draw(root); }));
      root.querySelector('[data-close]').addEventListener('click', closeSheet);
      draw(root);
    });
  }

  // ---------------------------------------------------------------- hand review
  const STREET_NAME = { preflop: 'Before the flop', flop: 'Flop', turn: 'Turn', river: 'River' };
  const ICON = { good: '✓', ok: '~', bad: '✕' };
  function openReview(s) {
    if (!s) return;
    const result = s.net > 0 ? `You won ${money(s.net)}` : s.net < 0 ? `You lost ${money(-s.net)}` : 'You broke even';
    const items = s.decisions.length ? s.decisions.map((d) => `
      <div class="rv-item"><span class="rv-icon ${d.verdict}">${ICON[d.verdict]}</span><div class="rv-body">
        <small>${STREET_NAME[d.street]}${d.board && d.board.length ? ' · ' + d.board.map((c) => E.RANKS[c >> 2].replace('T', '10') + E.SUIT_SYM[c & 3]).join(' ') : ''}</small>
        <b>${esc(d.action)}</b><p>${esc(d.text)}</p></div></div>`).join('')
      : '<p class="empty" style="color:var(--muted);margin:0">You didn\'t have to make any decisions this hand.</p>';
    const shown = s.shown.length ? `<div class="sheet-section"><h3>Showdown</h3>${s.shown.map((x) => `<div class="rv-show"><span class="grp" style="display:flex;gap:2px">${cardsHTML(x.hole, 'mini')}</span><span><b>${esc(x.name)}</b>: ${esc(x.hand)}</span></div>`).join('')}</div>` : '';
    const winners = s.winners.map((w) => `${w.names.join(' & ')} won ${money(w.amount)}${w.hand ? ' with ' + w.hand.toLowerCase() : ''}`).join(' · ');
    const counts = { good: 0, ok: 0, bad: 0 };
    s.decisions.forEach((d) => counts[d.verdict]++);
    openSheet(`<h2>Hand review</h2>
      <div class="rv-head">
        <div class="rv-cards"><span class="grp">${cardsHTML(s.hole, 'mini')}</span>${s.board.length ? `<span class="grp">${cardsHTML(s.board, 'mini')}</span>` : ''}</div>
        <div class="rv-result ${s.net > 0 ? 'net up' : s.net < 0 ? 'net down' : ''}">${result}</div>
        <p class="lead" style="margin:0">${esc(winners)}</p>
        ${s.decisions.length ? `<p class="lead" style="margin:0">${counts.good} good · ${counts.ok} close · ${counts.bad} ${counts.bad === 1 ? 'mistake' : 'mistakes'}</p>` : ''}
      </div>
      <div class="sheet-section"><h3>Your decisions</h3>${items}</div>${shown}
      <p class="hint">Results swing with luck. A good decision can lose a hand, and a bad one can win it. Judge the decisions, not the result.</p>
      <button class="btn primary" data-close type="button" style="margin-top:10px">Got it</button>`, (root) => {
      root.querySelector('[data-close]').addEventListener('click', closeSheet);
    });
  }

  // ---------------------------------------------------------------- learn
  let drill = null;
  function renderLearn() {
    $('unlockAll').checked = !!prog.unlockAll;
    $('lessonList').innerHTML = L.LESSONS.map((l, i) => {
      const open = L.lessonUnlocked(prog, i);
      const best = prog.drills[l.drill];
      const done = (best || 0) >= L.PASS;
      const score = !open ? '🔒' : best === undefined ? 'New' : `Best ${best}/${L.DRILL_LEN}`;
      return `<button class="lesson-item ${done ? 'done' : ''}" data-lesson="${i}" type="button" ${open ? '' : 'disabled'}>
        <span class="lesson-num">${done ? '✓' : i + 1}</span>
        <span class="lesson-text"><b>${esc(l.title)}</b><small>${esc(l.sub)}</small></span>
        <span class="lesson-score">${score}</span></button>`;
    }).join('');
    $('lessonList').querySelectorAll('[data-lesson]').forEach((b) => b.addEventListener('click', () => openLesson(+b.dataset.lesson)));
  }
  $('unlockAll').addEventListener('change', (e) => { prog.unlockAll = e.target.checked; saveProg(); renderLearn(); });

  let lessonIdx = 0;
  function openLesson(i) {
    lessonIdx = i;
    const l = L.LESSONS[i];
    $('lessonTitle').textContent = l.title;
    $('lessonBody').innerHTML = `<p class="sub2">${esc(l.sub)}</p>` + l.sections.map((s) => `<section><h3>${esc(s.h)}</h3>
      ${(s.p || []).map((x) => `<p>${esc(x)}</p>`).join('')}${s.list ? `<ul>${s.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section>`).join('') +
      `<section class="takeaways"><h3>Remember</h3><ul>${l.takeaways.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
    $('startDrill').textContent = `Start the drill: ${L.DRILLS[l.drill].title}`;
    go('lesson');
  }
  $('startDrill').addEventListener('click', () => startDrill(lessonIdx));

  function startDrill(i) {
    const key = L.LESSONS[i].drill;
    drill = { lesson: i, key, qs: L.makeDrill(key), n: 0, right: 0, picked: null, done: false };
    go('drill');
    renderDrill();
  }
  $('drillBack').addEventListener('click', () => openLesson(drill ? drill.lesson : 0));

  function renderDrill() {
    const d = drill;
    $('drillTitle').textContent = L.DRILLS[d.key].title;
    $('drillCount').textContent = d.done ? '' : `${d.n + 1} / ${d.qs.length}`;
    $('drillBar').style.width = `${((d.n + (d.picked !== null || d.done ? 1 : 0)) / d.qs.length) * 100}%`;
    if (d.done) return renderDrillResult();
    const q = d.qs[d.n];
    let felt = '';
    if (q.hands) {
      felt = `<div class="drill-felt"><span class="lbl">Board</span><div class="row">${cardsHTML(q.board)}</div>
        <div class="hands">${q.hands.map((x) => `<div><span class="lbl">${esc(x.label)}</span><div class="row">${cardsHTML(x.cards)}</div></div>`).join('')}</div></div>`;
    } else if (q.hole || (q.board && q.board.length)) {
      felt = `<div class="drill-felt">${q.board && q.board.length ? `<span class="lbl">Board</span><div class="row">${cardsHTML(q.board)}</div>` : ''}
        ${q.hole ? `<span class="lbl">Your hand</span><div class="row">${cardsHTML(q.hole, 'big')}</div>` : ''}</div>`;
    }
    $('drillCard').innerHTML = `<p class="q">${esc(q.prompt)}</p>${q.detail ? `<p class="d">${esc(q.detail)}</p>` : ''}${felt}`;
    const n = q.choices.length;
    const ch = $('drillChoices');
    ch.className = 'drill-choices ' + (n === 2 ? 'two' : n === 3 ? 'three' : 'four');
    if (q.choices.some((c) => c.label.length > 14)) ch.className = 'drill-choices';
    ch.innerHTML = q.choices.map((c) => {
      let cls = 'choice';
      if (d.picked !== null) {
        if (L.isRight(q, c.key) && (c.key === q.answer || c.key === d.picked)) cls += ' right';
        else if (c.key === d.picked) cls += ' wrong';
      }
      return `<button class="${cls}" data-key="${esc(c.key)}" type="button" ${d.picked !== null ? 'disabled' : ''}>${esc(c.label)}</button>`;
    }).join('');
    const ex = $('drillExplain');
    ex.hidden = d.picked === null;
    $('drillNext').hidden = d.picked === null;
    if (d.picked !== null) {
      const right = L.isRight(q, d.picked);
      ex.className = 'drill-explain' + (right ? '' : ' bad');
      const alt = right && d.picked !== q.answer ? ` (Also fine. The best answer is “${q.choices.find((c) => c.key === q.answer).label}”.)` : '';
      ex.innerHTML = `<b>${right ? 'Correct!' : 'Not quite.'}${esc(alt)}</b>${esc(q.explain)}`;
      $('drillNext').textContent = d.n + 1 >= d.qs.length ? 'See my score' : 'Next';
    }
  }
  $('drillChoices').addEventListener('click', (e) => {
    const b = e.target.closest('[data-key]');
    if (!b || !drill || drill.picked !== null) return;
    drill.picked = b.dataset.key;
    const ok = L.isRight(drill.qs[drill.n], drill.picked);
    if (ok) drill.right++;
    buzz(ok ? 10 : 30);
    renderDrill();
    $('drillExplain').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('drillNext').addEventListener('click', () => {
    if (drill.n + 1 >= drill.qs.length) {
      drill.done = true;
      L.recordDrill(prog, drill.key, drill.right);
      saveProg();
    } else { drill.n++; drill.picked = null; }
    renderDrill();
    window.scrollTo(0, 0);
  });

  function renderDrillResult() {
    const d = drill, passed = d.right >= L.PASS;
    const next = d.lesson + 1 < L.LESSONS.length ? d.lesson + 1 : -1;
    $('drillCard').innerHTML = `<div class="drill-result"><div class="big">${d.right}/${d.qs.length}</div>
      <p>${passed ? (next >= 0 ? `Passed! “${esc(L.LESSONS[next].title)}” is unlocked.` : 'Passed! You\'ve finished every lesson. Now go put it to work at the table.') : `You need ${L.PASS} to pass. Have another look at the lesson and try again. You get new questions every time.`}</p></div>`;
    $('drillChoices').className = 'drill-choices';
    $('drillChoices').innerHTML = `<button class="btn primary" data-again type="button">Try again</button>
      ${passed && next >= 0 ? `<button class="btn ghost" data-next type="button">Next lesson</button>` : ''}
      <button class="btn ghost" data-lessons type="button">Back to lessons</button>`;
    $('drillExplain').hidden = true;
    $('drillNext').hidden = true;
    const ch = $('drillChoices');
    ch.querySelector('[data-again]').addEventListener('click', () => startDrill(d.lesson));
    const nx = ch.querySelector('[data-next]');
    if (nx) nx.addEventListener('click', () => openLesson(next));
    ch.querySelector('[data-lessons]').addEventListener('click', () => go('learn'));
  }

  // ---------------------------------------------------------------- progress
  function meter(m, max, fmt) {
    const v = m.value;
    const pos = (x) => Math.max(0, Math.min(100, (x / max) * 100));
    const inZone = v !== null && v >= m.lo && v <= m.hi;
    const verdict = v === null ? '' : inZone ? ' · right on target' : v < m.lo ? ' · a bit low' : ' · a bit high';
    return `<div class="meter"><div class="meter-top"><span>${esc(m.label)}</span><span>${v === null ? '–' : fmt(v)}${verdict}</span></div>
      <div class="meter-bar"><span class="zone" style="left:${pos(m.lo)}%;width:${pos(m.hi) - pos(m.lo)}%"></span>${v === null ? '' : `<span class="mark" style="left:${pos(v)}%"></span>`}</div>
      <small>${esc(m.about)}</small></div>`;
  }
  function renderProgress() {
    const st = L.stats(prog);
    const lk = L.leaks(prog);
    const pctTxt = (v) => (v === null ? '–' : v + '%');
    let html = `<div class="tiles">
      <div class="tile"><b>${st.hands}</b><span>Hands played</span></div>
      <div class="tile"><b>${pctTxt(st.good)}</b><span>Good decisions</span></div>
      <div class="tile"><b>${pctTxt(st.recentGood)}</b><span>Last 50 decisions</span></div>
      <div class="tile"><b class="${st.net > 0 ? 'up' : st.net < 0 ? 'down' : ''}">${signed(st.net)}</b><span>Chips won</span></div></div>`;
    html += `<div class="panel"><h3>How you play</h3>${st.hands < 20 ? '<p class="empty" style="margin-bottom:12px">These settle down after about 20 hands.</p>' : ''}
      ${meter(st.vpip, 60, (v) => v + '%')}${meter(st.pfr, 60, (v) => v + '%')}${meter(st.aggr, 5, (v) => v)}</div>`;
    html += `<div class="panel"><h3>Biggest leaks</h3>${lk.length ? lk.map((x) => `<div class="leak"><span class="leak-n">${x.count}×</span><div><b>${esc(x.label)}</b><small>${esc(x.tip)}</small></div></div>`).join('')
      : `<p class="empty">${st.graded ? 'No mistakes recorded yet. Nice!' : 'Play some hands and the coach will spot your patterns.'}</p>`}</div>`;
    html += `<div class="panel"><h3>Recent hands</h3>${prog.history.length ? prog.history.map((h, k) => `<button class="hist" data-hist="${k}" type="button">
        <span class="cards2">${cardsHTML(h.hole, 'tiny')}</span>
        <span class="grow">${h.decisions.length ? `<span class="dots">${h.decisions.map((d) => `<span class="gdot ${d.verdict}"></span>`).join('')}</span>` : 'No decisions'}</span>
        <span class="net ${h.net > 0 ? 'up' : h.net < 0 ? 'down' : ''}">${signed(h.net)}</span></button>`).join('')
      : '<p class="empty">Your last 15 hands show up here. Tap one to review it.</p>'}</div>`;
    html += `<div class="panel"><h3>Drills</h3>${L.LESSONS.map((l) => {
      const b = prog.drills[l.drill];
      return `<div class="leak"><span class="leak-n" style="color:${(b || 0) >= L.PASS ? 'var(--good)' : 'var(--muted)'}">${b === undefined ? '–' : b}</span><div><b>${esc(l.title)}</b><small>${b === undefined ? 'Not tried yet' : (b >= L.PASS ? 'Passed' : 'Not passed yet') + ` · best ${b}/${L.DRILL_LEN}`}</small></div></div>`;
    }).join('')}</div>`;
    $('progressBody').innerHTML = html;
    $('progressBody').querySelectorAll('[data-hist]').forEach((b) => b.addEventListener('click', () => openReview(prog.history[+b.dataset.hist])));
  }
  $('resetProgress').addEventListener('click', () => confirmSheet('Reset all progress?', 'This clears your stats, hand history and drill scores. Your current table stays.', 'Reset progress', () => {
    prog = L.newProgress(); saveProg(); renderProgress();
  }));

  // ---------------------------------------------------------------- start
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && screen === 'table' && table && table.hand) step();
  });
  go('home');
})();
