/* App controller: navigation, drill list, bindings UI, practice state machine, results, history, mobile landing. */
(function () {
  const ST = window.ST;
  const { $, $$, el, Input, store, t: T } = ST;
  const params = new URLSearchParams(location.search);
  const FAST = Math.max(0.1, Math.min(20, parseFloat(params.get('fast')) || 1)); // test hook: sim-time multiplier
  const NARROW = window.matchMedia('(max-width: 760px)').matches;

  const settings = Object.assign({ diff: 'normal', look: 2.5, blind: false, pedalStart: true }, store.get('settings', {}));
  const saveSettings = () => store.set('settings', settings);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const exId = (ex) => ex.id.toUpperCase();
  const exById = (id) => ST.EXERCISES.find((e) => e.id === id);

  /* ---------------- navigation ---------------- */
  let view = 'home';
  function show(v) {
    view = v;
    $$('.view').forEach((s) => s.classList.toggle('active', s.id === 'view-' + v));
    document.body.dataset.view = v;
    if (document.activeElement && document.activeElement !== document.body && !document.activeElement.closest('.view.active, #topbar, .modal')) document.activeElement.blur();
    $$('.nav').forEach((b) => b.classList.toggle('active', b.dataset.nav === v));
    if (v === 'home') renderHome();
    if (v === 'history') renderHistory();
    if (v === 'landing') startDemo();
    window.scrollTo(0, 0);
  }
  $$('.nav').forEach((b) => b.addEventListener('click', () => { if (P.phase === 'running' || P.phase === 'countdown') return; P.phase = 'idle'; show(b.dataset.nav); }));
  const goBrand = () => { if (P.phase === 'running' || P.phase === 'countdown') return; P.phase = 'idle'; show(NARROW ? 'landing' : 'home'); };
  $('#brand').addEventListener('click', goBrand);
  $('#res-brand').addEventListener('click', goBrand);

  /* ---------------- home ---------------- */
  function bestKey(ex, diff) { return ex.id + '|' + diff; }
  function suggestions() {
    const hist = store.get('history', []), best = store.get('best', {});
    const list = ST.EXERCISES;
    if (hist.length && exById(hist[0].id)) {
      const last = exById(hist[0].id), i = list.indexOf(last);
      let nx = null;
      for (let k = 1; k <= list.length; k++) { const c = list[(i + k) % list.length]; if (!best[bestKey(c, settings.diff)]) { nx = c; break; } }
      if (!nx) nx = list[(i + 1) % list.length];
      return [{ kind: 'continue', ex: last, last: hist[0] }, { kind: 'next', ex: nx }];
    }
    return [{ kind: 'start', ex: list[0] }, { kind: 'then', ex: list.find((e) => e.mode === 'trail') }];
  }
  function renderHome() {
    $$('#set-diff button').forEach((b) => { b.classList.toggle('sel', b.dataset.diff === settings.diff); b.setAttribute('aria-pressed', b.dataset.diff === settings.diff); });
    $('#set-look').value = settings.look; $('#set-look-v').textContent = (+settings.look).toFixed(1) + 's';
    $('#set-blind').checked = settings.blind; $('#set-pedalstart').checked = settings.pedalStart;
    const D = ST.DIFF[settings.diff];
    $('#diffnote').textContent = T('home.diffnote', { tol: Math.round(D.tol * 100), speed: (1 / D.ts).toFixed(2), look: D.look });
    const best = store.get('best', {});
    const runs = {};
    for (const h of store.get('history', [])) if (h.diff === settings.diff) runs[h.id] = (runs[h.id] || 0) + 1;
    // continue / next
    const cont = $('#home-continue'); cont.innerHTML = '';
    suggestions().forEach((sg, i) => {
      const b = best[bestKey(sg.ex, settings.diff)];
      const meta = sg.kind === 'continue'
        ? [T('home.last', { s: sg.last.score.toFixed(1) }), b ? T('home.bestv', { s: b.score.toFixed(1) }) : ''].filter(Boolean).join(' · ')
        : (b ? T('home.bestv', { s: b.score.toFixed(1) }) : T('home.untried'));
      const it = el('button', { class: 'ci' + (i === 0 ? ' first' : ''), 'data-ex': sg.ex.id },
        `<span class="k">${T('home.' + sg.kind)}</span><span class="cn"><b class="num">${exId(sg.ex)}</b> ${esc(ST.exName(sg.ex))}</span><span class="cm">${meta}</span>${i === 0 ? `<span class="go">${T('home.go')}<kbd>Enter</kbd></span>` : ''}`);
      it.addEventListener('click', () => startExercise(sg.ex.id));
      cont.appendChild(it);
    });
    // drill table
    const host = $('#modes'); host.innerHTML = '';
    for (const m of ST.MODES) {
      const sec = el('div', { class: 'mode' });
      sec.appendChild(el('div', { class: 'mh' }, `<h2>${T('mode.' + m.id + '.name')}</h2><span>${T('mode.' + m.id + '.desc')}</span>`));
      const tb = el('div', { class: 'drills', role: 'list' });
      for (const ex of ST.EXERCISES.filter((e) => e.mode === m.id)) {
        const b = best[bestKey(ex, settings.diff)];
        const r = el('div', { class: 'drow', 'data-ex': ex.id, role: 'button', tabindex: '0', title: ST.exDesc(ex) });
        r.innerHTML = `<span class="id num">${exId(ex)}</span>
          <span class="nm"><b>${esc(ST.exName(ex))}${ex.random ? ` <em>${T('card.random')}</em>` : ''}</b><small>${esc(ST.exDesc(ex))}</small></span>
          <canvas class="pv" aria-hidden="true"></canvas>
          <span class="lv num" aria-label="${T('th.level')} ${ex.lv}/5">L${ex.lv}</span>
          <span class="ch">${ex.lanes.map((l) => `<i style="color:var(--c-${l})" title="${ST.laneName(l)}">${T('lane.s.' + l)}</i>`).join('')}</span>
          <span class="runs num">${runs[ex.id] ? '×' + runs[ex.id] : ''}</span>
          <span class="best num">${b ? `${b.score.toFixed(1)} <i>${b.grade}</i>` : '<span class="muted">—</span>'}</span>`;
        r.addEventListener('click', () => startExercise(ex.id));
        r.addEventListener('keydown', (e) => { if (view === 'home' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); e.stopPropagation(); startExercise(ex.id); } });
        tb.appendChild(r);
        requestAnimationFrame(() => ST.drawPreview(r.querySelector('canvas'), ST.buildExercise(ex, settings.diff, 7)));
      }
      sec.appendChild(tb); host.appendChild(sec);
    }
  }
  $$('#set-diff button').forEach((b) => b.addEventListener('click', () => { settings.diff = b.dataset.diff; settings.look = ST.DIFF[settings.diff].look; saveSettings(); renderHome(); }));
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
      row.innerHTML = `<div class="top"><span class="name" style="color:var(--c-${lane})">${ST.laneName(lane)}</span>${srcSel}
          <button class="small ghost detect">${T('bind.detect')}</button><span class="src">${desc}</span></div>
        <div class="opts">${opts}</div>
        <div class="meter">${info.signed ? '<div class="mid"></div>' : ''}<div class="fill" style="background:var(--c-${lane})"></div><div class="val"></div></div>`;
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
      row.querySelector('.src').innerHTML = r ? `<span class="okc">${T('detect.ok', { r })}</span>` : `<span class="detecting">${T('detect.fail')}</span>`;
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
    const ex = exById(id); if (!ex) return;
    const missing = ex.lanes.filter((l) => !isBound(l));
    if (missing.length) { P.needLanes = missing; openBindings(missing); return; }
    P.ex = ex; P.diff = settings.diff;
    if (!keepSeed) P.seed = ex.random ? (Date.now() & 0x7fffffff) : 1;
    P.track = ST.buildExercise(ex, P.diff, P.seed);
    P.look = settings.look; P.blind = settings.blind;
    P.t = -3; P.rec = { t: [], brake: [], throttle: [], steer: [] };
    P.repLive = P.track.reps.map(() => ({ n: 0, inside: 0 }));
    P.phase = 'ready'; P.armed = false;
    statAcc = { n: 0, inside: 0 };
    show('practice');
    renderPracticeText();
    updateLiveStats(true);
  }
  function setLine(ex, diff, blind, track) {
    return { title: `${exId(ex)} · ${ST.exName(ex)}`, diff: ST.diffName(diff) + (blind ? T('pr.blind') : ''), sub: `±${Math.round(track.tol * 100)}% · ${P.look.toFixed(1)}s` + (ex.random ? ` · #${P.seed % 10000}` : '') };
  }
  function renderPracticeText() {
    const ex = P.ex; if (!ex) return;
    const s = setLine(ex, P.diff, P.blind, P.track);
    $('#pr-title').textContent = s.title; $('#pr-diff').textContent = s.diff; $('#pr-sub').textContent = s.sub;
    if (P.phase === 'ready') {
      setOverlay(`<div class="card"><div class="k">${exId(ex)}</div><div class="msg">${esc(ST.exName(ex))}</div><p class="sub">${esc(ST.exDesc(ex))}</p>
        <p class="keys">${settings.pedalStart ? T('pr.startPedal') : ''}${T('pr.startKeys')}</p>
        <button id="pr-go" class="primary">${T('pr.start')}</button></div>`);
      $('#pr-go').addEventListener('click', beginCountdown);
    } else if (P.phase === 'paused') pauseOverlay();
    updateLiveStats(true);
  }
  function beginCountdown() { if (P.phase !== 'ready') return; P.phase = 'countdown'; P.t = -3; setOverlay(null); }
  function pause() { if (P.phase !== 'running' && P.phase !== 'countdown') return; P.prevPhase = P.phase; P.phase = 'paused'; pauseOverlay(); }
  function pauseOverlay() {
    setOverlay(`<div class="card"><div class="big">II</div><div class="msg">${T('pause.title')}</div><p class="keys">${T('pause.keys')}</p>
      <div class="acts strip"><button id="pz-res" class="primary">${T('pause.resume')}</button><button id="pz-rst" class="ghost">${T('pause.restart')}</button><button id="pz-q" class="ghost">${T('pause.quit')}</button></div></div>`);
    $('#pz-res').onclick = resume; $('#pz-rst').onclick = () => startExercise(P.ex.id, true); $('#pz-q').onclick = quit;
  }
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
    else if (view === 'home' && e.code === 'Enter' && (document.activeElement === document.body || !document.activeElement)) { const f = $('#home-continue .ci.first'); if (f) { startExercise(f.dataset.ex); e.preventDefault(); } }
  });
  window.addEventListener('blur', () => { if (P.phase === 'running') pause(); });

  // display-only: is this sample part of the scored region (target active or user off target)?
  const scoredSample = (lane, tgt, act) => (lane === 'throttle' ? tgt < 0.99 : Math.abs(tgt) > 0.01) || Math.abs(act - tgt) > 0.03;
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
      else setOverlay(`<div class="cd"><div class="big num">${n}</div><div class="sub">${T('cd.ready')}</div></div>`);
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
  let statAcc = { n: 0, inside: 0 }, lastStatHtml = '', lastSecHtml = '';
  const repIndexAt = (t) => { const reps = P.track.reps; let k = 0; for (let i = 0; i < reps.length; i++) if (t >= reps[i].t0) k = i; return k; };
  const mmss = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(1).padStart(4, '0'); };
  function updateLiveStats(force) {
    const tr = P.track; if (!tr) return;
    if (P.phase === 'running') {
      let ins = 0, tot = 0;
      const k = repIndexAt(P.t), rp = tr.reps[k], inRep = P.t >= rp.t0 && P.t <= rp.t1;
      for (const l of tr.active) {
        const tv = ST.Curves.sample(tr, l, P.t), uv = Input.values[l], ok = Math.abs(uv - tv) <= tr.tol;
        tot++; if (ok) ins++;
        if (inRep && scoredSample(l, tv, uv)) { P.repLive[k].n++; if (ok) P.repLive[k].inside++; }
      }
      if (P.t < 0.05) statAcc = { n: 0, inside: 0 };
      statAcc.n += tot; statAcc.inside += ins;
    }
    const t = Math.max(0, P.phase === 'running' ? P.t : 0), k = repIndexAt(t);
    const ib = statAcc.n ? (100 * statAcc.inside / statAcc.n).toFixed(0) + '%' : '—';
    const html = `<span class="k">${T('sb.rep')}</span><span class="v">${P.phase === 'running' ? k + 1 : '—'}<small>/${tr.reps.length}</small></span>
      <span class="k gap">${T('sb.time')}</span><span class="v">${mmss(t)}<small> / ${mmss(tr.duration)}</small></span>
      <span class="k gap">${T('sb.inband')}</span><span class="v">${ib}</span>`;
    if (force || html !== lastStatHtml) { $('#pr-stats').innerHTML = html; lastStatHtml = html; }
    const bl = T(P.phase === 'running' || P.phase === 'countdown' ? 'pr.back' : 'pr.exit'), bs = $('#pr-back span');
    if (bs.textContent !== bl) bs.textContent = bl;
    // sector strip: finished reps coloured by in-band share, current rep fills white
    const sec = tr.reps.map((r, i) => {
      if (P.phase !== 'running' || t < r.t0) return '<i></i>';
      if (t > r.t1) { const L = P.repLive[i], p = L.n ? 100 * L.inside / L.n : 100; return `<i class="${p >= 85 ? 'g' : 'y'}"></i>`; }
      const f = Math.round(100 * (t - r.t0) / (r.t1 - r.t0));
      return `<i><b style="width:${f}%"></b></i>`;
    }).join('');
    if (force || sec !== lastSecHtml) { $('#pr-sectors').innerHTML = sec; lastSecHtml = sec; }
  }

  /* ---------------- results ---------------- */
  let lastRes = null, repSel = -1, resMode = 'time', perRep = null;
  function perRepInBand(track, res) {
    const out = {};
    for (const l of track.active) {
      const { tgt, act } = res.series[l];
      out[l] = track.reps.map((r) => {
        let n = 0, ins = 0;
        for (let i = Math.max(0, Math.floor(r.t0 * res.hz)); i <= Math.min(tgt.length - 1, Math.ceil(r.t1 * res.hz)); i++) {
          if (!scoredSample(l, tgt[i], act[i])) continue;
          n++; if (Math.abs(act[i] - tgt[i]) <= track.tol) ins++;
        }
        return n ? (100 * ins) / n : 100;
      });
    }
    return out;
  }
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
    repSel = -1; resMode = 'time';
    show('results');
    renderResults();
  }
  let lastPB = null;
  function renderResults() {
    const res = lastRes, { isPB, prev } = lastPB, tr = P.track;
    perRep = perRepInBand(tr, res);
    const s = setLine(P.ex, P.diff, P.blind, tr);
    $('#res-title').textContent = s.title; $('#res-diff').textContent = s.diff; $('#res-sub').textContent = s.sub;
    const ibAll = tr.active.reduce((a, l) => a + res.lanes[l].inTol, 0) / tr.active.length;
    $('#res-stats').innerHTML = `<span class="k">${T('sb.result')}</span><span class="v">${tr.reps.length}<small> ${T('sb.reps')}</small></span>
      <span class="k gap">${T('sb.time')}</span><span class="v">${mmss(tr.duration)}</span>
      <span class="k gap">${T('sb.inband')}</span><span class="v">${(ibAll * 100).toFixed(0)}%</span>`;
    $('#res-grade').textContent = res.grade;
    $('#res-score').textContent = res.overall.toFixed(1);
    const pb = $('#res-pb');
    if (isPB && prev) { pb.className = 'pb new'; pb.innerHTML = `<b>${T('res.pb')}</b><span>${T('res.newbest', { d: (res.overall - prev.score).toFixed(1), p: prev.score.toFixed(1) })}</span>`; }
    else if (isPB) { pb.className = 'pb'; pb.innerHTML = `<span>${T('res.first')}</span>`; }
    else { pb.className = 'pb'; pb.innerHTML = `<span>${T('res.best', { s: prev.score.toFixed(1) })} · ${T('res.behind', { d: (prev.score - res.overall).toFixed(1) })}</span>`; }
    res.tip = res.makeTip ? res.makeTip() : res.tip;
    $('#res-tip').textContent = res.tip;
    // classification table
    const n = tr.reps.length;
    let h = `<thead><tr><th>${T('th.channel')}</th><th>${T('th.score')}</th><th class="c-x">${T('th.smooth')}</th><th class="c-x">${T('th.acc')}</th><th>${T('th.inband')}</th>`
      + tr.reps.map((r, i) => `<th class="r">R${i + 1}</th>`).join('') + `<th>${T('th.rev')}</th><th class="c-x">${T('th.jerk')}</th><th class="c-x">${T('th.rms')}</th></tr></thead><tbody>`;
    for (const l of tr.active) {
      const L = res.lanes[l], pr = perRep[l], bi = pr.indexOf(Math.max(...pr));
      h += `<tr><td class="ln" style="color:var(--c-${l})">${ST.laneName(l)}</td><td class="big">${L.score.toFixed(0)}</td><td class="c-x">${L.smooth.toFixed(0)}</td><td class="c-x">${L.acc.toFixed(0)}</td><td>${(L.inTol * 100).toFixed(0)}%</td>`
        + pr.map((v, j) => `<td class="r"><span class="${j === bi ? 'P' : v >= 85 ? 'G' : 'Y'}">${v.toFixed(0)}</span></td>`).join('')
        + `<td>${L.bad}</td><td class="c-x">${L.jerkRatio.toFixed(2)}</td><td class="c-x">${(L.rms * 100).toFixed(1)}%</td></tr>`;
    }
    $('#res-table').innerHTML = h + '</tbody>';
    $('#res-table').classList.toggle('many', n > 4);
    $('#res-legend').innerHTML = `<span><i class="P"></i>${T('leg.best')}</span><span><i class="G"></i>${T('leg.good')}</span><span><i class="Y"></i>${T('leg.lost')}</span><span class="muted">${T('leg.reps', { n })}</span>`;
    // chart controls
    const mode = $('#res-mode'); mode.innerHTML = '';
    [['time', T('res.mode.time')], ['overlay', T('res.mode.overlay')]].forEach(([m, lbl]) => {
      const b = el('button', { class: m === resMode ? 'sel' : '' }, lbl);
      b.onclick = () => { resMode = m; $$('#res-mode button').forEach((x) => x.classList.toggle('sel', x === b)); drawRes(); };
      mode.appendChild(b);
    });
    const reps = $('#res-reps'); reps.innerHTML = '';
    const mk = (i, lbl) => { const b = el('button', { class: i === repSel ? 'sel' : '' }, lbl); b.onclick = () => { repSel = i; $$('#res-reps button').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); drawRes(); }; reps.appendChild(b); };
    mk(-1, T('res.all')); tr.reps.forEach((r, i) => mk(i, 'R' + (i + 1)));
    $('#chart-legend').innerHTML = `<span><i class="lt"></i>${T('leg.target')}</span><span><i class="lu">${tr.active.map((l) => `<b style="background:var(--c-${l})"></b>`).join('')}</i>${T('leg.you')}</span><span><i class="lb"></i>${T('leg.bad')}</span>`;
    requestAnimationFrame(drawRes);
  }
  function drawRes() {
    if (!lastRes || view !== 'results') return;
    $('#chart-legend').classList.toggle('ov', resMode === 'overlay');
    if (resMode === 'overlay') ST.drawOverlay($('#res-canvas'), P.track, lastRes, repSel);
    else ST.drawReview($('#res-canvas'), P.track, lastRes, repSel >= 0 ? P.track.reps[repSel] : null);
  }
  window.addEventListener('resize', () => { drawRes(); if (view === 'home') $$('.drow').forEach((r) => { const ex = exById(r.dataset.ex); ST.drawPreview(r.querySelector('canvas'), ST.buildExercise(ex, settings.diff, 7)); }); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => drawRes());
  $('#res-retry').addEventListener('click', () => startExercise(P.ex.id, false));
  $('#res-home').addEventListener('click', () => show('home'));
  $('#res-next').addEventListener('click', () => { const i = ST.EXERCISES.indexOf(P.ex); startExercise(ST.EXERCISES[(i + 1) % ST.EXERCISES.length].id); });

  /* ---------------- history: progress by drill + recent runs ---------------- */
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const loc = () => (ST.lang === 'zh' ? 'zh-CN' : 'en-US');
  function shortDate(ms) {
    const d = new Date(ms), now = new Date();
    const hm = d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', hour12: false });
    if (sameDay(d, now)) return T('hist.today') + ' ' + hm;
    return d.toLocaleDateString(loc(), { month: 'short', day: 'numeric' }) + ' ' + hm;
  }
  function spark(vals) {
    if (vals.length < 2) return '';
    const W = 96, H = 24, lo = Math.min(...vals) - 2, hi = Math.max(...vals) + 2;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1) * (W - 4) + 2).toFixed(1)},${(H - 2 - (v - lo) / (hi - lo) * (H - 4)).toFixed(1)}`);
    const last = pts[pts.length - 1].split(',');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${pts.join(' ')}"/><rect x="${+last[0] - 2}" y="${+last[1] - 2}" width="4" height="4"/></svg>`;
  }
  function renderHistory() {
    const best = store.get('best', {}), hist = store.get('history', []);
    const groups = {};
    for (const h of hist) { const k = h.id + '|' + h.diff; (groups[k] = groups[k] || []).push(h); }
    const keys = Array.from(new Set([...Object.keys(best), ...Object.keys(groups)]));
    const order = (k) => { const [id, d] = k.split('|'); const i = ST.EXERCISES.findIndex((e) => e.id === id); return (i < 0 ? 999 : i) * 10 + ['easy', 'normal', 'hard', 'pro'].indexOf(d); };
    keys.sort((a, b) => order(a) - order(b));
    const rows = keys.map((k) => {
      const [id, d] = k.split('|'); const ex = exById(id), g = groups[k] || [], b = best[k];
      const bs = b ? b.score : Math.max(...g.map((x) => x.score));
      const last = g[0];
      const trend = g.slice(0, 8).reverse().map((x) => x.score);
      const delta = last && g[1] ? last.score - g[1].score : null;
      return `<tr><td class="id num c-x">${ex ? exId(ex) : esc(id)}</td><td class="nm">${ex ? esc(ST.exName(ex)) : esc(id)}</td><td class="c-x">${ST.diffName(d)}</td><td class="n c-x">${g.length || '—'}</td>
        <td class="n strong">${bs.toFixed(1)} <i>${b ? b.grade : ''}</i></td><td class="n c-x">${last ? last.score.toFixed(1) : '—'}${delta != null ? ` <small class="${delta >= 0 ? 'G' : 'Y'}">${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}</small>` : ''}</td>
        <td>${spark(trend)}</td><td class="muted c-x">${shortDate(last ? last.date : b.date)}</td></tr>`;
    });
    $('#best-table').innerHTML = rows.length ? `<table class="tt hist"><thead><tr><th class="c-x">${T('th.id')}</th><th>${T('th.exercise')}</th><th class="c-x">${T('th.diff')}</th><th class="n c-x">${T('th.runs')}</th><th class="n">${T('th.best')}</th><th class="n c-x">${T('th.last')}</th><th>${T('th.trend')}</th><th class="c-x">${T('th.date')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : `<p class="muted empty">${T('hist.empty')}</p>`;
    const rr = hist.slice(0, 30).map((h) => {
      const ex = exById(h.id);
      const lanes = ['brake', 'steer', 'throttle'].filter((l) => h.lanes && h.lanes[l]).map((l) => `<span class="sa"><i style="color:var(--c-${l})">${T('lane.s.' + l)}</i> ${T('hist.sa', { s: h.lanes[l].smooth.toFixed(0), a: h.lanes[l].acc.toFixed(0) })}</span>`).join('');
      return `<tr><td class="muted">${shortDate(h.date)}</td><td class="id num c-x">${ex ? exId(ex) : esc(h.id)}</td><td class="nm">${ex ? esc(ST.exName(ex)) : esc(h.id)}</td><td class="c-x">${ST.diffName(h.diff)}${h.blind ? T('hist.blind') : ''}</td><td class="n strong">${h.score.toFixed(1)} <i>${h.grade}</i></td><td class="c-x">${lanes}</td></tr>`;
    });
    $('#recent-table').innerHTML = rr.length ? `<table class="tt hist"><thead><tr><th>${T('th.time')}</th><th class="c-x">${T('th.id')}</th><th>${T('th.exercise')}</th><th class="c-x">${T('th.diff')}</th><th class="n">${T('th.score')}</th><th class="c-x">${T('th.sa')}</th></tr></thead><tbody>${rr.join('')}</tbody></table>` : '<p class="muted">—</p>';
    $('#hist-clear').style.display = rows.length ? '' : 'none';
  }
  $('#hist-clear').addEventListener('click', () => { if (confirm(T('confirm.clear'))) { store.del('best'); store.del('history'); renderHistory(); } });

  /* ---------------- mobile landing: looping demo replay ---------------- */
  let demo = null;
  function buildDemo() {
    const ex = exById('c2'), track = ST.buildExercise(ex, 'normal', 1);
    const rec = { t: [], brake: [], throttle: [], steer: [] }, rnd = ST.rng(7);
    let drift = { brake: 0, throttle: 0, steer: 0 };
    for (let t = 0; t <= track.duration; t += 1 / 60) {
      rec.t.push(t);
      for (const l of ['brake', 'throttle', 'steer']) {
        drift[l] = drift[l] * 0.97 + (rnd() - 0.5) * 0.004;
        let v = ST.Curves.sample(track, l, Math.max(0, t - 0.09)) + drift[l] + 0.012 * Math.sin(t * 2.1 + l.length);
        v = l === 'steer' ? Math.max(-1, Math.min(1, v)) : Math.max(0, Math.min(1, v));
        rec[l].push(v);
      }
    }
    return { track, rec, t: -1.2 };
  }
  let demoRunning = false, demoLast = 0;
  function startDemo() { if (!demo) demo = buildDemo(); if (!demoRunning) { demoRunning = true; demoLast = performance.now(); requestAnimationFrame(demoFrame); } }
  function demoFrame(now) {
    if (view !== 'landing') { demoRunning = false; return; }
    const dt = Math.min(0.1, (now - demoLast) / 1000); demoLast = now;
    demo.t += dt; if (demo.t > demo.track.duration) demo.t = -1.2;
    const t = demo.t, k = Math.max(0, Math.min(demo.rec.t.length - 1, Math.round(t * 60)));
    const part = { t: demo.rec.t.slice(0, t > 0 ? k + 1 : 0), brake: demo.rec.brake.slice(0, t > 0 ? k + 1 : 0), throttle: demo.rec.throttle.slice(0, t > 0 ? k + 1 : 0), steer: demo.rec.steer.slice(0, t > 0 ? k + 1 : 0) };
    const values = { brake: t > 0 ? demo.rec.brake[k] : 0, throttle: t > 0 ? demo.rec.throttle[k] : 1, steer: t > 0 ? demo.rec.steer[k] : 0 };
    ST.drawPractice($('#demo-canvas'), { track: demo.track, t, look: 2.5, blind: false, rec: part, values });
    $('#demo-t').textContent = mmss(Math.max(0, t)) + ' / ' + mmss(demo.track.duration);
    requestAnimationFrame(demoFrame);
  }
  $('#land-copy').addEventListener('click', async () => {
    const url = 'https://jxf-simlab.app/';
    try { if (navigator.share && NARROW) { await navigator.share({ title: 'Sim Lab', url }); return; } await navigator.clipboard.writeText(url); $('#land-copy').textContent = T('land.copied'); }
    catch (e) { $('#land-copy').textContent = url; }
  });
  $('#land-browse').addEventListener('click', () => show('home'));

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
  const landing = NARROW && !params.has('app');
  show(landing ? 'landing' : 'home');
  if (!landing && ST.store.get('bindings', null) == null && !store.get('setupSeen', false)) openBindings();
  requestAnimationFrame(frame);

  // test / automation hook
  window.__st = { P, settings, startExercise, beginCountdown, openBindings, closeBindings, show, get modalOpen() { return modalOpen; }, target: (l, t) => (P.track ? ST.Curves.sample(P.track, l, t == null ? P.t : t) : 0), get view() { return view; }, get lastRes() { return lastRes; }, get perRep() { return perRep; } };
})();
