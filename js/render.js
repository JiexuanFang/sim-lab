/* Canvas rendering (Timing Screen): live practice view with timing tower, post-run replay,
   rep overlay, drill-row previews. All colours come from tokens.css via ST.tok(). */
(function () {
  const ST = window.ST;
  const S = () => ST.Curves.sample;

  /* ---- tokens ---- */
  let TK = null;
  ST.tok = function (name) {
    if (!TK) TK = {};
    if (TK[name] == null) {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      if (!v) return '#ffffff';
      TK[name] = v;
    }
    return TK[name];
  };
  const laneCol = (l) => ST.tok('--c-' + l);
  const FD = '"Barlow Condensed", "SimLab CJK", "PingFang SC", "Microsoft YaHei", sans-serif';
  const font = (w, px) => `${w} ${px}px ${FD}`;
  const upper = (s) => (ST.lang === 'zh' ? s : s.toUpperCase());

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
    const gutter = opt.gutter, top = opt.top, bottom = opt.bottom, gap = opt.gap, right = opt.right == null ? 0 : opt.right;
    const n = lanes.length;
    const lh = (H - top - bottom - gap * (n - 1)) / n;
    return lanes.map((l, i) => ({ lane: l, x0: gutter, x1: W - right, y0: top + i * (lh + gap), h: lh, info: ST.LANES[l], col: laneCol(l) }));
  }
  function yOf(L, v) { const f = L.info.signed ? (v + 1) / 2 : v; return L.y0 + (1 - f) * L.h; }
  const fmtV = (signed, v) => (signed ? (Math.abs(v) < 0.005 ? '0' : (v > 0 ? 'R' : 'L') + Math.abs(v * 100).toFixed(0)) : (v * 100).toFixed(0) + '%');
  ST.fmtV = fmtV;

  function grid(ctx, L, labels) {
    const ticks = L.info.signed ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
    ctx.lineWidth = 1; ctx.font = font(500, 12); ctx.fillStyle = ST.tok('--ch-tick'); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of ticks) {
      const y = Math.round(yOf(L, v)) + 0.5;
      ctx.strokeStyle = v === 0 && L.info.signed ? ST.tok('--ch-zero') : ST.tok('--ch-grid');
      ctx.beginPath(); ctx.moveTo(L.x0, y); ctx.lineTo(L.x1, y); ctx.stroke();
      if (labels) {
        const lb = L.info.signed ? (v === 0 ? '0' : (v > 0 ? 'R' : 'L') + Math.abs(v * 100)) : String(v * 100);
        const yy = v === ticks[0] ? y - 6 : v === ticks[4] ? y + 7 : y;
        ctx.fillText(lb, L.x0 - 8, yy);
      }
    }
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
  function lowerBound(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; }

  /* -------- live practice view: timing tower (left) + full-bleed lanes -------- */
  ST.drawPractice = function (cv, st) {
    const { ctx, W, H } = fitCanvas(cv);
    ctx.fillStyle = ST.tok('--ch-bg'); ctx.fillRect(0, 0, W, H);
    const track = st.track;
    const compact = W < 760;
    const tower = compact ? 92 : 150;
    const layout = laneLayout(track.active, W, H, { gutter: tower, top: 14, bottom: 16, gap: compact ? 10 : 18, right: 0 });
    const gx = layout[0].x0, x1 = layout[0].x1;
    const nowX = gx + (x1 - gx) * 0.3;
    const pps = (x1 - nowX) / st.look;
    const histT = (nowX - gx) / pps;
    const t = st.t;
    const x = (tt) => nowX + (tt - t) * pps;
    const step = 2 / pps;
    const tA = Math.max(t - histT, -5), tB = t + st.look;
    const tol = track.tol;

    // tower divider
    ctx.strokeStyle = ST.tok('--c-rule'); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(gx - 0.5, 0); ctx.lineTo(gx - 0.5, H); ctx.stroke();

    for (const L of layout) {
      grid(ctx, L, false);
      ctx.save();
      ctx.beginPath(); ctx.rect(L.x0, L.y0 - 3, L.x1 - L.x0, L.h + 6); ctx.clip();
      bandPath(ctx, L, track, tA, t, x, step, tol); ctx.fillStyle = ST.tok('--ch-band-past'); ctx.fill();
      linePath(ctx, L, track, tA, t, x, step); ctx.strokeStyle = ST.tok('--ch-target-past'); ctx.lineWidth = 1.2; ctx.stroke();
      if (!st.blind) {
        bandPath(ctx, L, track, t, tB, x, step, tol); ctx.fillStyle = ST.tok('--ch-band'); ctx.fill();
        linePath(ctx, L, track, t, tB, x, step); ctx.strokeStyle = ST.tok('--ch-target'); ctx.lineWidth = 1.6; ctx.stroke();
      } else {
        ctx.fillStyle = ST.tok('--c-muted'); ctx.font = font(600, 14); ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
        ctx.fillText(upper(ST.t('render.blind')), (nowX + L.x1) / 2, L.y0 + L.h / 2); ctx.textAlign = 'left';
      }
      const rec = st.rec, arr = rec[L.lane];
      if (rec.t.length > 1) {
        const i0 = lowerBound(rec.t, tA);
        ctx.beginPath();
        for (let i = i0; i < rec.t.length; i++) { const px = x(rec.t[i]), py = yOf(L, arr[i]); i === i0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
        ctx.strokeStyle = L.col; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      }
      ctx.restore();

      // markers at NOW: hollow square = target, filled square = you (white inside band, yellow outside)
      const tv = S()(track, L.lane, Math.max(0, t));
      const uv = st.values[L.lane];
      const d = uv - tv, inside = Math.abs(d) <= tol;
      if (!st.blind || t < 0) { ctx.strokeStyle = ST.tok('--ch-target'); ctx.lineWidth = 2; ctx.strokeRect(nowX - 7, yOf(L, tv) - 7, 14, 14); }
      ctx.fillStyle = inside ? ST.tok('--c-text') : ST.tok('--c-lost');
      ctx.fillRect(nowX - 5, yOf(L, uv) - 5, 10, 10);
      const hideT = st.blind && t >= 0;
      const dr = Math.round(d * 100), dTxt = hideT ? '' : (dr === 0 ? '0' : (dr > 0 ? '+' : '−') + Math.abs(dr));
      if (!inside && !hideT && t >= 0) {   // delta next to the marker, where the eye is
        ctx.font = font(700, compact ? 18 : 24); ctx.fillStyle = ST.tok('--c-lost'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(dTxt, nowX + 14, Math.min(L.y0 + L.h - 12, Math.max(L.y0 + 12, yOf(L, uv))));
      }

      // timing tower cell
      const px = compact ? 10 : 18;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = L.col; ctx.font = font(600, 14);
      ctx.fillText(upper(ST.laneName(L.lane)), px, L.y0 + 2);
      const big = compact ? Math.min(34, L.h * 0.36) : Math.max(48, Math.min(64, L.h * 0.34));
      ctx.fillStyle = ST.tok('--c-text'); ctx.font = font(700, big);
      ctx.fillText(fmtV(L.info.signed, uv), px - 2, L.y0 + 20);
      if (compact && L.h <= 120 && !hideT && t >= 0) { ctx.font = font(700, 16); ctx.fillStyle = inside ? ST.tok('--c-good') : ST.tok('--c-lost'); ctx.fillText(dTxt, px, L.y0 + 24 + big); }
      if (L.h > (compact ? 120 : 110)) {
        ctx.font = font(500, 15); ctx.fillStyle = ST.tok('--c-muted');
        ctx.fillText(ST.t('tower.target', { v: hideT ? '?' : fmtV(L.info.signed, tv) }), px, L.y0 + 28 + big);
        if (!hideT && t >= 0) { ctx.font = font(700, 18); ctx.fillStyle = inside ? ST.tok('--c-good') : ST.tok('--c-lost'); ctx.fillText(dTxt, px, L.y0 + 48 + big); }
      }
    }
    // NOW line
    ctx.strokeStyle = ST.tok('--ch-now'); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(Math.round(nowX) + 0.5, 4); ctx.lineTo(Math.round(nowX) + 0.5, H - 4); ctx.stroke();
  };

  /* -------- review chart (timeline) -------- */
  ST.drawReview = function (cv, track, res, win) {
    const { ctx, W, H } = fitCanvas(cv);
    ctx.fillStyle = ST.tok('--ch-bg'); ctx.fillRect(0, 0, W, H);
    const layout = laneLayout(track.active, W, H, { gutter: 48, top: win ? 10 : 24, bottom: 26, gap: 16, right: 14 });
    const t0 = win ? win.t0 : 0, t1 = win ? win.t1 : track.duration;
    const gx = layout[0].x0, x1 = layout[0].x1;
    const x = (t) => gx + ((t - t0) / (t1 - t0)) * (x1 - gx);
    const step = Math.max(1 / res.hz, (t1 - t0) / (x1 - gx));
    for (const L of layout) {
      grid(ctx, L, true);
      ctx.save(); ctx.beginPath(); ctx.rect(L.x0, L.y0 - 3, L.x1 - L.x0, L.h + 6); ctx.clip();
      bandPath(ctx, L, track, t0, t1, x, step, track.tol); ctx.fillStyle = ST.tok('--ch-band'); ctx.fill();
      linePath(ctx, L, track, t0, t1, x, step); ctx.strokeStyle = ST.tok('--ch-target'); ctx.lineWidth = 1.4; ctx.stroke();
      const act = res.series[L.lane].act;
      const i0 = Math.max(0, Math.floor(t0 * res.hz)), i1 = Math.min(act.length - 1, Math.ceil(t1 * res.hz));
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) { const px = x(i / res.hz), py = yOf(L, act[i]); i === i0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
      ctx.strokeStyle = L.col; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = ST.tok('--c-lost'); ctx.lineWidth = 2;
      for (const bi of res.lanes[L.lane].badIdx) {
        const tt = bi / res.hz; if (tt < t0 || tt > t1) continue;
        ctx.beginPath(); ctx.arc(x(tt), yOf(L, act[bi]), 5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = L.col; ctx.font = font(600, 13); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(upper(ST.laneName(L.lane)), L.x0 + 8, L.y0 + 4);
    }
    const yTop = layout[0].y0, yb = layout[layout.length - 1].y0 + layout[layout.length - 1].h;
    ctx.fillStyle = ST.tok('--ch-tick'); ctx.font = font(500, 12); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const span = t1 - t0, tick = span > 30 ? 5 : span > 12 ? 2 : span > 5 ? 1 : 0.5;
    for (let t = Math.ceil(t0 / tick) * tick; t <= t1 + 1e-9; t += tick) ctx.fillText(t.toFixed(tick < 1 ? 1 : 0) + 's', x(t), yb + 8);
    if (!win) {
      ctx.strokeStyle = ST.tok('--ch-rep'); ctx.lineWidth = 1;
      track.reps.forEach((r, i) => {
        const px = Math.round(x(r.t0)) + 0.5;
        ctx.beginPath(); ctx.moveTo(px, yTop - 20); ctx.lineTo(px, yb); ctx.stroke();
        ctx.fillStyle = ST.tok('--ch-tick'); ctx.textAlign = 'left'; ctx.fillText('R' + (i + 1), px + 4, yTop - 18);
      });
    }
  };

  /* -------- rep overlay: one panel per channel, every rep aligned at its start -------- */
  ST.drawOverlay = function (cv, track, res, sel) {
    const { ctx, W, H } = fitCanvas(cv);
    ctx.fillStyle = ST.tok('--ch-bg'); ctx.fillRect(0, 0, W, H);
    const lanes = track.active, n = lanes.length, reps = track.reps;
    const narrow = W < 720;
    const span = Math.max(...reps.map((r) => r.t1 - r.t0));
    const gapX = 26, padL = 36, top = 30, bottom = 26;
    const cols = narrow ? 1 : n, rows = narrow ? n : 1;
    const pw = (W - padL - 14 - gapX * (cols - 1)) / cols;
    const ph = (H - (top + bottom) * rows - 10 * (rows - 1)) / rows;
    lanes.forEach((l, li) => {
      const ci = narrow ? 0 : li, ri = narrow ? li : 0;
      const X0 = padL + ci * (pw + gapX), Y0 = top + ri * (ph + top + bottom + 10);
      const info = ST.LANES[l], col = laneCol(l);
      const f = (v) => (info.signed ? Math.abs(v) : v);
      const x = (t) => X0 + (t / span) * pw, y = (v) => Y0 + (1 - v) * ph;
      ctx.lineWidth = 1; ctx.font = font(500, 12); ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
      for (const v of [0, 0.5, 1]) { const yy = Math.round(y(v)) + 0.5; ctx.strokeStyle = ST.tok('--ch-grid'); ctx.beginPath(); ctx.moveTo(X0, yy); ctx.lineTo(X0 + pw, yy); ctx.stroke(); ctx.fillStyle = ST.tok('--ch-tick'); ctx.fillText(String(v * 100), X0 - 6, yy); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const tk = span > 6 ? 2 : 1;
      for (let t = 0; t <= span + 1e-9; t += tk) ctx.fillText(t + 's', x(t), Y0 + ph + 8);
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillStyle = col; ctx.font = font(600, 13);
      const name = upper(ST.laneName(l));
      ctx.fillText(name, X0, Y0 - 9);
      const nw = ctx.measureText(name).width;
      ctx.fillStyle = ST.tok('--c-muted'); ctx.font = font(500, 13);
      ctx.fillText(ST.t(info.signed ? 'ov.capSteer' : 'ov.cap', { n: reps.length }), X0 + nw + 10, Y0 - 9);
      ctx.save(); ctx.beginPath(); ctx.rect(X0, Y0 - 3, pw, ph + 6); ctx.clip();
      const tg = res.series[l].tgt, act = res.series[l].act, hz = res.hz;
      // target of the selected rep (or rep 1) as reference
      const ref = reps[sel >= 0 ? sel : 0];
      ctx.beginPath();
      for (let i = Math.floor(ref.t0 * hz), k = 0; i <= Math.min(tg.length - 1, Math.ceil(ref.t1 * hz)); i++, k++) { const px = x(i / hz - ref.t0), py = y(f(tg[i])); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.strokeStyle = ST.tok('--ch-target'); ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
      const order = reps.map((r, i) => i).sort((a, b) => (a === sel) - (b === sel));
      for (const ri2 of order) {
        const r = reps[ri2];
        ctx.beginPath();
        for (let i = Math.max(0, Math.floor(r.t0 * hz)), k = 0; i <= Math.min(act.length - 1, Math.ceil(r.t1 * hz)); i++, k++) { const px = x(i / hz - r.t0), py = y(f(act[i])); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.globalAlpha = sel < 0 ? 0.8 : ri2 === sel ? 1 : 0.28;
        ctx.strokeStyle = col; ctx.lineWidth = sel === ri2 ? 2.6 : 1.8; ctx.lineJoin = 'round'; ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    });
  };

  /* -------- drill-row preview -------- */
  ST.drawPreview = function (cv, track) {
    const { ctx, W, H } = fitCanvas(cv);
    ctx.clearRect(0, 0, W, H);
    for (const lane of track.active) {
      const info = ST.LANES[lane];
      ctx.beginPath();
      for (let px = 0; px <= W; px += 1) {
        const v = S()(track, lane, (px / W) * track.duration);
        const f = info.signed ? (v + 1) / 2 : v;
        const py = 2 + (1 - f) * (H - 4);
        px ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.strokeStyle = laneCol(lane); ctx.lineWidth = 1.3; ctx.stroke();
    }
  };
  ST.fitCanvas = fitCanvas;
})();
