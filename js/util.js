/* Shared helpers. Everything hangs off window.ST (no modules so file:// works). */
(function () {
  const ST = (window.ST = window.ST || {});
  ST.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  ST.lerp = (a, b, t) => a + (b - a) * t;
  ST.$ = (s, r) => (r || document).querySelector(s);
  ST.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  ST.el = (tag, attrs, html) => {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    if (html != null) e.innerHTML = html;
    return e;
  };
  // Seeded RNG (mulberry32)
  ST.rng = function (seed) {
    let a = seed >>> 0;
    const f = function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (lo, hi) => lo + (hi - lo) * f();
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    return f;
  };
  ST.store = {
    get(k, d) { try { const v = localStorage.getItem('smoothtrainer.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('smoothtrainer.' + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem('smoothtrainer.' + k); } catch (e) {} },
  };
  ST.LANES = {
    brake: { key: 'brake', color: '#ff4d5e', signed: false },
    throttle: { key: 'throttle', color: '#3ddc84', signed: false },
    steer: { key: 'steer', color: '#4da3ff', signed: true },
  };
  ST.fmt = (v, d = 0) => (v == null || isNaN(v) ? '—' : Number(v).toFixed(d));
})();
