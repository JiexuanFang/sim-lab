/* Target-curve engine.
   A lane is described by keyframes [t, value, ease]; ease describes the segment ARRIVING at the key:
     'c' cosine (smoothstep-like), 'l' linear, 'e' exponential-out (fast first, long tail — classic trail release),
     'i' exponential-in (slow first then faster — progressive throttle), 's' smootherstep.
   The lane is sampled at 100 Hz and lightly Gaussian-smoothed so every corner is rounded like real pro telemetry. */
(function () {
  const ST = window.ST;
  const RATE = 100;

  const EASE = {
    l: (u) => u,
    c: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
    s: (u) => u * u * u * (u * (u * 6 - 15) + 10),
    e: (u) => (1 - Math.exp(-3.2 * u)) / (1 - Math.exp(-3.2)),
    i: (u) => (Math.exp(2.2 * u) - 1) / (Math.exp(2.2) - 1),
  };

  function evalKeys(keys, t) {
    if (!keys.length) return 0;
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1, ez] = keys[i];
      if (t <= t1) {
        const [t0, v0] = keys[i - 1];
        const u = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
        return v0 + (v1 - v0) * (EASE[ez] || EASE.c)(u);
      }
    }
    return keys[keys.length - 1][1];
  }

  function gaussSmooth(arr, sigmaSamples) {
    if (sigmaSamples <= 0.5) return arr;
    const r = Math.ceil(sigmaSamples * 3);
    const w = []; let ws = 0;
    for (let k = -r; k <= r; k++) { const x = Math.exp(-(k * k) / (2 * sigmaSamples * sigmaSamples)); w.push(x); ws += x; }
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      let s = 0;
      for (let k = -r; k <= r; k++) { const j = Math.min(arr.length - 1, Math.max(0, i + k)); s += arr[j] * w[k + r]; }
      out[i] = s / ws;
    }
    return out;
  }

  /** Build a sampled Track from an exercise spec {duration, lanes:{brake:[keys],...}, reps:[{t0,t1}]} */
  function buildTrack(spec, smoothSec = 0.035) {
    const n = Math.ceil(spec.duration * RATE) + 1;
    const track = { duration: spec.duration, rate: RATE, n, lanes: {}, active: Object.keys(spec.lanes), reps: spec.reps || [] };
    for (const lane of track.active) {
      const keys = spec.lanes[lane].slice().sort((a, b) => a[0] - b[0]);
      const raw = new Float32Array(n);
      for (let i = 0; i < n; i++) raw[i] = evalKeys(keys, i / RATE);
      const sm = gaussSmooth(raw, smoothSec * RATE);
      const lo = lane === 'steer' ? -1 : 0;
      for (let i = 0; i < n; i++) sm[i] = Math.min(1, Math.max(lo, sm[i]));
      track.lanes[lane] = sm;
    }
    return track;
  }

  function sample(track, lane, t) {
    const a = track.lanes[lane];
    if (!a) return 0;
    const x = t * track.rate;
    if (x <= 0) return a[0];
    if (x >= track.n - 1) return a[track.n - 1];
    const i = Math.floor(x), f = x - i;
    return a[i] + (a[i + 1] - a[i]) * f;
  }

  ST.Curves = { RATE, EASE, evalKeys, gaussSmooth, buildTrack, sample };
})();
