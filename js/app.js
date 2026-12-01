/* App controller: navigation, menus, bindings UI, practice state machine, results, history. */
(function () {
  const ST = window.ST;
  const { $, $$, el, Input, store, t: T } = ST;
  const params = new URLSearchParams(location.search);
  const FAST = Math.max(0.1, Math.min(20, parseFloat(params.get('fast')) || 1)); // test hook: sim-time multiplier

  const settings = Object.assign({ diff: 'normal', look: 2.5, blind: false, pedalStart: true }, store.get('settings', {}));
  const saveSettings = () => store.set('settings', settings);

  /* ---------------- navigation ---------------- */
  let view = 'home';
  function show(v) {
    view = v;
    $$('.view').forEach((s) => s.classList.toggle('active', s.id === 'view-' + v));
    $$('.nav').forEach((b) => b.classList.toggle('active', b.dataset.nav === v || (v === 'practice' || v === 'results') && b.dataset.nav === 'home'));
    if (v === 'home') renderHome();
    if (v === 'history') renderHistory();
  }
  $$('.nav').forEach((b) => b.addEventListener('click', () => { if (P.phase === 'running' || P.phase === 'countdown') return; P.phase = 'idle'; show(b.dataset.nav); }));

  /* ---------------- home ---------------- */
  function bestKey(ex, diff) { return ex.id + '|' + diff; }
  function renderHome() {
    $('#set-diff').value = settings.diff;
    $('#set-look').value = settings.look; $('#set-look-v').textContent = (+settings.look).toFixed(1) + 's';
    $('#set-blind').checked = settings.blind; $('#set-pedalstart').checked = settings.pedalStart;
    const D = ST.DIFF[settings.diff];
    $('#diffnote').textContent = T('home.diffnote', { tol: Math.round(D.tol * 100), speed: (1 / D.ts).toFixed(2), look: D.look });
    const best = store.get('best', {});
    const host = $('#modes'); host.innerHTML = '';
    for (const m of ST.MODES) {
      const sec = el('div', { class: 'mode' });
      sec.appendChild(el('h2', null, `${T('mode.' + m.id + '.name')} <small>${T('mode.' + m.id + '.desc')}</small>`));
      const cards = el('div', { class: 'cards' });
      for (const ex of ST.EXERCISES.filter((e) => e.mode === m.id)) {
        const b = best[bestKey(ex, settings.diff)];
        const c = el('div', { class: 'card', 'data-ex': ex.id });
        c.innerHTML = `<div class="t">${ST.exName(ex)}</div><div class="d">${ST.exDesc(ex)}</div><canvas></canvas>
          <div class="meta"><span class="lv">${'●'.repeat(ex.lv)}${'○'.repeat(5 - ex.lv)}</span>
          <span class="lanes-tag">${ex.lanes.map((l) => `<i style="background:${ST.LANES[l].color}"></i>`).join('')}${ex.random ? T('card.random') : ''}</span>
          <span class="best">${b ? T('card.best', { s: b.score.toFixed(0), g: b.grade }) : T('card.untried')}</span></div>`;
        c.addEventListener('click', () => startExercise(ex.id));
        cards.appendChild(c);
        requestAnimationFrame(() => ST.drawPreview(c.querySelector('canvas'), ST.buildExercise(ex, settings.diff, 7)));
      }
      sec.appendChild(cards); host.appendChild(sec);
    }
  }
  $('#set-diff').addEventListener('change', (e) => { settings.diff = e.target.value; settings.look = ST.DIFF[settings.diff].look; saveSettings(); renderHome(); });
  $('#set-look').addEventListener('input', (e) => { settings.look = +e.target.value; $('#set-look-v').textContent = settings.look.toFixed(1) + 's'; saveSettings(); });
  $('#set-blind').addEventListener('change', (e) => { settings.blind = e.target.checked; saveSettings(); });
  $('#set-pedalstart').addEventListener('change', (e) => { settings.pedalStart = e.target.checked; saveSettings(); });

  /* ---------------- bindings UI ---------------- */
  const SRC_OPTS = { brake: ['gamepad', 'mouseY', 'keys'], throttle: ['gamepad', 'mouseY', 'keys'], steer: ['gamepad', 'mouseX', 'keys'] };
  const SRC_LBL = (s) => T('src.' + s);
  let detectTimer = null;

  function renderBindRows() {
    const host = $('#bind-rows'); host.innerHTML = '';
    for (const lane of ['brake', 'throttle', 'steer']) {
      const b = Input.bindings[lane], info = ST.LANES[lane];
      const row = el('div', { class: 'brow', 'data-lane': lane });
      row.style.borderLeft = `4px solid ${info.color}`;
      const srcSel = `<select class="src-sel">${SRC_OPTS[lane].map((s) => `<option value="${s}" ${b.source === s ? 'selected' : ''}>${SRC_LBL(s)}</option>`).join('')}</select>`;
      const desc = b.source === 'gamepad' ? (b.index != null ? `${b.kind === 'axis' ? 'Axis' : 'Button'} ${b.index} · ${(b.gpId || '').slice(0, 48)}` : T('bind.unbound')) : '';
      let opts = '';
      if (b.source === 'gamepad') {
        if (lane === 'steer') {
          opts = `<button class="small ghost cal" data-w="center">${T('cal.center')}</button>
            <button class="small ghost cal" data-w="left">${T('cal.left')}</button>
            <button class="small ghost cal" data-w="right">${T('cal.right')}</button>
            <span class="muted calv">C ${(+b.center).toFixed(3)} / L ${(+b.left).toFixed(3)} / R ${(+b.right).toFixed(3)}</span>
            <label>${T('bind.wheelDeg')} <input type="number" class="num" data-k="wheelDeg" value="${b.wheelDeg}" min="90" max="2520" step="10">°</label>
            <label>${T('bind.lockDeg')} <input type="number" class="num" data-k="lockDeg" value="${b.lockDeg}" min="10" max="1260" step="5">°</label>
            <span class="muted">${T('bind.scale', { x: Input.steerScale(b).toFixed(2), deg: b.lockDeg })}</span>`;
        } else {
          opts = `<button class="small ghost cal" data-w="released">${T('cal.released')}</button>
            <button class="small ghost cal" data-w="pressed">${T('cal.pressed')}</button>
            <span class="muted calv">${T('bind.relpress', { r: (+b.released).toFixed(3), p: (+b.pressed).toFixed(3) })}</span>`;
        }
        opts += `<label><input type="checkbox" class="inv" ${b.invert ? 'checked' : ''}> ${T('bind.invert')}</label>
          <label>${T('bind.deadzone')} <input type="range" class="dz" min="0" max="0.15" step="0.005" value="${b.deadzone}"> <span class="dzv">${Math.round(b.deadzone * 100)}%</span></label>`;
      } else if (b.source === 'keys') {
        opts = `<span class="muted">${T('keys.' + lane)}</span>`;
      } else opts = `<span class="muted">${T(b.source === 'mouseY' ? 'mouse.y' : 'mouse.x')}</span>`;
      row.innerHTML = `<div class="top"><span class="name" style="color:${info.color}">${ST.laneName(lane)}</span>${srcSel}
          <button class="small detect">${T('bind.detect')}</button><span class="src">${desc}</span></div>
        <div class="opts">${opts}</div>
        <div class="meter">${info.signed ? '<div class="mid"></div>' : ''}<div class="fill" style="background:${info.color}"></div><div class="val"></div></div>`;
      row.querySelector('.src-sel').addEventListener('change', (e) => { b.source = e.target.value; Input.save(); renderBindRows(); });
      row.querySelector('.detect').addEventListener('click', () => toggleDetect(lane, row));
      row.querySelectorAll('.cal').forEach((btn) => btn.addEventListener('click', () => {
        if (!Input.calibrate(lane, btn.dataset.w)) alert(T('alert.nocal')); renderBindRows();
      }));
      const inv = row.querySelector('.inv'); if (inv) inv.addEventListener('change', (e) => { b.invert = e.target.checked; Input.save(); });
      const dz = row.querySelector('.dz'); if (dz) dz.addEventListener('input', (e) => { b.deadzone = +e.target.value; row.querySelector('.dzv').textContent = Math.round(b.deadzone * 100) + '%'; Input.save(); });
      row.querySelectorAll('.num').forEach((n) => n.addEventListener('change', (e) => { b[n.dataset.k] = Math.max(1, +e.target.value || 1); Input.save(); renderBindRows(); }));
      host.appendChild(row);
    }
  }
  function toggleDetect(lane, row) {
    const btn = row.querySelector('.detect');
    if (Input.detect && Input.detect.lane === lane) { finishDetect(); return; }
    if (Input.detect) Input.cancelDetect();
    if (!Input.pads().length) { row.querySelector('.src').innerHTML = `<span class="detecting">${T('detect.nodev')}</span>`; return; }
    Input.startDetect(lane);
    btn.textContent = T('bind.done');
    row.querySelector('.src').innerHTML = `<span class="detecting">${T('detect.running', { action: T(lane === 'steer' ? 'detect.steer' : 'detect.pedal') })}</span>`;
    clearTimeout(detectTimer);
    detectTimer = setTimeout(finishDetect, 4000);
  }
  function finishDetect() {
    clearTimeout(detectTimer);
    const lane = Input.detect && Input.detect.lane;
    const r = Input.finishDetect();
    renderBindRows();
    if (lane) {
      const row = $(`.brow[data-lane="${lane}"]`);
      row.querySelector('.src').innerHTML = r ? `<span style="color:var(--good)">${T('detect.ok', { r })}</span>` : `<span class="detecting">${T('detect.fail')}</span>`;
    }
  }
  /* ---------------- bindings modal ---------------- */
  const modal = $('#bind-modal');
  let modalOpen = false;
  const isBound = (lane) => { const b = Input.bindings[lane]; return b.source !== 'gamepad' || b.index != null; };
  const gpBound = (lane) => { const b = Input.bindings[lane]; return b.source === 'gamepad' && b.index != null; };
  function renderSteps() {
    const pads = Input.pads().length > 0;
    const steps = [['bind.step1', pads], ['bind.step2', gpBound('brake')], ['bind.step3', gpBound('throttle')], ['bind.step4', gpBound('steer')]];
    const firstTodo = steps.findIndex((s) => !s[1]);
    const html = steps.map(([k, done], i) => `<li class="${done ? 'done' : i === firstTodo ? 'cur' : ''}"><span class="n">${done ? '✓' : i + 1}</span><span>${T(k)}</span></li>`).join('')
      + `<li class="${firstTodo === -1 ? 'done cur' : ''}"><span class="n">${firstTodo === -1 ? '✓' : 5}</span><span>${T('bind.step5')}</span></li>`;
    const host = $('#bind-steps');
    if (host.dataset.h !== html) { host.innerHTML = html; host.dataset.h = html; }
  }
  function openBindings(needLanes) {
    if (P.phase === 'running' || P.phase === 'countdown') return;
    modalOpen = true; modal.classList.remove('hidden'); document.body.classList.add('modal-open');
    const need = $('#bind-need');
    if (needLanes && needLanes.length) { need.textContent = T('bind.need', { lanes: needLanes.map(ST.laneName).join(', ') }); need.classList.remove('hidden'); }
    else { need.textContent = ''; need.classList.add('hidden'); }
    $('#bind-steps').dataset.h = '';
    renderBindRows(); renderSteps(); updateBindLive();
  }
  function closeBindings() {
    if (!modalOpen) return;
    if (Input.detect) { clearTimeout(detectTimer); Input.cancelDetect(); }
    Input.save(); store.set('setupSeen', true);
    modalOpen = false; modal.classList.add('hidden'); document.body.classList.remove('modal-open');
    if (view === 'home') renderHome();
  }
  $('#open-bind').addEventListener('click', () => openBindings());
  $('#bind-close').addEventListener('click', closeBindings);
  $('#bind-done').addEventListener('click', closeBindings);
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeBindings(); });
  $('#bind-reset').addEventListener('click', () => {
    const hasGp = ['brake', 'throttle', 'steer'].some(gpBound);
    if (hasGp && !confirm(T('confirm.reset'))) return;
    Input.reset(); closeBindings();
  });

  function updateBindLive() {
    for (const lane of ['brake', 'throttle', 'steer']) {
      const row = $(`.brow[data-lane="${lane}"]`); if (!row) continue;
      const v = Input.values[lane], f = row.querySelector('.fill');
      if (ST.LANES[lane].signed) { const a = Math.min(v, 0), bb = Math.max(v, 0); f.style.left = (50 + a * 50) + '%'; f.style.width = ((bb - a) * 50) + '%'; }
      else { f.style.left = '0'; f.style.width = v * 100 + '%'; }
      const raw = Input.bindings[lane].source === 'gamepad' ? Input.rawOf(lane) : null;
      row.querySelector('.val').textContent = (ST.LANES[lane].signed ? (v * 100).toFixed(0) : (v * 100).toFixed(0) + '%') + (raw != null ? `  raw ${raw.toFixed(3)}` : '');
      if (Input.detect && Input.detect.lane === lane && Input.detect.best) {
        const bb = Input.detect.best;
        row.querySelector('.src').innerHTML = `<span class="detecting">${T('detect.candidate', { kind: bb.kind === 'axis' ? 'Axis' : 'Button', index: bb.index, delta: bb.delta.toFixed(2) })}</span>`;
      }
    }
    const pads = Input.pads();
    const rp = $('#rawpanel');
    if (!pads.length) { rp.innerHTML = `<p class="muted">${T('raw.nopad')}</p>`; return; }
    rp.innerHTML = pads.map((p) => `<div class="gp"><div class="id">#${p.index} ${escapeHtml(p.id)} <span class="muted">mapping: ${p.mapping || 'none'}</span></div>
      ${p.axes.map((a, i) => `<div class="axrow"><span>Axis ${i}</span><div class="axbar"><b></b><i style="left:${Math.min(50, 50 + a * 50)}%;width:${Math.abs(a) * 50}%"></i></div><span>${a.toFixed(3)}</span></div>`).join('')}
      <div class="btns">${p.buttons.map((b, i) => `<span class="${b.pressed ? 'on' : ''}">${i}${b.value > 0 && b.value < 1 ? ':' + b.value.toFixed(2) : ''}</span>`).join('')}</div></div>`).join('');
  }
  const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function updateDevStatus() {
    const pads = Input.pads();
    const d = $('#devstatus');
    const srcs = ['brake', 'throttle', 'steer'].map((l) => Input.bindings[l].source);
    if (pads.length) { d.textContent = T('dev.count', { n: pads.length, names: pads.map((p) => p.id.split('(')[0].trim()).join(', ') }); d.classList.add('ok'); }
    else { d.textContent = T(srcs.includes('gamepad') ? 'dev.none' : 'dev.mk'); d.classList.remove('ok'); }
  }
  window.addEventListener('gamepadconnected', updateDevStatus);
  window.addEventListener('gamepaddisconnected', updateDevStatus);

  /* ---------------- practice ---------------- */
  const P = { phase: 'idle', ex: null, track: null, t: 0, rec: null, seed: 1, diff: 'normal', armed: false, prevPhase: null };
  const overlay = $('#pr-overlay');
  function setOverlay(html) { if (!html) { overlay.classList.add('hidden'); overlay.innerHTML = ''; } else { overlay.classList.remove('hidden'); overlay.innerHTML = html; } }

  function startExercise(id, keepSeed) {
    const ex = ST.EXERCISES.find((e) => e.id === id); if (!ex) return;
    const missing = ex.lanes.filter((l) => !isBound(l));
    if (missing.length) { P.needLanes = missing; openBindings(missing); return; }
    P.ex = ex; P.diff = settings.diff;
    if (!keepSeed) P.seed = ex.random ? (Date.now() & 0x7fffffff) : 1;
    P.track = ST.buildExercise(ex, P.diff, P.seed);
    P.look = settings.look; P.blind = settings.blind;
    P.t = -3; P.rec = { t: [], brake: [], throttle: [], steer: [] };
    P.phase = 'ready'; P.armed = false;
    show('practice');
    renderPracticeText();
  }
  function renderPracticeText() {
    const ex = P.ex; if (!ex) return;
    $('#pr-title').textContent = ST.exName(ex);
    $('#pr-sub').textContent = T('pr.sub', { diff: ST.diffName(P.diff), tol: Math.round(P.track.tol * 100), look: P.look.toFixed(1) }) + (P.blind ? T('pr.blind') : '') + (ex.random ? ' · seed ' + P.seed : '');
    if (P.phase === 'ready') {
      setOverlay(`<div class="msg">${ST.exDesc(ex)}</div>
        <div class="sub">${settings.pedalStart ? T('pr.startPedal') : ''}${T('pr.startKeys')}</div>
        <button id="pr-go">${T('pr.start')}</button>`);
      $('#pr-go').addEventListener('click', beginCountdown);
    } else if (P.phase === 'paused') pauseOverlay();
  }
  function beginCountdown() { if (P.phase !== 'ready') return; P.phase = 'countdown'; P.t = -3; setOverlay(null); }
  function pause() { if (P.phase !== 'running' && P.phase !== 'countdown') return; P.prevPhase = P.phase; P.phase = 'paused';
    pauseOverlay(); }
  function pauseOverlay() {
    setOverlay(`<div class="big">II</div><div class="msg">${T('pause.title')}</div><div class="sub">${T('pause.keys')}</div>
      <div><button id="pz-res">${T('pause.resume')}</button> <button id="pz-rst" class="ghost">${T('pause.restart')}</button> <button id="pz-q" class="ghost">${T('pause.quit')}</button></div>`);
    $('#pz-res').onclick = resume; $('#pz-rst').onclick = () => startExercise(P.ex.id, true); $('#pz-q').onclick = quit; }
  function resume() { if (P.phase !== 'paused') return; P.phase = P.prevPhase; setOverlay(null); }
  function quit() { P.phase = 'idle'; setOverlay(null); show('home'); }
  $('#pr-back').addEventListener('click', () => { if (P.phase === 'running' || P.phase === 'countdown') pause(); else quit(); });

  window.addEventListener('keydown', (e) => {
    if (modalOpen) { if (e.code === 'Escape') { closeBindings(); e.preventDefault(); } return; }
    if (e.code === 'Escape') {
      if (view === 'practice') { if (P.phase === 'paused') resume(); else if (P.phase === 'ready') quit(); else pause(); }
      else if (view === 'results') show('home');
      e.preventDefault();
    } else if (view === 'practice' && P.phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) { beginCountdown(); e.preventDefault(); }
    else if (view === 'practice' && P.phase === 'paused') { if (e.code === 'KeyR') startExercise(P.ex.id, true); if (e.code === 'KeyQ') quit(); }
    else if (view === 'results' && e.code === 'Enter') { startExercise(P.ex.id, false); e.preventDefault(); }
  });
  window.addEventListener('blur', () => { if (P.phase === 'running') pause(); });

  function stepPractice(dt) {
    if (P.phase === 'ready' && settings.pedalStart) {
      const b = Input.values.brake;
      if (b < 0.1) P.armed = true;
      if ((P.armed && b > 0.6 && Input.bindings.brake.source === 'gamepad') || Input.anyButtonEdge) beginCountdown();
    }
    if (P.phase === 'countdown') {
      P.t += dt * FAST;
      const n = Math.ceil(-P.t);
      if (P.t >= 0) { P.phase = 'running'; P.t = 0; setOverlay(null); }
      else setOverlay(`<div class="big">${n}</div><div class="sub">${T('cd.ready')}</div>`);
    }
    if (P.phase === 'running') {
      P.t += dt * FAST;
      const r = P.rec;
      r.t.push(P.t); r.brake.push(Input.values.brake); r.throttle.push(Input.values.throttle); r.steer.push(Input.values.steer);
      updateLiveStats();
      if (P.t >= P.track.duration) finishRun();
    }
    if (view === 'practice') ST.drawPractice($('#pr-canvas'), { track: P.track, t: P.t, look: P.look, blind: P.blind, rec: P.rec, values: Input.values });
  }
  let statAcc = { n: 0, inside: 0 };
  function updateLiveStats() {
    let ins = 0, tot = 0;
    for (const l of P.track.active) { tot++; if (Math.abs(Input.values[l] - ST.Curves.sample(P.track, l, P.t)) <= P.track.tol) ins++; }
    if (P.t < 0.05) statAcc = { n: 0, inside: 0 };
    statAcc.n += tot; statAcc.inside += ins;
    $('#pr-stats').innerHTML = `<span>${T('stats.time')} <b>${P.t.toFixed(1)}</b>/${P.track.duration.toFixed(0)}s</span><span>${T('stats.inband')} <b>${(100 * statAcc.inside / Math.max(1, statAcc.n)).toFixed(0)}%</b></span>`;
  }

  /* ---------------- results ---------------- */
  let lastRes = null, repSel = -1;
  function finishRun() {
    P.phase = 'done';
    const res = ST.score(P.track, P.rec);
    lastRes = res;
    const key = bestKey(P.ex, P.diff);
    const best = store.get('best', {});
    const prev = best[key];
    const isPB = !prev || res.overall > prev.score;
    if (isPB) { best[key] = { score: res.overall, grade: res.grade, date: Date.now() }; store.set('best', best); }
    const hist = store.get('history', []);
    hist.unshift({ id: P.ex.id, diff: P.diff, score: res.overall, grade: res.grade, date: Date.now(), blind: P.blind,
      lanes: Object.fromEntries(Object.entries(res.lanes).map(([k, v]) => [k, { acc: +v.acc.toFixed(1), smooth: +v.smooth.toFixed(1) }])) });
    store.set('history', hist.slice(0, 200));
    lastPB = { isPB, prev };
    show('results');
    renderResults();
  }
  let lastPB = null;
  function renderResults() {
    const res = lastRes, { isPB, prev } = lastPB;
    $('#res-grade').textContent = res.grade;
    $('#res-score').textContent = res.overall.toFixed(1);
    const pb = $('#res-pb');
    pb.className = isPB ? 'new' : ''; pb.textContent = isPB ? (prev ? T('res.newbest', { p: prev.score.toFixed(1) }) : T('res.first')) : T('res.best', { s: prev.score.toFixed(1) });
    $('#res-title').textContent = `${ST.exName(P.ex)} · ${ST.diffName(P.diff)}${P.blind ? T('pr.blind') : ''}`;
    res.tip = res.makeTip ? res.makeTip() : res.tip;
    $('#res-tip').textContent = '💡 ' + res.tip;
    const barCls = (v) => (v >= 85 ? 'g' : v >= 65 ? 'm' : 'b');
    const tile = (label, value, pct, hint) => `<div class="mt${pct != null ? ' bar' : ''}"${hint ? ` title="${hint}"` : ''}><div class="mv">${value}</div><div class="ml">${label}</div>${pct != null ? `<div class="mb"><i class="${barCls(pct)}" style="width:${Math.max(2, Math.min(100, pct)).toFixed(0)}%"></i></div>` : ''}</div>`;
    $('#res-lanes').innerHTML = P.track.active.map((l) => {
      const L = res.lanes[l], info = ST.LANES[l];
      return `<div class="lanecard" style="--lc:${info.color}">
        <div class="ln"><span class="lname">${ST.laneName(l)}</span><span class="lscore">${L.score.toFixed(0)}<small>/100</small></span></div>
        <div class="mgrid">
          ${tile(T('res.smooth'), L.smooth.toFixed(0), L.smooth)}
          ${tile(T('res.acc'), L.acc.toFixed(0), L.acc)}
          ${tile(T('res.inband'), (L.inTol * 100).toFixed(0) + '%', L.inTol * 100)}
          ${tile(T('res.bad'), `${L.bad} <small>${L.badPerRep.toFixed(1)}${T('res.perCorner')}</small>`, null)}
          ${tile(T('res.jerkS'), '×' + L.jerkRatio.toFixed(2), null, T('res.jerk'))}
          ${tile(T('res.rms'), (L.rms * 100).toFixed(1) + '%', null)}
        </div></div>`;
    }).join('');
    const reps = $('#res-reps');
    reps.innerHTML = '';
    const mk = (i, lbl) => { const b = el('button', { class: 'small ghost' + (i === -1 ? ' sel' : '') }, lbl); b.onclick = () => { repSel = i; $$('#res-reps button').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); drawRes(); }; reps.appendChild(b); };
    mk(-1, T('res.all')); P.track.reps.forEach((r, i) => mk(i, '#' + (i + 1)));
    repSel = -1;
    requestAnimationFrame(drawRes);
  }
  function drawRes() { if (lastRes && view === 'results') ST.drawReview($('#res-canvas'), P.track, lastRes, repSel >= 0 ? P.track.reps[repSel] : null); }
  window.addEventListener('resize', drawRes);
  $('#res-retry').addEventListener('click', () => startExercise(P.ex.id, false));
  $('#res-home').addEventListener('click', () => show('home'));
  $('#res-next').addEventListener('click', () => { const i = ST.EXERCISES.indexOf(P.ex); startExercise(ST.EXERCISES[(i + 1) % ST.EXERCISES.length].id); });

  /* ---------------- history ---------------- */
  function renderHistory() {
    const best = store.get('best', {}), hist = store.get('history', []);
    const rows = Object.entries(best).sort().map(([k, v]) => { const [id, d] = k.split('|'); const ex = ST.EXERCISES.find((e) => e.id === id);
      return `<tr><td>${ex ? ST.exName(ex) : id}</td><td>${ST.diffName(d)}</td><td><b>${v.score.toFixed(1)}</b></td><td>${v.grade}</td><td class="muted">${new Date(v.date).toLocaleString()}</td></tr>`; });
    $('#best-table').innerHTML = rows.length ? `<table class="hist"><tr><th>${T('th.exercise')}</th><th>${T('th.diff')}</th><th>${T('th.best')}</th><th>${T('th.grade')}</th><th>${T('th.date')}</th></tr>${rows.join('')}</table>` : `<p class="muted">${T('hist.empty')}</p>`;
    const rr = hist.slice(0, 30).map((h) => { const ex = ST.EXERCISES.find((e) => e.id === h.id);
      const lanes = Object.entries(h.lanes || {}).map(([k, v]) => `<span style="color:${ST.LANES[k].color}">${T('hist.sa', { lane: ST.laneName(k), s: v.smooth.toFixed(0), a: v.acc.toFixed(0) })}</span>`).join(' ');
      return `<tr><td class="muted">${new Date(h.date).toLocaleString()}</td><td>${ex ? ST.exName(ex) : h.id}</td><td>${ST.diffName(h.diff)}${h.blind ? T('hist.blind') : ''}</td><td><b>${h.score.toFixed(1)}</b> ${h.grade}</td><td>${lanes}</td></tr>`; });
    $('#recent-table').innerHTML = rr.length ? `<table class="hist"><tr><th>${T('th.time')}</th><th>${T('th.exercise')}</th><th>${T('th.diff')}</th><th>${T('th.score')}</th><th>${T('th.sa')}</th></tr>${rr.join('')}</table>` : '<p class="muted">—</p>';
  }
  $('#hist-clear').addEventListener('click', () => { if (confirm(T('confirm.clear'))) { store.del('best'); store.del('history'); renderHistory(); } });

  /* ---------------- main loop ---------------- */
  let last = performance.now(), lastSlow = 0;
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    Input.update(dt);
    if (view === 'practice') stepPractice(dt);
    if (now - lastSlow > 100) { lastSlow = now; updateDevStatus(); if (modalOpen) { updateBindLive(); renderSteps(); } }
    requestAnimationFrame(frame);
  }
  ST.$$('[data-lang]').forEach((b) => b.addEventListener('click', () => ST.setLang(b.dataset.lang)));
  ST.onLangChange = () => {
    updateDevStatus();
    if (view === 'home' || view === 'history') show(view);
    if (modalOpen) { renderBindRows(); $('#bind-steps').dataset.h = ''; renderSteps(); if (!$('#bind-need').classList.contains('hidden')) $('#bind-need').textContent = T('bind.need', { lanes: (P.needLanes || []).map(ST.laneName).join(', ') }); }
    else if (view === 'practice') renderPracticeText();
    else if (view === 'results' && lastRes) { renderResults(); }
  };
  ST.applyI18n();
  show('home');
  if (ST.store.get('bindings', null) == null && !store.get('setupSeen', false)) openBindings();
  requestAnimationFrame(frame);

  // test / automation hook
  window.__st = { P, settings, startExercise, beginCountdown, openBindings, closeBindings, get modalOpen() { return modalOpen; }, target: (l, t) => (P.track ? ST.Curves.sample(P.track, l, t == null ? P.t : t) : 0), get view() { return view; }, get lastRes() { return lastRes; } };
})();
