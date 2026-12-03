// 游戏二「够星星」：先想好一个数，再放行；台面按这个数走到柱子的那个高度，接住滑过来的星星。
// 第二轮（FEEDBACK t1779u、t1782u）：柱子（进度条）立着；几分之几的小块挂在柱子最左侧的墙上——上黄、下蓝两个滚轮窗，
// 中间一道分数线；分子、分母各一根老虎机拉杆，平放着，往上推加、往下推减，松手弹回。台面只在柱子里，往右伸出去接星星，
// 不再从分数中间穿过。左边原来空着的那一大块现在放小块和拉杆，柱子和轨道跟着往左挪。
// 台面平时被卡扣卡住：拨拉杆只改数，台面和柱子都不动；星星滑到闸门（小旗）自动放行，或点星星提前放行。一颗星只放行一次。
// 放行后揭晓：柱子先按下面的数切，再按上面的数一份一份数上去，台面一口气走到位。
// 台面高度 = 地面 −（上面的数 ÷ 下面的数）× 柱子的高；接没接住用整数交叉相乘判（相等，或进带），不比小数。
// 拨一格统一走 RULES.G2.step：在范围里一定真的变；把下面的数拨小、上面的数会超过 2 倍时上面的数跟着让；到头了拉杆撞一下弹回、数字窗摇头。
// 第三轮（FEEDBACK t1785u–t1791u，现在前提 t1798u）：
//   · 小旗子（闸门）给的时间开头短、后面长：星星速度沿用 rev2 每段的速度，闸门的位置由「速度 × 这段给的秒数」算出（RULES.G2.gateX）；
//     演示星对上了就提前接住，不再走完整条轨道。
//   · 整体往左移；每根拉杆左边加一对能点的上下小按钮（点一下拨一格），拉杆保留，推过的门槛调低更灵敏；±10 挪到小板上下。
//   · 「台面要等放行才动」的直觉示意：台面右头的卡扣外面一圈小钟随星星走近小旗一点点走满，卡扣和小旗之间连一根松松的绳，
//     星星碰到小旗：绳绷直、卡扣弹开，台面这才动。
//   · 调分母的过渡（auto 星）：只开分母那根杆，分子窗是问号；放行时分子自动数到那根线（RULES.G2.autoM），你只管让那根线出现。
//   · 「那条线是几分之几」的辅助（ruler 段）：柱子右墙贴一把小尺，按眼下拨的分母画刻度（不动台面）；哪道刻度正好碰上星星那条线就亮成绿的。
'use strict';

const G2 = (() => {
  const I = INK, S = STAGE, R = RULES, D2 = RULES.G2;
  const now = () => S.clock.now;
  const GROUND = 1000, H1 = 600;                       // 柱子 0 到 1 的高（要越过 1 时退一步，变成 300）
  const SHIFT = 128;                                   // rev3：整体比 rev2 往左挪这么多（左边留给上下小按钮）
  const CX0 = 680 - SHIFT, CX1 = 980 - SHIFT;          // 柱子左墙、右墙
  const PL0 = CX0 + 2, PL1 = CX1 + 170, TR0 = PL1 + 20, TR1 = 1900, SPAWN = TR1 + 40;
  const RULER = { x0: CX1 + 5, x1: CX1 + 29 };         // 右墙上的小尺
  const LABX = CX1 + 98, FOOTX = CX1 + 48;             // 0 / 1 / 2 的签子和脚印挂在柱子右边（让出小尺）
  // 挂在左墙上的小块：上下两个滚轮窗，中间分数线；拉杆装在小块左边
  const PC = 700, ROW = { m: PC - 84, d: PC + 84 };
  const BOX = { x0: 438 - SHIFT, x1: CX0, y0: PC - 172, y1: PC + 172 };
  const RX = 562 - SHIFT, RW = 150, RH = 112;          // 滚轮窗
  const LPX = 438 - SHIFT, LL = 118, AMAX = 34 * Math.PI / 180, TRAVEL = Math.round(LL * Math.sin(AMAX));   // 拉杆：支点、杆长、最大角、把手上下能走多远
  const SBX = 92, SBW = 62, SBH = 52, SBDY = 33;       // 拉杆左边的上下小按钮：中心 x、宽、高、离这一行中线多远
  const SP = 92;                                       // 滚轮上相邻两个数的间距
  let st = null;
  const timers = [];
  function later(d, fn) { timers.push({ at: now() + d, fn }); }
  function event(name, extra) { st.events.push({ name, t: now(), ...(extra || {}) }); if (st.events.length > 3000) st.events.shift(); }

  const sgNow = () => D2.segs[st.seg];
  const unitH = () => st.unitH.x * st.colVis.x;
  const platY = () => GROUND - st.platV.x * unitH();
  const yOf = frac => GROUND - R.val(frac) * st.unitH.x;
  // 音高跟着拨出来的这个数走（五声音阶级数）：数大了台面高、音高；不是目标音，没有答案可对
  function deg(m, d) { const x = m / d; return 2 + (x <= 1 ? Math.round(12 * x) : 12 + Math.round(6 * (x - 1))); }
  const isDemo = () => st.demoLeft > 0 && st.live && st.live.demo;
  const gateNow = () => st.gate.x;

  // ---------------------------------------------------------------- 流程
  function start(seg = 0) {
    timers.length = 0;
    st = {
      seg, m: 1, d: 2, lockM: null, lockD: null, shown: [1, 2],
      mA: new S.Val(1, 11), dA: new S.Val(2, 9), platV: new S.Val(0.5, 7.5),
      unitH: new S.Val(H1, 5.5), col2: new S.Val(0, 6),
      panelVis: new S.Val(0, 8, 0.65), colVis: new S.Val(0, 7), platVis: new S.Val(0, 8, 0.6), bigVis: new S.Val(0, 10, 0.6),
      latch: new S.Val(0, 10, 0.6), latchT0: -9,
      knob: { m: new S.Val(0, 14, 0.45), d: new S.Val(0, 14, 0.45) }, reel: { m: new S.Val(1, 13, 0.75), d: new S.Val(2, 13, 0.75) },
      bump: { m: null, d: null }, kick: { m: null, d: null }, capT0: -9, puT0: -9,
      stars: [], queue: [], live: null, nextAt: 0, prog: new FX.Progress(D2.need, D2.segs.length), heights: [], foot: [],
      btnT0: {}, numT0: -9, denT0: -9, arrow: null, stamp: new S.Val(0, 9, 0.6), stampOn: false, colFlash: -9,
      state: 'play', events: [], replay: null, over: false, overT0: -9, spawned: 0, hum: false, demoLeft: 0, locked: false,
      count: null, bandEdge: -9,
      gate: new S.Val(D2.gateX(D2.segs[seg], SPAWN), 6), latchOpen: new S.Val(0, 12, 0.55), latchPopT0: -9, autoM: false,
      ruler: new S.Val(D2.segs[seg].ruler ? 1 : 0, 8), rulerD: new S.Val(2, 12), lineT0: -9, lineK: null,
    };
    st.panelVis.to(1, 0.45); st.colVis.to(1, 0.6); st.platVis.to(1, 0.95);
    beginSeg(true);
  }
  function beginSeg(first) {
    const sg = sgNow();
    st.prog.reset(D2.need); st.prog.seg = st.seg;
    st.queue = sg.stars.map((e, i) => ({ ...e, demo: !!sg.demo && i < sg.demo }));
    st.demoLeft = sg.demo || 0;
    st.heights.forEach(h => h.vis.to(0)); later(0.6, () => { st.heights = st.heights.filter(h => h.vis.target > 0); });
    if (sg.start) { st.m = sg.start[0]; st.d = sg.start[1]; st.numT0 = st.denT0 = now(); }
    clampDial();
    // 先定数：不是演示时台面卡住（第 1 段头两颗演示，按一下动一下，所以先不上卡扣）
    st.latch.to(st.demoLeft > 0 ? 0 : 1, first ? 1.2 : 0.3);
    st.bigVis.to(sg.big ? 1 : 0, first ? 1.1 : 0.5);
    // 小旗子挪到这一段的位置（开头短、后面长）；小尺只在对准段
    st.gate.to(D2.gateX(sg, SPAWN), first ? 0 : 0.3);
    st.ruler.to(sg.ruler ? 1 : 0, first ? 1.0 : 0.3);
    if (sg.big && !first) later(0.5, () => SFX.da(12));
    st.state = 'play';
    st.nextAt = now() + (first ? 1.5 : 1.0);
  }
  function clampDial() {
    const sg = sgNow();
    let m = st.m, d = st.d;
    d = S.clamp(d, sg.dR[0], sg.dR[1]);
    m = S.clamp(m, sg.mR[0], Math.min(sg.mR[1], 2 * d));
    if (m !== st.m) { st.m = m; st.numT0 = now(); }
    if (d !== st.d) { st.d = d; st.denT0 = now(); }
  }
  // 换一颗星时锁住某个数：锁住的那个数直接设好；上面的数锁住时，下面的数至少要让台面不超过 2
  function setLocks(lockM, lockD) {
    st.lockM = lockM; st.lockD = lockD;
    if (lockD != null && st.d !== lockD) { st.d = lockD; st.denT0 = now(); }
    if (lockM != null && st.m !== lockM) { st.m = lockM; st.numT0 = now(); }
    if (lockM != null && st.d * 2 < lockM && lockD == null) { st.d = Math.ceil(lockM / 2); st.denT0 = now(); }
    if (lockM == null) clampDial();
  }
  // 拨一格（拉杆、键盘、点数字窗、大步钮都走这里）。放行前只改数，台面不动；演示星时按一下动一下
  function press(which, step) {
    if (st.state === 'over' || st.locked) return false;
    if (which === 'm' && st.autoM) { bump('m', 'lock', step); event('bound', { which, step, hit: 'auto', m: st.m, d: st.d }); return false; }
    const r = R.G2.step(st.m, st.d, which, step, sgNow(), st.lockM, st.lockD);
    if (!r.ok) { bump(which, r.hit, step); event('bound', { which, step, hit: r.hit, m: st.m, d: st.d }); return false; }
    if (r.m !== st.m) st.numT0 = now();
    if (r.d !== st.d) st.denT0 = now();
    st.m = r.m; st.d = r.d;
    if (which === 'd') SFX.da(deg(r.m, r.d)); else SFX.dong(deg(r.m, r.d));
    if (r.carry) { SFX.dong(deg(r.m, r.d), 0.06, 0.7); event('carry', { m: r.m, d: r.d }); }
    if (r.hit) bump(which, r.hit, step, true);
    st.latchT0 = now();
    event('press', { which, step, m: r.m, d: r.d });
    lineCheck();
    if (isDemo()) reveal(true);
    return true;
  }
  // 到头了：拉杆撞到挡头弹回来，数字窗左右摇一下；台面到 2 了，柱顶那条线闪一下。声音是轻的「噗」（没成）
  function bump(which, hit, step, soft = false) {
    st.bump[which] = { t0: now(), hit, soft };
    st.knob[which].v -= Math.sign(step) * (soft ? 160 : 420);
    if (hit === 'two') st.capT0 = now();
    if (!soft && now() - st.puT0 > 0.3) { SFX.pu(0, 0.45); st.puT0 = now(); }
  }
  // 台面走到拨出来的数：演示时当场走；平时放行以后才走（先切、再数）
  function reveal(live) {
    const before = st.shown, after = [st.m, st.d];
    st.shown = after;
    st.foot = st.foot.filter(f => !R.eq(f.v, after));
    st.foot.push({ v: after, t0: now() + (live ? 0 : 0.5) });
    if (st.foot.length > 12) st.foot.shift();
    if (live) {
      st.dA.to(after[1]); st.mA.to(after[0]); st.platV.to(after[0] / after[1]);
    } else {
      // 先切：黄块收回，柱子按下面的数重切（嚓）；再数：一份一份数上去（咚 咚），台面一口气走到位
      const m = after[0], d = after[1];
      st.mA.w = 16; st.mA.to(0); st.dA.to(d);
      SFX.ca(); event('cut', { d });
      const n = m, dt = n ? Math.min(0.09, 0.42 / n) : 0;
      const every = Math.max(1, Math.ceil(n / 8));
      st.count = { n: 0, of: n };
      for (let k = 1; k <= n; k++) later(0.26 + k * dt, () => {
        st.mA.to(k); st.count.n = k;
        if (k % every === 0 || k === n) SFX.dong(Math.min(16, 2 + Math.round(12 * k / d)), 0, 0.8);
      });
      later(0.26 + n * dt + 0.05, () => { st.mA.w = 11; event('counted', { m }); });
      st.platV.to(m / d, 0.2);
    }
    // 装满到 1
    const t = live ? 0.25 : 0.7;
    if (R.eq(after, [1, 1]) && !R.eq(before, [1, 1])) {
      later(t, () => {
        st.colFlash = now(); st.stamp.snap(0); st.stamp.to(1); st.stampOn = true;
        FX.burst((CX0 + CX1) / 2, GROUND - st.unitH.x / 2, { r0: 40, r1: 90, n: 12 });
        SFX.ding(11); event('full1');
        later(1.6, () => { if (st.stampOn) { st.stamp.to(0); st.stampOn = false; } });
      });
    }
    if (!R.eq(after, [1, 1]) && st.stampOn) { st.stamp.to(0); st.stampOn = false; }
    if (R.cmp(before, [1, 1]) <= 0 && R.cmp(after, [1, 1]) > 0) {
      later(t, () => { SFX.dang(-3); event('over1'); FX.burst((CX0 + CX1) / 2, GROUND - st.unitH.target, { r0: 30, r1: 80, n: 10, ey: 0.6, ex: 1.6 }); });
    }
  }

  // 小尺上那根线出现了没有（眼下拨的分母切开以后，有一道刻度正好碰上星星那条线）
  function lineCheck() {
    const s = st.live;
    const k = s && !s.band && sgNow().ruler ? R.G2.lineAt(s.v, st.d) : null;
    if (k != null && st.lineK == null) { st.lineT0 = now(); event('lineOn', { d: st.d, k }); }
    st.lineK = k;
  }
  function spawn() {
    const e = st.queue.shift();
    if (!e) return;
    st.spawned++;
    setLocks(e.lockM != null ? e.lockM : null, e.lockD != null ? e.lockD : null);
    st.autoM = !!e.auto;
    const s = { ...e, x: SPAWN, state: 'come', vy: 0, rot: 0, t0: now(), bandV: new S.Val(0, 8), flag: new S.Val(0, 10, 0.6), v: e.v || R.G2.mid(e), alignT: null };
    s.bandV.to(1); s.flag.to(1, 0.2);
    st.stars.push(s); st.live = s;
    if (!s.demo && st.latch.target < 0.5) { st.latch.to(1); SFX.ka(); event('latchOn'); }
    // 卡扣重新扣上（上一颗放行时弹开的）
    if (!s.demo && st.latchOpen.target > 0.5) { st.latchOpen.to(0, 0.1); later(0.1, () => SFX.ka()); }
    st.lineK = null; lineCheck();
    event('spawn', { v: s.v, band: s.band || null, demo: s.demo, lockM: st.lockM, lockD: st.lockD, auto: st.autoM, gate: st.gate.target });
  }
  // 放行：数锁住、拉杆变淡、星星加速；揭晓以后星星正好滑到台面那头
  function release(s, why) {
    if (!s || s.state !== 'come' || s.demo) return false;
    s.state = 'go'; s.t1 = now(); s.x1 = s.x;
    s.flag.to(0);
    st.locked = true;
    // 过渡星：分子自动数到离星星那条线最近的那道刻度
    if (st.autoM) { const m = R.G2.autoM(s.v, st.d); if (m !== st.m) { st.m = m; st.numT0 = now(); } event('autoM', { m, d: st.d }); }
    // 卡扣弹开，绳子绷断：这一刻台面才开始动
    st.latchOpen.to(1); st.latchPopT0 = now();
    FX.burst(PL1 - 6, platY(), { r0: 14, r1: 40, n: 8, len: 14, w: 3.4, color: 'pink', dur: 0.4 });
    SFX.ka(); event('release', { why, m: st.m, d: st.d });
    reveal(false);
    return true;
  }
  function resolve(s) {
    const used = [st.shown[0], st.shown[1]];
    if (R.G2.hit(used[0], used[1], s)) catchStar(s, used); else missStar(s, used);
  }
  function catchStar(s, used) {
    s.state = 'onplat'; s.t1 = now();
    const key = R.red(used);
    let h = st.heights.find(q => R.eq(q.v, key));
    let twin = false;
    if (!h) { h = { v: key, names: [used], t0: now() + 0.3, vis: new S.Val(0, 9, 0.6) }; h.vis.to(1, 0.3); st.heights.push(h); }
    else if (!h.names.some(q => R.same(q, used))) { h.names.push(used); if (h.names.length > 3) h.names.shift(); h.t0 = now() + 0.3; twin = true; }
    else h.t0 = now() + 0.3;
    if (twin) SFX.dingding(13); else SFX.ding(deg(...used) + 4);
    if (s.band) st.bandEdge = now();
    event('catch', { v: s.v, band: s.band || null, used, twin, demo: s.demo });
    FX.burst(PL1 - 60, platY() - 30, { r0: 26, r1: 70, n: 10 });
    s.bandV.to(0, 0.5);
    later(0.45, () => {
      const i = st.stars.indexOf(s);
      if (i >= 0) st.stars.splice(i, 1);
      const to = st.prog.claim();
      FX.flyStar([PL1 - 60, platY() - 30], to, () => { st.prog.land(); SFX.ding(12 + st.prog.k); event('star'); checkSegEnd(); });
    });
    after(s, 1.0);
  }
  function missStar(s, used) {
    s.state = 'fall'; s.vy = 0; s.t1 = now();
    SFX.pu();
    st.arrow = { from: used[0] / used[1], to: s.v, t0: now() };
    event('miss', { v: s.v, band: s.band || null, used });
    s.bandV.to(0, 0.9);
    // 同一个高度隔两颗会再来一次
    const at = Math.min(2, st.queue.length);
    const { x, state, vy, rot, t0, t1, bandV, flag, fy, x1, ...orig } = s;
    st.queue.splice(at, 0, { ...orig, demo: false, v: s.band ? undefined : s.v });
    after(s, 1.5);
  }
  function after(s, wait) {
    if (s.demo) { st.demoLeft--; if (st.demoLeft <= 0) later(0.6, () => { st.latch.to(1); st.latchOpen.snap(0); SFX.ka(); event('latchOn'); }); }
    st.live = null;
    later(wait, () => { st.locked = false; st.arrow = null; });
    st.nextAt = now() + wait + 0.5;
  }
  function checkSegEnd() {
    if (st.state !== 'play' || !st.prog.full) return;
    st.state = 'segEnd';
    event('segEnd');
    st.stars.filter(s => s.state === 'come').forEach(s => { s.state = 'fade'; s.t1 = now(); s.bandV.to(0); s.flag.to(0); });
    st.live = null;
    later(0.4, () => { st.prog.bounceAll(); for (let i = 0; i < D2.need; i++) SFX.ding(8 + i, i * 0.12, 0.7); });
    later(2.0, () => {
      st.stars = st.stars.filter(s => s.state !== 'fade');
      if (st.seg >= D2.segs.length - 1) { gameOver(); return; }
      st.seg++; st.locked = false;
      beginSeg(false);
    });
  }
  function gameOver() {
    st.state = 'over'; st.over = true; st.overT0 = now(); st.prog.seg = D2.segs.length;
    event('over');
    st.replay = new S.Btn({ x: 1480, y: 640, w: 120, h: 120, fill: 'yellow', icon: drawReplayIcon, on: () => start(0) });
    st.replay.show(true, 0.9);
    later(0.2, () => { FX.burst(1480, 420, { r0: 60, r1: 160, n: 18, dur: 0.9 }); FX.sparkle(1480, 420, { n: 10, r: 200 }); SFX.ding(15); SFX.ding(17, 0.15); SFX.ding(19, 0.3); });
  }
  function drawReplayIcon(c) {
    const pts = [];
    for (let i = 0; i <= 30; i++) { const a = -Math.PI * 0.35 + i / 30 * Math.PI * 1.55; pts.push([Math.cos(a) * 26, Math.sin(a) * 26]); }
    I.arrow(c, pts, 'ink', 6, 3, 15);
  }

  // ---------------------------------------------------------------- 每帧
  function update(dt) {
    for (let i = timers.length - 1; i >= 0; i--) if (now() >= timers[i].at) { const t = timers.splice(i, 1)[0]; t.fn(); }
    const sg = sgNow();
    if (st.state === 'play' && !st.live && st.queue.length && now() >= st.nextAt) spawn();
    // 拉杆按住不放：推过一半拨一格；推到头连着拨，越到头越快；回到中间才算再推一次
    if (lever) {
      const w = lever.which, a = Math.abs(lever.off), dir = Math.sign(lever.off);
      // rev3 灵敏一点：推过三成就拨一格（rev2 是一半），按住连拨也快一些
      if (a < 0.15 * TRAVEL) lever.armed = true;
      else if (a >= 0.3 * TRAVEL) {
        if (lever.armed) {
          lever.armed = false; lever.tried = true;
          if (press(w, dir)) { lever.steps++; st.touched = true; }
          lever.nextAt = now() + (sg.big ? 0.22 : 0.32);
        } else if (now() >= lever.nextAt) {
          lever.tried = true;
          if (press(w, dir)) lever.steps++;
          lever.nextAt = now() + (a >= 0.85 * TRAVEL ? (sg.big ? 0.06 : 0.15) : (sg.big ? 0.18 : 0.3));
        }
      }
    }
    // 星往左滑：到闸门自动放行；放行后加速滑到台面那头
    const speed = sg.speed, GATE = st.gate.target;      // 判定用停下来以后的位置（换段时小旗还在挪也不差）
    let aligned = false;
    for (const s of st.stars) {
      if (s.state === 'come') {
        s.x = SPAWN - speed * (now() - s.t0);
        if (s.demo) {
          const ok = R.G2.hit(st.shown[0], st.shown[1], s) && Math.abs(platY() - yOf(s.v)) < 6;
          if (ok) aligned = true;
          // 演示星：对上了停一小会儿就提前接住（滑到台面那头），不再走完整条轨道
          if (ok) { if (s.alignT == null) s.alignT = now(); } else s.alignT = null;
          if (ok && now() - s.alignT > 0.45 && !lever) { s.state = 'go'; s.t1 = now(); s.x1 = s.x; st.locked = true; event('demoEarly'); }
          else if (s.x <= TR0) { s.x = TR0; resolve(s); }
        } else if (s.x <= GATE) { s.x = GATE; release(s, 'gate'); }
      } else if (s.state === 'go') {
        const k = I.clamp01((now() - s.t1) / 0.9);
        s.x = I.lerp(s.x1, TR0, I.easeIO(k));
        if (k >= 1) { s.x = TR0; resolve(s); }
      } else if (s.state === 'onplat') {
        s.x += (PL1 - 60 - s.x) * Math.min(1, dt * 10);
      } else if (s.state === 'fall') {
        s.vy += 2400 * dt; s.fy = (s.fy || 0) + s.vy * dt; s.rot += dt * 5;
      }
    }
    st.stars = st.stars.filter(s => !(s.state === 'fall' && s.fy > 700));
    // 对齐时的持续轻音：只在演示星时有（定数时不给这个，免得不看数也能对上）
    if (aligned && st.state === 'play') { SFX.humOn(deg(...st.shown) + 5); if (!st.hum) event('alignOn'); st.hum = true; }
    else { if (st.hum) SFX.humOff(); st.hum = false; }
    // 退一步：要越过 1 时柱子和轨道一起缩小，上面长出第二根柱子
    const need2 = R.cmp(st.shown, [1, 1]) > 0 || st.stars.some(s => (s.state === 'come' || s.state === 'go') && R.G2.over1(s)) || st.heights.some(h => h.vis.target > 0 && R.cmp(h.v, [1, 1]) > 0);
    st.unitH.to(need2 ? H1 / 2 : H1); st.col2.to(need2 ? 1 : 0);
    // 拉杆的把手跟着手；松手弹回中间，有一点过冲（像老虎机的拉杆）；轻点时往那边踢一下再弹回
    for (const w of ['m', 'd']) {
      const kv = st.knob[w], kk = st.kick[w];
      if (lever && lever.which === w) { kv.w = 30; kv.z = 1; kv.to(lever.off); }
      else if (kk && now() - kk.t0 < 0.09) { kv.w = 34; kv.z = 1; kv.to(kk.dir * TRAVEL * 0.8); }
      else { kv.w = 14; kv.z = 0.45; kv.to(0); }
      // 滚轮跟着数滚过去
      st.reel[w].to(w === 'm' ? st.m : st.d);
    }
    st.rulerD.to(st.d);
  }

  // ---------------------------------------------------------------- 画
  function drawColumn(c) {
    const cv = st.colVis.x;
    if (cv < 0.01) return;
    const uh = st.unitH.x * cv, bh = uh / st.dA.x, w2 = st.col2.x;
    // 1 那条线、2 那条线（干净细线），从柱子右墙往右伸到轨道尽头
    c.fillStyle = I.mix('ink', 'bg', 0.8);
    for (let k = 1; k <= 2; k++) {
      if (k === 2 && w2 < 0.02) continue;
      c.save(); c.globalAlpha *= k === 2 ? w2 : cv;
      for (let x = CX1 + 14; x < TR1; x += 16) c.fillRect(x, GROUND - k * uh - 0.8, 8, 1.6);
      c.restore();
    }
    // 柱子
    const boxes = [[0, 1]];
    if (w2 > 0.01) boxes.push([1, 1 + w2]);
    const fl = (now() - st.colFlash) / 0.55;
    boxes.forEach(([a, b], i) => {
      const y0 = GROUND - b * uh, y1 = GROUND - a * uh;
      const pts = I.rrectPts(CX0, y0, CX1 - CX0, y1 - y0, 6), p = I.polyPath(pts);
      S.shadow(c, p, 0.8);
      let fill = 'ice';
      if (i === 0 && fl > 0 && fl < 1) fill = I.mix('ice', 'yellow', Math.sin(Math.PI * fl));
      c.fillStyle = I.col(fill); c.fill(p);
      I.drawStroke(c, I.stroke(I.closed(pts), 3.4, 80 + i), 'ink');
    });
    // 黄块（数了几份）：一块高 = 柱高 ÷ 下面的数。块太薄时连成一整截，只描外框
    const mA = Math.max(0, st.mA.x), nb = Math.ceil(mA - 1e-3);
    if (bh >= 22) {
      for (let k = 0; k < nb; k++) {
        const top = Math.min(k + 1, mA);
        const y0 = GROUND - top * bh, y1 = GROUND - k * bh;
        if (y1 - y0 < 1) continue;
        const pts = I.rrectPts(CX0 + 7, y0 + 1.5, CX1 - CX0 - 14, y1 - y0 - 3, Math.min(7, (y1 - y0) / 3));
        c.fillStyle = I.col('yellow'); c.fill(I.polyPath(pts));
        I.drawStroke(c, I.stroke(I.closed(pts), 2.6, 90 + k), 'ink');
      }
    } else if (mA > 0.01) {
      const y0 = GROUND - mA * bh;
      const pts = I.rrectPts(CX0 + 7, y0 + 1.5, CX1 - CX0 - 14, Math.max(2, GROUND - y0 - 3), Math.min(7, (GROUND - y0) / 3));
      c.fillStyle = I.col('yellow'); c.fill(I.polyPath(pts));
      if (GROUND - y0 > 6) I.drawStroke(c, I.stroke(I.closed(pts), 2.6, 90), 'ink');
    }
    // 蓝虚线（切成几份）：黄块以上的空格。份太细时不画线（那就是趋势了）
    const tops = GROUND - (1 + w2) * uh, ytop = GROUND - mA * bh;
    if (bh >= 16) for (let k = 1; ; k++) {
      const y = GROUND - k * bh;
      if (y < tops + 4) break;
      if (y > ytop - 4) continue;
      if (Math.abs(y - (GROUND - uh)) < 3) continue;
      I.dashed(c, [[CX0 + 8, y], [CX1 - 8, y]], 'cobalt', 2.2, 9, 6, k);
    }
    // 台面到 2 了（拨不上去）：柱顶那条线闪两下（放行前柱子不变，所以闪的是眼下柱子的顶）
    const cf = (now() - st.capT0) / 0.7;
    if (cf > 0 && cf < 1 && Math.sin(cf * Math.PI * 4) > 0) {
      const y = GROUND - (1 + w2) * uh;
      c.fillStyle = I.rgba('coral', 0.7); c.fillRect(CX0 - 4, y - 5, CX1 - CX0 + 8, 10);
    }
    // 脚印（放行过的高度）：柱子右墙外
    st.foot.forEach((f, i) => {
      if (now() < f.t0) return;
      const age = st.foot.length - 1 - i, y = yOf(f.v) * cv + GROUND * (1 - cv);
      if (y < tops - 4) return;
      c.save(); c.globalAlpha *= Math.max(0.25, 1 - age * 0.08);
      c.fillStyle = I.col('pink'); c.beginPath(); c.arc(FOOTX, y, 5.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = I.mix('ink', 'bg', 0.55); c.fillRect(FOOTX + 10, y - 1.5, 14, 3);
      c.restore();
    });
  }
  // 0 / 1 / 2 的签子：挂在柱子右边那条线上（台面后画，所以签子在上面）
  function drawLabels(c) {
    const cv = st.colVis.x;
    if (cv < 0.01) return;
    const uh = st.unitH.x * cv, w2 = st.col2.x, cf = (now() - st.capT0) / 0.7;
    const [sx, sy] = cf > 0 && cf < 1 ? I.squash(cf, 0.2) : [1, 1];
    S.pill(c, '0', LABX, GROUND - 22, { size: 30, fill: 'paper', alpha: Math.min(1, cv * 1.5) });
    S.pill(c, '1', LABX, GROUND - uh - 22, { size: 30, fill: 'ice', alpha: Math.min(1, cv * 1.5) });
    if (w2 > 0.02) {
      c.save(); c.translate(LABX, GROUND - 2 * uh - 22); c.scale(sx, sy);
      S.pill(c, '2', 0, 0, { size: 30, fill: 'ice', alpha: w2, scale: w2 });
      c.restore();
    }
  }
  function drawPlatform(c) {
    const vis = Math.max(0, st.platVis.x);
    if (vis < 0.01) return;
    const y = platY();
    c.save(); c.translate(PL0, y); c.scale(vis, 1); c.translate(-PL0, -y);
    const pts = I.rrectPts(PL0, y - 9, PL1 - PL0, 18, 9), p = I.polyPath(pts);
    S.shadow(c, p, 0.7);
    // 卡着的时候是淡粉色
    c.fillStyle = I.col(I.mix('pink', 'blush', 0.75 * Math.max(0, Math.min(1, st.latch.x)))); c.fill(p);
    I.drawStroke(c, I.stroke(I.closed(pts), 3, 95), 'ink');
    c.restore();
    // 卡扣：台面右头一枚小卡子，拨数时抖一下。外面一圈小钟：星星离小旗越近走得越满；碰到小旗时卡扣弹开（往上翻开、淡掉），台面这才动
    const lv = Math.max(0, st.latch.x);
    if (lv > 0.02) {
      const sh = now() - st.latchT0 < 0.25 ? Math.sin((now() - st.latchT0) * 60) * 3 : 0;
      const op = I.clamp01(st.latchOpen.x);
      const s = st.live, k = s && !s.demo && s.state === 'come' ? I.clamp01((SPAWN - s.x) / Math.max(1, SPAWN - gateNow())) : null;
      if (k != null && op < 0.5) {
        // 小钟：浅圈打底，粉色一段走到 k
        c.save(); c.translate(PL1 - 6, y); c.scale(lv, lv);
        c.strokeStyle = I.col(I.mix('ink', 'bg', 0.82)); c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 27, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = I.col('pink'); c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.arc(0, 0, 27, -Math.PI / 2, -Math.PI / 2 + Math.max(0.02, k) * Math.PI * 2); c.stroke();
        c.restore();
      }
      c.save(); c.translate(PL1 - 6 + sh + op * 14, y - op * 34); c.rotate(op * 1.1); c.scale(lv, lv);
      c.globalAlpha *= 1 - I.smooth((op - 0.35) / 0.65);
      const lp = I.rrectPts(-16, -16, 32, 32, 7);
      S.shadow(c, I.polyPath(lp), 0.5);
      c.fillStyle = I.col('paper'); c.fill(I.polyPath(lp));
      I.drawStroke(c, I.stroke(I.closed(lp), 2.6, 96), 'ink');
      c.fillStyle = I.col('ink'); c.beginPath(); c.arc(0, 0, 4.5, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }
  // 卡扣和小旗之间一根松松的绳：星星越近绳越紧；放行那一刻断开
  function drawRope(c) {
    const s = st.live;
    if (!s || s.demo || s.state !== 'come' || st.latch.x < 0.5 || st.latchOpen.x > 0.2) return;
    const k = I.clamp01((SPAWN - s.x) / Math.max(1, SPAWN - gateNow()));
    const a = [PL1 + 12, platY()], b = [gateNow() - 4, yOf(s.v) + 4];
    const sag = 70 * (1 - k) + 4, pts = [];
    for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([I.lerp(a[0], b[0], u), I.lerp(a[1], b[1], u) + sag * 4 * u * (1 - u)]); }
    I.dashed(c, pts, I.mix('pink', 'ink', 0.35), 2.4, 7, 6, 97);
  }
  // 右墙上的小尺：按眼下拨的分母画刻度（台面不动）。有一道刻度正好碰上星星那条线就亮成绿的
  function drawRuler(c) {
    const rv = Math.max(0, st.ruler.x) * st.colVis.x;
    if (rv < 0.01) return;
    const uh = st.unitH.x * st.colVis.x, top = 1 + st.col2.x, d = Math.max(1, st.rulerD.x);
    c.save(); c.globalAlpha *= Math.min(1, rv);
    const pts = I.rrectPts(RULER.x0, GROUND - top * uh, RULER.x1 - RULER.x0, top * uh, 5), p = I.polyPath(pts);
    c.fillStyle = I.col('paper'); c.fill(p);
    I.drawStroke(c, I.stroke(I.closed(pts), 2.2, 98), I.mix('ink', 'bg', 0.3));
    const s = st.live, lineOn = st.lineK != null && s && !s.band && (s.state === 'come');
    const n = Math.floor(top * d + 1e-6);
    for (let k = 1; k <= n; k++) {
      const yy = GROUND - k / d * uh;
      if (yy < GROUND - top * uh + 2) break;
      const hit = lineOn && k === st.lineK && Math.abs(d - st.d) < 0.05;
      if (hit) {
        const pulse = 1 + 0.4 * Math.max(0, 1 - (now() - st.lineT0) / 0.5);
        c.fillStyle = I.col('green'); c.fillRect(RULER.x0 - 26 * pulse, yy - 3.5 * pulse, RULER.x1 - RULER.x0 + 30 * pulse, 7 * pulse);
      } else {
        c.fillStyle = I.col('ink');
        c.fillRect(RULER.x0 - 8, yy - 1.7, RULER.x1 - RULER.x0 + 8, 3.4);
      }
    }
    c.restore();
  }
  function bandYs(s) { return [yOf(s.band.hi), yOf(s.band.lo)]; }
  function drawTracks(c) {
    // 接住过的高度：淡淡一条线，右头挂签子。签子挨得太近就往左让一格，不叠在一起
    const placed = [];
    const order = st.heights.slice().sort((a, b) => b.t0 - a.t0);
    for (const h of order) {
      const vis = Math.max(0, h.vis.x);
      if (vis < 0.01) continue;
      const y = yOf(h.v);
      c.save(); c.globalAlpha *= vis * 0.5;
      I.dashed(c, [[TR0, y], [1700, y]], I.mix('ink', 'bg', 0.55), 2, 14, 10, 7);
      c.restore();
      const items = h.names.map(n => n.slice());
      const [w, th] = FX.tagSize(items, 22);
      let x = TR1 - 10 - w / 2;
      const ty = y - th / 2 - 4;
      for (let guard = 0; guard < 12; guard++) {
        const hit = placed.find(r => Math.abs(r.x - x) < (r.w + w) / 2 + 6 && Math.abs(r.y - ty) < (r.h + th) / 2 + 4);
        if (!hit) break;
        x = hit.x - hit.w / 2 - 8 - w / 2;
      }
      placed.push({ x, y: ty, w, h: th });
      const [sx, sy] = I.squash((now() - h.t0) / 0.5, 0.18);
      FX.tag(c, x, ty, items, { size: 22, scale: vis, sx, sy, seed: 40 + h.v[1], fill: h.names.length > 1 ? 'cream' : 'paper' });
    }
    // 每颗正在来的星：一条轨道（对准段）或一条带（进区间段），轨道上插着闸门小旗
    for (const s of st.stars) {
      if (s.state === 'onplat' && !s.band) continue;
      const a = s.state === 'fade' ? 1 - I.smooth((now() - s.t1) / 0.5) : 1;
      if (a < 0.01) continue;
      c.save(); c.globalAlpha *= a;
      if (s.band) {
        const [yh, yl] = bandYs(s), ym = (yh + yl) / 2, k = Math.max(0, s.bandV.x);
        const hh = Math.max(4, (yl - yh)) * k, y0 = ym - hh / 2;
        if (k > 0.01) {
          const lit = now() - st.bandEdge < 0.5 && s.state === 'onplat';
          c.fillStyle = I.rgba(lit ? 'yellow' : 'cream', lit ? 0.75 : 0.85); c.fillRect(TR0 - 20, y0, TR1 - TR0 + 20, hh);
          c.save(); c.globalAlpha *= Math.min(1, k * 1.5);
          const ec = lit ? 'green' : I.mix('ink', 'bg', 0.45);
          I.dashed(c, [[TR0 - 20, y0], [TR1, y0]], ec, lit ? 3.4 : 2.2, 12, 8, 21);
          I.dashed(c, [[TR0 - 20, y0 + hh], [TR1, y0 + hh]], ec, lit ? 3.4 : 2.2, 12, 8, 22);
          c.restore();
        }
      } else if (s.state !== 'onplat') {
        const y = yOf(s.v);
        const ok = s.demo && R.G2.hit(st.shown[0], st.shown[1], s) && Math.abs(platY() - y) < 6;
        // 小尺上的那根线出现了：星星那条线从小尺一直亮到星星（绿实线细一点；演示星对齐时的绿线照旧粗）
        const lit = s === st.live && st.lineK != null && sgNow().ruler && s.state === 'come' && st.ruler.x > 0.5;
        if (ok) I.line(c, [[TR0, y], [Math.min(TR1, s.x + 140), y]], 'green', 5, 21);
        else if (lit) { c.save(); c.globalAlpha *= 0.85; I.line(c, [[RULER.x1 + 4, y], [Math.min(TR1, s.x + 140), y]], 'green', 3, 21); c.restore(); }
        else I.dashed(c, [[TR0, y], [Math.min(TR1, s.x + 140), y]], I.mix('ink', 'bg', 0.45), 2.6, 12, 8, 21);
      }
      // 闸门小旗（演示星没有闸门）
      const fv = Math.max(0, s.flag.x);
      if (!s.demo && fv > 0.01) {
        const y = yOf(s.v);
        c.save(); c.translate(gateNow(), y); c.scale(1, fv);
        c.fillStyle = I.col('ink'); c.fillRect(-1.5, -46, 3, 46);
        c.fill(I.polyPath([[0, 2], [8, 14], [-8, 14]]));
        const fp = [[0, -46], [-30, -37], [0, -28]];
        c.fillStyle = I.col('pink'); c.fill(I.polyPath(fp)); I.drawStroke(c, I.stroke(I.closed(fp), 2.4, 23), 'ink');
        c.restore();
      }
      c.restore();
    }
    // 没对上：小箭头量出差多少（只在放行以后）
    if (st.arrow && st.platVis.x > 0.5) {
      const y0 = GROUND - st.arrow.from * st.unitH.x, y1 = yOf(st.arrow.to);
      const k = I.clamp01((now() - st.arrow.t0) / 0.35);
      if (Math.abs(y1 - y0) > 10) I.arrow(c, [[TR0 + 22, y0], [TR0 + 22, I.lerp(y0, y1 + Math.sign(y0 - y1) * 4, k)]], 'coral', 3.4, 33, 11);
    }
  }
  function drawStars(c) {
    for (const s of st.stars) {
      let x = s.x, y = yOf(s.v) - 24, a = 1, rot = 0;
      if (s.state === 'onplat') { y = platY() - 30; const k = (now() - s.t1) / 0.4; const [sx, sy] = I.squash(k, 0.2); FX.star(c, x, y, 26, { sx, sy, sh: 0.6 }); continue; }
      if (s.state === 'fall') { y += s.fy || 0; rot = s.rot; }
      if (s.state === 'fade') a = 1 - I.smooth((now() - s.t1) / 0.5);
      c.save(); c.globalAlpha *= a;
      if (s.state === 'come' || s.state === 'go') {
        const n = s.state === 'go' ? 4 : 3;
        for (let i = 0; i < n; i++) I.drawStroke(c, I.stroke([[x + 34, y - 10 + i * 7], [x + (s.state === 'go' ? 84 : 58) - i * 4, y - 10 + i * 7]], 2.4, 40 + i), I.mix('ink', 'bg', 0.45));
      }
      FX.star(c, x, y, 26, { rot, sh: 0.6 });
      c.restore();
    }
  }
  function drawStamp(c) {
    const k = Math.max(0, st.stamp.x);
    if (k < 0.01) return;
    c.save(); c.translate(CX1 + 90, GROUND - st.unitH.x / 2 - 40); c.scale(k, k);
    FX.drawItem(c, { one: true }, 0, 0, 42);
    c.restore();
  }

  // ---- 挂在柱子左墙上的小块：两个滚轮窗 + 分数线；左边两根老虎机拉杆
  function leverLocked(w) { return w === 'm' ? st.lockM != null || st.autoM : st.lockD != null; }
  // 拉杆走过的路：一段虚线弧，两头各一个小挡头（静止的，笔触一次算好）
  function groovePts(row) {
    const pts = [];
    for (let i = 0; i <= 24; i++) { const a = -AMAX - 0.06 + i / 24 * (2 * AMAX + 0.12); pts.push([LPX - LL * Math.cos(a), row - LL * Math.sin(a)]); }
    return pts;
  }
  // 老虎机拉杆：小块侧面一个半圆的座，粗杆伸出去，头上一颗大圆把手。平放着，往上推、往下推都行，松手弹回
  function drawLever(c, w) {
    const row = ROW[w], locked = leverLocked(w), dim = st.locked && !locked;
    const hint = !st.touched && !st.locked && !locked ? Math.sin(now() * 3.4 + (w === 'd' ? 1.6 : 0)) * TRAVEL * 0.32 : 0;
    const off = S.clamp(st.knob[w].x + hint, -TRAVEL * 1.18, TRAVEL * 1.18);
    const th = Math.asin(S.clamp(off / LL, -0.97, 0.97));
    const seed = w === 'm' ? 0 : 20;
    c.save(); c.globalAlpha *= locked ? 0.5 : dim ? 0.42 : 1;
    // 走过的路和两头的挡头
    const gcol = I.mix('ink', 'bg', 0.55);
    const gp = groovePts(row);
    I.dashed(c, gp, gcol, 2.4, 9, 7, 71 + seed);
    for (const a of [AMAX + 0.06, -AMAX - 0.06]) {
      const x = LPX - LL * Math.cos(a), y = row - LL * Math.sin(a);
      c.fillStyle = I.col(gcol); c.fillRect(x - 13, y - 2, 26, 4);
    }
    // 杆和把手：在杆自己的坐标里画（只转，不重算笔触，不随时间抖）
    c.save(); c.translate(LPX, row); c.rotate(th);
    const col = locked ? 'gray' : w === 'm' ? 'yellow' : 'sky';
    const rod = I.rrectPts(-LL + 10, -10, LL - 14, 20, 10), rpath = I.polyPath(rod);
    S.shadow(c, rpath, 0.7);
    c.fillStyle = I.col('lilac'); c.fill(rpath);
    c.fillStyle = I.col('paper'); c.fillRect(-LL + 20, -5.5, LL - 36, 4);
    I.drawStroke(c, I.stroke(I.closed(rod), 3.2, 81 + seed), 'ink');
    const kp = I.ellPts(-LL, 0, 31, 31), kpath = I.polyPath(kp);
    S.shadow(c, kpath, lever && lever.which === w ? 1.6 : 0.9);
    c.fillStyle = I.col(col); c.fill(kpath);
    c.fillStyle = I.col('paper'); c.beginPath(); c.ellipse(-LL - 10, -11, 10, 6, -0.6, 0, Math.PI * 2); c.fill();
    I.drawStroke(c, I.stroke(I.closed(kp), 3.4, 85 + seed), 'ink');
    c.restore();
    // 座：小块侧面的半圆，杆从这里伸出来
    const hp = []; for (let i = 0; i <= 16; i++) { const a = Math.PI / 2 + i / 16 * Math.PI; hp.push([LPX + 4 + 30 * Math.cos(a), row + 30 * Math.sin(a)]); }
    const hpath = I.polyPath(hp);
    S.shadow(c, hpath, 0.5); c.fillStyle = I.col('mist'); c.fill(hpath);
    I.drawStroke(c, I.stroke(I.closed(hp), 2.8, 87 + seed), 'ink');
    c.fillStyle = I.col('ink'); c.beginPath(); c.arc(LPX - 2, row, 5, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  // 滚轮窗：数字像老虎机的滚轮一样滚——数变大往上滚（下一个数从下面上来），数变小往下滚
  // 拉杆左边的上下小按钮：点上面的加一、点下面的减一（和推拉杆一样走 press）
  function sbPos(w, dir) { return [SBX, ROW[w] - dir * SBDY]; }
  function drawSmallButtons(c, w) {
    const locked = leverLocked(w), dim = st.locked && !locked, col = w === 'm' ? 'yellow' : 'sky';
    for (const dir of [1, -1]) {
      const [x, y] = sbPos(w, dir);
      const [sx, sy] = I.squash((now() - (st.btnT0['s' + w + dir] || -9)) / 0.4, 0.2);
      const bob = !st.touched && !locked ? 1 + 0.05 * Math.sin(now() * 3.4 + (w === 'd' ? 1.6 : 0)) : 1;
      c.save(); c.translate(x, y); c.scale(sx * bob, sy * bob);
      c.globalAlpha *= locked ? 0.45 : dim ? 0.42 : 1;
      if (locked) I.dashed(c, I.closed(I.rrectPts(-SBW / 2, -SBH / 2, SBW, SBH, 14), 0), I.mix('ink', 'bg', 0.55), 2.2, 6, 6, 5 + dir);
      else S.card(c, 0, 0, SBW, SBH, { r: 14, sh: 0.7, lw: 2.8, seed: (w === 'm' ? 110 : 120) + dir });
      const tri = [[0, -dir * 13], [14, dir * 9], [-14, dir * 9]];
      c.fillStyle = I.col(locked ? I.mix(col, 'bg', 0.5) : col); c.fill(I.polyPath(tri));
      I.drawStroke(c, I.stroke(I.closed(tri), 2.4, (w === 'm' ? 130 : 140) + dir), locked ? I.mix('ink', 'bg', 0.5) : 'ink');
      c.restore();
    }
  }
  function drawReel(c, w) {
    const row = ROW[w], locked = leverLocked(w), pos = st.reel[w].x;
    const fill = w === 'm' ? 'yellow' : 'sky';
    const b = st.bump[w], bk = b ? (now() - b.t0) / (b.soft ? 0.3 : 0.45) : 9;
    const dx = bk > 0 && bk < 1 ? Math.sin(bk * Math.PI * 5) * (b.soft ? 4 : 9) * (1 - bk) : 0;
    const [sx, sy] = I.squash((now() - (w === 'm' ? st.numT0 : st.denT0)) / 0.45, 0.12);
    c.save(); c.translate(RX + dx, row); c.scale(sx, sy);
    const pts = I.rrectPts(-RW / 2, -RH / 2, RW, RH, 18), path = I.polyPath(pts);
    S.shadow(c, path, 0.6);
    c.fillStyle = I.col(locked ? I.mix(fill, 'bg', 0.55) : fill); c.fill(path);
    c.save(); c.clip(path);
    // 滚筒上下两条深一点的边，像圆筒转过去
    c.fillStyle = I.col(I.mix(locked ? I.mix(fill, 'bg', 0.55) : fill, 'ink', 0.14));
    c.fillRect(-RW / 2 - 2, -RH / 2 - 2, RW + 4, 16); c.fillRect(-RW / 2 - 2, RH / 2 - 14, RW + 4, 16);
    const ask = w === 'm' && st.autoM && !st.locked;
    if (ask) S.text(c, '?', 0, 4, { size: 68, weight: 600, color: I.mix('ink', 'bg', 0.35) });
    const k0 = ask ? 1 : Math.floor(pos) - 1, k1 = ask ? 0 : Math.ceil(pos) + 1;
    for (let k = k0; k <= k1; k++) {
      if (k < 0) continue;
      const y = (k - pos) * SP;
      if (Math.abs(y) > RH / 2 + 40) continue;
      const a = 1 - I.smooth((Math.abs(y) - 18) / 46);
      const s = String(k);
      c.save(); c.translate(0, y); c.scale(1, Math.max(0.35, 1 - Math.abs(y) / (RH * 1.1)));
      S.text(c, s, 0, 4, { size: s.length >= 3 ? 56 : 68, weight: 600, alpha: Math.max(0.15, a) });
      c.restore();
    }
    c.restore();
    I.drawStroke(c, I.stroke(I.closed(pts), 3.4, w === 'm' ? 4 : 5), 'ink');
    // 中线两头的小三角（老虎机的「中奖线」）
    c.fillStyle = I.col('ink');
    c.fill(I.polyPath([[-RW / 2 - 2, -9], [-RW / 2 + 12, 0], [-RW / 2 - 2, 9]]));
    c.fill(I.polyPath([[RW / 2 + 2, -9], [RW / 2 - 12, 0], [RW / 2 + 2, 9]]));
    c.restore();
    // 锁住的数：窗右边一把小锁（过渡星的分子是问号，不挂锁）
    if (locked && !(w === 'm' && st.autoM)) drawPadlock(c, RX + RW / 2 + 26, row, b && b.hit === 'lock' && bk < 1 ? Math.sin(bk * 30) * 4 : 0);
  }
  function drawPadlock(c, x, y, shake) {
    c.save(); c.translate(x + shake, y);
    const sh = []; for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI; sh.push([Math.cos(a) * 8, -4 + Math.sin(a) * 10]); }
    I.line(c, sh, 'ink', 3, 91);
    const bp = I.rrectPts(-12, -4, 24, 20, 4);
    c.fillStyle = I.col('peach'); c.fill(I.polyPath(bp)); I.drawStroke(c, I.stroke(I.closed(bp), 2.4, 92), 'ink');
    c.fillStyle = I.col('ink'); c.beginPath(); c.arc(0, 5, 2.6, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  // ±10：分子的一对在小板上面，分母的一对在小板下面（rev3：给左边的上下小按钮让地方）
  const BIG = [{ which: 'm', step: 10, dx: 44 }, { which: 'm', step: -10, dx: -44 }, { which: 'd', step: 10, dx: 44 }, { which: 'd', step: -10, dx: -44 }];
  function bigPos(b) { return [RX + b.dx, b.which === 'm' ? BOX.y0 - 34 : BOX.y1 + 34]; }
  function drawBig(c) {
    const v = Math.max(0, st.bigVis.x);
    if (v < 0.01) return;
    for (const b of BIG) {
      const [x, y] = bigPos(b), locked = leverLocked(b.which);
      const [sx, sy] = I.squash((now() - (st.btnT0[b.which + b.step] || -9)) / 0.45, 0.2);
      // 从小板边上弹出来
      const py = I.lerp(b.which === 'm' ? BOX.y0 + 20 : BOX.y1 - 20, y, Math.min(1, v));
      c.save(); c.translate(x, py); c.scale(v * sx, v * sy);
      const label = (b.step > 0 ? '+' : S.MINUS) + '10';
      if (locked) {
        c.globalAlpha *= 0.5;
        I.dashed(c, I.closed(I.rrectPts(-38, -20, 76, 40, 20), 0), I.mix('ink', 'bg', 0.55), 2.2, 6, 6, 5);
        S.text(c, label, 0, 2, { size: 26, color: I.mix('ink', 'bg', 0.55) });
      } else {
        c.globalAlpha *= st.locked ? 0.4 : 1;
        S.card(c, 0, 0, 76, 40, { r: 20, sh: 0.6, lw: 2.6, seed: 80 + b.step + (b.which === 'm' ? 0 : 3) });
        S.text(c, label, 0, 2, { size: 26, weight: 600 });
      }
      c.restore();
    }
  }
  function drawPanel(c) {
    const v = Math.max(0, st.panelVis.x);
    if (v < 0.01) return;
    c.save(); c.translate(CX0, PC); c.scale(v, v); c.translate(-CX0, -PC);
    // 小块：纸片板，右边贴着柱子的左墙，上下两颗钉子把它挂在墙上
    const bp = I.rrectPts(BOX.x0, BOX.y0, BOX.x1 - BOX.x0, BOX.y1 - BOX.y0, 22), bpath = I.polyPath(bp);
    S.shadow(c, bpath, 1);
    c.fillStyle = I.col('paper'); c.fill(bpath);
    I.drawStroke(c, I.stroke(I.closed(bp), 3.4, 60), 'ink');
    for (const yy of [BOX.y0 + 26, BOX.y1 - 26]) {
      const hp = I.rrectPts(CX0 - 16, yy - 9, 32, 18, 6);
      c.fillStyle = I.col('mist'); c.fill(I.polyPath(hp)); I.drawStroke(c, I.stroke(I.closed(hp), 2.4, 61 + (yy > PC ? 1 : 0)), 'ink');
      c.fillStyle = I.col('ink'); c.beginPath(); c.arc(CX0 + 6, yy, 2.8, 0, Math.PI * 2); c.fill();
    }
    // 分数线
    I.line(c, [[RX - RW / 2 - 4, PC], [RX + RW / 2 + 4, PC]], 'ink', 5, 62, 1, false, true);
    drawReel(c, 'm'); drawReel(c, 'd');
    drawLever(c, 'm'); drawLever(c, 'd');
    drawSmallButtons(c, 'm'); drawSmallButtons(c, 'd');
    drawBig(c);
    c.restore();
  }
  const DECO = [['squiggle', 1810, 300, 'sky'], ['dots', 1820, 128, 'pink'], ['tri', 44, 224, 'yellow', 30], ['plus', 1868, 226, 'cobalt']];
  function draw(c, t) {
    FX.deco(c, t, DECO);
    st.prog.draw(c);
    I.line(c, [[40, GROUND], [1900, GROUND]], 'ink', 3.4, 99);
    drawColumn(c);
    drawRuler(c);
    drawTracks(c);
    drawRope(c);
    drawPlatform(c);
    drawLabels(c);
    drawPanel(c);
    drawStamp(c);
    drawStars(c);
    if (st.replay) st.replay.draw(c);
    if (st.over) { const k = I.backOut((now() - st.overT0 - 0.1) / 0.6); if (k > 0) FX.star(c, 1480, 420, 70 * k, { sh: 1 }); }
    FX.draw(c);
  }

  // ---------------------------------------------------------------- 输入
  let lever = null;
  // 拉杆那一片：把手扫过的扇形（含槽两头的 + −）。分子在分数线上面、分母在下面
  function leverAt(x, y) {
    if (x < LPX - LL - 40 || x > LPX + 22) return null;
    for (const w of ['m', 'd']) {
      if (Math.abs(y - ROW[w]) > TRAVEL + 52) continue;
      if ((w === 'm') !== (y < PC)) continue;
      return w;
    }
    return null;
  }
  function reelAt(x, y) {
    for (const w of ['m', 'd']) if (Math.abs(x - RX) < RW / 2 + 6 && Math.abs(y - ROW[w]) < RH / 2 + 6) return w;
    return null;
  }
  function sbAt(x, y) {
    for (const w of ['m', 'd']) for (const dir of [1, -1]) { const [bx, by] = sbPos(w, dir); if (Math.abs(x - bx) < SBW / 2 + 6 && Math.abs(y - by) < SBH / 2 + 4) return { w, dir }; }
    return null;
  }
  function bigAt(x, y) {
    if (st.bigVis.target < 0.5) return null;
    return BIG.find(b => { const [bx, by] = bigPos(b); return Math.abs(x - bx) < 44 && Math.abs(y - by) < 24; }) || null;
  }
  function starAt(x, y) {
    const s = st.live;
    if (!s || s.state !== 'come' || s.demo) return null;
    return Math.hypot(x - s.x, y - (yOf(s.v) - 24)) < 60 ? s : null;
  }
  function kick(w, dir) { st.kick[w] = { dir, t0: now() }; }
  function down(x, y) {
    if (st.replay && st.replay.hit(x, y)) { st.replay.press(); SFX.da(12); st.replay = null; return true; }
    const b = bigAt(x, y);
    if (b) { st.btnT0[b.which + b.step] = now(); if (press(b.which, b.step)) { st.touched = true; event('big', { which: b.which, step: b.step }); kick(b.which, Math.sign(b.step)); } return true; }
    const sb = sbAt(x, y);
    if (sb) {
      st.btnT0['s' + sb.w + sb.dir] = now();
      if (leverLocked(sb.w) || st.locked) { st.latchT0 = now(); if (leverLocked(sb.w)) { bump(sb.w, 'lock', sb.dir); event('bound', { which: sb.w, step: sb.dir, hit: 'lock', m: st.m, d: st.d }); } return true; }
      if (press(sb.w, sb.dir)) st.touched = true;
      kick(sb.w, sb.dir); event('smallBtn', { which: sb.w, dir: sb.dir });
      return true;
    }
    const w = leverAt(x, y);
    if (w) {
      if (leverLocked(w) || st.locked) { st.latchT0 = now(); if (leverLocked(w)) { bump(w, 'lock', y < ROW[w] ? 1 : -1); event('bound', { which: w, hit: 'lock', m: st.m, d: st.d }); } return true; }
      lever = { which: w, y0: y, off: 0, steps: 0, armed: true, nextAt: 0, moved: 0, maxOff: 0, tried: false };
      event('leverDown', { which: w });
      return true;
    }
    // 数字窗也能点：点上半 +1、下半 −1（拉杆跟着踢一下）
    const r = reelAt(x, y);
    if (r) { const dir = y < ROW[r] ? 1 : -1; if (press(r, dir)) st.touched = true; kick(r, dir); return true; }
    const s = starAt(x, y);
    if (s) { release(s, 'click'); return true; }
    return true;
  }
  function move(x, y) {
    if (!lever) return;
    lever.off = S.clamp(lever.y0 - y, -TRAVEL, TRAVEL);
    lever.moved = Math.max(lever.moved, Math.abs(lever.y0 - y));
    if (Math.abs(lever.off) > Math.abs(lever.maxOff)) lever.maxOff = lever.off;
  }
  function up(x, y) {
    if (lever) {
      const w = lever.which;
      // 一次都没拨到（轻点，或者拖了一点没过一半）：照样拨一格——轻点看点在支点上面还是下面，拖了的看往哪边拖
      if (!lever.tried) {
        const dir = lever.moved < 8 ? (y < ROW[w] ? 1 : -1) : Math.sign(lever.maxOff) || (y < ROW[w] ? 1 : -1);
        if (press(w, dir)) st.touched = true;
        kick(w, dir);
      }
      event('leverUp', { which: w, steps: lever.steps });
    }
    lever = null;
  }
  function key(k, isDown) {
    if (!isDown || !st) return;
    const map = { ArrowUp: ['m', 1], ArrowDown: ['m', -1], ArrowRight: ['d', 1], ArrowLeft: ['d', -1] };
    if (map[k]) { if (press(...map[k])) st.touched = true; kick(map[k][0], map[k][1]); }
    if ((k === 'Enter' || k === ' ') && st.replay) { st.replay.press(); st.replay = null; return; }
    if ((k === 'Enter' || k === ' ') && st.live) release(st.live, 'key');
    if (k === 'PageUp' || k === 'PageDown') { const dir = k === 'PageUp' ? 1 : -1; press('d', 10 * dir); kick('d', dir); }
  }
  function cursor(x, y) {
    if (st.replay && st.replay.hit(x, y)) return 'pointer';
    if (bigAt(x, y)) return 'pointer';
    const sb = sbAt(x, y);
    if (sb) return leverLocked(sb.w) || st.locked ? 'not-allowed' : 'pointer';
    const w = leverAt(x, y);
    if (w) return leverLocked(w) || st.locked ? 'not-allowed' : 'ns-resize';
    const r = reelAt(x, y);
    if (r) return leverLocked(r) || st.locked ? 'not-allowed' : 'pointer';
    if (starAt(x, y)) return 'pointer';
    return 'default';
  }
  function leave() { SFX.humOff(); lever = null; if (st) st.hum = false; }

  function thumb(c) {
    c.save(); c.scale(0.4, 0.4);
    const G = 230, uh = 460, x0 = -90, w = 240;
    I.line(c, [[-600, G], [600, G]], 'ink', 4.5, 9);
    const pts = I.rrectPts(x0, G - uh, w, uh, 6), p = I.polyPath(pts);
    S.shadow(c, p, 1); c.fillStyle = I.col('ice'); c.fill(p); I.drawStroke(c, I.stroke(I.closed(pts), 4.5, 3), 'ink');
    const yp = I.rrectPts(x0 + 7, G - uh / 3 * 2, w - 14, uh / 3 * 2 - 4, 6);
    c.fillStyle = I.col('yellow'); c.fill(I.polyPath(yp)); I.drawStroke(c, I.stroke(I.closed(yp), 4, 4), 'ink');
    I.line(c, [[x0 + 7, G - uh / 3], [x0 + w - 7, G - uh / 3]], 'ink', 3, 6);
    const pl = I.rrectPts(x0 + 2, G - uh / 3 * 2 - 10, w + 150, 20, 10);
    c.fillStyle = I.col('pink'); c.fill(I.polyPath(pl)); I.drawStroke(c, I.stroke(I.closed(pl), 4, 5), 'ink');
    I.line(c, [[x0 + w + 160, G - uh / 3 * 2], [570, G - uh / 3 * 2]], 'green', 6, 6);
    FX.star(c, 440, G - uh / 3 * 2 - 32, 34, { sh: 0.8 });
    // 挂在左墙上的小块：两个滚轮窗，左边两根拉杆
    const bx0 = x0 - 230, by = G - 250;
    S.card(c, bx0 + 115, by, 230, 300, { r: 22, sh: 1, lw: 4.5, seed: 12 });
    for (const [n, col, y, a] of [[2, 'yellow', by - 70, 0.35], [3, 'sky', by + 70, -0.2]]) {
      S.card(c, bx0 + 140, y, 130, 100, { fill: col, r: 16, sh: 0.6, lw: 4, seed: n });
      S.text(c, String(n), bx0 + 140, y + 4, { size: 70, weight: 600 });
      c.save(); c.translate(bx0, y); c.rotate(a);
      I.line(c, [[0, 0], [-110, 0]], 'ink', 12, n + 20);
      c.fillStyle = I.col(col); c.beginPath(); c.arc(-118, 0, 28, 0, Math.PI * 2); c.fill();
      I.drawStroke(c, I.stroke(I.closed(I.ellPts(-118, 0, 28, 28)), 4, n + 9), 'ink');
      c.restore();
      c.fillStyle = I.col('paper'); c.beginPath(); c.arc(bx0, y, 13, 0, Math.PI * 2); c.fill();
      I.drawStroke(c, I.stroke(I.closed(I.ellPts(bx0, y, 13, 13)), 3, n + 30), 'ink');
    }
    I.line(c, [[bx0 + 70, by], [bx0 + 210, by]], 'ink', 6, 1);
    c.restore();
  }

  const api = { get st() { return st; }, press, release, platY, yOf, TR0, SPAWN, get GATE() { return st.gate.x; }, deg, SBX, SBDY, sbPos, sbAt, RULER, LPX, LL, RX, ROW, TRAVEL, PC, CX0, CX1, BOX, bigPos, BIG, leverAt, reelAt, get lever() { return lever; } };
  const game = { id: 'g2', name: '够星星', color: 'sky', segs: D2.segs.length, start, leave, thumb, cursor, down, move, up, key, update, draw, api };
  return game;
})();
SHELL.register(G2);
