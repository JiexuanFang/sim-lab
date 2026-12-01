/* Exercise library. Each exercise builds a spec from parameterized smooth shapes.
   ts = time scale from difficulty (bigger = slower, easier). rng = seeded random. */
(function () {
  const ST = window.ST;

  function Builder(ts, lanes) {
    this.ts = ts;
    this.lanes = {};
    for (const l of lanes) this.lanes[l] = [];
    this.reps = [];
    if (this.lanes.brake) this.k('brake', 0, 0);
    if (this.lanes.steer) this.k('steer', 0, 0);
    if (this.lanes.throttle) this.k('throttle', 0, 1);
  }
  Builder.prototype.k = function (lane, t, v, e) { if (this.lanes[lane]) this.lanes[lane].push([t, v, e || 'c']); };
  Builder.prototype.d = function (x) { return x * this.ts; };

  /** Straight-line brake application. Returns time brake reaches 0. */
  Builder.prototype.brake = function (t0, p) {
    const d = (x) => this.d(x);
    const peak = p.peak, ramp = d(p.ramp || 0.15), hold = d(p.hold || 0), rel = d(p.release || 1.2);
    const dec = p.decay || 0;
    this.k('brake', t0, 0, 'l');
    this.k('brake', t0 + ramp, peak, 'c');
    if (hold > 0) this.k('brake', t0 + ramp + hold, peak * (1 - dec), dec ? 'c' : 'l');
    const tEnd = t0 + ramp + hold + rel;
    if (p.mid) { // two-stage release: [fraction of time, value]
      this.k('brake', t0 + ramp + hold + rel * p.mid[0], p.mid[1], p.shape || 'l');
      this.k('brake', tEnd, 0, p.shape2 || p.shape || 'l');
    } else this.k('brake', tEnd, 0, p.shape || 'l');
    return tEnd;
  };

  /** A full corner: (throttle lift) → brake → trail release while steering builds → apex → throttle while unwinding. */
  Builder.prototype.corner = function (t0, p) {
    const d = (x) => this.d(x);
    const dir = p.dir || 1;
    let tb2 = t0;
    if (p.peak > 0) {
      if (this.lanes.throttle) { this.k('throttle', t0 - d(0.12), 1, 'l'); this.k('throttle', t0 + d(0.04), 0, 'c'); }
      tb2 = this.brake(t0, p);
    } else if (this.lanes.throttle && p.lift != null) { // lift-only corner
      this.k('throttle', t0 - d(0.05), 1, 'l'); this.k('throttle', t0 + d(0.35), p.lift, 'c');
    }
    const relStart = tb2 - d(p.release || 1.2);
    const tS = p.peak > 0 ? relStart + d(p.release || 1.2) * (p.turnIn != null ? p.turnIn : 0.45) : t0 + d(0.1);
    const tA = p.peak > 0 ? tb2 + d(p.steerLate != null ? p.steerLate : 0.15) : t0 + d(p.build || 0.6);
    const tU = tA + d(p.apex != null ? p.apex : 0.5);
    const tE = tU + d(p.unwind || 1.4);
    this.k('steer', tS, 0, 'l');
    this.k('steer', tA, p.steer * dir, p.steerEase || 'c');
    this.k('steer', tU, p.steer * dir * (p.apexDrift || 1), 'l');
    this.k('steer', tE, 0, 'c');
    if (this.lanes.throttle) {
      if (p.peak > 0) {
        if (p.coast != null) {
          const tc = tb2 + d(p.coastGap != null ? p.coastGap : 0.05);
          this.k('throttle', tc, 0, 'l');
          this.k('throttle', tc + d(0.35), p.coast, 'c');
          this.k('throttle', tU, p.coast + (p.coastRise || 0.04), 'l');
        } else this.k('throttle', tU, 0, 'l');
      } else this.k('throttle', tU, p.lift != null ? p.lift : 0.6, 'l');
      this.k('throttle', tU + d(p.unwind || 1.4) * (p.thrFrac || 0.9), 1, p.thrEase || 'c');
    }
    this.reps.push({ t0: t0 - 0.3, t1: tE + 0.3 });
    return tE;
  };

  Builder.prototype.done = function (tEnd) {
    return { duration: tEnd + 1.6, lanes: this.lanes, reps: this.reps };
  };

  // helper: sequence brake-only reps
  function brakeSeq(ts, list, gap = 1.6) {
    const B = new Builder(ts, ['brake']);
    let t = 1.5;
    for (const p of list) {
      const e = B.brake(t, p);
      B.reps.push({ t0: t - 0.3, t1: e + 0.4 });
      t = e + B.d(gap);
    }
    return B.done(t - B.d(gap));
  }
  function cornerSeq(ts, lanes, list, gap = 1.8) {
    const B = new Builder(ts, lanes);
    let t = 1.8;
    for (const p of list) { const e = B.corner(t, p); t = e + B.d(p.gap != null ? p.gap : gap); }
    return B.done(t - B.d(gap));
  }

  /* -------- random corner generators -------- */
  function randBrakeParams(r) {
    const kind = r.pick(['lin', 'exp', 'hold', 'light', 'two']);
    if (kind === 'light') return { peak: r.range(0.2, 0.4), ramp: r.range(0.15, 0.3), hold: r.range(0, 0.2), release: r.range(0.5, 1.0), shape: 'c' };
    if (kind === 'hold') return { peak: r.range(0.7, 0.95), ramp: r.range(0.1, 0.18), hold: r.range(0.8, 1.8), decay: r.range(0.03, 0.12), release: r.range(0.5, 1.0), shape: 'c' };
    if (kind === 'two') return { peak: r.range(0.8, 1), ramp: 0.12, hold: 0.25, decay: 0.05, release: r.range(1.4, 2.4), mid: [0.35, r.range(0.35, 0.5)], shape: 'c', shape2: 'e' };
    return { peak: r.range(0.6, 1), ramp: r.range(0.1, 0.2), hold: r.range(0.1, 0.5), decay: r.range(0, 0.08), release: r.range(0.8, 2.4), shape: kind === 'exp' ? 'e' : 'l' };
  }
  function randCornerParams(r, withThrottle) {
    const type = r.pick(['hairpin', 'medium', 'medium', 'fast', 'kink']);
    const dir = r() < 0.5 ? -1 : 1;
    if (type === 'kink' && withThrottle) return { peak: 0, lift: r.range(0.45, 0.8), steer: r.range(0.15, 0.3), dir, apex: r.range(0.3, 0.7), unwind: r.range(0.6, 1.0), thrFrac: 0.9 };
    if (type === 'fast') return { peak: r.range(0.2, 0.45), ramp: 0.2, hold: 0.1, release: r.range(0.6, 1.0), shape: 'c', turnIn: 0.2, steer: r.range(0.2, 0.4), dir, apex: r.range(0.6, 1.2), coast: r.range(0.3, 0.5), unwind: r.range(1.0, 1.6) };
    if (type === 'hairpin') return { peak: r.range(0.85, 1), ramp: 0.12, hold: r.range(0.3, 0.6), decay: 0.06, release: r.range(1.6, 2.4), shape: 'e', turnIn: r.range(0.35, 0.55), steer: r.range(0.7, 0.95), dir, apex: r.range(0.3, 0.7), coast: r.range(0.08, 0.18), unwind: r.range(1.6, 2.4), thrEase: 'i' };
    return { peak: r.range(0.6, 0.9), ramp: 0.14, hold: r.range(0.1, 0.35), decay: 0.04, release: r.range(1.1, 1.8), shape: r.pick(['l', 'e']), turnIn: r.range(0.3, 0.6), steer: r.range(0.35, 0.65), dir, apex: r.range(0.3, 0.9), coast: r.range(0.15, 0.3), unwind: r.range(1.1, 1.8) };
  }

  const EX = [];
  const add = (mode, o) => EX.push(Object.assign({ mode }, o));

  /* ===== Mode A: Brake only ===== */
  add('brake', { id: 'b1', lv: 1, lanes: ['brake'],
    build: (ts) => brakeSeq(ts, [0, 1, 2, 3, 4].map(() => ({ peak: 0.9, ramp: 0.18, hold: 0.25, release: 1.5, shape: 'l' }))) });
  add('brake', { id: 'b2', lv: 2, lanes: ['brake'],
    build: (ts) => brakeSeq(ts, [1.6, 2.0, 1.8, 2.4, 2.0].map((r) => ({ peak: 0.88, ramp: 0.15, hold: 0.2, decay: 0.03, release: r, shape: 'e' }))) });
  add('brake', { id: 'b3', lv: 2, lanes: ['brake'],
    build: (ts) => brakeSeq(ts, [[0.85, 1.6], [0.8, 2.0], [0.9, 1.4], [0.75, 2.2]].map(([p, h]) => ({ peak: p, ramp: 0.14, hold: h, decay: 0.08, release: 0.7, shape: 'c' }))) });
  add('brake', { id: 'b4', lv: 3, lanes: ['brake'],
    build: (ts) => brakeSeq(ts, [0.3, 0.22, 0.35, 0.25, 0.3, 0.2].map((p) => ({ peak: p, ramp: 0.22, hold: 0.15, release: 0.7, shape: 'c' })), 1.2) });
  add('brake', { id: 'b5', lv: 3, lanes: ['brake'],
    build: (ts) => brakeSeq(ts, [0.8, 2.5, 1.5, 0.8, 2.0, 1.2].map((r) => ({ peak: 0.9, ramp: 0.14, hold: 0.2, release: r, shape: r > 1.6 ? 'e' : 'l' }))) });
  add('brake', { id: 'b6', lv: 4, lanes: ['brake'],
    build: (ts) => brakeSeq(ts, [0.4, 0.5, 0.35, 0.45].map((m) => ({ peak: 0.95, ramp: 0.12, hold: 0.3, decay: 0.05, release: 2.0, mid: [0.3, m], shape: 'c', shape2: 'e' }))) });
  add('brake', { id: 'b7', lv: 5, lanes: ['brake'], random: true,
    build: (ts, r) => brakeSeq(ts, Array.from({ length: 6 }, () => randBrakeParams(r))) });

  /* ===== Mode B: Brake + Steering (trail braking) ===== */
  const BS = ['brake', 'steer'];
  add('trail', { id: 's1', lv: 1, lanes: BS,
    build: (ts) => cornerSeq(ts, BS, [1, -1, 1, -1].map((dir) => ({ peak: 0.8, ramp: 0.16, hold: 0.25, release: 1.6, shape: 'l', turnIn: 0.4, steer: 0.45, dir, apex: 0.5, unwind: 1.4 }))) });
  add('trail', { id: 's2', lv: 2, lanes: BS,
    build: (ts) => cornerSeq(ts, BS, [1, -1, 1].map((dir) => ({ peak: 0.95, ramp: 0.12, hold: 0.4, decay: 0.06, release: 2.2, shape: 'e', turnIn: 0.4, steer: 0.85, dir, apex: 0.5, unwind: 2.0 }))) });
  add('trail', { id: 's3', lv: 3, lanes: BS,
    build: (ts) => cornerSeq(ts, BS, [[0.3, 0.3, 1], [0.4, 0.35, -1], [0.25, 0.25, 1], [0.35, 0.4, -1]].map(([pk, st, dir]) => ({ peak: pk, ramp: 0.2, hold: 0.1, release: 0.8, shape: 'c', turnIn: 0.2, steer: st, dir, apex: 1.0, unwind: 1.4 })), 1.4) });
  add('trail', { id: 's4', lv: 4, lanes: BS,
    build: (ts) => cornerSeq(ts, BS, [1, -1, 1, -1].map((dir) => ({ peak: 0.85, ramp: 0.14, hold: 0.2, release: 1.6, shape: 'e', turnIn: 0.5, steer: 0.5, dir, apex: 0.9, apexDrift: 1.25, steerLate: 0.3, unwind: 1.5 }))) });
  add('trail', { id: 's5', lv: 5, lanes: BS, random: true,
    build: (ts, r) => cornerSeq(ts, BS, Array.from({ length: 5 }, () => randCornerParams(r, false))) });

  /* ===== Mode C: Full corner ===== */
  const ALL = ['brake', 'steer', 'throttle'];
  add('full', { id: 'c1', lv: 1, lanes: ALL,
    build: (ts) => cornerSeq(ts, ALL, [1, -1, 1, -1].map((dir) => ({ peak: 0.8, ramp: 0.15, hold: 0.25, release: 1.5, shape: 'l', turnIn: 0.45, steer: 0.5, dir, apex: 0.6, coast: 0.2, unwind: 1.6 })), 2.0) });
  add('full', { id: 'c2', lv: 2, lanes: ALL,
    build: (ts) => cornerSeq(ts, ALL, [1, -1, 1].map((dir) => ({ peak: 0.95, ramp: 0.12, hold: 0.4, decay: 0.06, release: 2.0, shape: 'e', turnIn: 0.4, steer: 0.85, dir, apex: 0.5, coast: 0.1, unwind: 2.2, thrEase: 'i' })), 2.0) });
  add('full', { id: 'c3', lv: 3, lanes: ALL,
    build: (ts) => cornerSeq(ts, ALL, [
      { peak: 0, lift: 0.6, steer: 0.22, dir: 1, apex: 0.6, unwind: 0.9 },
      { peak: 0.3, ramp: 0.2, hold: 0.1, release: 0.7, shape: 'c', turnIn: 0.2, steer: 0.32, dir: -1, apex: 0.9, coast: 0.4, unwind: 1.3 },
      { peak: 0, lift: 0.45, steer: 0.28, dir: -1, apex: 0.5, unwind: 0.9 },
      { peak: 0.4, ramp: 0.2, hold: 0.15, release: 0.9, shape: 'c', turnIn: 0.25, steer: 0.38, dir: 1, apex: 0.8, coast: 0.35, unwind: 1.4 },
    ], 1.6) });
  add('full', { id: 'c4', lv: 4, lanes: ALL,
    build: (ts) => cornerSeq(ts, ALL, [
      { peak: 0.7, ramp: 0.14, hold: 0.15, release: 1.1, shape: 'l', turnIn: 0.4, steer: 0.45, dir: 1, apex: 0.3, coast: 0.25, unwind: 0.9, gap: 0.15 },
      { peak: 0.3, ramp: 0.15, hold: 0.05, release: 0.6, shape: 'c', turnIn: 0.2, steer: 0.5, dir: -1, apex: 0.4, coast: 0.3, unwind: 1.4, gap: 2.0 },
      { peak: 0.85, ramp: 0.12, hold: 0.2, release: 1.4, shape: 'e', turnIn: 0.45, steer: 0.55, dir: -1, apex: 0.3, coast: 0.2, unwind: 0.9, gap: 0.15 },
      { peak: 0.25, ramp: 0.15, hold: 0.05, release: 0.6, shape: 'c', turnIn: 0.2, steer: 0.45, dir: 1, apex: 0.5, coast: 0.3, unwind: 1.5 },
    ], 2.0) });
  add('full', { id: 'c5', lv: 5, lanes: ALL, random: true,
    build: (ts, r) => cornerSeq(ts, ALL, Array.from({ length: 6 }, () => randCornerParams(r, true)), 1.8) });

  ST.MODES = [
    { id: 'brake' },
    { id: 'trail' },
    { id: 'full' },
  ];
  ST.EXERCISES = EX;
  ST.DIFF = {
    easy: { ts: 1.3, tol: 0.12, look: 3.0 },
    normal: { ts: 1.0, tol: 0.08, look: 2.5 },
    hard: { ts: 0.85, tol: 0.055, look: 2.0 },
    pro: { ts: 0.72, tol: 0.035, look: 1.6 },
  };
  ST.buildExercise = function (ex, diffKey, seed) {
    const D = ST.DIFF[diffKey] || ST.DIFF.normal;
    const r = ST.rng(seed || 1);
    const spec = ex.build(D.ts, r);
    const track = ST.Curves.buildTrack(spec);
    track.tol = D.tol;
    return track;
  };
})();
