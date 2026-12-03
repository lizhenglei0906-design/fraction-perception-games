// 本项目：拷自 fraction-part-whole-game-20261202/js/ink.js，未改一行（那边的原件也未动）。
// 来源：math-building-lessons-slides-20261202/js/ink.js 原样拷来（只读参照，未改原件）。
// 手绘与孟菲斯材质层：移植自 v5-module-icons/code/icons_common.py（44 动图的公共风格层）。
// - L15 式手绘 Stroke：弧长重采样、低频法向漂移、压感、起收笔；在物体局部坐标里一次算好，随物体刚体变换，不随时间抖动。
// - L61：暖白底、深靛描边、紫色硬阴影（底色 × SHADE）+ 世界坐标交错网点。
'use strict';

const INK = (() => {
  const PAL = {
    bg: '#FFFCF6', ink: '#25214A', paper: '#FFFFFF',
    yellow: '#FFD234', pink: '#FF7EB3', sky: '#5CC8FF', mint: '#5EDFB0', lilac: '#B9A0FF',
    peach: '#FF9C6B', cobalt: '#2F5BFF', coral: '#FF5A5F', green: '#2FCB7A',
    cream: '#FFF0C2', blush: '#FFDDEB', ice: '#D7F1FF', foam: '#D2F6E7', mist: '#E8E0FF',
    gray: '#9A97AB',
  };
  const LW = 3.4, DRIFT = 0.85;
  const SUN = [7, 6];                       // 硬阴影偏移 / 单位离地高度；全站光向不变
  const SHADE = [0.70, 0.58, 0.90];         // 阴影 = 底色 × SHADE
  const DOTF = [0.87, 0.80, 0.96];          // 阴影里的浅色网点
  const DOT_GAP = 7, DOT_R = 1.35;

  // ---------------------------------------------------------------- 颜色
  const col = c => PAL[c] || c;
  function rgb(c) {
    const h = col(c).replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function mix(a, b, k) {
    const A = rgb(a), B = rgb(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
  }
  function rgba(c, a) { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; }

  // ---------------------------------------------------------------- 缓动
  const clamp01 = x => x <= 0 ? 0 : x >= 1 ? 1 : x;
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
  const easeOut = x => { x = clamp01(x); return 1 - (1 - x) ** 3; };
  const easeIO = x => { x = clamp01(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
  function backOut(x, s = 1.70158) { x = clamp01(x) - 1; return 1 + (s + 1) * x ** 3 + s * x ** 2; }
  // 状态变化：先压扁再弹回并轻微过冲。返回 [sx, sy]，窗口外为 [1, 1]
  function squash(x, amt = 0.18) {
    if (x <= 0 || x >= 1) return [1, 1];
    const a = 0.3;
    let d;
    if (x < a) d = -amt * Math.sin(Math.PI / 2 * x / a);
    else { const v = (x - a) / (1 - a); d = -amt * Math.cos(2.5 * Math.PI * v) * (1 - v) ** 3 * (1 + 3 * v); }
    return [1 - 0.6 * d, 1 + d];
  }

  // ---------------------------------------------------------------- 几何
  function ellPts(cx, cy, rx, ry = rx, start = 0, n = null) {
    n = n || Math.max(20, Math.floor((rx + ry) * 0.9));
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = start + 2 * Math.PI * i / n;
      out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    return out;
  }
  function rrectPts(x, y, w, h, r = 8) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const k = 6, out = [];
    const arc = (cx, cy, a0) => {
      for (let j = 0; j <= k; j++) {
        const a = (a0 + 90 * j / k) * Math.PI / 180;
        out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
    };
    arc(x + r, y + r, 180); arc(x + w - r, y + r, 270); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90);
    return out;
  }
  function triPts(cx, cy, R, rot = 0) {
    const out = [];
    for (let i = 0; i < 3; i++) {
      const a = (rot - 90 + 120 * i) * Math.PI / 180;
      out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }
    return out;
  }
  function bez(p0, p1, p2, p3, n = 24) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), d = t ** 3;
      out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
    }
    return out;
  }
  function closed(pts, over = 5) {
    const p0 = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const q = pts[i], d = Math.hypot(q[0] - p0[0], q[1] - p0[1]);
      if (d > 1e-6) {
        const m = Math.min(over, d);
        return pts.concat([p0, [p0[0] + (q[0] - p0[0]) / d * m, p0[1] + (q[1] - p0[1]) / d * m]]);
      }
    }
    return pts.slice();
  }

  // ---------------------------------------------------------------- 手绘笔触（L15）
  class Stroke {
    constructor(pts, w = LW, seed = 0, over = false, bow = false) {
      pts = pts.map(p => [+p[0], +p[1]]);
      if (bow && pts.length === 2) {
        const [[x, y], [xx, yy]] = pts, dx = xx - x, dy = yy - y;
        pts = [[x, y], [(x + xx) / 2 - dy * 0.03, (y + yy) / 2 + dx * 0.03], [xx, yy]];
      }
      const res = [pts[0]];
      for (let i = 0; i + 1 < pts.length; i++) {             // 弧长重采样：固定空间频率
        const a = pts[i], b = pts[i + 1], ll = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (ll < 1e-6) continue;
        const num = Math.max(1, Math.floor(ll / 3.2));
        for (let j = 1; j <= num; j++) res.push([a[0] + (b[0] - a[0]) * j / num, a[1] + (b[1] - a[1]) * j / num]);
      }
      if (res.length < 2) res.push([res[0][0] + 0.5, res[0][1]]);
      let total = 0;
      for (let i = 1; i < res.length; i++) total += Math.hypot(res[i][0] - res[i - 1][0], res[i][1] - res[i - 1][1]);
      total = Math.max(total, 1e-3);
      const phase = seed * 1.71 + pts[0][0] * 0.001 + pts[0][1] * 0.002;
      const amp = Math.min(1, w / 3) * DRIFT;
      const n = res.length, mid = [], width = [], cum = [];
      let s = 0;
      for (let i = 0; i < n; i++) {
        const p = res[i];
        if (i) s += Math.hypot(p[0] - res[i - 1][0], p[1] - res[i - 1][1]);
        const a = res[Math.max(0, i - 1)], b = res[Math.min(n - 1, i + 1)];
        const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const nx = -Math.sin(th), ny = Math.cos(th);
        const taper = Math.max(0, Math.sin(Math.PI * Math.min(1, s / total))) ** 0.7;
        const drift = (Math.sin(s / 35 + phase) * 1.65 + Math.sin(s / 8.2 + phase * 0.8) * 0.38) * amp * taper;
        mid.push([p[0] + nx * drift, p[1] + ny * drift]);
        const st = 0.72 + 0.28 * Math.min(1, s / Math.max(1, 2.2 * w));
        const en = 1 - 0.34 * Math.min(1, Math.max(0, (s - (total - 14)) / 14));
        const pr = (0.8 + 0.2 * Math.abs(Math.sin(th - 2.35))) * st * en;
        width.push(w * pr * (1 + 0.08 * Math.sin(s / 51 + phase)));
        cum.push(s);
      }
      if (over && total > 30) {
        const [ax, ay] = mid[mid.length - 2], [bx, by] = mid[mid.length - 1];
        const dx = bx - ax, dy = by - ay, ll = Math.hypot(dx, dy) || 1;
        mid.push([bx + dx / ll * 5 - dy / ll * 0.8, by + dy / ll * 5 + dx / ll * 0.8]);
        width.push(width[width.length - 1] * 0.55);
        cum.push(cum[cum.length - 1] + 5);
      }
      const L = [], R = [], m = mid.length;
      for (let i = 0; i < m; i++) {
        const a = mid[Math.max(0, i - 1)], b = mid[Math.min(m - 1, i + 1)];
        const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const nx = -Math.sin(th), ny = Math.cos(th), v = width[i] / 2;
        L.push([mid[i][0] + nx * v, mid[i][1] + ny * v]);
        R.push([mid[i][0] - nx * v, mid[i][1] - ny * v]);
      }
      this.L = L; this.R = R; this.cum = cum; this.mid = mid;
      this.total = Math.max(cum[cum.length - 1], 1e-3);
      this._full = null;
    }
    cut(prog) {
      if (prog <= 0) return null;
      if (prog >= 1) return [this.L, this.R];
      const target = prog * this.total, cum = this.cum;
      let m = 0;
      while (m < cum.length && cum[m] <= target) m++;
      if (m < 1) return null;
      if (m >= cum.length) return [this.L, this.R];
      const k = (target - cum[m - 1]) / Math.max(cum[m] - cum[m - 1], 1e-6);
      const ip = (P) => [P[m - 1][0] + (P[m][0] - P[m - 1][0]) * k, P[m - 1][1] + (P[m][1] - P[m - 1][1]) * k];
      return [this.L.slice(0, m).concat([ip(this.L)]), this.R.slice(0, m).concat([ip(this.R)])];
    }
    // 返回 [多边形 Path2D, 笔帽 Path2D]（分开填，避免绕向相反抵消）
    paths(prog = 1) {
      if (prog >= 1 && this._full) return this._full;
      const c = this.cut(prog);
      if (!c) return null;
      const [L, R] = c, body = new Path2D(), caps = new Path2D();
      body.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i < L.length; i++) body.lineTo(L[i][0], L[i][1]);
      for (let i = R.length - 1; i >= 0; i--) body.lineTo(R[i][0], R[i][1]);
      body.closePath();
      for (const [a, b] of [[L[0], R[0]], [L[L.length - 1], R[R.length - 1]]]) {
        const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, r = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2;
        if (r > 0.3) { caps.moveTo(cx + r, cy); caps.arc(cx, cy, r, 0, Math.PI * 2); }
      }
      const out = [body, caps];
      if (prog >= 1) this._full = out;
      return out;
    }
    // 沿笔触的点与切向（箭头用）
    tip(prog = 1) {
      const c = this.cut(prog);
      if (!c) return null;
      const [L, R] = c, n = L.length;
      const mp = i => [(L[i][0] + R[i][0]) / 2, (L[i][1] + R[i][1]) / 2];
      return [mp(n - 1), mp(Math.max(0, n - 4))];
    }
  }

  const _cache = new Map();
  function stroke(pts, w = LW, seed = 0, over = false, bow = false) {
    const key = pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(';') + '|' + w.toFixed(3) + '|' + seed + over + bow;
    let s = _cache.get(key);
    if (!s) {
      s = new Stroke(pts, w, seed, over, bow);
      if (_cache.size > 6000) _cache.clear();
      _cache.set(key, s);
    }
    return s;
  }

  function drawStroke(ctx, st, color = 'ink', prog = 1) {
    const p = st.paths(prog);
    if (!p) return;
    ctx.fillStyle = col(color);
    ctx.fill(p[0]); ctx.fill(p[1]);
  }

  function polyPath(pts) {
    const p = new Path2D();
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
    p.closePath();
    return p;
  }

  // 填色多边形 + 手绘描边（阴影由 Shadow 层单独落）
  function poly(ctx, pts, { fill = null, line = 'ink', lw = LW, seed = 0, closedLine = true, alpha = 1 } = {}) {
    if (alpha < 1) { ctx.save(); ctx.globalAlpha *= alpha; }
    if (fill) { ctx.fillStyle = col(fill); ctx.fill(polyPath(pts)); }
    if (line) drawStroke(ctx, stroke(closedLine ? closed(pts) : pts, lw, seed), line);
    if (alpha < 1) ctx.restore();
  }
  function line(ctx, pts, color = 'ink', w = LW, seed = 0, prog = 1, over = false, bow = false) {
    const st = stroke(pts, w, seed, over, bow);
    drawStroke(ctx, st, color, prog);
    return st;
  }
  function dashed(ctx, pts, color = 'ink', w = LW, dash = 11, gap = 7, seed = 0) {
    const segs = dashSegs(pts, dash, gap);
    segs.forEach((sp, i) => { if (sp.length >= 2) drawStroke(ctx, stroke(sp, w, seed + i), color); });
  }
  function dashSegs(pts, dash, gap) {
    const P = [], cum = [0];
    P.push(pts[0]);
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-6) continue;
      const n = Math.max(1, Math.floor(L / 2));
      for (let j = 1; j <= n; j++) { P.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); cum.push(cum[cum.length - 1] + L / n); }
    }
    const total = cum[cum.length - 1], out = [];
    for (let k = 0; k * (dash + gap) < total; k++) {
      const a = k * (dash + gap), b = Math.min(total, a + dash), sp = [];
      for (let i = 0; i < P.length; i++) if (cum[i] >= a - 1e-6 && cum[i] <= b + 1e-6) sp.push(P[i]);
      out.push(sp);
    }
    return out;
  }
  function arrow(ctx, pts, color = 'ink', w = 5, seed = 0, head = null, prog = 1) {
    const st = stroke(pts, w, seed);
    drawStroke(ctx, st, color, prog);
    const t = st.tip(prog);
    if (!t) return;
    const hs = (head || w * 2.6) * smooth((prog - 0.55) / 0.45);
    if (hs < 0.5) return;
    const [tip, back] = t;
    let dx = tip[0] - back[0], dy = tip[1] - back[1];
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const nx = -dy, ny = dx;
    ctx.fillStyle = col(color);
    ctx.fill(polyPath([[tip[0] + dx * hs * 0.9, tip[1] + dy * hs * 0.9],
      [tip[0] - dx * hs * 0.6 + nx * hs * 0.75, tip[1] - dy * hs * 0.6 + ny * hs * 0.75],
      [tip[0] - dx * hs * 0.6 - nx * hs * 0.75, tip[1] - dy * hs * 0.6 - ny * hs * 0.75]]));
  }

  // ---------------------------------------------------------------- 孟菲斯小装饰（贴花：无描边、无阴影）
  const deco = {
    dots(ctx, x, y, cols, rows, gap = 12, r = 3.2, color = 'lilac') {
      ctx.fillStyle = col(color);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        ctx.beginPath(); ctx.arc(x + i * gap + (j % 2) * gap / 2, y + j * gap, r, 0, Math.PI * 2); ctx.fill();
      }
    },
    zigzag(ctx, x, y, length = 64, amp = 8, color = 'coral', n = 4, w = 6, rot = 0, seed = 0) {
      const pts = [];
      for (let i = 0; i <= 2 * n; i++) pts.push([-length / 2 + length * i / (2 * n), i % 2 === 0 ? -amp : amp]);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot * Math.PI / 180); line(ctx, pts, color, w, seed); ctx.restore();
    },
    squiggle(ctx, x, y, length = 70, amp = 7, color = 'green', waves = 2.5, w = 6, rot = 0, seed = 0) {
      const pts = [], n = 40;
      for (let i = 0; i <= n; i++) pts.push([-length / 2 + length * i / n, amp * Math.sin(2 * Math.PI * waves * i / n)]);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot * Math.PI / 180); line(ctx, pts, color, w, seed); ctx.restore();
    },
    tri(ctx, x, y, size = 14, color = 'sky', rot = 0) { ctx.fillStyle = col(color); ctx.fill(polyPath(triPts(x, y, size, rot))); },
    blob(ctx, x, y, r = 16, color = 'peach', seed = 0) {
      const pts = [];
      for (let i = 0; i < 40; i++) {
        const a = 2 * Math.PI * i / 40, rr = r * (1 + 0.16 * Math.sin(3 * a + seed * 1.3) + 0.08 * Math.sin(5 * a + seed * 2.1));
        pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]);
      }
      ctx.fillStyle = col(color); ctx.fill(polyPath(pts));
    },
    ring(ctx, x, y, r = 12, color = 'sky', w = 5, seed = 0) { line(ctx, closed(ellPts(x, y, r, r, 0, Math.max(16, Math.floor(r * 1.6)))), color, w, seed); },
    plus(ctx, x, y, size = 9, color = 'cobalt', w = 5, seed = 0) {
      line(ctx, [[x - size, y], [x + size, y]], color, w, seed); line(ctx, [[x, y - size], [x, y + size]], color, w, seed + 1);
    },
  };

  // ---------------------------------------------------------------- 阴影层：所有阴影先落到遮罩，再整体按「底色 × SHADE + 网点」乘上去
  class Shadow {
    constructor(main) {
      this.main = main;
      this.cv = document.createElement('canvas');
      this.ctx = this.cv.getContext('2d');
      this.tile = null;
      this.pattern = null;
    }
    _ensure() {
      const { width, height } = this.main.canvas;
      if (this.cv.width !== width || this.cv.height !== height) { this.cv.width = width; this.cv.height = height; }
      if (!this.tile) {                                  // 一个网点周期，按 4× 分辨率画
        const S = 8, rh = DOT_GAP * 0.8660254;
        const t = document.createElement('canvas');
        t.width = Math.round(DOT_GAP * S); t.height = Math.round(2 * rh * S);
        const g = t.getContext('2d');
        const base = SHADE.map(v => Math.round(v * 255)), dot = DOTF.map(v => Math.round(v * 255));
        g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, t.width, t.height);
        g.fillStyle = `rgb(${dot})`;
        for (const [x, y] of [[DOT_GAP / 2, rh / 2], [0, 1.5 * rh], [DOT_GAP, 1.5 * rh]]) {
          g.beginPath(); g.arc(x * S, y * S, DOT_R * S, 0, Math.PI * 2); g.fill();
        }
        this.tile = t; this.tileS = S;
        this.pattern = this.main.createPattern(t, 'repeat');
      }
    }
    // world: 当前世界 → 设备像素的变换（DOMMatrix），网点固定在世界坐标里
    begin(world) {
      this._ensure();
      const g = this.ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      const d = this.dirty;                              // 只清上一轮画过的区域
      if (d === undefined || d === 'full') g.clearRect(0, 0, this.cv.width, this.cv.height);
      else if (d) g.clearRect(d[0], d[1], d[2] - d[0], d[3] - d[1]);
      this.dirty = null;
      this.bb = null;
      g.setTransform(world);
      g.fillStyle = '#000';
      this.world = world;
      this.any = false;
      return g;
    }
    // 在遮罩上画一个阴影形状：path 为局部 Path2D，m 为局部→世界的变换，h 为离地高度；
    // bounds = [x0, y0, x1, y1]（局部坐标）给出时，后续合成只处理它的包围盒
    cast(path, m, h = 1, bounds = null) {
      const g = this.ctx, T = this.world.translate(SUN[0] * h, SUN[1] * h).multiply(m);
      g.setTransform(T);
      g.fill(path);
      this.any = true;
      if (this.bb === 'full') return;
      if (!bounds) { this.bb = 'full'; return; }
      const [x0, y0, x1, y1] = bounds;
      let a = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
        const px = T.a * x + T.c * y + T.e, py = T.b * x + T.d * y + T.f;
        a = [Math.min(a[0], px), Math.min(a[1], py), Math.max(a[2], px), Math.max(a[3], py)];
      }
      const b = this.bb;
      this.bb = b ? [Math.min(b[0], a[0]), Math.min(b[1], a[1]), Math.max(b[2], a[2]), Math.max(b[3], a[3])] : a;
    }
    end(alpha = 1) {
      if (!this.any) return;
      const g = this.ctx, w = this.world, k = 1 / this.tileS, W = this.cv.width, H = this.cv.height;
      let r = [0, 0, W, H];
      if (this.bb && this.bb !== 'full') {
        r = [Math.max(0, Math.floor(this.bb[0]) - 2), Math.max(0, Math.floor(this.bb[1]) - 2),
          Math.min(W, Math.ceil(this.bb[2]) + 2), Math.min(H, Math.ceil(this.bb[3]) + 2)];
        if (r[2] <= r[0] || r[3] <= r[1]) { this.dirty = r; return; }
      }
      this.dirty = this.bb === 'full' ? 'full' : r;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-in';
      this.pattern.setTransform(new DOMMatrix([w.a * k, w.b * k, w.c * k, w.d * k, w.e, w.f]));
      g.fillStyle = this.pattern;
      g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
      g.globalCompositeOperation = 'source-over';
      const c = this.main;
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'multiply';
      c.globalAlpha = alpha;
      c.drawImage(this.cv, r[0], r[1], r[2] - r[0], r[3] - r[1], r[0], r[1], r[2] - r[0], r[3] - r[1]);
      c.restore();
    }
  }

  // 生成 SVG 手绘描边 + 网点阴影（给 DOM 面板当背景）
  function paperSVG(w, h, { r = 16, fill = '#FFFFFF', line = PAL.ink, lw = 3, seed = 3, shadow = 1, pad = 14 } = {}) {
    const pts = closed(rrectPts(pad, pad, w - 2 * pad - SUN[0] * shadow, h - 2 * pad - SUN[1] * shadow, r));
    const st = stroke(pts, lw, seed);
    const d = P => 'M' + P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
    const outline = d(st.L.concat(st.R.slice().reverse()));
    const body = d(rrectPts(pad, pad, w - 2 * pad - SUN[0] * shadow, h - 2 * pad - SUN[1] * shadow, r));
    const sh = d(rrectPts(pad + SUN[0] * shadow, pad + SUN[1] * shadow, w - 2 * pad - SUN[0] * shadow, h - 2 * pad - SUN[1] * shadow, r));
    const bg = rgb('bg'), base = SHADE.map((v, i) => Math.round(v * bg[i])), dot = DOTF.map((v, i) => Math.round(v * bg[i]));
    const rh = DOT_GAP * 0.8660254;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<defs><pattern id="ht" width="${DOT_GAP}" height="${(2 * rh).toFixed(3)}" patternUnits="userSpaceOnUse">` +
      `<rect width="${DOT_GAP}" height="${(2 * rh).toFixed(3)}" fill="rgb(${base})"/>` +
      `<circle cx="${DOT_GAP / 2}" cy="${(rh / 2).toFixed(3)}" r="${DOT_R}" fill="rgb(${dot})"/>` +
      `<circle cx="0" cy="${(1.5 * rh).toFixed(3)}" r="${DOT_R}" fill="rgb(${dot})"/>` +
      `<circle cx="${DOT_GAP}" cy="${(1.5 * rh).toFixed(3)}" r="${DOT_R}" fill="rgb(${dot})"/></pattern></defs>` +
      (shadow ? `<path d="${sh}" fill="url(#ht)"/>` : '') +
      `<path d="${body}" fill="${fill}"/><path d="${outline}" fill="${line}" fill-rule="nonzero"/></svg>`;
  }
  const svgURL = s => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}")`;

  return {
    PAL, LW, SUN, SHADE, col, rgb, mix, rgba, clamp01, lerp, smooth, easeOut, easeIO, backOut, squash,
    ellPts, rrectPts, triPts, bez, closed, Stroke, stroke, drawStroke, polyPath, poly, line, dashed, arrow,
    deco, Shadow, paperSVG, svgURL,
  };
})();
