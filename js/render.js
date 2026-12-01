/* Canvas rendering: live practice view, post-run review chart, card previews. */
(function () {
  const ST = window.ST;
  const S = () => ST.Curves.sample;

  function fitCanvas(cv) {
    const dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    const w = Math.max(10, Math.round(r.width * dpr)), h = Math.max(10, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W: r.width, H: r.height };
  }

  function laneLayout(lanes, W, H, opt) {
    const gutter = opt.gutter || 92, top = opt.top || 12, bottom = opt.bottom || 26, gap = opt.gap || 14;
    const n = lanes.length;
    const lh = (H - top - bottom - gap * (n - 1)) / n;
    return lanes.map((l, i) => ({ lane: l, x0: gutter, x1: W - 10, y0: top + i * (lh + gap), h: lh, info: ST.LANES[l] }));
  }
  function yOf(L, v) {
    const f = L.info.signed ? (v + 1) / 2 : v;
    return L.y0 + (1 - f) * L.h;
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function laneBg(ctx, L) {
    ctx.fillStyle = '#10151b';
    ctx.fillRect(L.x0, L.y0, L.x1 - L.x0, L.h);
    ctx.strokeStyle = '#1f2731'; ctx.lineWidth = 1;
    ctx.fillStyle = '#5d6977'; ctx.font = '11px Segoe UI, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const ticks = L.info.signed ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
    for (const v of ticks) {
      const y = Math.round(yOf(L, v)) + 0.5;
      ctx.strokeStyle = v === 0 && L.info.signed ? '#3a4656' : '#1f2731';
      ctx.beginPath(); ctx.moveTo(L.x0, y); ctx.lineTo(L.x1, y); ctx.stroke();
      const lbl = L.info.signed ? (v === 0 ? '0' : (v > 0 ? 'R' : 'L') + Math.abs(v * 100)) : v * 100 + '%';
      ctx.fillText(lbl, L.x0 - 6, y);
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = L.info.color; ctx.font = '600 13px Segoe UI, Microsoft YaHei, sans-serif';
    ctx.fillText(ST.laneName(L.lane), L.x0 + 8, L.y0 + 6);
  }

  function bandPath(ctx, L, track, t0, t1, x, step, tol) {
    const pts = [];
    for (let t = t0; t <= t1 + 1e-9; t += step) pts.push(t);
    if (pts[pts.length - 1] < t1) pts.push(t1);
    const lo = L.info.signed ? -1 : 0;
    ctx.beginPath();
    pts.forEach((t, i) => { const v = Math.min(1, S()(track, L.lane, t) + tol); const px = x(t), py = yOf(L, v); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    for (let i = pts.length - 1; i >= 0; i--) { const t = pts[i]; const v = Math.max(lo, S()(track, L.lane, t) - tol); ctx.lineTo(x(t), yOf(L, v)); }
    ctx.closePath();
  }
  function linePath(ctx, L, track, t0, t1, x, step) {
    ctx.beginPath();
    let first = true;
    for (let t = t0; ; t += step) {
      const tt = Math.min(t, t1);
      const px = x(tt), py = yOf(L, S()(track, L.lane, tt));
      first ? ctx.moveTo(px, py) : ctx.lineTo(px, py); first = false;
      if (tt >= t1) break;
    }
  }

  /* -------- live practice view -------- */
  ST.drawPractice = function (cv, st) {
    const { ctx, W, H } = fitCanvas(cv);
    ctx.fillStyle = '#0a0d11'; ctx.fillRect(0, 0, W, H);
    const track = st.track;
    const layout = laneLayout(track.active, W, H, {});
    const gx = layout[0].x0, x1 = layout[0].x1;
    const nowX = gx + (x1 - gx) * 0.3;
    const pps = (x1 - nowX) / st.look;
    const histT = (nowX - gx) / pps;
    const t = st.t;
    const x = (tt) => nowX + (tt - t) * pps;
    const step = 2 / pps;
    const tA = Math.max(t - histT, -5), tB = t + st.look;

    for (const L of layout) {
      laneBg(ctx, L);
      ctx.save();
      ctx.beginPath(); ctx.rect(L.x0, L.y0, L.x1 - L.x0, L.h); ctx.clip();
      // past band + target (dim)
      bandPath(ctx, L, track, tA, t, x, step, track.tol); ctx.fillStyle = hexA(L.info.color, 0.10); ctx.fill();
      linePath(ctx, L, track, tA, t, x, step); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
      // future
      if (!st.blind) {
        bandPath(ctx, L, track, t, tB, x, step, track.tol); ctx.fillStyle = hexA(L.info.color, 0.22); ctx.fill();
        linePath(ctx, L, track, t, tB, x, step); ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.2; ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fillRect(nowX, L.y0, L.x1 - nowX, L.h);
        ctx.fillStyle = '#4a5562'; ctx.font = '12px Segoe UI, Microsoft YaHei'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
        ctx.fillText(ST.t('render.blind'), (nowX + L.x1) / 2, L.y0 + L.h / 2); ctx.textAlign = 'left';
      }
      // user trail
      const rec = st.rec, arr = rec[L.lane];
      if (rec.t.length > 1) {
        let i0 = lowerBound(rec.t, tA);
        ctx.beginPath();
        for (let i = i0; i < rec.t.length; i++) { const px = x(rec.t[i]), py = yOf(L, arr[i]); i === i0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
        ctx.strokeStyle = L.info.color; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
      }
      ctx.restore();
      // now markers
      const tv = t >= 0 ? S()(track, L.lane, t) : S()(track, L.lane, 0);
      const uv = st.values[L.lane];
      const inside = Math.abs(uv - tv) <= track.tol;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
      if (!st.blind || t < 0) { ctx.beginPath(); ctx.arc(nowX, yOf(L, tv), 7, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = inside ? '#ffffff' : '#ff7a45';
      ctx.beginPath(); ctx.arc(nowX, yOf(L, uv), 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = L.info.color; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
      // readout
      ctx.fillStyle = '#dfe6ee'; ctx.font = '600 13px Consolas, monospace'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      const fmt = (v) => (L.info.signed ? (Math.abs(v) < 0.005 ? '0' : (v > 0 ? 'R' : 'L') + Math.abs(v * 100).toFixed(0)) : (v * 100).toFixed(0) + '%');
      ctx.fillText(ST.t('render.readout', { u: fmt(uv), t: st.blind && t >= 0 ? '?' : fmt(tv) }), L.x1 - 8, L.y0 + 6);
      ctx.textAlign = 'left';
    }
    // now line
    const yTop = layout[0].y0, yBot = layout[layout.length - 1].y0 + layout[layout.length - 1].h;
    ctx.strokeStyle = 'rgba(255,192,77,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(nowX, yTop - 4); ctx.lineTo(nowX, yBot + 4); ctx.stroke();
    ctx.fillStyle = '#ffc04d'; ctx.font = '11px Segoe UI'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('NOW', nowX, yBot + 6);
    // progress
    const p = Math.max(0, Math.min(1, t / track.duration));
    ctx.fillStyle = '#1b222b'; ctx.fillRect(gx, H - 6, x1 - gx, 3);
    ctx.fillStyle = '#ffc04d'; ctx.fillRect(gx, H - 6, (x1 - gx) * p, 3);
    ctx.textAlign = 'left';
  };

  function lowerBound(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; }

  /* -------- review chart -------- */
  ST.drawReview = function (cv, track, res, win) {
    const { ctx, W, H } = fitCanvas(cv);
    ctx.fillStyle = '#0a0d11'; ctx.fillRect(0, 0, W, H);
    const layout = laneLayout(track.active, W, H, { bottom: 28 });
    const t0 = win ? win.t0 : 0, t1 = win ? win.t1 : track.duration;
    const gx = layout[0].x0, x1 = layout[0].x1;
    const x = (t) => gx + ((t - t0) / (t1 - t0)) * (x1 - gx);
    const step = Math.max(1 / res.hz, (t1 - t0) / (x1 - gx));
    for (const L of layout) {
      laneBg(ctx, L);
      ctx.save(); ctx.beginPath(); ctx.rect(L.x0, L.y0, L.x1 - L.x0, L.h); ctx.clip();
      bandPath(ctx, L, track, t0, t1, x, step, track.tol); ctx.fillStyle = hexA(L.info.color, 0.16); ctx.fill();
      linePath(ctx, L, track, t0, t1, x, step); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
      const act = res.series[L.lane].act;
      const i0 = Math.max(0, Math.floor(t0 * res.hz)), i1 = Math.min(act.length - 1, Math.ceil(t1 * res.hz));
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) { const px = x(i / res.hz), py = yOf(L, act[i]); i === i0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
      ctx.strokeStyle = L.info.color; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = '#ff3b3b';
      for (const bi of res.lanes[L.lane].badIdx) {
        const tt = bi / res.hz; if (tt < t0 || tt > t1) continue;
        ctx.beginPath(); ctx.arc(x(tt), yOf(L, act[bi]), 4.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // time axis
    const yb = layout[layout.length - 1].y0 + layout[layout.length - 1].h;
    ctx.fillStyle = '#6b7684'; ctx.font = '11px Segoe UI'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const span = t1 - t0, tick = span > 30 ? 5 : span > 12 ? 2 : span > 5 ? 1 : 0.5;
    for (let t = Math.ceil(t0 / tick) * tick; t <= t1; t += tick) ctx.fillText(t.toFixed(tick < 1 ? 1 : 0) + 's', x(t), yb + 6);
    // rep separators
    ctx.strokeStyle = 'rgba(255,192,77,0.25)';
    if (!win) track.reps.forEach((r, i) => { const px = x(r.t0); ctx.beginPath(); ctx.moveTo(px, layout[0].y0); ctx.lineTo(px, yb); ctx.stroke(); ctx.fillStyle = '#ffc04daa'; ctx.textAlign = 'left'; ctx.fillText('#' + (i + 1), px + 4, layout[0].y0 + 22); });
  };

  /* -------- small card preview -------- */
  ST.drawPreview = function (cv, track) {
    const { ctx, W, H } = fitCanvas(cv);
    ctx.clearRect(0, 0, W, H);
    const x = (t) => (t / track.duration) * W;
    for (const lane of track.active) {
      const info = ST.LANES[lane];
      ctx.beginPath();
      for (let px = 0; px <= W; px += 1) {
        const v = S()(track, lane, (px / W) * track.duration);
        const f = info.signed ? (v + 1) / 2 : v;
        const py = 3 + (1 - f) * (H - 6);
        px ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.strokeStyle = info.color; ctx.lineWidth = 1.4; ctx.stroke();
    }
  };
  ST.fitCanvas = fitCanvas;
})();
