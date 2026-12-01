/* Input layer: Gamepad API bindings + calibration, with mouse/keyboard fallback. */
(function () {
  const ST = window.ST;
  const { clamp } = ST;

  const DEFAULTS = () => ({
    brake: { source: 'mouseY', gpId: null, gpIndex: null, kind: 'axis', index: null, released: -1, pressed: 1, invert: false, deadzone: 0.02, key: 'KeyS', key2: 'ArrowDown' },
    throttle: { source: 'keys', gpId: null, gpIndex: null, kind: 'axis', index: null, released: -1, pressed: 1, invert: false, deadzone: 0.02, key: 'KeyW', key2: 'ArrowUp' },
    steer: { source: 'mouseX', gpId: null, gpIndex: null, kind: 'axis', index: null, center: 0, left: -1, right: 1, invert: false, deadzone: 0.0, wheelDeg: 900, lockDeg: 90, keyL: 'KeyA', keyR: 'KeyD' },
  });

  const Input = (ST.Input = {
    bindings: null,
    values: { brake: 0, throttle: 0, steer: 0 },
    mouse: { x: 0.5, y: 1 },     // normalized 0..1 (y: 0 top)
    keys: {},
    keyVals: { brake: 0, throttle: 0, steerL: 0, steerR: 0 },
    detect: null,                // {lane, baseline, best, startT}
    prevButtons: {},
    anyButtonEdge: false,
  });

  Input.load = function () {
    const d = DEFAULTS();
    const s = ST.store.get('bindings', null);
    Input.bindings = d;
    if (s) for (const k of Object.keys(d)) Input.bindings[k] = Object.assign(d[k], s[k] || {});
  };
  Input.save = () => ST.store.set('bindings', Input.bindings);
  Input.reset = () => { Input.bindings = DEFAULTS(); Input.save(); };

  window.addEventListener('mousemove', (e) => {
    Input.mouse.x = clamp(e.clientX / window.innerWidth, 0, 1);
    Input.mouse.y = clamp(e.clientY / window.innerHeight, 0, 1);
  });
  window.addEventListener('keydown', (e) => { Input.keys[e.code] = true; });
  window.addEventListener('keyup', (e) => { Input.keys[e.code] = false; });
  window.addEventListener('blur', () => { Input.keys = {}; });

  Input.pads = function () {
    const raw = navigator.getGamepads ? navigator.getGamepads() : [];
    const out = [];
    for (let i = 0; i < raw.length; i++) if (raw[i]) out.push(raw[i]);
    return out;
  };

  function findPad(b, pads) {
    let p = pads.find((g) => g.id === b.gpId && g.index === b.gpIndex);
    if (!p) p = pads.find((g) => g.id === b.gpId);
    if (!p && b.gpId == null) p = pads.find((g) => g.index === b.gpIndex);
    return p || null;
  }

  function rawOf(b, pads) {
    const p = findPad(b, pads);
    if (!p || b.index == null) return null;
    if (b.kind === 'button') { const bt = p.buttons[b.index]; return bt ? bt.value : null; }
    const v = p.axes[b.index];
    return v == null ? null : v;
  }
  Input.rawOf = (lane) => rawOf(Input.bindings[lane], Input.pads());

  function pedalFromRaw(b, raw) {
    const span = b.pressed - b.released;
    let v = Math.abs(span) < 1e-6 ? 0 : (raw - b.released) / span;
    if (b.invert) v = 1 - v;
    v = clamp(v, 0, 1);
    const dz = b.deadzone || 0;
    if (dz > 0) v = v <= dz ? 0 : (v - dz) / (1 - dz);
    return clamp(v, 0, 1);
  }
  function steerFromRaw(b, raw) {
    let v;
    if (raw >= b.center) v = (b.right - b.center) !== 0 ? (raw - b.center) / (b.right - b.center) : 0;
    else v = (b.left - b.center) !== 0 ? -(raw - b.center) / (b.left - b.center) : 0;
    // handle wheels where "right" raw < center (axis reversed relative to calibration)
    v = clamp(v, -1, 1);
    if (b.invert) v = -v;
    const dz = b.deadzone || 0;
    if (dz > 0) v = Math.abs(v) <= dz ? 0 : Math.sign(v) * (Math.abs(v) - dz) / (1 - dz);
    // scale: full calibrated range = wheelDeg/2 each side; target full lock = lockDeg
    const scale = b.wheelDeg > 0 && b.lockDeg > 0 ? (b.wheelDeg / 2) / b.lockDeg : 1;
    return clamp(v * scale, -1, 1);
  }
  Input.steerScale = (b) => (b.wheelDeg > 0 && b.lockDeg > 0 ? (b.wheelDeg / 2) / b.lockDeg : 1);

  Input.update = function (dt) {
    const pads = Input.pads();
    const B = Input.bindings;
    // key ramps (rate: full in 0.6s up, 0.5s down)
    const ramp = (cur, on) => clamp(cur + (on ? dt / 0.6 : -dt / 0.5), 0, 1);
    Input.keyVals.brake = ramp(Input.keyVals.brake, Input.keys[B.brake.key] || Input.keys[B.brake.key2]);
    Input.keyVals.throttle = ramp(Input.keyVals.throttle, Input.keys[B.throttle.key] || Input.keys[B.throttle.key2]);
    Input.keyVals.steerL = ramp(Input.keyVals.steerL, Input.keys[B.steer.keyL] || Input.keys.ArrowLeft);
    Input.keyVals.steerR = ramp(Input.keyVals.steerR, Input.keys[B.steer.keyR] || Input.keys.ArrowRight);

    for (const lane of ['brake', 'throttle']) {
      const b = B[lane];
      let v = 0;
      if (b.source === 'gamepad') { const r = rawOf(b, pads); v = r == null ? 0 : pedalFromRaw(b, r); }
      else if (b.source === 'mouseY') v = 1 - Input.mouse.y;
      else if (b.source === 'mouseX') v = Input.mouse.x;
      else if (b.source === 'keys') v = Input.keyVals[lane];
      Input.values[lane] = clamp(v, 0, 1);
    }
    {
      const b = B.steer; let v = 0;
      if (b.source === 'gamepad') { const r = rawOf(b, pads); v = r == null ? 0 : steerFromRaw(b, r); }
      else if (b.source === 'mouseX') v = Input.mouse.x * 2 - 1;
      else if (b.source === 'mouseY') v = (1 - Input.mouse.y) * 2 - 1;
      else if (b.source === 'keys') v = Input.keyVals.steerR - Input.keyVals.steerL;
      Input.values.steer = clamp(v, -1, 1);
    }

    // button edge detection (any pad, any button) for "press to start"
    Input.anyButtonEdge = false;
    for (const p of pads) {
      const prev = Input.prevButtons[p.index] || [];
      const cur = p.buttons.map((bt) => bt.pressed);
      for (let i = 0; i < cur.length; i++) if (cur[i] && !prev[i]) Input.anyButtonEdge = true;
      Input.prevButtons[p.index] = cur;
    }

    // auto-detect
    if (Input.detect) stepDetect(pads);
  };

  /* ---------- auto-detect: which pad+axis moved the most ---------- */
  Input.startDetect = function (lane) {
    const pads = Input.pads();
    const baseline = {};
    for (const p of pads) baseline[p.index] = { axes: p.axes.slice(), buttons: p.buttons.map((b) => b.value) };
    Input.detect = { lane, baseline, cands: {}, best: null, startT: performance.now() };
  };
  Input.cancelDetect = () => { Input.detect = null; };

  function stepDetect(pads) {
    const D = Input.detect;
    for (const p of pads) {
      if (!D.baseline[p.index]) D.baseline[p.index] = { axes: p.axes.slice(), buttons: p.buttons.map((b) => b.value) };
      const base = D.baseline[p.index];
      const track = (kind, i, v, b0) => {
        const key = p.index + ':' + kind + ':' + i;
        const d = Math.abs(v - b0);
        const c = D.cands[key] || (D.cands[key] = { delta: 0, gpIndex: p.index, gpId: p.id, kind, index: i, base: b0, extreme: b0 });
        if (d > c.delta) { c.delta = d; c.extreme = v; }
      };
      p.axes.forEach((v, i) => track('axis', i, v, base.axes[i] == null ? 0 : base.axes[i]));
      p.buttons.forEach((bt, i) => track('button', i, bt.value, base.buttons[i] == null ? 0 : base.buttons[i]));
    }
    let best = null;
    for (const k in D.cands) {
      const c = D.cands[k];
      // buttons get a small handicap so a real axis wins when both move (digital buttons jump 0->1)
      const score = c.kind === 'button' ? c.delta * 0.7 : c.delta;
      if (!best || score > best.score) best = Object.assign({ score }, c);
    }
    D.best = best;
  }

  /** Finish detection: apply the best candidate to the binding. Returns description or null. */
  Input.finishDetect = function () {
    const D = Input.detect; Input.detect = null;
    if (!D || !D.best || D.best.delta < 0.15) return null;
    const b = Input.bindings[D.lane];
    b.source = 'gamepad'; b.gpId = D.best.gpId; b.gpIndex = D.best.gpIndex; b.kind = D.best.kind; b.index = D.best.index;
    if (D.lane === 'steer') {
      b.center = D.best.base;
      // set the side that was moved to the extreme seen, mirror for other side if plausible
      const ext = D.best.extreme;
      if (ext > b.center) { b.right = ext; b.left = b.center - (ext - b.center); }
      else { b.left = ext; b.right = b.center + (b.center - ext); }
      // if base looks like a centered axis use full -1..1
      if (Math.abs(b.center) < 0.1) { b.left = -1; b.right = 1; if (ext < b.center) { /* turned left first, fine */ } }
    } else {
      b.released = D.best.base; b.pressed = D.best.extreme; b.invert = false;
    }
    Input.save();
    return `${b.kind === 'axis' ? 'Axis' : 'Button'} ${b.index} @ ${D.best.gpId.slice(0, 40)}`;
  };

  Input.calibrate = function (lane, what) {
    const r = Input.rawOf(lane);
    if (r == null) return false;
    Input.bindings[lane][what] = r;
    Input.save();
    return true;
  };

  Input.load();
})();
