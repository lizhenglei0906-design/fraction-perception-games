// 游戏一「凑整块」：分数胶囊从上面往下落，左右拖它，落进下面的单位 1 框，把框正好装满。
// 胶囊个头都一样（上半黄写上面的数，下半蓝写下面的数）；它占多少是落进哪只框、那只框给的：一份宽 = 框长 ÷ 下面的数。
// 框只当具象化载体（FEEDBACK t1775u）：框里不摆胶囊、不写分数——胶囊落进去就压扁摊开成框里的一截填充。
// 第二轮（FEEDBACK t1781u）：一盘一盘玩。一盘 = 几只已经装了一些的框 + 左上角架子上一排定好的胶囊，
// 胶囊正好够把这几只框都装满。每粒都要挑对的空：放不下、没落进框、放进去以后剩下的胶囊就凑不满了，
// 都退回上面重落（不打叉、不扣分）。所以每一粒落下来都至少有一个能放的空。一盘一次没退回，下一盘第一只框是金边框。
// 框长用整数基本单位（标准框 720），像素 = 单位 × P；签子 = 框里内容 ÷ 框长（约分），全由数算出来。
// 第三轮（FEEDBACK t1795u、t1798u）：第一关（第 1 段）一行不动，当热身。第二关起（段数据带 multi）：架子上的胶囊同时放出 2 到 3 粒，
// 各走一道慢慢落；按住哪粒就能把它直接拉进任意一只槽（框），松手落进去；不管它就接着往下落，碰到哪只槽的口就落进哪只，落到底弹回上面重落。
// 槽的位置和排列每盘换一种（RULES.G1.layout：高低错开、斜着、三角、倒三角、台阶），不再一字排在最下面。
// 判「剩下的还凑不凑得满」时，空中还在落的几粒、刚退回还没离开框的那一粒，都算进剩下的。
'use strict';

const G1 = (() => {
  const I = INK, S = STAGE, R = RULES, D1 = RULES.G1;
  const now = () => S.clock.now;
  const P = 0.72;                                     // 一个基本单位的像素：标准框 720 份 = 518.4 像素，三只并排也放得下
  const Y_TRAY = 812, H_TRAY = 124, H_IN = 92, Y_IN = Y_TRAY + (H_TRAY - H_IN) / 2;
  const RIM = 16, GAPX = 78;                          // 框沿、框与框之间
  const CW = 84, CH = 128;                            // 胶囊：个头都一样
  const SPAWN_X = 960, SPAWN_Y = 200;                 // 从这里开始落：到框顶有 484 像素
  const SHELF = { x: 132, y: 392, k0: 0.72, k1: 0.56, gap: 60 };   // 左上角的架子（y 是胶囊底）
  const FLOOR = 1050;                                 // 第二关起：落到这儿（胶囊底）还没进槽，就弹回上面
  const isMulti = () => !!D1.segs[st.seg].multi;

  let rnd = Math.random;
  let st = null;
  const timers = [];
  function later(d, fn) { timers.push({ at: now() + d, fn }); }
  function event(name, extra) { st.events.push({ name, t: now(), ...(extra || {}) }); if (st.events.length > 3000) st.events.shift(); }

  // ---------------------------------------------------------------- 物件
  let pid = 0;
  // 一粒胶囊。在架子上、落、落进框以后都是同一个物件：spread 从 0 到 1，压扁摊开成框里的一份
  function mkCap(d) {
    return {
      id: ++pid, d, s: 0, seed: 1 + Math.floor(rnd() * 97),
      x: new S.Val(0, 9), y: new S.Val(0, 9), vis: new S.Val(0, 9, 0.6), spread: new S.Val(0, 10, 0.72), sc: new S.Val(SHELF.k1, 9, 0.7),
      state: 'rack', plate: null, offset: 0, ox: new S.Val(0, 10), t0: -9, landX: 0, landY: 0, sh: new S.Val(0.6, 12), grabbed: false,
      lane: SPAWN_X, held: false, pend: false,
    };
  }
  let plid = 0;
  // 一只框：x0 是框里面的左端（固定：接长截短时框里的填充不动）
  function mkPlate(i, fr, x0, { gold = false, delay = 0, y = Y_TRAY } = {}) {
    const off = 1160 - y;                             // 从画面底下升上来、装满了滑回底下去的那段距离
    const p = {
      id: ++plid, side: i, x0, y0: y, off, W: fr.W0, Wend: fr.W, Wv: new S.Val(fr.W0, 5), pieces: [], gold, state: 'in',
      xoff: new S.Val(0, 8), yoff: new S.Val(off, 8),
      lift: new S.Val(0, 12), shake: -9, flash: -9, merge: new S.Val(0, 8), ribbon: new S.Val(0, 9, 0.6),
      tagT0: -9, tagOver: null, tagVis: new S.Val(0, 10, 0.6), gapFlash: -9, cu: null,
      hoverGhost: null, kind: fr.kind, help: false, oldEnd: null,
    };
    p.yoff.to(0, delay);
    if (D1.segs[st.seg].help && st.helpMade < D1.segs[st.seg].help && p.kind) { p.help = true; st.helpMade++; }
    let o = 0;
    for (const s of fr.pre) {
      const pc = mkCap(fr.W0 / s); pc.s = s; pc.state = 'in'; pc.plate = p; pc.offset = o; pc.ox.snap(o); o += s;
      pc.vis.snap(1); pc.spread.snap(1); pc.t0 = -9; p.pieces.push(pc);
    }
    const cnt = count(p);
    p.cu = new S.Val(cnt ? cnt.unit * P : p.W * P, 9);
    if (cnt) p.tagVis.to(1, delay + 0.35);
    return p;
  }
  const content = p => p.pieces.reduce((a, q) => a + q.s, 0);
  // 判定用的内容：刚退回、还没离开框的那一份（pend）不算
  const logicContent = p => p.pieces.reduce((a, q) => a + (q.pend ? 0 : q.s), 0);
  const count = p => R.G1.count(p.pieces.map(q => q.s), p.W);
  const plateX = p => p.x0 + p.xoff.x;
  const plateY = p => p.y0 + p.yoff.x - p.lift.x * 12;
  function plateUnder(x) {
    for (const p of st.plates) {
      if (!p || p.state !== 'in' || Math.abs(p.xoff.x) > 30 || p.yoff.x > 30) continue;
      if (x >= p.x0 - 6 && x <= p.x0 + p.Wv.x * P + 6) return p;
    }
    return null;
  }
  // 判定用的样子：每只框还空着多少（装满了、走了的框空 0），架子上还有哪些
  const frameStates = () => st.plates.map(p => ({ W: p.W, gap: p.state === 'in' ? p.W - logicContent(p) : 0 }));
  const rackDs = () => st.rack.map(q => q.d);
  // 某一粒落下时「剩下的」：架子上的 + 空中别的几粒 + 刚退回还没离开框的
  const restFor = pc => rackDs().concat(st.act.filter(q => q !== pc).map(q => q.d), pendDs());
  const pendDs = () => { const out = []; for (const p of st.plates) for (const q of p.pieces) if (q.pend) out.push(q.d); return out; };
  const options = (pc = st.piece) => pc ? R.G1.options(frameStates(), pc.d, restFor(pc)) : null;

  // ---------------------------------------------------------------- 流程
  function start(seg = 0) {
    timers.length = 0;
    rnd = Math.random;
    st = {
      seg, bi: 0, plates: [], rack: [], piece: null, state: 'play', clean: true, goldNext: false, hover: null, keyDir: 0, over: false,
      helpMade: 0, prog: new FX.Progress(D1.need, D1.segs.length), replay: null, overT0: -9, events: [], allPieces: [], leaving: [],
      flying: [], rackShake: -9, rackVis: new S.Val(0, 8, 0.65), shelfW: new S.Val(0, 8), board: null, boards: 0, falls: [],
      act: [], ready: false, nextLaunch: 0, layoutKey: null, layouts: [],
    };
    st.prog.seg = seg;
    beginSeg(true);
  }
  function beginSeg(first) {
    st.bi = 0; st.helpMade = 0; st.goldNext = false;
    st.prog.reset(D1.need); st.prog.seg = st.seg;
    st.state = 'play';
    beginBoard(first ? 0.45 : 0.1);
  }
  // 一盘：框从下面升上来，架子上的胶囊一粒一粒弹出来；要接长截短的框先变，再开始落
  function beginBoard(d0) {
    const gen = R.G1.board(st.seg, st.bi, rnd);
    st.board = gen; st.boards++;
    st.clean = true; st.ready = false;
    const gold = st.goldNext; st.goldNext = false;
    const lay = isMulti() ? R.G1.layout(gen.frames.map(f => Math.max(f.W0, f.W)), st.layoutKey, rnd) : null;
    if (lay) {
      // 第二关起：槽按这一盘的排法摆开（和上一盘不重样）
      st.layoutKey = lay.key; st.layouts.push(lay.key);
      st.plates = gen.frames.map((f, i) => mkPlate(i, f, lay.slots[i].x0, { gold: gold && i === 0, delay: d0 + i * 0.12, y: lay.slots[i].y }));
      event('layout', { key: lay.key, slots: lay.slots });
    } else {
      // 第一关：框按「最长的时候」占位，在最下面居中排开（rev2 原样）
      const Ls = gen.frames.map(f => Math.max(f.W0, f.W) * P);
      const tot = Ls.reduce((a, L) => a + L + 2 * RIM, 0) + GAPX * (Ls.length - 1);
      let x = 960 - tot / 2;
      st.plates = gen.frames.map((f, i) => { const p = mkPlate(i, f, x + RIM, { gold: gold && i === 0, delay: d0 + i * 0.12 }); x += Ls[i] + 2 * RIM + GAPX; return p; });
    }
    st.rack = gen.rack.map(d => mkCap(d));
    const tr = d0 + 0.55;
    st.rack.forEach((q, i) => { q.x.snap(slotX(i)); q.y.snap(SHELF.y - CH); q.sc.snap(i ? SHELF.k1 : SHELF.k0); q.vis.to(1, tr + i * 0.09); });
    later(tr, () => SFX.da(9));
    st.rackVis.to(1, d0 + 0.3); st.shelfW.to(shelfLen(st.rack.length), d0 + 0.3);
    event('board', { seg: st.seg, bi: st.bi, frames: gen.frames.map(f => [f.W0, f.W, f.pre.reduce((a, b) => a + b, 0)]), rack: gen.rack.slice(), decoys: gen.decoys });
    let t = tr + st.rack.length * 0.09 + 0.35;
    const morphs = st.plates.filter(p => p.Wend !== p.W);
    if (morphs.length) { morphs.forEach((p, i) => later(t + 0.2 + i * 0.9, () => morph(p, p.Wend))); t += 0.2 + morphs.length * 0.9 + 0.6; }
    if (isMulti()) later(t, () => { st.ready = true; st.nextLaunch = now(); });
    else later(t, launch);
  }
  const slotX = i => SHELF.x + (i ? 66 + (i - 1) * SHELF.gap : 0);
  const shelfLen = n => n ? 66 + Math.max(0, n - 1) * SHELF.gap + 70 : 0;
  function relayRack() {
    st.rack.forEach((q, i) => { q.x.to(slotX(i), i * 0.03); q.y.to(SHELF.y - CH); q.sc.to(i ? SHELF.k1 : SHELF.k0); });
    st.shelfW.to(shelfLen(st.rack.length));
  }
  function launch() {
    if (st.state !== 'play' || st.piece || !st.rack.length) return;
    const pc = st.rack.shift();
    relayRack();
    pc.state = 'moving'; pc.sc.to(1);
    pc.x.to(SPAWN_X); pc.y.to(SPAWN_Y);
    pc.mv0 = now(); pc.slam = false; pc.fallT0 = null;
    st.piece = pc;
    event('launch', { d: pc.d, opts: options() });
  }
  // 第二关起：从架子上放出一粒，挑一道没人占、正下方最好不是高处槽的道
  function launchMulti() {
    const pc = st.rack.shift();
    relayRack();
    pc.lane = pickLane();
    pc.state = 'moving'; pc.sc.to(1);
    pc.x.to(pc.lane); pc.y.to(SPAWN_Y);
    pc.mv0 = now(); pc.slam = false; pc.fallT0 = null; pc.held = false;
    st.act.push(pc);
    st.nextLaunch = now() + 0.6;                      // 一盘开头几粒几乎同时出来（各走一道）
    event('launch', { d: pc.d, lane: pc.lane, multi: true, opts: options(pc) });
  }
  function pickLane() {
    const free = [], safe = [];
    for (let x = 580; x <= 1830; x += 25) {
      if (st.act.some(q => Math.abs(q.lane - x) < 150)) continue;
      free.push(x);
      const high = st.plates.some(p => p.state === 'in' && p.y0 < 760 && x > p.x0 - 70 && x < p.x0 + p.Wv.target * P + 70);
      if (!high) safe.push(x);
    }
    const from = safe.length ? safe : free.length ? free : [700 + Math.floor(rnd() * 10) * 110];
    return from[Math.floor(rnd() * from.length)];
  }
  function fallSpeed() { return isMulti() ? D1.segs[st.seg].multi.speed : (Y_TRAY - CH - SPAWN_Y) / D1.segs[st.seg].fall; }

  function land(pc, forced) {
    const p = forced !== undefined ? forced : plateUnder(pc.x.x);
    if (st.piece === pc) st.piece = null;
    if (pc.held && drag && drag.pc === pc) drag = null;
    pc.held = false;
    const rest = restFor(pc);
    { const k = st.act.indexOf(pc); if (k >= 0) st.act.splice(k, 1); }
    pc.grabbed = false; pc.sh.to(0.6);
    st.hover = null;
    st.plates.forEach(q => q && q.lift.to(0));
    if (pc.fallT0 != null) st.falls.push({ t: now() - pc.fallT0, slam: !!pc.slam, seg: st.seg });
    if (!p) { SFX.pu(); event('floor', { d: pc.d }); sendBack(pc, 'floor', -620); return; }
    const i = st.plates.indexOf(p);
    const verdict = R.G1.place(frameStates(), i, pc.d, rest);
    event('place', { d: pc.d, i, verdict, W: p.W });
    if (verdict === 'over') {
      // 放不下：在框沿上弹一下，退回上面重落
      SFX.pu(); event('over', { d: pc.d });
      p.gapFlash = now(); p.shake = now();
      pc.t0 = now();
      sendBack(pc, 'over', -760);
      return;
    }
    // 落进框里：同一粒胶囊压扁、向两边摊开成这只框的一份（框里不留胶囊、不留分数）
    const c = content(p), before = count(p);
    pc.s = p.W / pc.d;
    pc.state = 'in'; pc.plate = p; pc.offset = c; pc.ox.snap(c);
    if (verdict === 'stuck') pc.pend = true;
    pc.landX = pc.x.x - plateX(p); pc.landY = pc.y.x - plateY(p);
    pc.spread.snap(0); pc.spread.to(1, 0.05);
    p.pieces.push(pc);
    p.hoverGhost = null;
    pc.t0 = now();
    const after = count(p);
    SFX.dong(chipDeg(after.n), 0.04);
    event('land', { d: pc.d, side: p.side, W: p.W });
    p.tagVis.to(1);
    if (verdict === 'stuck') {
      // 放得下，但剩下的胶囊就凑不满了：还空着的缝闪两下，架子上剩下的胶囊抖一下，这一份收回成胶囊，退回上面重落
      p.tagT0 = now() + 0.2;
      later(0.6, () => {
        const fs = frameStates();
        st.plates.forEach((q, j) => { if (q.state === 'in' && fs[j].gap > 0) q.gapFlash = now(); });
        p.shake = now(); st.rackShake = now(); SFX.pu(); event('stuck', { d: pc.d });
      });
      later(1.2, () => {
        const k = p.pieces.indexOf(pc);
        if (k >= 0) p.pieces.splice(k, 1);
        repack(p);
        pc.x.snap(plateX(p) + (pc.ox.x + pc.s / 2) * P); pc.y.snap(plateY(p) + (Y_IN - Y_TRAY) + H_IN / 2 - CH / 2);
        pc.spread.to(0);
        pc.plate = null; pc.t0 = now(); pc.pend = false;
        p.tagT0 = now();
        if (st.state !== 'play') { pc.state = 'gone'; pc.vis.to(0); return; }
        sendBack(pc, 'stuck', -820);
      });
      return;
    }
    // 份数变细：大份上的蓝虚线变实，签子先并排写两种说法一秒
    if (before && after.d !== before.d && verdict !== 'full') {
      const re = [before.n * after.d / before.d, after.d];
      later(0.12, () => { SFX.ca(); event('ca'); p.tagOver = { items: [[before.n, before.d], re], until: now() + 1.0 }; p.tagT0 = now(); });
      later(1.12, () => { p.tagT0 = now(); });
    } else p.tagT0 = now() + 0.15;
    p.cu.to(after.unit * P);
    if (verdict === 'full') later(0.35, () => complete(p));
    if (!isMulti() && st.rack.length) later(0.25, launch);
  }
  // 中间退走了一份：后面的几份往前挪（弹簧，不跳）
  function repack(p) {
    let o = 0;
    for (const q of p.pieces) { q.offset = o; q.ox.to(o); o += q.s; }
  }
  // 退回：往上弹，回到出生的地方，停一下再落（同一粒，不是新的一粒）
  function sendBack(pc, why, vy) {
    st.clean = false;
    if (isMulti()) { if (!st.act.includes(pc)) st.act.push(pc); }
    else st.piece = pc;
    pc.state = 'back'; pc.backT0 = now(); pc.held = false;
    pc.x.w = 6; pc.y.w = 6; pc.y.z = 0.85;
    pc.y.v = vy; pc.x.to(isMulti() ? pc.lane : SPAWN_X, 0.12); pc.y.to(SPAWN_Y, 0.12);
    event('back', { why, d: pc.d });
    later(why === 'stuck' ? 1.25 : 1.05, () => {
      if ((isMulti() ? !st.act.includes(pc) : st.piece !== pc) || pc.state !== 'back') return;
      pc.x.w = 9; pc.y.w = 9; pc.y.z = 1;
      pc.state = 'moving'; pc.mv0 = now(); pc.slam = false; pc.fallT0 = null;
      event('relaunch', { d: pc.d, opts: options(pc) });
    });
  }
  function chipDeg(n) { return 2 + Math.min(n, 14); }       // 签子往上数，音一级一级往上
  function retire(p) { if (!p) return; st.leaving.push(p); later(2.0, () => { const i = st.leaving.indexOf(p); if (i >= 0) st.leaving.splice(i, 1); }); }
  function morph(p, nW) {
    if (p.state !== 'in') return;
    const old = count(p);
    p.oldEnd = { L: p.W * P, t0: now() };
    p.W = nW; p.Wv.to(nW);
    SFX.hua(); event('hua', { to: nW });
    const cnt = count(p);
    if (old) {
      p.tagOver = { items: [[old.n, old.d]], until: now() + 0.45 };
      later(0.45, () => { p.tagT0 = now(); SFX.da(9); event('relabel', { from: [old.n, old.d], to: [cnt.n, cnt.d] }); });
      p.cu.to(cnt.unit * P);
    }
  }
  function complete(p) {
    if (p.state !== 'in') return;
    p.state = 'full';
    const cnt = count(p), cx = plateX(p) + p.W * P / 2, cy = plateY(p) + H_TRAY / 2;
    p.flash = now();
    SFX.ding(14); event('full', { side: p.side, gold: p.gold });
    FX.burst(cx, cy, { r0: 20, r1: 60, n: 16, ex: (p.W * P / 2 + 70) / 40, ey: 1.6, len: 30, color: 'yellow', dur: 0.7 });
    FX.sparkle(cx, cy - 40, { n: 7, r: 120 });
    p.tagOver = { items: [[cnt.n, cnt.d], { one: true }], until: now() + 1.0 };
    p.tagT0 = now();
    later(1.0, () => { p.tagT0 = now(); });
    p.merge.to(1, 0.2);
    p.ribbon.to(1, 0.55);
    const stars = p.gold ? 2 : 1;
    for (let k = 0; k < stars; k++) {
      const to = st.prog.claim();
      FX.flyStar([cx, plateY(p) - 30], to, () => { st.prog.land(); SFX.ding(12 + st.prog.k); event('star'); checkSegEnd(); }, { delay: 0.85 + k * 0.18 });
    }
    later(1.4, () => { if (p.state === 'full') { p.yoff.to(p.off + 10); p.state = 'leaving'; } });
    if (st.plates.every(q => q.state !== 'in')) boardDone();
  }
  // 一盘装满：一次没退回的，下一盘第一只框是金边框
  function boardDone() {
    event('boardDone', { clean: st.clean });
    if (st.clean) {
      st.goldNext = true;
      later(0.5, () => { FX.sparkle(SHELF.x + 60, SHELF.y - 40, { n: 8, r: 110 }); SFX.dingding(15); event('clean'); });
    }
    st.rackVis.to(0, 0.6); st.shelfW.to(0, 0.6);
    st.bi++;
    later(2.3, () => {
      if (st.state !== 'play') return;
      st.plates.forEach(retire);
      beginBoard(0.05);
    });
  }
  function checkSegEnd() {
    if (st.state !== 'play' || !st.prog.full) return;
    st.state = 'segEnd';
    event('segEnd');
    later(0.5, () => { st.prog.bounceAll(); for (let i = 0; i < D1.need; i++) SFX.ding(8 + i, i * 0.12, 0.7); });
    later(1.6, () => {
      st.plates.forEach((p, i) => { if (p.state === 'in' || p.state === 'full') { p.yoff.to(p.off + 10, i * 0.1); p.state = 'leaving'; } });
      st.rack.forEach((q, i) => q.vis.to(0, i * 0.05)); st.rackVis.to(0); st.shelfW.to(0);
      if (st.piece) st.piece.vis.to(0);
      st.act.forEach(q => q.vis.to(0));
    });
    later(2.5, () => {
      if (st.piece) { st.piece.state = 'gone'; st.piece = null; }
      st.act.forEach(q => { q.state = 'gone'; }); st.act = []; st.ready = false;
      if (drag) drag = null;
      if (st.seg >= D1.segs.length - 1) { gameOver(); return; }
      st.seg++;
      st.plates.forEach(retire);
      st.plates = []; st.rack = [];
      beginSeg(false);
    });
  }
  function gameOver() {
    st.state = 'over'; st.over = true; st.overT0 = now();
    st.prog.seg = D1.segs.length;
    event('over');
    st.replay = new S.Btn({ x: 960, y: 600, w: 120, h: 120, fill: 'yellow', icon: drawReplayIcon, on: () => start(0) });
    st.replay.show(true, 0.9);
    later(0.2, () => { FX.burst(960, 400, { r0: 60, r1: 160, n: 18, dur: 0.9 }); FX.sparkle(960, 400, { n: 10, r: 200 }); SFX.ding(15); SFX.ding(17, 0.15); SFX.ding(19, 0.3); });
  }
  function drawReplayIcon(c) {
    const pts = [];
    for (let i = 0; i <= 30; i++) { const a = -Math.PI * 0.35 + i / 30 * Math.PI * 1.55; pts.push([Math.cos(a) * 26, Math.sin(a) * 26]); }
    I.arrow(c, pts, 'ink', 6, 3, 15);
  }

  // ---------------------------------------------------------------- 每帧
  function update(dt) {
    for (let i = timers.length - 1; i >= 0; i--) if (now() >= timers[i].at) { const t = timers.splice(i, 1)[0]; t.fn(); }
    if (isMulti()) { updateMulti(dt); return; }
    const pc = st.piece;
    if (!pc) return;
    if (st.keyDir && (pc.state === 'moving' || pc.state === 'falling')) pc.x.to(S.clamp(pc.x.target + st.keyDir * 760 * dt, 80, 1840));
    if (pc.state === 'moving' && (now() - pc.mv0 > 0.42 || pc.slam)) { pc.state = 'falling'; pc.y.snap(pc.y.x); pc.fallT0 = now(); }
    if (pc.state === 'falling' && !pc.held) {
      const v = fallSpeed() * (pc.slam ? 7 : 1);
      pc.y.snap(pc.y.x + v * dt);
      if (pc.y.x + CH >= Y_TRAY) { pc.y.snap(Y_TRAY - CH); land(pc); return; }
    }
    // 悬到哪只框上
    const p = (pc.state === 'falling' || pc.state === 'moving') ? plateUnder(pc.x.x) : null;
    if (p !== st.hover) {
      if (st.hover) st.hover.lift.to(0);
      st.hover = p;
      if (p) { p.lift.to(1); SFX.da(10); event('hover', { side: p.side, help: p.help }); }
    }
  }

  // 第二关起：几粒同时在落。按住的那粒跟着手走（不落）；松手时压在哪只槽的口上就落进哪只，不在槽上就接着落
  function updateMulti(dt) {
    if (st.state === 'play' && st.ready && st.rack.length && st.act.length < D1.segs[st.seg].multi.n && now() >= st.nextLaunch) launchMulti();
    if (st.state !== 'play') return;
    // 键盘：管最低的那一粒
    const low = keyTarget();
    if (st.keyDir && low && !low.held) low.x.to(S.clamp(low.x.target + st.keyDir * 760 * dt, 80, 1840));
    for (const pc of st.act.slice()) {
      if (pc.held) continue;
      if (pc.state === 'moving' && (now() - pc.mv0 > 0.42 || pc.slam)) { pc.state = 'falling'; pc.y.snap(pc.y.x); pc.fallT0 = now(); }
      if (pc.state !== 'falling') continue;
      const v = fallSpeed() * (pc.slam ? 7 : 1), b0 = pc.y.x + CH, b1 = b0 + v * dt;
      // 碰到哪只槽的口：胶囊底这一帧越过了槽顶，胶囊的中线在槽口里
      const p = st.plates.find(q => q.state === 'in' && Math.abs(q.yoff.x) < 20 && pc.x.x >= q.x0 - 6 && pc.x.x <= q.x0 + q.Wv.x * P + 6 && b0 <= plateY(q) + 2 && b1 >= plateY(q));
      if (p) { pc.y.snap(plateY(p) - CH); land(pc, p); continue; }
      pc.y.snap(pc.y.x + v * dt);
      if (pc.y.x + CH >= FLOOR) { SFX.pu(); event('floor', { d: pc.d }); if (pc.fallT0 != null) st.falls.push({ t: now() - pc.fallT0, slam: !!pc.slam, seg: st.seg }); sendBack(pc, 'floor', -620); }
    }
    // 按住的那粒悬在哪只槽上
    const hp = drag && drag.pc && drag.pc.held ? slotUnder(drag.pc) : null;
    if (hp !== st.hover) {
      if (st.hover) st.hover.lift.to(0);
      st.hover = hp;
      if (hp) { hp.lift.to(1); SFX.da(10); event('hover', { side: hp.side, help: hp.help }); }
    }
  }
  // 按住的那粒压在哪只槽的口上：胶囊底在槽顶上下一截里、胶囊中线在槽口里
  function slotUnder(pc) {
    const bx = pc.x.x, by = pc.y.x + CH;
    let best = null, bd = 1e9;
    for (const q of st.plates) {
      if (q.state !== 'in' || Math.abs(q.yoff.x) > 20) continue;
      const x0 = q.x0 - 24, x1 = q.x0 + q.Wv.x * P + 24, top = plateY(q);
      if (bx < x0 || bx > x1 || by < top - 90 || by > top + H_TRAY) continue;
      const d = Math.abs(by - top);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }
  function keyTarget() {
    let best = null;
    for (const q of st.act) if ((q.state === 'falling' || q.state === 'moving') && !q.held && (!best || q.y.x > best.y.x)) best = q;
    return best;
  }

  // ---------------------------------------------------------------- 画
  // 胶囊：上半黄写上面的数（1），下半蓝写下面的数
  function drawCapsule(c, cx, yTop, d, seed, { sh = 0.6, alpha = 1, scale = 1, sx = 1, sy = 1 } = {}) {
    if (alpha <= 0.01 || scale <= 0.01) return;
    c.save(); c.globalAlpha *= alpha;
    c.translate(cx, yTop + CH); c.scale(scale * sx, scale * sy); c.translate(0, -CH / 2);
    const pts = I.rrectPts(-CW / 2, -CH / 2, CW, CH, CW / 2), path = I.polyPath(pts);
    if (sh) S.shadow(c, path, sh);
    c.save(); c.clip(path);
    c.fillStyle = I.col('yellow'); c.fillRect(-CW / 2 - 2, -CH / 2 - 2, CW + 4, CH / 2 + 2);
    c.fillStyle = I.col('sky'); c.fillRect(-CW / 2 - 2, 0, CW + 4, CH / 2 + 2);
    c.restore();
    I.line(c, [[-CW / 2 + 2, 0], [CW / 2 - 2, 0]], 'ink', 3, seed + 3);
    I.drawStroke(c, I.stroke(I.closed(pts), 3.4, seed), 'ink');
    S.text(c, '1', 0, -CH / 4 + 4, { size: 54, weight: 600 });
    S.text(c, String(d), 0, CH / 4 + 2, { size: d >= 10 ? 46 : 54, weight: 600 });
    c.restore();
  }
  // 框里的一份：从胶囊的样子压扁摊开到这一份的位置。k=1 时就是一截浅黄的填充，没有胶囊也没有字。
  // 摊开时蓝的那一半往下收掉、黄的那一半往下盖满再变浅（不让黄蓝两色混出偏绿的颜色）
  function drawShare(c, q, x0, y, m) {
    const k = S.clamp(q.spread.x, -0.2, 1.25), kk = I.clamp01(k);
    const cellX = x0 + q.ox.x * P, cellW = q.s * P, cellY = y + (Y_IN - Y_TRAY);
    const capX = x0 + q.landX - CW / 2, capY = y + q.landY;
    const ex = I.easeOut(kk), ey = I.smooth(kk);
    const bx = I.lerp(capX, cellX + 2, ex), bw = Math.max(6, I.lerp(CW, cellW - 4, ex) * (1 + 0.08 * Math.max(0, k - 1)));
    const by = I.lerp(capY, cellY, ey), bh = Math.max(6, I.lerp(CH, H_IN, ey));
    const r = I.lerp(CW / 2, 12, ex);
    const pts = I.rrectPts(bx, by, bw, bh, Math.min(r, bw / 2, bh / 2)), path = I.polyPath(pts);
    const age = now() - q.t0;
    const fillCol = I.mix('yellow', 'cream', I.smooth((age - 0.35) / 0.7));
    if (kk < 0.999) {
      const split = bh * I.lerp(0.5, 1, I.smooth(kk / 0.8));
      c.save(); c.clip(path);
      c.fillStyle = I.col(fillCol); c.fillRect(bx - 2, by - 2, bw + 4, split + 2);
      if (split < bh - 0.5) { c.fillStyle = I.col('sky'); c.fillRect(bx - 2, by + split, bw + 4, bh - split + 2); }
      c.restore();
      const ta = 1 - I.smooth(kk / 0.55);
      if (ta > 0.01) {
        c.save(); c.globalAlpha *= ta; c.translate(bx + bw / 2, by + bh / 2); c.scale(1, Math.max(0.2, bh / CH));
        S.text(c, '1', 0, -CH / 4 + 4, { size: 54, weight: 600 });
        S.text(c, String(q.d), 0, CH / 4 + 2, { size: 54, weight: 600 });
        c.restore();
      }
    } else { c.fillStyle = I.col(fillCol); c.fill(path); }
    c.save(); c.globalAlpha *= 1 - m;
    I.drawStroke(c, I.stroke(I.closed(pts), kk > 0.98 ? 2.6 : 3.2, q.seed), 'ink');
    c.restore();
  }
  function drawPlate(c, p) {
    const x0 = plateX(p), y = plateY(p), L = p.Wv.x * P;
    if (y > 1200 || x0 > 2000 || x0 + L < -100) return;
    const shake = (now() - p.shake) < 0.7 ? Math.sin((now() - p.shake) * 28) * 10 * (1 - (now() - p.shake) / 0.7) : 0;
    c.save(); c.translate(shake, 0);
    const pts = I.rrectPts(x0 - RIM, y, L + 2 * RIM, H_TRAY, 20), path = I.polyPath(pts);
    S.shadow(c, path, 1 + p.lift.x * 1.2);
    const fl = (now() - p.flash) / 0.5;
    let fill = p.gold ? 'cream' : 'ice';
    if (fl > 0 && fl < 1) fill = I.mix(fill, 'yellow', Math.sin(Math.PI * fl));
    c.fillStyle = I.col(fill); c.fill(path);
    I.drawStroke(c, I.stroke(I.closed(pts), p.gold ? 6 : 3.4, 20 + p.side), p.gold ? I.mix('yellow', 'peach', 0.35) : 'ink');
    if (p.gold) I.drawStroke(c, I.stroke(I.closed(I.rrectPts(x0 - 9, y + 7, L + 18, H_TRAY - 14, 15)), 2.2, 23), I.mix('yellow', 'ink', 0.25));
    const cnt = count(p), c0 = content(p) * P;
    // 帮手（只在第 1 段头 3 框）：空着的那截按这只框的切法画等分蓝虚线
    if (p.help && p.kind && p.state === 'in') {
      const u = p.W / p.kind * P;
      for (let k = 1; k * u < L - 4; k++) {
        if (k * u <= c0 + 2) continue;
        I.dashed(c, [[x0 + k * u, y + 14], [x0 + k * u, y + H_TRAY - 14]], I.mix('cobalt', 'bg', 0.3), 2.4, 8, 7, k);
      }
    }
    // 第 4 段：框接长或截短以后，灰虚线留一会儿，标出框原来到哪儿
    if (p.oldEnd) {
      const a = 1 - I.smooth((now() - p.oldEnd.t0 - 2.2) / 0.8);
      if (a > 0.01) { c.save(); c.globalAlpha *= a; I.dashed(c, [[x0 + p.oldEnd.L, y + 8], [x0 + p.oldEnd.L, y + H_TRAY - 8]], I.mix('ink', 'bg', 0.45), 2.4, 8, 7, 17); c.restore(); }
    }
    // 框里的填充：一份一份（落进来的胶囊摊开成的）
    const m = p.merge.x;
    for (const q of p.pieces) if (q.state === 'in') drawShare(c, q, x0, y, m);
    if (m > 0.01 && p.pieces.length) {
      const pp = I.rrectPts(x0, y + (Y_IN - Y_TRAY), c0, H_IN, 12);
      c.save(); c.globalAlpha *= m; I.drawStroke(c, I.stroke(I.closed(pp), 3.4, 77), 'ink'); c.restore();
    }
    // 份数比某一份细：那一份上画出等分的蓝虚线（悬停时先淡淡浮出来）
    const hv = p.hoverGhost;
    const showCnt = hv && hv.cnt ? hv.cnt : cnt;
    if (showCnt && m < 0.99) {
      const u = showCnt.unit;
      for (const q of p.pieces) {
        if (q.state !== 'in' || q.s <= u || q.spread.x < 0.95) continue;
        const pre = !cnt || cnt.unit > u;
        for (let k = 1; k * u < q.s; k++) {
          const xx = x0 + (q.ox.x + k * u) * P, yy = y + (Y_IN - Y_TRAY);
          c.save(); c.globalAlpha *= (pre ? 0.45 : 0.85) * (1 - m);
          I.dashed(c, [[xx, yy + 10], [xx, yy + H_IN - 10]], 'cobalt', pre ? 2.2 : 2.6, 8, 6, k + q.seed);
          c.restore();
        }
      }
    }
    // 预览（只在帮手框上）：亮出它要占的那一格
    if (hv && p.help) drawGhost(c, p, hv, x0, y, L);
    // 缝闪两下
    const gf = (now() - p.gapFlash) / 0.9;
    if (gf > 0 && gf < 1 && Math.sin(gf * Math.PI * 4) > 0) {
      c.fillStyle = I.rgba('coral', 0.55);
      c.fillRect(x0 + c0, y + 10, Math.max(8, L - c0), H_TRAY - 20);
    }
    // 带子
    const rb = p.ribbon.x;
    if (rb > 0.01) {
      const cx = x0 + L / 2;
      c.save(); c.globalAlpha *= Math.min(1, rb * 1.5);
      const band = I.rrectPts(cx - 13, y - 4, 26, (H_TRAY + 8) * Math.min(1, rb), 4);
      c.fillStyle = I.col('coral'); c.fill(I.polyPath(band)); I.drawStroke(c, I.stroke(I.closed(band), 2.6, 31), 'ink');
      c.translate(cx, y - 6); c.scale(rb, rb);
      for (const sgn of [-1, 1]) {
        const bow = [[0, 0], [sgn * 46, -30], [sgn * 46, 24]];
        c.fillStyle = I.col('coral'); c.fill(I.polyPath(bow)); I.drawStroke(c, I.stroke(I.closed(bow), 2.6, 32 + sgn), 'ink');
      }
      c.fillStyle = I.col('coral'); c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); c.fill();
      I.drawStroke(c, I.stroke(I.closed(I.ellPts(0, 0, 11, 11)), 2.6, 34), 'ink');
      c.restore();
    }
    // 框左上贴着「1」
    S.pill(c, '1', x0 + 10, y - 2, { size: 34, fill: 'sky', seed: 5 + p.side, minW: 58 });
    // 签子（框外右上）：已经装了几分之几
    drawTag(c, p, x0 + L, y);
    c.restore();
  }
  function drawGhost(c, p, hv, x0, y, L) {
    const c0 = content(p) * P, w = hv.s * P, yy = y + (Y_IN - Y_TRAY);
    const inside = Math.min(w, L - c0), out = w - inside;
    const k = hv.verdict;
    if (inside > 4) {
      const pts = I.rrectPts(x0 + c0 + 2, yy, inside - 4, H_IN, 12);
      c.fillStyle = I.col(k === 'full' ? I.mix('cream', 'yellow', 0.55) : 'cream');
      c.fill(I.polyPath(pts));
      I.dashed(c, I.closed(pts, 0), 'cobalt', k === 'full' ? 3.6 : 2.8, 11, 7, 3);
    }
    if (out > 2) {
      const pts = I.rrectPts(x0 + L + 2, yy, out, H_IN, 12);
      c.fillStyle = I.rgba('coral', 0.18); c.fill(I.polyPath(pts));
      I.dashed(c, I.closed(pts, 0), 'coral', 3, 11, 7, 5);
    }
  }
  function tagItems(p) {
    if (p.tagOver && now() < p.tagOver.until) return p.tagOver.items;
    const cnt = count(p);
    if (!cnt) return null;
    if (cnt.n === cnt.d) return [{ one: true }];
    return [[cnt.n, cnt.d]];
  }
  function drawTag(c, p, xr, y) {
    const items = tagItems(p);
    if (!items) return;
    const v = Math.max(0, p.tagVis.x);
    const [sx, sy] = I.squash((now() - p.tagT0) / 0.5, 0.18);
    const [w] = FX.tagSize(items, 28);
    FX.tag(c, xr - w / 2 + 12, y - 66, items, { size: 28, scale: v, sx, sy, seed: 8 + p.side });
  }
  // 左上角的架子：这一盘还没落的胶囊，排在最前面的就是下一个
  function drawRack(c) {
    const rv = Math.max(0, st.rackVis.x), w = Math.max(0, st.shelfW.x);
    if (rv > 0.01 && w > 4) {
      c.save(); c.globalAlpha *= Math.min(1, rv);
      const pts = I.rrectPts(SHELF.x - 52, SHELF.y + 2, w, 16, 8), p = I.polyPath(pts);
      S.shadow(c, p, 0.6); c.fillStyle = I.col('mist'); c.fill(p);
      I.drawStroke(c, I.stroke(I.closed(pts), 2.6, 41), 'ink');
      c.restore();
    }
    const first = st.rack[0];
    if (first) {
      const v = Math.max(0, first.vis.x);
      S.pill(c, '下一个', SHELF.x, SHELF.y - CH * SHELF.k0 - 34, { size: 26, alpha: Math.min(1, v * 1.5) * Math.min(1, rv * 1.5), scale: Math.min(1, v) });
    }
    const sh = now() - st.rackShake;
    st.rack.forEach((q, i) => {
      const v = Math.max(0, q.vis.x);
      if (v < 0.01) return;
      const dx = sh < 0.6 ? Math.sin(sh * 34 + i) * 7 * (1 - sh / 0.6) : 0;
      drawCapsule(c, q.x.x + dx, q.y.x, q.d, q.seed, { sh: 0.5, scale: q.sc.x * v });
    });
  }
  function drawFalling(c, pc) {
    const x = pc.x.x, y = pc.y.x;
    const v = Math.max(0, pc.vis.x) * Math.max(0, pc.sc.x);
    if (v < 0.01) return;
    // 速度线
    if (pc.state === 'falling' && !pc.held) {
      const a = pc.slam ? 1 : 0.55;
      c.save(); c.globalAlpha *= a;
      for (let i = -1; i <= 1; i++) I.drawStroke(c, I.stroke([[x + i * 22, y - (pc.slam ? 74 : 50)], [x + i * 22, y - 16]], 3, 50 + i), I.mix('ink', 'bg', 0.35));
      c.restore();
    }
    // 悬在框上：一条虚线把胶囊连到这只框的「1」
    if ((pc.state === 'falling' || pc.state === 'moving') && st.hover && (isMulti() ? pc.held : true)) {
      const hp = st.hover;
      I.dashed(c, [[x - CW / 2 - 6, y + CH / 2], [plateX(hp) + 10, plateY(hp) - 26]], I.mix('ink', 'bg', 0.45), 2.2, 9, 7, 12);
    }
    // 收回来的那一份：spread 从 1 收回 0，样子从一截填充变回胶囊
    const k = Math.max(0, pc.spread.x);
    if (k > 0.02 && pc.state !== 'falling' && pc.state !== 'moving') {
      const w = I.lerp(CW, pc.s * P, k), h = I.lerp(CH, H_IN, k);
      c.save(); c.globalAlpha *= Math.max(0, pc.vis.x);
      const pts = I.rrectPts(x - w / 2, y + CH / 2 - h / 2, w, h, I.lerp(CW / 2, 12, k)), path = I.polyPath(pts);
      c.save(); c.clip(path);
      c.fillStyle = I.col(I.mix('cream', 'yellow', 1 - k)); c.fillRect(x - w / 2 - 2, y + CH / 2 - h / 2 - 2, w + 4, h * I.lerp(0.5, 1, k) + 2);
      if (k < 0.98) { c.fillStyle = I.col('sky'); c.fillRect(x - w / 2 - 2, y + CH / 2 - h / 2 + h * I.lerp(0.5, 1, k), w + 4, h + 2); }
      c.restore();
      I.drawStroke(c, I.stroke(I.closed(pts), 3, pc.seed), 'ink');
      c.restore();
      return;
    }
    const [sx, sy] = pc.state === 'back' ? I.squash((now() - pc.backT0) / 0.45, 0.2) : [1, 1];
    drawCapsule(c, x, y, pc.d, pc.seed, { sh: pc.sh.x, scale: v, sx, sy });
    // 还没碰过：胶囊两边轻轻晃两只箭头，告诉人「左右拖」；第二关起还没拉过：再加一只往下的，告诉人「按住它拉到槽里」
    if (!st.touched && !isMulti() && (pc.state === 'falling' || pc.state === 'moving')) {
      const b = Math.sin(now() * 5) * 8, yy = y + CH / 2, col = I.mix('ink', 'bg', 0.45);
      I.arrow(c, [[x - CW / 2 - 40 - b, yy], [x - CW / 2 - 120 - b, yy]], col, 4, 61, 13);
      I.arrow(c, [[x + CW / 2 + 40 + b, yy], [x + CW / 2 + 120 + b, yy]], col, 4, 62, 13);
    }
    // 第二关起还没拉过：从第一粒胶囊画一道弯弯的虚线箭头指到离它最近的槽口，告诉人「按住它拉进槽里」
    if (isMulti() && !st.pulled && pc === st.act[0] && pc.state === 'falling' && !pc.held) {
      let tq = null, td = 1e9;
      for (const q of st.plates) {
        if (q.state !== 'in' || Math.abs(q.yoff.x) > 20) continue;
        const qx = q.x0 + q.Wv.x * P / 2, d = Math.hypot(qx - x, plateY(q) - y);
        if (d < td) { td = d; tq = q; }
      }
      if (tq) {
        const k = 0.5 + 0.5 * Math.sin(now() * 3), col = I.mix('ink', 'bg', 0.4);
        const ax = x + (x < tq.x0 + tq.Wv.x * P / 2 ? 1 : -1) * (CW / 2 + 16), ay = y + CH / 2;
        const bx = tq.x0 + tq.Wv.x * P / 2, by = plateY(tq) - 18;
        const mx = (ax + bx) / 2, my = Math.min(ay, by) - 60 - 20 * k, pts = [];
        for (let i = 0; i <= 18; i++) { const u = i / 18; pts.push([(1 - u) * (1 - u) * ax + 2 * u * (1 - u) * mx + u * u * bx, (1 - u) * (1 - u) * ay + 2 * u * (1 - u) * my + u * u * by]); }
        c.save(); c.globalAlpha *= 0.55 + 0.45 * k;
        I.dashed(c, pts.slice(0, -2), col, 3.2, 12, 9, 66);
        I.arrow(c, pts.slice(-4), col, 3.2, 67, 14);
        c.restore();
      }
    }
  }
  const DECO = [['dots', 1800, 300, 'lilac'], ['zigzag', 1838, 134, 'coral'], ['ring', 1866, 220, 'sky'], ['tri', 38, 240, 'mint', 30]];

  function draw(c, t) {
    FX.deco(c, t, DECO);
    st.prog.draw(c);
    // 悬停时算好预览（只有帮手框会画出来）和签子的预告
    for (const p of st.plates) p.hoverGhost = null;
    const pc = isMulti() ? (drag && drag.pc && drag.pc.held ? drag.pc : null) : st.piece;
    if (pc && st.hover && (pc.state === 'falling' || pc.state === 'moving')) {
      const p = st.hover;
      const fits = R.G1.fits(p.W, p.W - content(p), pc.d), s = p.W / pc.d;
      let cnt = null;
      if (fits) cnt = R.G1.count(p.pieces.map(q => q.s).concat([p.W / pc.d]), p.W);
      const verdict = !fits ? 'over' : (p.W - content(p) === p.W / pc.d ? 'full' : 'ok');
      if (p.help || cnt) p.hoverGhost = { s, verdict, cnt: p.help ? cnt : null };
    }
    // 框先画，落下来的胶囊后画
    for (const p of st.leaving) drawPlate(c, p);
    for (const p of st.plates) drawPlate(c, p);
    drawRack(c);
    for (const q of st.flying) drawFalling(c, q);
    for (const q of st.act) if (q !== pc) drawFalling(c, q);
    if (pc) drawFalling(c, pc);
    if (st.replay) st.replay.draw(c);
    if (st.over) {
      const k = I.backOut((now() - st.overT0 - 0.1) / 0.6);
      if (k > 0) FX.star(c, 960, 400, 70 * k, { sh: 1, rot: Math.sin(now() * 1.5) * 0.08 });
    }
    FX.draw(c);
  }

  // ---------------------------------------------------------------- 输入
  let drag = null;
  function down(x, y) {
    if (st.replay && st.replay.hit(x, y)) { st.replay.press(); SFX.da(12); st.replay = null; return true; }
    if (isMulti()) return downMulti(x, y);
    const pc = st.piece;
    if (!pc || st.state === 'over' || (pc.state !== 'moving' && pc.state !== 'falling')) return true;
    st.touched = true;
    const onIt = Math.abs(x - pc.x.x) < CW / 2 + 50 && y > pc.y.x - 50 && y < pc.y.x + CH + 50;
    drag = { off: onIt ? pc.x.x - x : 0, hist: [[now(), x, y]], pc };
    pc.grabbed = true; pc.x.w = 30; pc.sh.to(1.6);
    pc.x.to(S.clamp(x + drag.off, 80, 1840));
    return true;
  }
  // 第二关起：按住哪粒就拿起哪粒（离手指最近的那粒），跟着手走；没按到胶囊就什么也不拿
  function downMulti(x, y) {
    if (st.state !== 'play') return true;
    let best = null, bd = 1e9;
    for (const q of st.act) {
      if (q.state !== 'moving' && q.state !== 'falling') continue;
      const dx = x - q.x.x, dy = y - (q.y.x + CH / 2);
      if (Math.abs(dx) > CW / 2 + 34 || Math.abs(dy) > CH / 2 + 34) continue;
      const d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = q; }
    }
    if (!best) return true;
    st.touched = true; st.pulled = true;
    if (best.state === 'moving') { best.state = 'falling'; best.fallT0 = now(); }
    drag = { pc: best, offX: best.x.x - x, offY: best.y.x - y, hist: [[now(), x, y]], multi: true };
    best.held = true; best.grabbed = true; best.x.w = 30; best.y.w = 30; best.y.z = 1; best.sh.to(1.6);
    best.x.to(best.x.x); best.y.to(best.y.x);
    event('grab', { d: best.d });
    return true;
  }
  function move(x, y) {
    if (!drag) return;
    if (drag.multi) {
      const pc = drag.pc;
      if (!pc.held || !st.act.includes(pc)) { drag = null; return; }
      pc.x.to(S.clamp(x + drag.offX, 70, 1850)); pc.y.to(S.clamp(y + drag.offY, 150, FLOOR - CH - 4));
      return;
    }
    const pc = drag.pc;
    if (pc !== st.piece || (pc.state !== 'moving' && pc.state !== 'falling')) { drag = null; return; }
    pc.x.to(S.clamp(x + drag.off, 80, 1840));
    drag.hist.push([now(), x, y]);
    while (drag.hist.length && now() - drag.hist[0][0] > 0.22) drag.hist.shift();
    const h0 = drag.hist[0];
    if (y - h0[2] > 85 && Math.abs(x - h0[1]) < (y - h0[2]) * 1.2) { if (!pc.slam) { pc.slam = true; event('slam'); } }
  }
  function up() {
    if (drag && drag.multi) {
      const pc = drag.pc;
      drag = null;
      if (!pc.held || !st.act.includes(pc)) return;
      pc.held = false; pc.grabbed = false; pc.sh.to(0.6);
      pc.x.snap(pc.x.x); pc.y.snap(pc.y.x); pc.x.w = 9; pc.y.w = 9;
      const p = slotUnder(pc);
      event('drop', { d: pc.d, onSlot: p ? p.side : null });
      if (p) land(pc, p);
      else { pc.state = 'falling'; if (pc.fallT0 == null) pc.fallT0 = now(); }
      return;
    }
    if (drag && drag.pc) { drag.pc.grabbed = false; drag.pc.x.w = 9; drag.pc.sh.to(0.6); }
    drag = null;
  }
  function key(k, isDown) {
    if (!st) return;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const d = k === 'ArrowLeft' ? -1 : 1;
      if (isDown) { st.keyDir = d; st.touched = true; } else if (st.keyDir === d) st.keyDir = 0;
    } else if (k === 'blur') st.keyDir = 0;
    else if (isDown && (k === 'ArrowDown' || k === ' ') && st.piece && (st.piece.state === 'moving' || st.piece.state === 'falling')) { st.piece.slam = true; event('slam'); }
    else if (isDown && (k === 'ArrowDown' || k === ' ') && isMulti() && keyTarget()) { keyTarget().slam = true; event('slam'); }
    else if (isDown && k === 'Enter' && st.replay) { st.replay.press(); st.replay = null; }
  }
  function cursor(x, y) {
    if (st.replay && st.replay.hit(x, y)) return 'pointer';
    if (isMulti()) return st.act.some(q => (q.state === 'moving' || q.state === 'falling') && Math.abs(x - q.x.x) < CW / 2 + 34 && Math.abs(y - (q.y.x + CH / 2)) < CH / 2 + 34) ? 'grab' : 'default';
    return st.piece && (st.piece.state === 'moving' || st.piece.state === 'falling') ? 'grab' : 'default';
  }
  function leave() { if (drag && drag.multi && drag.pc) { drag.pc.held = false; drag.pc.state = 'falling'; } drag = null; if (st) st.keyDir = 0; }
  // 不在框里、也不是当前那粒的（目前没有：退回的就是当前那粒）
  function collectFlying() { st.flying = []; }

  // ---------------------------------------------------------------- 入口卡上的小图
  function thumb(c) {
    c.save(); c.scale(0.4, 0.4);
    const yT = 150;
    const frame = (x0, L, fillTo) => {
      const pts = I.rrectPts(x0 - 16, yT, L + 32, 124, 20), p = I.polyPath(pts);
      S.shadow(c, p, 1); c.fillStyle = I.col('ice'); c.fill(p); I.drawStroke(c, I.stroke(I.closed(pts), 4.5, 3), 'ink');
      fillTo.forEach(([a, b], i) => {
        const fp = I.rrectPts(x0 + a * L + 2, yT + 16, (b - a) * L - 4, 92, 12);
        c.fillStyle = I.col('cream'); c.fill(I.polyPath(fp)); I.drawStroke(c, I.stroke(I.closed(fp), 3.4, 7 + i), 'ink');
      });
      S.pill(c, '1', x0 + 10, yT - 2, { size: 34, fill: 'sky', minW: 58 });
    };
    frame(-560, 420, [[0, 1 / 3], [1 / 3, 2 / 3]]);
    frame(60, 500, [[0, 1 / 4], [1 / 4, 1 / 2], [1 / 2, 3 / 4]]);
    // 架子上的两粒
    const sp = I.rrectPts(-590, -150, 230, 16, 8);
    c.fillStyle = I.col('mist'); c.fill(I.polyPath(sp)); I.drawStroke(c, I.stroke(I.closed(sp), 3, 9), 'ink');
    drawCapsule(c, -540, -150 - CH, 4, 7, { sh: 0.6, scale: 0.72 });
    drawCapsule(c, -460, -150 - CH, 3, 8, { sh: 0.6, scale: 0.56 });
    drawCapsule(c, -90, -260, 3, 5, { sh: 1.2 });
    for (let i = -1; i <= 1; i++) I.drawStroke(c, I.stroke([[-90 + i * 26, -330], [-90 + i * 26, -280]], 4, i), I.mix('ink', 'bg', 0.35));
    c.restore();
  }

  const api = {
    get st() { return st; }, P, Y_TRAY, CH, CW, SPAWN_Y, SHELF, FLOOR, plateUnder, content, count, plateX, plateY, frameStates, rackDs, restFor, options, fallSpeed, isMulti, slotUnder,
  };
  const game = {
    id: 'g1', name: '凑整块', color: 'pink', segs: D1.segs.length,
    start, leave, thumb, cursor, down, move, up, key, api,
    update(dt) { update(dt); },
    draw(c, t) { collectFlying(); draw(c, t); },
  };
  return game;
})();
SHELL.register(G1);
