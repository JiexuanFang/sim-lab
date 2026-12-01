/* Scoring: accuracy (RMS error, % inside tolerance) + smoothness (bad reversals, jerk ratio).
   Smoothness is weighted highest, but gated by accuracy so "doing nothing" can't score well. */
(function () {
  const ST = window.ST;
  const HZ = 60;

  function resample(times, vals, N) {
    const out = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const t = i / HZ;
      while (j < times.length - 2 && times[j + 1] < t) j++;
      if (!times.length) { out[i] = 0; continue; }
      if (t <= times[0]) { out[i] = vals[0]; continue; }
      if (t >= times[times.length - 1]) { out[i] = vals[vals.length - 1]; continue; }
      const t0 = times[j], t1 = times[j + 1];
      const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
      out[i] = vals[j] + (vals[j + 1] - vals[j]) * f;
    }
    return out;
  }

  /** Turning points with hysteresis h. Returns indices of local extrema that were confirmed by a move >= h. */
  function turns(sig, h) {
    const out = [];
    let dir = 0, lo = sig[0], hi = sig[0], ext = 0, extI = 0;
    for (let i = 1; i < sig.length; i++) {
      const v = sig[i];
      if (dir === 0) {
        if (v > hi) hi = v; if (v < lo) lo = v;
        if (v - lo >= h) { dir = 1; ext = v; extI = i; } else if (hi - v >= h) { dir = -1; ext = v; extI = i; }
      } else if (dir === 1) {
        if (v > ext) { ext = v; extI = i; } else if (ext - v >= h) { out.push(extI); dir = -1; ext = v; extI = i; }
      } else {
        if (v < ext) { ext = v; extI = i; } else if (v - ext >= h) { out.push(extI); dir = 1; ext = v; extI = i; }
      }
    }
    return out;
  }

  function dilate(mask, r) {
    const out = new Uint8Array(mask.length);
    let last = -1e9;
    for (let i = 0; i < mask.length; i++) { if (mask[i]) last = i; if (i - last <= r) out[i] = 1; }
    last = 1e9;
    for (let i = mask.length - 1; i >= 0; i--) { if (mask[i]) last = i; if (last - i <= r) out[i] = 1; }
    return out;
  }

  // 2nd derivative ("foot/hand acceleration") at 20 Hz. Only evaluated in "calm" stretches where the target
  // itself is gentle (steady release, hold, steering build) so the sharp brake-application corners don't drown out wobble.
  function d2blocks(sig) {
    const B = 3, dt = B / HZ, n = Math.floor(sig.length / B);
    const a = new Float32Array(n), d2 = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < B; k++) s += sig[i * B + k]; a[i] = s / B; }
    for (let i = 1; i < n - 1; i++) d2[i] = (a[i + 1] - 2 * a[i] + a[i - 1]) / (dt * dt);
    return d2;
  }
  function jerkPair(tgt, act, mask) {
    const B = 3, dt = d2blocks(tgt), du = d2blocks(act), n = dt.length;
    const rough = new Uint8Array(n);
    for (let i = 0; i < n; i++) rough[i] = Math.abs(dt[i]) > 5 ? 1 : 0;
    const R = Math.round(0.2 * HZ / B);
    const roughD = dilate(rough, R);
    let st = 0, su = 0, c = 0;
    for (let i = 1; i < n - 1; i++) {
      if (roughD[i]) continue;
      let m = 0; for (let k = 0; k < B; k++) m |= mask[i * B + k];
      if (!m) continue;
      st += dt[i] * dt[i]; su += du[i] * du[i]; c++;
    }
    return c ? { t: Math.sqrt(st / c), u: Math.sqrt(su / c) } : { t: 0, u: 0 };
  }

  function grade(s) {
    return s >= 92 ? 'S' : s >= 85 ? 'A' : s >= 75 ? 'B' : s >= 62 ? 'C' : s >= 50 ? 'D' : 'F';
  }

  ST.score = function (track, rec) {
    const N = Math.max(2, Math.floor(track.duration * HZ));
    const tol = track.tol;
    const reps = Math.max(1, track.reps.length);
    const res = { lanes: {}, N, hz: HZ, series: {} };
    let sum = 0;
    for (const lane of track.active) {
      const tgt = new Float32Array(N);
      for (let i = 0; i < N; i++) tgt[i] = ST.Curves.sample(track, lane, i / HZ);
      const act = resample(rec.t, rec[lane], N);
      const lo = lane === 'steer' ? -1 : 0;
      for (let i = 0; i < N; i++) act[i] = Math.min(1, Math.max(lo, act[i]));
      // light 3-tap smoothing of user signal to ignore single-frame sensor noise
      const actS = new Float32Array(N);
      for (let i = 0; i < N; i++) actS[i] = (act[Math.max(0, i - 1)] + act[i] + act[Math.min(N - 1, i + 1)]) / 3;

      const interesting = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const v = tgt[i];
        interesting[i] = lane === 'throttle' ? (v < 0.99 ? 1 : 0) : (Math.abs(v) > 0.01 ? 1 : 0);
      }
      const mask = dilate(interesting, Math.round(0.15 * HZ));
      for (let i = 0; i < N; i++) if (Math.abs(act[i] - tgt[i]) > 0.03) mask[i] = 1;

      let se = 0, cnt = 0, inT = 0, relErr = 0, relCnt = 0;
      for (let i = 0; i < N; i++) {
        if (!mask[i]) continue;
        const e = act[i] - tgt[i];
        se += e * e; cnt++; if (Math.abs(e) <= tol) inT++;
        const slope = i > 0 ? tgt[i] - tgt[i - 1] : 0;
        const mag = lane === 'steer' ? Math.abs(tgt[i]) : tgt[i];
        if (lane !== 'throttle' && Math.abs(slope) > 0.0015 && Math.sign(slope) === -Math.sign(tgt[i] || 1) && mag > 0.03) { relErr += lane === 'steer' ? e * Math.sign(tgt[i]) : e; relCnt++; }
        if (lane === 'throttle' && slope > 0.0015) { relErr += e; relCnt++; }
      }
      const rms = cnt ? Math.sqrt(se / cnt) : 0;
      const inTol = cnt ? inT / cnt : 1;

      const h = lane === 'steer' ? 0.02 : 0.025;
      const tTurns = turns(tgt, h);
      const uTurns = turns(actS, h);
      // Each target turning point is "owned" by an interval: the plateau around it (target within h of the
      // turn value) plus ±0.25 s. The first user turn inside that interval is expected; any extra are wobble.
      const win = Math.round(0.25 * HZ);
      const ivs = tTurns.map((k) => {
        let l = k, r = k;
        while (l > 0 && Math.abs(tgt[l - 1] - tgt[k]) < h) l--;
        while (r < N - 1 && Math.abs(tgt[r + 1] - tgt[k]) < h) r++;
        return { l: l - win, r: r + win, used: false };
      });
      const bad = [];
      for (const u of uTurns) {
        if (!mask[u]) continue;
        const iv = ivs.find((v) => u >= v.l && u <= v.r && !v.used);
        if (iv) iv.used = true; else bad.push(u);
      }
      const jp = jerkPair(tgt, actS, mask);
      const jr = jp.u / Math.max(jp.t, 1.5);

      const accRms = ST.clamp(100 * (1 - rms / (tol * 3)), 0, 100);
      const acc = 0.5 * inTol * 100 + 0.5 * accRms;
      const badPerRep = bad.length / reps;
      let smooth = 100 * Math.exp(-0.25 * badPerRep) * Math.exp(-0.3 * Math.max(0, jr - 1.3));
      smooth *= Math.pow(Math.min(1, acc / 65), 1.5);
      const score = 0.55 * smooth + 0.45 * acc;
      sum += score;
      res.lanes[lane] = { rms, inTol, bad: bad.length, badIdx: bad, badPerRep, userTurns: uTurns.length, targetTurns: tTurns.length, jerkRatio: jr, smooth, acc, score, relBias: relCnt ? relErr / relCnt : 0 };
      res.series[lane] = { tgt, act };
    }
    res.overall = sum / track.active.length;
    res.grade = grade(res.overall);
    res.tip = makeTip(res, track);
    res.makeTip = () => makeTip(res, track);
    return res;
  };

  function makeTip(res, track) {
    const tips = [];
    let worst = null;
    for (const l of track.active) { const L = res.lanes[l]; if (!worst || L.score < res.lanes[worst].score) worst = l; }
    const W = res.lanes[worst], name = ST.laneName(worst), T = ST.t;
    if (W.badPerRep > 1.5) tips.push(T('tip.reversals', { name, n: W.badPerRep.toFixed(1) }));
    else if (W.jerkRatio > 2) tips.push(T('tip.jerk', { name, x: W.jerkRatio.toFixed(1) }));
    if (Math.abs(W.relBias) > track.tol * 0.6) {
      if (worst === 'throttle') tips.push(T(W.relBias > 0 ? 'tip.thrEarly' : 'tip.thrLate'));
      else tips.push(T(W.relBias > 0 ? 'tip.relSlow' : 'tip.relFast', { lane: name }));
    }
    if (W.inTol < 0.5 && !tips.length) tips.push(T('tip.inband', { name, p: (W.inTol * 100).toFixed(0) }));
    if (!tips.length) tips.push(T(res.overall >= 85 ? 'tip.great' : 'tip.good'));
    return tips.join(' ');
  }

  ST.Scoring = { turns, resample, jerkPair, grade, HZ };
})();
