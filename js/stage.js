// 本项目：拷自 fraction-part-whole-game-20261202/js/stage.js，未改一行（那边的原件也未动）。
// 来源：math-building-lessons-slides-20261202/js/stage.js 原样拷来（只读参照，未改原件）。
// 舞台：画布尺寸只在这里定义（16:9 设计坐标 W × H），其余一律按比例。
// 屏幕多大就按比例放多大，清晰度跟着 devicePixelRatio 走（4K 屏原生清晰）。
// 还提供：弹簧数值 Val / Vec（所有过渡都靠它，不硬切）、文字、纸片卡、按钮、硬阴影网点。
'use strict';

const STAGE = (() => {
  const W = 1920, H = 1080;                         // ← 唯一的画布定义
  const FONT = '"LXGW WenKai", "Noto Sans CJK SC", "Noto Sans SC", sans-serif';
  const I = INK;

  const cv = document.getElementById('stage');
  const g = cv.getContext('2d');
  let k = 1, dpr = 1;

  function resize() {
    const iw = window.innerWidth, ih = window.innerHeight;
    k = Math.min(iw / W, ih / H);
    dpr = window.devicePixelRatio || 1;
    const cw = Math.round(W * k), ch = Math.round(H * k);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // 屏幕坐标 → 设计坐标（画布外的点也换算，用来判断点到了空白处）
  function toDesign(e) {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
  }

  // ---------------------------------------------------------------- 时间与弹簧
  const clock = { now: 0 };
  const ALL = new Set();
  // 临界阻尼弹簧（z = 1 不过冲，z < 1 轻微回弹）。to(t, delay) 可延时，用来排「先有承载、后有被承载」
  class Val {
    constructor(x = 0, w = 9, z = 1) { this.x = x; this.t = x; this.v = 0; this.w = w; this.z = z; this.q = null; ALL.add(this); }
    to(t, d = 0) { if (d > 0) this.q = { t, at: clock.now + d }; else { this.q = null; this.t = t; } return this; }
    snap(x) { this.x = this.t = x; this.v = 0; this.q = null; return this; }
    get target() { return this.q ? this.q.t : this.t; }
    get settled() { return !this.q && Math.abs(this.x - this.t) < 1e-3 && Math.abs(this.v) < 1e-2; }
    step(dt) {
      if (this.q && clock.now >= this.q.at) { this.t = this.q.t; this.q = null; }
      if (this.x === this.t && this.v === 0) return;
      const n = 4, h = dt / n, w = this.w, z = this.z;
      for (let i = 0; i < n; i++) {
        const a = w * w * (this.t - this.x) - 2 * z * w * this.v;
        this.v += a * h; this.x += this.v * h;
      }
      if (Math.abs(this.x - this.t) < 1e-4 && Math.abs(this.v) < 1e-3) { this.x = this.t; this.v = 0; }
    }
  }
  class Vec {
    constructor(x = 0, y = 0, w = 9, z = 1) { this.X = new Val(x, w, z); this.Y = new Val(y, w, z); }
    get x() { return this.X.x; } get y() { return this.Y.x; }
    get p() { return [this.X.x, this.Y.x]; }
    get t() { return [this.X.target, this.Y.target]; }
    to(p, d = 0) { this.X.to(p[0], d); this.Y.to(p[1], d); return this; }
    snap(p) { this.X.snap(p[0]); this.Y.snap(p[1]); return this; }
    get settled() { return this.X.settled && this.Y.settled; }
  }
  function stepAll(dt) { for (const v of ALL) v.step(dt); }

  // 一次性的「压扁再弹回」：记下时刻，画的时候取缩放
  const pulse = () => clock.now;
  function squashAt(t0, dur = 0.5, amt = 0.16) { return I.squash((clock.now - t0) / dur, amt); }

  // ---------------------------------------------------------------- 硬阴影（紫色网点，落在暖白上）
  let SHADOW = null;
  function shadowFill() {
    if (SHADOW) return SHADOW;
    const S = 6, gap = 7, rh = gap * 0.8660254, bg = I.rgb('bg');
    const base = I.SHADE.map((v, i) => Math.round(v * bg[i])), dot = [0.87, 0.80, 0.96].map((v, i) => Math.round(v * bg[i]));
    const t = document.createElement('canvas');
    t.width = Math.round(gap * S); t.height = Math.round(2 * rh * S);
    const c = t.getContext('2d');
    c.fillStyle = `rgb(${base})`; c.fillRect(0, 0, t.width, t.height);
    c.fillStyle = `rgb(${dot})`;
    for (const [x, y] of [[gap / 2, rh / 2], [0, 1.5 * rh], [gap, 1.5 * rh]]) { c.beginPath(); c.arc(x * S, y * S, 1.35 * S, 0, Math.PI * 2); c.fill(); }
    SHADOW = g.createPattern(t, 'repeat');
    SHADOW.setTransform(new DOMMatrix().scale(1 / S));
    return SHADOW;
  }
  function shadow(c, path, h = 1) {
    c.save(); c.translate(I.SUN[0] * h, I.SUN[1] * h); c.fillStyle = shadowFill(); c.fill(path); c.restore();
  }

  // ---------------------------------------------------------------- 文字
  function font(size, weight = 400) { return `${weight} ${size}px ${FONT}`; }
  function text(c, s, x, y, { size = 40, color = 'ink', align = 'center', base = 'middle', weight = 400, alpha = 1 } = {}) {
    if (alpha <= 0.002) return 0;
    c.save();
    c.globalAlpha *= alpha;
    c.font = font(size, weight); c.fillStyle = I.col(color); c.textAlign = align; c.textBaseline = base;
    c.fillText(s, x, y);
    const w = c.measureText(s).width;
    c.restore();
    return w;
  }
  function measure(s, size = 40, weight = 400) { g.save(); g.font = font(size, weight); const w = g.measureText(s).width; g.restore(); return w; }
  // 一行彩色字：parts = [[字, 颜色], ...]，按 align 摆
  function rich(c, x, y, parts, size = 44, { align = 'center', alpha = 1, weight = 400 } = {}) {
    const ws = parts.map(p => measure(p[0], size, p[2] || weight));
    const tot = ws.reduce((a, b) => a + b, 0);
    let cx = align === 'center' ? x - tot / 2 : align === 'right' ? x - tot : x;
    parts.forEach((p, i) => { text(c, p[0], cx, y, { size, color: p[1] || 'ink', align: 'left', alpha, weight: p[2] || weight }); cx += ws[i]; });
    return tot;
  }

  // ---------------------------------------------------------------- 纸片卡、胶囊（局部坐标里画，笔触可缓存）
  function card(c, x, y, w, h, { fill = 'paper', r = 22, lw = 3.4, seed = 1, sh = 1, line = 'ink', alpha = 1, scale = 1, sx = 1, sy = 1 } = {}) {
    if (alpha <= 0.002 || scale <= 0.002) return;
    c.save();
    c.globalAlpha *= alpha;
    c.translate(x, y); c.scale(scale * sx, scale * sy);
    const pts = I.rrectPts(-w / 2, -h / 2, w, h, r);
    const p = I.polyPath(pts);
    if (sh) shadow(c, p, sh);
    if (fill) { c.fillStyle = I.col(fill); c.fill(p); }
    if (line) I.drawStroke(c, I.stroke(I.closed(pts), lw, seed), line);
    c.restore();
  }
  // 胶囊签：一段字放进圆角小卡
  function pill(c, s, x, y, { size = 36, fill = 'paper', color = 'ink', padX = 22, h = null, alpha = 1, scale = 1, sh = 0.6, lw = 2.8, seed = 2, minW = 0, weight = 400 } = {}) {
    const w = Math.max(minW, measure(s, size, weight) + padX * 2), hh = h || size * 1.55;
    if (alpha <= 0.002 || scale <= 0.002) return [w, hh];
    c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.scale(scale, scale);
    card(c, 0, 0, Math.round(w), Math.round(hh), { fill, r: hh / 2, sh, lw, seed });
    text(c, s, 0, 2, { size, color, weight });
    c.restore();
    return [w, hh];
  }

  // ---------------------------------------------------------------- 按钮（画布上的，会压扁回弹）
  class Btn {
    constructor({ x, y, w = 150, h = 84, label = '', icon = null, fill = 'yellow', size = 40, on = null, r = null, seed = 5 }) {
      Object.assign(this, { w, h, label, icon, fill, size, on, r: r == null ? h / 2 : r, seed });
      this.pos = new Vec(x, y, 10);
      this.vis = new Val(0, 10, 0.62);
      this.t0 = -9; this.enabled = true; this.lit = 0;
    }
    show(on, d = 0) { this.vis.to(on ? 1 : 0, d); return this; }
    hit(x, y) {
      if (this.vis.target < 0.5 || !this.enabled) return false;
      return Math.abs(x - this.pos.x) <= this.w / 2 + 6 && Math.abs(y - this.pos.y) <= this.h / 2 + 6;
    }
    press() { this.t0 = clock.now; if (this.on) this.on(this); }
    draw(c) {
      const v = Math.max(0, this.vis.x);
      if (v < 0.01) return;
      const [sx, sy] = squashAt(this.t0, 0.45, 0.2);
      c.save();
      c.translate(this.pos.x, this.pos.y); c.scale(v * sx, v * sy);
      c.globalAlpha *= Math.min(1, v * 1.4) * (this.enabled ? 1 : 0.4);
      card(c, 0, 0, this.w, this.h, { fill: this.fill, r: this.r, sh: 0.9, seed: this.seed });
      if (this.icon) this.icon(c, this);
      if (this.label) text(c, this.label, 0, 2, { size: this.size, weight: 600 });
      c.restore();
    }
  }

  // ---------------------------------------------------------------- 小工具
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const MINUS = '−';
  const num = (x, d = 2) => {
    const r = Math.round(x * 10 ** d) / 10 ** d;
    const s = Number.isInteger(r) ? String(Math.abs(r)) : String(Math.abs(r));
    return (r < 0 ? MINUS : '') + s;
  };

  return {
    W, H, cv, g, FONT, get k() { return k; }, get dpr() { return dpr; }, resize, toDesign,
    clock, Val, Vec, stepAll, pulse, squashAt, shadow, shadowFill,
    font, text, measure, rich, card, pill, Btn, clamp, dist, num, MINUS,
  };
})();
