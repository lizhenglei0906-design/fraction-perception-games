// 三款共用的画法和「光效」：分数签子、星星、顶上进度、回入口按钮、角上贴花。
// 光效只用系列允许的几样：平涂闪一下色、一圈手绘短线、小星点、压扁弹回。不用辉光、模糊、渐变。
'use strict';

const FX = (() => {
  const I = INK, S = STAGE;
  const now = () => S.clock.now;
  const fx = [];                                    // 正在放的光效

  // ---------------------------------------------------------------- 分数写法（黄 = 上面的数，蓝 = 下面的数）
  // item: [n, d] 分数；{ div: [a, b] } 除号；{ sum: [[a, b], [c, d]] } 加法；{ one: true } 大大的 1
  function itemSize(it, size) {
    if (it.one) return [size * 1.7, size * 1.7];
    if (it.sum) { const a = itemSize(it.sum[0], size), b = itemSize(it.sum[1], size); return [a[0] + b[0] + size * 0.9, Math.max(a[1], b[1])]; }
    if (it.div) return [S.measure(`${it.div[0]}÷${it.div[1]}`, size) + size * 0.9, size * 1.3];
    const w = Math.max(S.measure(String(it[0]), size), S.measure(String(it[1]), size));
    return [Math.max(size * 1.3, w + size * 0.75), size * 2.5];
  }
  function drawItem(c, it, x, y, size, { chips = true, alpha = 1 } = {}) {
    if (it.one) {
      const r = size * 0.78;
      c.save(); c.globalAlpha *= alpha;
      const p = I.polyPath(I.ellPts(x, y, r, r));
      S.shadow(c, p, 0.7);
      c.fillStyle = I.col('sky'); c.fill(p);
      c.restore();
      c.save(); c.globalAlpha *= alpha; c.translate(x, y);
      I.drawStroke(c, I.stroke(I.closed(I.ellPts(0, 0, r, r)), 3, 7), 'ink');
      c.restore();
      S.text(c, '1', x, y + size * 0.04, { size: size * 1.25, weight: 600, alpha });
      return;
    }
    if (it.div) { S.text(c, `${it.div[0]}÷${it.div[1]}`, x, y + size * 0.04, { size, alpha }); return; }
    if (it.sum) {
      const [w] = itemSize(it, size), wa = itemSize(it.sum[0], size)[0], wb = itemSize(it.sum[1], size)[0];
      drawItem(c, it.sum[0], x - w / 2 + wa / 2, y, size, { chips, alpha });
      S.text(c, '+', x - w / 2 + wa + size * 0.45, y + size * 0.04, { size: size * 1.05, alpha });
      drawItem(c, it.sum[1], x + w / 2 - wb / 2, y, size, { chips, alpha });
      return;
    }
    const [w] = itemSize(it, size), dy = size * 0.62;
    c.save(); c.globalAlpha *= alpha;
    if (chips) {
      for (const [k, colr] of [[0, 'yellow'], [1, 'sky']]) {
        const tw = Math.max(size * 0.78, S.measure(String(it[k]), size) + size * 0.32), th = size * 0.98;
        const yy = y + (k ? dy : -dy) - th / 2 + size * 0.02;
        c.fillStyle = I.col(colr);
        c.fill(I.polyPath(I.rrectPts(x - tw / 2, yy, tw, th, th / 2)));
      }
    }
    c.restore();
    S.text(c, String(it[0]), x, y - dy + size * 0.06, { size, alpha });
    S.text(c, String(it[1]), x, y + dy + size * 0.06, { size, alpha });
    c.save(); c.globalAlpha *= alpha; c.fillStyle = I.col('ink');
    c.fillRect(x - w / 2 + size * 0.18, y - 1.3, w - size * 0.36, 2.6);
    c.restore();
  }
  // 一张签子：几个名字用等号连起来。返回 [宽, 高]
  function tagSize(items, size) {
    let w = 0, h = 0;
    items.forEach((it, i) => { const [iw, ih] = itemSize(it, size); w += iw + (i ? size * 0.9 : 0); h = Math.max(h, ih); });
    return [w + size * 0.6, h + size * 0.5];
  }
  function tag(c, x, y, items, { size = 30, fill = 'paper', alpha = 1, scale = 1, sx = 1, sy = 1, seed = 3, sh = 0.7, chips = true, lw = 2.8 } = {}) {
    if (!items || !items.length || alpha <= 0.01 || scale <= 0.01) return [0, 0];
    const [w, h] = tagSize(items, size);
    c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.scale(scale * sx, scale * sy);
    const plain = items.length === 1 && items[0].one;
    if (!plain) S.card(c, 0, 0, Math.round(w), Math.round(h), { fill, r: Math.min(18, h / 3), sh, lw, seed });
    let cx = -w / 2 + size * 0.3;
    items.forEach((it, i) => {
      if (i) { S.text(c, '=', cx + size * 0.45, 2, { size: size * 1.1 }); cx += size * 0.9; }
      const [iw] = itemSize(it, size);
      drawItem(c, it, cx + iw / 2, 0, size, { chips });
      cx += iw;
    });
    c.restore();
    return [w * scale, h * scale];
  }

  // ---------------------------------------------------------------- 星星
  function starPts(r, cx = 0, cy = 0) {
    const out = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + Math.PI * i / 5, rr = i % 2 ? r * 0.46 : r; out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    return out;
  }
  function star(c, x, y, r, { fill = 'yellow', rot = 0, sh = 0.5, sx = 1, sy = 1, alpha = 1, seed = 4, lw = 2.8 } = {}) {
    if (alpha <= 0.01 || r <= 0.5) return;
    c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.rotate(rot); c.scale(sx, sy);
    const pts = starPts(r), p = I.polyPath(pts);
    if (sh) S.shadow(c, p, sh);
    c.fillStyle = I.col(fill); c.fill(p);
    I.drawStroke(c, I.stroke(I.closed(pts), lw, seed), 'ink');
    c.restore();
  }

  // ---------------------------------------------------------------- 光效
  // 一圈手绘短线：每根是局部坐标里固定的一笔（笔触可缓存），只做平移和淡出
  // ex / ey：把一圈拉成椭圆（长条东西用），短线本身不变形
  function burst(x, y, { r0 = 50, r1 = 110, n = 12, color = 'yellow', dur = 0.6, len = 26, w = 5, a0 = 0, delay = 0, ex = 1, ey = 1 } = {}) {
    fx.push({ kind: 'burst', x, y, r0, r1, n, color, dur, len, w, a0, ex, ey, t0: now() + delay });
  }
  // 小星点：几颗小星往外弹，转着变小
  function sparkle(x, y, { n = 6, r = 70, color = 'yellow', dur = 0.7, size = 9, delay = 0 } = {}) {
    const parts = [];
    for (let i = 0; i < n; i++) parts.push({ a: Math.PI * 2 * i / n + Math.random() * 0.5, d: r * (0.7 + Math.random() * 0.5), s: size * (0.7 + Math.random() * 0.6) });
    fx.push({ kind: 'sparkle', x, y, parts, color, dur, t0: now() + delay });
  }
  // 一颗星飞到顶上进度，到了以后回调
  function flyStar(from, to, done, { dur = 0.85, r = 22, delay = 0 } = {}) {
    fx.push({ kind: 'fly', from, to, done, dur, r, t0: now() + delay });
  }
  function update() {
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i], k = (now() - e.t0) / e.dur;
      if (k >= 1) { fx.splice(i, 1); if (e.done) e.done(); }
    }
  }
  function draw(c) {
    for (const e of fx) {
      const k = (now() - e.t0) / e.dur;
      if (k < 0) continue;
      if (e.kind === 'burst') {
        const r = I.lerp(e.r0, e.r1, I.easeOut(k)), a = 1 - I.smooth((k - 0.45) / 0.55);
        const st = I.stroke([[0, 0], [e.len, 0]], e.w, 9);
        c.save(); c.globalAlpha *= a;
        for (let j = 0; j < e.n; j++) {
          const ang = e.a0 + Math.PI * 2 * j / e.n;
          c.save(); c.translate(e.x + Math.cos(ang) * r * e.ex, e.y + Math.sin(ang) * r * e.ey); c.rotate(ang);
          I.drawStroke(c, st, e.color); c.restore();
        }
        c.restore();
      } else if (e.kind === 'sparkle') {
        for (const p of e.parts) {
          const d = p.d * I.easeOut(k), s = p.s * (1 - I.smooth((k - 0.4) / 0.6));
          star(c, e.x + Math.cos(p.a) * d, e.y + Math.sin(p.a) * d, s, { fill: e.color, rot: k * 3, sh: 0, lw: 1.6, seed: 2 });
        }
      } else if (e.kind === 'fly') {
        const q = I.easeIO(k), [x0, y0] = e.from, [x1, y1] = e.to;
        const mx = (x0 + x1) / 2 + (y1 - y0) * 0.25, my = Math.min(y0, y1) - 160;
        const x = (1 - q) * (1 - q) * x0 + 2 * q * (1 - q) * mx + q * q * x1, y = (1 - q) * (1 - q) * y0 + 2 * q * (1 - q) * my + q * q * y1;
        star(c, x, y, e.r * (1 - 0.3 * q), { rot: q * 6, sh: 0.6 });
      }
    }
  }
  function busy() { return fx.some(e => e.kind === 'fly'); }

  // ---------------------------------------------------------------- 顶上进度：一排小圆点，过一个变成一颗星
  class Progress {
    constructor(n, segs = 4, y = 130) { this.y = y; this.reset(n, true); this.seg = 0; this.segs = segs; this.segT = []; }
    reset(n, snap = false) {
      this.n = n; this.k = 0; this.pending = 0;
      this.t0 = new Array(n).fill(-9); this.on = new Array(n).fill(false); this.gold = new Array(n).fill(false);
      this.vis = this.vis || [];
      for (let i = 0; i < n; i++) { if (!this.vis[i]) this.vis[i] = new S.Val(0, 9, 0.65); this.vis[i].to(1, snap ? 0 : 0.1 + i * 0.05); }
      for (let i = n; i < this.vis.length; i++) this.vis[i].to(0);
    }
    x(i) { return 960 + (i - (this.n - 1) / 2) * 38; }
    // 先占一个位置（星还在路上），返回那个圆点的位置
    claim() { const i = Math.min(this.n - 1, this.k + this.pending); this.pending++; return [this.x(i), this.y]; }
    land() { if (this.pending > 0) this.pending--; if (this.k < this.n) { this.on[this.k] = true; this.t0[this.k] = now(); this.k++; } }
    get full() { return this.k >= this.n; }
    bounceAll(gap = 0.12) { for (let i = 0; i < this.n; i++) this.t0[i] = now() + i * gap; }
    draw(c) {
      // 四段的小记号：已过的段是实心
      for (let s = 0; s < this.segs; s++) {
        const x = 960 + (s - (this.segs - 1) / 2) * 18, y = this.y + 34, done = s < this.seg, cur = s === this.seg;
        c.fillStyle = I.col(done ? 'ink' : cur ? I.mix('ink', 'bg', 0.45) : I.mix('ink', 'bg', 0.8));
        c.beginPath(); c.arc(x, y, done ? 4.2 : 3.4, 0, Math.PI * 2); c.fill();
      }
      for (let i = 0; i < this.n; i++) {
        const v = Math.max(0, this.vis[i].x);
        if (v < 0.01) continue;
        const x = this.x(i), y = this.y;
        const [sx, sy] = I.squash((now() - this.t0[i]) / 0.5, 0.18);
        c.save(); c.translate(x, y); c.scale(v * sx, v * sy);
        if (this.on[i]) star(c, 0, 0, 17, { sh: 0.4, fill: 'yellow' });
        else if (i === this.k + this.pending) {
          c.fillStyle = I.col('pink'); c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); c.fill();
          I.drawStroke(c, I.stroke(I.closed(I.ellPts(0, 0, 11, 11)), 2.6, 3), 'ink');
        } else {
          c.fillStyle = I.col('paper'); c.beginPath(); c.arc(0, 0, 7.5, 0, Math.PI * 2); c.fill();
          I.drawStroke(c, I.stroke(I.closed(I.ellPts(0, 0, 7.5, 7.5)), 2.6, 5), 'ink');
        }
        c.restore();
      }
    }
  }

  // ---------------------------------------------------------------- 回入口：左上角三枚小方块
  const back = { x: 66, y: 64, vis: null, t0: -9 };
  function backHit(x, y) { return back.vis && back.vis.target > 0.5 && Math.abs(x - back.x) < 38 && Math.abs(y - back.y) < 38; }
  function drawBack(c) {
    if (!back.vis) back.vis = new S.Val(0, 10, 0.62);
    const v = Math.max(0, back.vis.x);
    if (v < 0.01) return;
    const [sx, sy] = S.squashAt(back.t0, 0.45, 0.2);
    c.save(); c.translate(back.x, back.y); c.scale(v * sx, v * sy);
    ['yellow', 'pink', 'sky'].forEach((col, i) => {
      const pts = I.rrectPts(-6 + (i - 1) * 16, -12, 12, 24, 3), p = I.polyPath(pts);
      S.shadow(c, p, 0.5); c.fillStyle = I.col(col); c.fill(p);
      I.drawStroke(c, I.stroke(I.closed(pts), 2.2, 11 + i), 'ink');
    });
    c.restore();
  }

  // ---------------------------------------------------------------- 角上贴花（无描边、无阴影，微微浮动）
  function deco(c, t, set) {
    for (const d of set) {
      const y = d[2] + Math.sin(t * 0.6 + d[1] * 0.01) * 4;
      const f = I.deco[d[0]];
      if (d[0] === 'dots') f(c, d[1], y, 5, 3, 13, 3.2, d[3]);
      else if (d[0] === 'zigzag') f(c, d[1], y, 70, 9, d[3], 4, 6, 0, 3);
      else if (d[0] === 'squiggle') f(c, d[1], y, 76, 8, d[3], 2.5, 6, 0, 4);
      else if (d[0] === 'tri') f(c, d[1], y, 14, d[3], d[4] || 0);
      else if (d[0] === 'ring') f(c, d[1], y, 13, d[3], 5, 6);
      else if (d[0] === 'plus') f(c, d[1], y, 10, d[3], 5, 7);
    }
  }

  return { itemSize, drawItem, tag, tagSize, starPts, star, burst, sparkle, flyStar, update, draw, busy, Progress, back, backHit, drawBack, deco, list: fx };
})();
