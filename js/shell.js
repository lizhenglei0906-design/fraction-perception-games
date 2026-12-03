// 入口和外壳：三张游戏卡，点哪张就从那张卡放大进游戏；左上角三色小方块或 Esc 回入口。
// 帧循环、指针和键盘都在这里分给当前游戏。不是翻页壳：没有翻页、没有圆点跳页、没有节签。
'use strict';

const SHELL = (() => {
  const I = INK, S = STAGE, g = S.g;
  const GAMES = [];
  const params = new URLSearchParams(location.search);
  const SPEED = Math.max(0.1, Math.min(8, parseFloat(params.get('speed')) || 1));   // 只给自检用；平时就是 1
  const st = { mode: 'home', cur: -1, sel: 0, zoom: new S.Val(0, 6.2), hover: [], pop: [], t0: 0, frames: 0 };
  const CARD = { w: 520, h: 470, y: 530, gap: 590, r: 30 };
  const cardX = i => 960 + (i - 1) * CARD.gap;

  function register(game) { GAMES.push(game); st.hover.push(new S.Val(0, 12)); st.pop.push(new S.Val(0, 8, 0.6)); }

  function enter(i, seg = 0, snap = false) {
    st.cur = i; st.sel = i; st.mode = 'game';
    GAMES[i].start(seg);
    if (snap) st.zoom.snap(1); else st.zoom.to(1);
    FX.back.vis = FX.back.vis || new S.Val(0, 10, 0.62);
    FX.back.vis.to(1, snap ? 0 : 0.8);
    if (location.hash !== '#' + GAMES[i].id) history.replaceState(null, '', '#' + GAMES[i].id + (seg ? '/' + (seg + 1) : ''));
  }
  function home() {
    if (st.mode !== 'game') return;
    FX.back.t0 = S.clock.now;
    GAMES[st.cur].leave();
    st.mode = 'home';
    st.zoom.to(0, 0.15);
    FX.back.vis.to(0);
    history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------------------------------------------------------------- 画
  function drawCard(c, i, t, alpha = 1) {
    const x = cardX(i), y = CARD.y, h = st.hover[i].x, p = Math.max(0, st.pop[i].x);
    const sc = p * (1 + 0.035 * h);
    S.card(c, x, y - 8 * h, CARD.w, CARD.h, { r: CARD.r, sh: 1.4 + 1.2 * h, seed: 40 + i, scale: sc, alpha });
    if (sc < 0.02) return;
    c.save(); c.globalAlpha *= alpha; c.translate(x, y - 8 * h); c.scale(sc, sc);
    c.save(); c.translate(0, -55); GAMES[i].thumb(c, t); c.restore();
    S.text(c, GAMES[i].name, 0, 168, { size: 50, weight: 600 });
    c.restore();
  }
  const HOME_DECO = [['dots', 90, 120, 'lilac'], ['zigzag', 1820, 128, 'coral'], ['ring', 1840, 960, 'sky'], ['tri', 70, 950, 'mint', 20], ['squiggle', 960, 1000, 'yellow'], ['plus', 300, 140, 'cobalt']];

  function draw(t) {
    g.setTransform(S.k * S.dpr, 0, 0, S.k * S.dpr, 0, 0);
    g.fillStyle = I.col('bg'); g.fillRect(0, 0, S.W, S.H);
    const z = st.zoom.x, zs = I.clamp01(z);
    if (zs < 0.999) {
      FX.deco(g, t, HOME_DECO);
      for (let i = 0; i < GAMES.length; i++) if (i !== st.sel || zs < 0.002) drawCard(g, i, t, 1 - I.smooth(zs / 0.5));
    }
    if (zs > 0.002 && st.sel >= 0) {
      const q = I.smooth(zs), x0 = cardX(st.sel), y0 = CARD.y - 8 * st.hover[st.sel].x;
      const cx = I.lerp(x0, 960, q), cy = I.lerp(y0, 540, q), w = I.lerp(CARD.w, S.W + 8, q), h = I.lerp(CARD.h, S.H + 8, q), r = I.lerp(CARD.r, 0, q);
      if (zs < 0.999) {
        const pts = I.rrectPts(cx - w / 2, cy - h / 2, w, h, r), p = I.polyPath(pts);
        S.shadow(g, p, 1.4 * (1 - q));
        g.fillStyle = I.col(I.mix('paper', 'bg', q)); g.fill(p);
        g.save(); g.clip(p);
        g.save(); g.translate(cx, cy - 55 * (1 - q)); g.globalAlpha = 1 - I.smooth(zs / 0.5); GAMES[st.sel].thumb(g, t); g.restore();
        g.globalAlpha = I.smooth((zs - 0.25) / 0.6);
        if (g.globalAlpha > 0.01) GAMES[st.sel].draw(g, t);
        g.restore();
        I.drawStroke(g, I.stroke(I.closed(pts), 3.4, 40 + st.sel), I.mix('ink', 'bg', q));
      } else GAMES[st.sel].draw(g, t);
    }
    if (st.mode === 'game' || zs > 0.002) FX.drawBack(g);
  }

  // ---------------------------------------------------------------- 输入
  let cap = null;
  function cardAt(x, y) {
    for (let i = 0; i < GAMES.length; i++) if (Math.abs(x - cardX(i)) < CARD.w / 2 && Math.abs(y - CARD.y) < CARD.h / 2) return i;
    return -1;
  }
  function onDown(e) {
    SFX.unlock();
    const [x, y] = S.toDesign(e);
    if (st.mode === 'home') {
      const i = cardAt(x, y);
      if (i >= 0 && st.zoom.x < 0.3) { SFX.da(12); enter(i); }
      return;
    }
    if (st.zoom.x < 0.85) return;
    if (FX.backHit(x, y)) { SFX.da(8); home(); return; }
    if (GAMES[st.cur].down(x, y)) { cap = e.pointerId; try { S.cv.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); }
  }
  function onMove(e) {
    const [x, y] = S.toDesign(e);
    if (st.mode === 'home') {
      const i = cardAt(x, y);
      st.hover.forEach((h, j) => h.to(j === i ? 1 : 0));
      S.cv.style.cursor = i >= 0 ? 'pointer' : 'default';
      return;
    }
    if (st.zoom.x < 0.85) return;
    GAMES[st.cur].move(x, y);
    S.cv.style.cursor = FX.backHit(x, y) ? 'pointer' : (cap != null ? 'grabbing' : GAMES[st.cur].cursor(x, y));
  }
  function onUp(e) {
    const [x, y] = S.toDesign(e);
    if (st.mode === 'game' && st.zoom.x > 0.85) GAMES[st.cur].up(x, y);
    cap = null;
  }
  function onKey(e, down) {
    if (down) SFX.unlock();
    if (down && (e.key === 'm' || e.key === 'M')) { SFX.setMuted(!SFX.muted); return; }
    if (st.mode === 'home') {
      if (!down) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= GAMES.length) { enter(n - 1); return; }
      if (e.key === 'ArrowRight') { st.sel = (st.sel + 1) % GAMES.length; st.hover.forEach((h, j) => h.to(j === st.sel ? 1 : 0)); }
      if (e.key === 'ArrowLeft') { st.sel = (st.sel + GAMES.length - 1) % GAMES.length; st.hover.forEach((h, j) => h.to(j === st.sel ? 1 : 0)); }
      if (e.key === 'Enter' || e.key === ' ') enter(st.sel);
      return;
    }
    if (down && e.key === 'Escape') { home(); return; }
    if (st.zoom.x > 0.85) GAMES[st.cur].key(e.key, down);
  }

  // ---------------------------------------------------------------- 帧循环
  let last = null;
  function frame(ts) {
    const real = last == null ? 1 / 60 : Math.min(1 / 30, (ts - last) / 1000);
    last = ts;
    const dt = real * SPEED;
    S.clock.now += dt;
    S.stepAll(dt);
    if (st.mode === 'game' && st.cur >= 0) GAMES[st.cur].update(dt);
    FX.update();
    draw(S.clock.now);
    st.frames++;
    requestAnimationFrame(frame);
  }

  async function boot() {
    try {
      await Promise.all([document.fonts.load('400 40px "LXGW WenKai"', '数'), document.fonts.load('600 40px "LXGW WenKai"', '数')]);
    } catch (_) {}
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', e => { if (e.key !== 'F5' && e.key !== 'F12') e.preventDefault(); if (!e.repeat || e.key.startsWith('Arrow')) onKey(e, true); });
    window.addEventListener('keyup', e => onKey(e, false));
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('blur', () => { if (st.mode === 'game') GAMES[st.cur].key('blur', false); });
    st.pop.forEach((p, i) => p.to(1, 0.3 + i * 0.12));
    const m = location.hash.match(/^#(g\d)(?:\/(\d))?/);
    if (m) {
      const i = GAMES.findIndex(G => G.id === m[1]);
      if (i >= 0) { st.pop.forEach(p => p.snap(1)); enter(i, Math.max(0, Math.min((GAMES[i].segs || 4) - 1, (parseInt(m[2], 10) || 1) - 1)), true); }
    }
    requestAnimationFrame(frame);
    st.booted = true;
  }

  return { register, boot, enter, home, st, GAMES, SPEED, get game() { return GAMES[st.cur]; } };
})();
