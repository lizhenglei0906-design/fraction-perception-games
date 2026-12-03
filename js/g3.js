// 游戏三「跳到哪儿」：球上写着分数，原地拍三下就从 0 起跳；抢在起跳前把杯子放到你猜的落点。
// 位置 = 0 的位置 + 数值 × 单位长。揭晓：先把 1 切成 n 份（蓝刻度），再跳 m 下（黄数）。
// 改法：第 1、2 段节奏不动（演示）；第 3 段起点球即跳、每拍 0.7 秒、接住了快放、下一个球提前进来；没接住仍慢放。
// 新加第 5 段（没约分的球：细刻度按最大公因数并成粗的）和第 6 段（大的假分数先跳整的；加法球接着跳）。线可以伸到 5。
// 一段之内旗子全部保留，不撤不淡（正雷：标点是参照）。第二轮（FEEDBACK t1780u）：每过一段，线下出现过的分数（旗）全部收回清空，
// 免得下一段再出现同样的分数时提前知道答案。
// 第三轮（FEEDBACK t1792u、t1796u、t1798u）：
//   · 杯子开局停在靠 0 的地方（第一个球是 1/2），得先挪一次。
//   · 前面各段去掉已经出现过的数：这一段线上已经有旗的值（等值的不同写法、约分以后一样的也算）不再出；没接住的球也不再隔两个重来。
//   · 最后加一关「离哪个数近、在哪两个数之间」：一开始线上就插好写着数的旗（这一关线上才预先有数），
//     杯子变宽，按区间（在哪两面旗之间）或按最近的旗（管到左右两旗的正中间）来放；判定用整数交叉相乘。这一关允许重复，落下的球不插旗。
'use strict';

const G3 = (() => {
  const I = INK, S = STAGE, R = RULES, D3 = RULES.G3;
  const now = () => S.clock.now;
  const LY = 765, X0 = D3.x0, BR = 58, QY = 326, MAXK = 5;
  let st = null;
  const timers = [];
  function later(d, fn) { timers.push({ at: now() + d, fn }); }
  function event(name, extra) { st.events.push({ name, t: now(), ...(extra || {}) }); if (st.events.length > 3000) st.events.shift(); }

  const xOf = frac => X0 + R.val(R.red(frac)) * st.unit.x;
  // 判接没接住用线的目标单位长（线还在伸缩时也按停下来以后的位置算）
  const xOfT = frac => X0 + R.val(R.red(frac)) * st.unit.target;
  const lineEnd = () => st.lineEnd.x;
  const sgNow = () => D3.segs[st.seg];

  // ---------------------------------------------------------------- 流程
  function start(seg = 0) {
    timers.length = 0;
    st = {
      seg, unit: new S.Val(D3.span, 5.5), lineEnd: new S.Val(X0 + D3.span, 5.5), range: 1, lineVis: new S.Val(0, 7),
      queue: [], ball: null, oldBalls: [], slots: [], cup: { x: new S.Val(D3.cup0, 9), w: new S.Val(D3.segs[seg].cup, 8), locked: false, t0: -9, vis: new S.Val(0, 8, 0.6), snapFlag: null, aim: D3.cup0, judge: null, idx: -1 },
      marksKey: null,
      flags: [], rv: null, ghosts: [], prog: new FX.Progress(D3.need, D3.segs.length),
      phase: 'idle', state: 'play', events: [], replay: null, over: false, overT0: -9, keyDir: 0, played: 0, rid: 0,
    };
    st.lineVis.to(1, 0.45);
    st.cup.vis.to(1, 0.9);
    beginSeg(true);
  }
  function beginSeg(first) {
    const sg = sgNow();
    st.prog.reset(D3.need); st.prog.seg = st.seg;
    st.queue = sg.judge ? judgeQueue(sg, false) : sg.balls.map(b => ({ ...b }));
    st.slots.forEach(b => { b.vis.to(0); st.oldBalls.push(b); }); st.slots = [];
    st.cup.w.to(sg.cup);
    st.phase = 'idle';
    refillSlots(first ? 1.1 : 0.4);
    later(first ? 1.6 : 0.9, nextBall);
  }
  let bid = 0;
  function mkBall(b) {
    return { id: ++bid, b, x: new S.Vec(-120, QY, 9), r: new S.Val(38, 9), vis: new S.Val(0, 9, 0.6), t0: -9, sq: -9, dots: 3, state: 'queue', part: 0 };
  }
  // 判断关：每组带着自己的旗和线长；三个一轮轮着来（第 1 组前三个、第 2 组前三个、第 3 组前三个，再各自后三个），
  // 一段里几组旗都见得到。第二轮起组内打乱
  function judgeQueue(sg, shuffle) {
    const per = sg.groups.map((g, gi) => {
      const bs = g.balls.map(b => ({ ...b, range: g.range, marks: g.marks, grp: gi }));
      if (shuffle) for (let i = bs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bs[i], bs[j]] = [bs[j], bs[i]]; }
      return bs;
    });
    const out = [];
    for (let k = 0; per.some(bs => k < bs.length); k += 3) per.forEach(bs => out.push(...bs.slice(k, k + 3)));
    return out;
  }
  // 这一段已经出现过的值：线上的旗、正在跳的球、排着的球（去重段用）
  function takenVals() {
    const out = st.flags.filter(f => f.vis.target > 0 && !f.mark).map(f => f.v);
    if (st.ball) out.push(R.G3.value(st.ball.b));
    for (const b of st.slots) out.push(R.G3.value(b.b));
    return out;
  }
  function takeNext() {
    const sg = sgNow();
    if (!sg.dedupe) { if (!st.queue.length) refillQueue(); return st.queue.shift(); }
    for (let guard = 0; guard < 3; guard++) {
      const taken = takenVals();
      while (st.queue.length) {
        const b = st.queue.shift();
        if (!taken.some(v => R.eq(v, R.G3.value(b)))) return b;
        event('skipSeen', { b });
      }
      refillQueue();
    }
    return R.G3.gen(sg, takenVals()) || { v: [1, 2], range: 1 };
  }
  function refillSlots(d = 0) {
    while (st.slots.length < 2) {
      const b = mkBall(takeNext());
      const i = st.slots.length;
      b.x.snap([slotX(i), QY]); b.vis.to(1, d + i * 0.08);
      st.slots.push(b);
    }
    st.slots.forEach((b, i) => b.x.to([slotX(i), QY]));
  }
  // 加法球是两只连着的小球，占的位置宽一些
  function slotX(i) { let x = 100; for (let j = 0; j < i; j++) x += st.slots[j] && st.slots[j].b.sum ? 150 : 96; if (st.slots[i] && st.slots[i].b.sum) x += 26; return x; }
  function refillQueue() {
    const sg = sgNow();
    if (sg.judge) { st.queue.push(...judgeQueue(sg, true)); return; }
    let pool = sg.balls.slice();
    // 去重段：球单里线上还没有的；都有了就现算一个
    if (sg.dedupe) {
      const taken = takenVals();
      pool = pool.filter(b => !taken.some(v => R.eq(v, R.G3.value(b))));
      if (!pool.length) { const g = R.G3.gen(sg, taken); if (g) { st.queue.push(g); event('gen', { b: g }); } return; }
    }
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    st.queue.push(...pool.map(b => ({ ...b })));
  }
  // 判断关：换一组旗。旧的旗收回线上，新的从线上长出来（整数那几面就是线上的 0、1、2，不另插旗）
  function setMarks(b) {
    const key = JSON.stringify(b.marks);
    if (key === st.marksKey) return;
    st.marksKey = key;
    st.flags.filter(f => f.mark).forEach(f => { f.vis.to(0); f.dying = true; });
    later(0.5, () => { st.flags = st.flags.filter(f => !f.dying); st.lastLayout = null; });
    b.marks.forEach((m, i) => {
      if (m[1] === 1) return;
      const f = { v: R.red(m), names: [m.slice()], yellow: false, mark: true, t0: now() + 0.35 + i * 0.08, vis: new S.Val(0, 9, 0.6), born: now() + 100 + i };
      f.vis.to(1, 0.3 + i * 0.08);
      st.flags.push(f);
    });
    later(0.3, () => SFX.da(9));
    event('marks', { marks: b.marks });
  }
  function nextBall() {
    if (st.state === 'over') return;
    if (st.ball) st.oldBalls.push(st.ball);
    const ball = st.slots.shift();
    refillSlots(0.3);
    st.ball = ball;
    const b = ball.b, sg = sgNow();
    // 线伸到几、1 在哪：每个球自己带着
    const range = b.range || 1, unit = b.unit || D3.span / range;
    st.unit.w = st.lineEnd.w = sg.fast ? 9 : 5.5;
    if (range !== st.range || Math.abs(unit - st.unit.target) > 0.5) { st.range = range; st.unit.to(unit); st.lineEnd.to(X0 + range * unit); event('line', { range, unit }); }
    ball.state = 'roll'; ball.r.to(BR); ball.x.to([X0, LY - BR]);
    ball.dots = 3;
    st.phase = 'roll'; st.cup.locked = false;
    if (sg.judge) {
      setMarks(b);
      const was = st.cup.judge ? st.cup.judge.ask : null;
      st.cup.judge = { ask: b.ask, marks: b.marks };
      if (was !== b.ask) { st.cup.t0 = now(); later(0.2, () => SFX.da(12)); }
      setCup(st.cup.aim, true);
    } else if (st.cup.judge) { st.cup.judge = null; st.cup.idx = -1; st.cup.w.to(sg.cup); }
    st.played++;
    event('ball', { b, fast: !!sg.fast });
    later(sg.fast ? 0.4 : 0.75, () => { if (st.ball === ball) beats(sg.beat); });
  }
  function beats(P) {
    const ball = st.ball;
    if (ball.jumped) return;
    st.phase = 'beat'; ball.state = 'beat'; ball.tb = now(); ball.P = P;
    for (let k = 1; k <= 3; k++) later(P * k, () => {
      if (st.ball !== ball || ball.jumped || st.state !== 'play') return;
      ball.dots = 3 - k; ball.sq = now(); SFX.peng(); event('beat', { k });
      if (k === 3) lock('beat');
    });
  }
  // 第 3 段起：杯子放好了就点球，它立刻起跳（三拍只是「最晚到这儿」）
  function jumpNow() {
    const ball = st.ball;
    if (!ball || !sgNow().fast || st.phase !== 'beat' || ball.jumped || st.state !== 'play') return false;
    ball.dots = 0; ball.sq = now();
    event('tapBall');
    lock('tap');
    return true;
  }
  function lock(why) {
    const ball = st.ball;
    ball.jumped = true;
    st.cup.locked = true; st.cup.t0 = now(); st.keyDir = 0;
    SFX.ka(); event('lock', { cupX: st.cup.x.target, why });
    ball.state = 'wait';
    // 接没接住在这一刻已经定了（落点由数算出）：第 3 段起接住了就快放，没接住慢放
    const fast = !!sgNow().fast && caughtNow(ball.b);
    later(fast ? 0.08 : 0.25, () => cut(fast));
  }
  // 接没接住：判断关看杯子张的那一格是不是球的值落的那一格（整数交叉相乘）；别的段看落点在不在杯口里
  function caughtNow(b) {
    const v = R.G3.value(b);
    if (st.cup.judge) return st.cup.idx >= 0 && R.G3.region(st.cup.judge.marks, v, st.cup.judge.ask) === st.cup.idx;
    return R.G3.caught(xOfT(v), st.cup.x.target, st.cup.w.target);
  }
  // 一次揭晓里的东西都放在 rv 里；收的时候整组挪进 ghosts 淡掉，不和下一次的叠在一起
  function cut(fast) {
    const ball = st.ball, sg = sgNow(), plan = R.G3.plan(ball.b, sg);
    st.phase = 'cut';
    const rv = st.rv = { id: ++st.rid, fast, plan, ticks: [], hops: [], nums: [], groups: [], strip: null, mark: null, one: null, measure: null, t0: now() };
    event('cut', { fast, kind: plan.kind });
    if (plan.kind === 'div') {
      // 除号球：线上方浮出 a 整块，平均切成 b 份
      rv.strip = { a: plan.strip, b: plan.cuts, vis: new S.Val(0, 8, 0.6), cuts: [], t0: now() };
      rv.strip.vis.to(1);
      const n = plan.cuts, dt = fast ? 0.07 : 0.22, t0 = fast ? 0.15 : 0.45;
      for (let j = 1; j < n; j++) later(t0 + j * dt, () => { if (st.rv !== rv) return; rv.strip.cuts.push({ j, t0: now() }); rv.ticks.push({ v: [plan.strip * j, n], t0: now(), vis: new S.Val(1, 6) }); if (!fast || j === 1) SFX.ca(); event('ca'); });
      later(t0 + n * dt + (fast ? 0.05 : 0.2), () => squat(rv));
      return;
    }
    // 切哪些刻度：每一格都切，或者只切落点所在的那一格（大假分数、加法球）
    const n = plan.cuts, list = [];
    if (plan.cells) { for (const cl of plan.cells) for (let k = 1; k < n; k++) list.push(cl * n + k); }
    else for (let k = 1; k < n * st.range; k++) list.push(k);
    const dt = fast ? 0 : S.clamp(1.0 / Math.max(1, list.length), 0.05, 0.16);
    list.forEach((k, i) => later((fast ? 0.04 : 0) + i * dt, () => {
      if (st.rv !== rv) return;
      rv.ticks.push({ v: [k, n], t0: now(), vis: new S.Val(1, 6), merge: new S.Val(0, 9) });
      if (!fast || i === 0) { SFX.ca(0, k % n === 0 ? 0.6 : 1); event('ca'); }
    }));
    let t = (fast ? 0.12 : list.length * dt + 0.2);
    // 没约分的球：细刻度每 g 道并成一道粗的（嚓、嚓、嚓）
    if (plan.merge) {
      const g = plan.merge, ng = Math.round(n * st.range / g);
      for (let j = 0; j < ng; j++) later(t + j * (fast ? 0.06 : 0.2), () => {
        if (st.rv !== rv) return;
        rv.groups.push({ a: [j * g, n], b: [(j + 1) * g, n], g, t0: now() });
        for (const tk of rv.ticks) { const kk = tk.v[0]; if (kk > j * g && kk <= (j + 1) * g) tk.merge.to(kk % g === 0 ? 1 : -1); }
        if (j < 3) { SFX.ca(0, 0.8); event('ca'); }
      });
      t += ng * (fast ? 0.06 : 0.2) + (fast ? 0.05 : 0.3);
    }
    later(t + (fast ? 0 : 0.05), () => squat(rv));
  }
  function squat(rv) {
    if (st.rv !== rv) return;
    st.phase = 'squat'; st.ball.sq = now(); st.ball.state = 'squat';
    later(rv.fast ? 0.08 : 0.3, () => hop(rv, 0));
  }
  function hop(rv, i) {
    if (st.rv !== rv) return;
    const ball = st.ball, plan = rv.plan, [from, to] = plan.hops[i], nh = plan.hops.length;
    const xa = xOf(from), xb = xOf(to), len = Math.abs(xb - xa);
    const dur = rv.fast ? S.clamp(0.55 / nh, 0.08, 0.22) : S.clamp(0.3 + len / 2200, 0.34, 0.62);
    const h = rv.fast ? S.clamp(len * 0.4, 40, 160) : S.clamp(len * 0.55, 70, 230);
    st.phase = 'hop'; ball.state = 'hop';
    ball.hop = { xa, xb, h, t0: now(), dur, i, from, to };
    rv.hops.push({ from, to, h, i });
    // 加法球的第二跳：上方一段灰色量线标出「整整 1」有多长
    if (plan.kind === 'sum' && i === 1) rv.one = { from, t0: now() };
    if (plan.counts) later(dur * 0.5, () => { if (st.rv === rv) rv.nums.push({ x: [from[0] * to[1] + to[0] * from[1], 2 * from[1] * to[1]], n: plan.counts[i], h, t0: now() }); });
    later(dur, () => {
      if (st.rv !== rv) return;
      ball.sq = now();
      const integer = R.red(to)[1] === 1;
      if (integer && to[0] > 0) { SFX.dang(-3); event('dang'); }
      else { SFX.dong(3 + Math.min(i, 12), 0, rv.fast ? 0.75 : 1); event('dong', { i }); }
      // 加法球：第一跳落地，留一个小点和小签；后一个球从这儿接着跳
      if (plan.kind === 'sum' && i === 0) { rv.mark = { v: to, name: ball.b.sum[0].slice(), t0: now() }; ball.part = 1; ball.splitT0 = now(); }
      const gap = plan.kind === 'sum' && i === 0 ? (rv.fast ? 0.1 : sgNow().beat * 0.5) : (rv.fast ? 0.01 : 0.06);
      if (i < nh - 1) later(gap, () => hop(rv, i + 1));
      else { ball.hop = null; ball.x.snap([xb, LY - BR]); result(rv); }
    });
  }
  function result(rv) {
    const ball = st.ball, b = ball.b, val = R.G3.value(b);
    const landX = xOfT(val), cupX = st.cup.x.target, judge = !!sgNow().judge;
    const ok = caughtNow(b), bull = !judge && R.G3.bull(landX, cupX);
    st.phase = 'result';
    const name = R.G3.name(b);
    let f = judge ? null : st.flags.find(q => R.eq(q.v, val) && !q.mark);
    let twin = false;
    if (judge) { /* 判断关：线上只留这一组写好的数，落下的球不插旗 */ }
    else if (!f) { f = { v: R.red(val), names: [name], yellow: ok, t0: now() + 0.35, vis: new S.Val(0, 9, 0.6), born: now() }; f.vis.to(1, rv.fast ? 0.15 : 0.3); st.flags.push(f); }
    else {
      const same = f.names.some(q => JSON.stringify(q) === JSON.stringify(name));
      if (!same) { f.names.push(name); if (f.names.length > 3) f.names.splice(1, 1); twin = true; }
      if (ok) f.yellow = true;
      f.t0 = now() + 0.3; f.born = now();
    }
    event(ok ? 'catch' : 'miss', { b, landX, cupX, bull, twin, fast: rv.fast });
    if (ok) {
      st.cup.t0 = now(); ball.inCup = true; ball.x.to([landX, LY - BR + 22]);
      if (twin) SFX.dingding(13); else SFX.ding(13);
      FX.burst(landX, LY - 40, { r0: 50, r1: 110, n: 12 });
      if (bull) { FX.burst(landX, LY - 40, { r0: 90, r1: 160, n: 16, delay: 0.12, len: 20, w: 4 }); FX.sparkle(landX, LY - 80, { n: 8, r: 120 }); }
      const to = st.prog.claim();
      const last = st.prog.k + st.prog.pending >= D3.need;      // 这一颗凑满了这一段：下一个球等换段以后再来
      FX.flyStar([landX, LY - 90], to, () => { st.prog.land(); SFX.ding(12 + st.prog.k); event('star'); checkSegEnd(); }, { delay: rv.fast ? 0.3 : 0.45 });
      later(0.4, () => ball.vis.to(0));
      if (rv.fast) {
        // 快：落点长旗的同时，下一个球已经在滚进来
        later(0.55, () => fadeReveal(rv));
        if (!last) later(0.45, () => { if (st.state === 'play') nextBall(); });
      } else {
        later(1.4, () => fadeReveal(rv));
        if (!last) later(2.1, () => { if (st.state === 'play') nextBall(); });
      }
    } else {
      SFX.pu();
      if (twin) SFX.dingding(11, 0.35);
      rv.measure = { a: cupX, b: landX, t0: now(), vis: new S.Val(0, 8) }; rv.measure.vis.to(1);
      if (!judge) later(0.7, () => { st.cup.x.to(landX); SFX.da(6); });
      else later(0.7, () => { setCupToVal(val); SFX.da(6); });
      later(0.6, () => ball.vis.to(0));
      // 去重段：没接住的也不再来（线上已经有它的旗了）。判断关：隔两个再来一次（这一关允许重复）
      if (!sgNow().dedupe) st.queue.splice(0, 0, { ...b });
      later(3.0, () => fadeReveal(rv));
      later(3.8, () => { if (st.state === 'play') nextBall(); });
    }
  }
  function fadeReveal(rv) {
    if (!rv || rv.gone) return;
    rv.gone = true;
    if (st.rv === rv) st.rv = null;
    rv.fadeT0 = now();
    st.ghosts.push(rv);
    later(0.6, () => { const i = st.ghosts.indexOf(rv); if (i >= 0) st.ghosts.splice(i, 1); });
  }
  function checkSegEnd() {
    if (!st.prog.full || st.state === 'segEnd' || st.state === 'over') return;
    st.state = 'segEnd';
    event('segEnd');
    // 线上的旗子从左到右依次弹一下，像扫过一把尺
    const fl = st.flags.slice().sort((a, b) => R.cmp(a.v, b.v));
    fl.forEach((f, i) => { f.t0 = now() + 0.5 + i * 0.1; });
    fl.slice(0, 12).forEach((f, i) => SFX.ding(6 + i, 0.5 + i * 0.1, 0.6));
    later(0.5 + Math.min(fl.length, 20) * 0.1 + 0.8, () => {
      if (st.rv) fadeReveal(st.rv);
      if (st.seg >= D3.segs.length - 1) { gameOver(); return; }
      // 清空这一段的旗：从右往左一面一面收回线上（签子缩回、杆缩短、圆点淡掉），收完再开下一段
      const gone = st.flags.slice().sort((a, b) => R.cmp(b.v, a.v));
      st.clearing = true; st.cup.snapFlag = null;
      gone.forEach((f, i) => f.vis.to(0, i * 0.05));
      event('clearFlags', { n: gone.length });
      const tc = gone.length * 0.05 + 0.5;
      later(tc, () => {
        st.flags = st.flags.filter(f => !gone.includes(f));
        st.clearing = false; st.lastLayout = null;
        event('flagsCleared', { left: st.flags.length });
        st.seg++; st.state = 'play';
        // 已经滚进来、还没起跳的球收回队里，换到下一段
        if (st.ball && !st.ball.jumped) { st.ball.vis.to(0); st.oldBalls.push(st.ball); st.ball = null; }
        beginSeg(false);
      });
    });
  }
  function gameOver() {
    st.state = 'over'; st.over = true; st.overT0 = now(); st.prog.seg = D3.segs.length; st.phase = 'over';
    event('over');
    if (st.ball && !st.ball.jumped) st.ball.vis.to(0);
    st.replay = new S.Btn({ x: 960, y: 470, w: 120, h: 120, fill: 'yellow', icon: drawReplayIcon, on: () => start(0) });
    st.replay.show(true, 0.9);
    st.slots.forEach(b => b.vis.to(0));
    later(0.2, () => { FX.burst(960, 300, { r0: 60, r1: 150, n: 18, dur: 0.9 }); SFX.ding(15); SFX.ding(17, 0.15); SFX.ding(19, 0.3); });
  }
  function drawReplayIcon(c) {
    const pts = [];
    for (let i = 0; i <= 30; i++) { const a = -Math.PI * 0.35 + i / 30 * Math.PI * 1.55; pts.push([Math.cos(a) * 26, Math.sin(a) * 26]); }
    I.arrow(c, pts, 'ink', 6, 3, 15);
  }

  // ---------------------------------------------------------------- 每帧
  function update(dt) {
    for (let i = timers.length - 1; i >= 0; i--) if (now() >= timers[i].at) { const t = timers.splice(i, 1)[0]; t.fn(); }
    if (st.keyDir && !st.cup.locked) st.touched = true;
    if (st.keyDir && !st.cup.locked) setCup((st.cup.judge ? st.cup.aim : st.cup.x.target) + st.keyDir * 520 * dt, false);
    st.cup.x.to(S.clamp(st.cup.x.target, X0 - 40, lineEnd() + 40));
    st.oldBalls = st.oldBalls.filter(b => b.vis.x > 0.01 || b.vis.target > 0);
  }
  function setCup(x, force) {
    if (st.cup.locked && !force) return;
    x = S.clamp(x, X0 - 40, lineEnd() + 40);
    st.cup.aim = x;
    if (st.cup.judge) { setRegion(x); return; }
    // 经过已有的旗子时轻轻吸一下
    let snapF = null;
    for (const f of st.flags) { if (f.vis.target <= 0) continue; const fx = xOf(f.v); if (fx <= lineEnd() + 2 && Math.abs(fx - x) < 16) { snapF = f; x = fx; break; } }
    if (snapF !== st.cup.snapFlag) { if (snapF) { SFX.da(11); event('snapFlag'); snapF.t0 = now(); } st.cup.snapFlag = snapF; }
    st.cup.x.to(x);
  }

  // 判断关：手指在哪儿，杯子就张在哪一格（between：两面旗之间；near：离手指最近的那面旗，管到左右两旗的正中间）
  function setRegion(x) {
    const J = st.cup.judge, ms = J.marks;
    let idx = 0;
    if (J.ask === 'between') { for (let k = 0; k + 1 < ms.length; k++) if (x >= xOfT(ms[k])) idx = k; }
    else { let bd = 1e9; ms.forEach((m, k) => { const d = Math.abs(xOfT(m) - x); if (d < bd) { bd = d; idx = k; } }); }
    const [a, b] = R.G3.regionEnds(ms, idx, J.ask), xa = xOfT(a), xb = xOfT(b);
    if (idx !== st.cup.idx) { if (st.cup.idx >= 0) { SFX.da(11); event('region', { idx }); } st.cup.idx = idx; }
    st.cup.x.to((xa + xb) / 2); st.cup.w.to(Math.max(46, xb - xa));
  }
  // 没接住：杯子挪到球真正落的那一格
  function setCupToVal(v) {
    const J = st.cup.judge, idx = R.G3.region(J.marks, v, J.ask);
    if (idx < 0) return;
    const [a, b] = R.G3.regionEnds(J.marks, idx, J.ask);
    st.cup.x.to((xOfT(a) + xOfT(b)) / 2); st.cup.w.to(Math.max(46, xOfT(b) - xOfT(a)));
  }

  // ---------------------------------------------------------------- 画
  function ballFace(c, r, v) {
    const pts = I.ellPts(0, 0, r, r), p = I.polyPath(pts);
    S.shadow(c, p, 1);
    c.fillStyle = I.col('paper'); c.fill(p);
    I.drawStroke(c, I.stroke(I.closed(pts), 3.4, 7), 'ink');
    const big = Math.max(String(v[0]).length, String(v[1]).length) >= 2;
    FX.drawItem(c, v, 0, 0, r * (big ? 0.46 : 0.58));
  }
  function drawBall(c, ball) {
    const v = Math.max(0, ball.vis.x);
    if (v < 0.01) return;
    let [x, y] = ball.x.p;
    const r = ball.r.x;
    if (ball.state === 'beat') {
      const k = ((now() - ball.tb) / ball.P) % 1;
      y -= 34 * Math.sin(Math.PI * k) * (now() - ball.tb < ball.P * 3 ? 1 : 0);
    }
    if (ball.hop) {
      const hp = ball.hop, k = I.clamp01((now() - hp.t0) / hp.dur);
      x = I.lerp(hp.xa, hp.xb, k); y = LY - BR - hp.h * 4 * k * (1 - k);
    }
    const [sx, sy] = I.squash((now() - ball.sq) / 0.4, 0.2);
    const b = ball.b;
    c.save(); c.translate(x, y + r); c.scale(v * sx, v * sy); c.translate(0, -r);
    if (b.sum && ball.part === 0) {
      // 加法球：两只连着的球，前一个先跳，后一个从它的落点接着跳
      const rr = r * 0.82;
      c.save(); c.translate(-rr * 1.08, 0); ballFace(c, rr, b.sum[0]); c.restore();
      c.save(); c.translate(rr * 1.08, 0); ballFace(c, rr, b.sum[1]); c.restore();
      c.fillStyle = I.col('paper'); c.beginPath(); c.arc(0, 0, rr * 0.36, 0, Math.PI * 2); c.fill();
      I.drawStroke(c, I.stroke(I.closed(I.ellPts(0, 0, rr * 0.36, rr * 0.36)), 2.4, 9), 'ink');
      S.text(c, '+', 0, 2, { size: rr * 0.6, weight: 600 });
    } else if (b.sum && now() - (ball.splitT0 || -9) < 0.35) {
      // 加法球第一跳落地：前一只球缩成落点上的小点，后一只滑到正中间接着跳
      const k = I.easeOut((now() - ball.splitT0) / 0.35), rr = r * 0.82;
      c.save(); c.translate(I.lerp(rr * 1.08, 0, k), 0); const z = I.lerp(rr, r, k) / r; c.scale(z, z); ballFace(c, r, b.sum[1]); c.restore();
      c.save(); c.translate(I.lerp(-rr * 1.08, 0, k), I.lerp(0, r - 9, k)); c.scale(I.lerp(1, 9 / rr, k), I.lerp(1, 9 / rr, k));
      c.globalAlpha *= 1 - I.smooth((k - 0.6) / 0.4); ballFace(c, rr, b.sum[0]); c.restore();
    } else if (b.sum) ballFace(c, r, b.sum[1]);
    else if (b.div) {
      const pts = I.ellPts(0, 0, r, r), p = I.polyPath(pts);
      S.shadow(c, p, ball.state === 'queue' ? 0.6 : 1);
      c.fillStyle = I.col('paper'); c.fill(p);
      I.drawStroke(c, I.stroke(I.closed(pts), 3.4, 7), 'ink');
      S.text(c, `${b.div[0]}÷${b.div[1]}`, 0, 3, { size: r * 0.52 });
    } else ballFace(c, r, b.v);
    c.restore();
    // 头顶三个小圆点：拍一下灭一个
    if (ball === st.ball && (ball.state === 'roll' || ball.state === 'beat' || ball.state === 'wait')) {
      for (let i = 0; i < 3; i++) {
        const on = i >= 3 - ball.dots, dx = (i - 1) * 32, dy = ball.x.y - BR - 52;
        if (on) { c.fillStyle = I.col('pink'); c.beginPath(); c.arc(ball.x.x + dx, dy, 10, 0, Math.PI * 2); c.fill(); I.drawStroke(c, I.stroke(I.closed(I.ellPts(ball.x.x + dx, dy, 10, 10)), 2.4, i), 'ink'); }
        else { c.fillStyle = I.mix('ink', 'bg', 0.55); c.beginPath(); c.arc(ball.x.x + dx, dy, 4.5, 0, Math.PI * 2); c.fill(); }
      }
      // 第 3 段起还没点过球：球边上一只小手绘箭头指着它（点它就跳），一碰就收
      if (sgNow().fast && ball.state === 'beat' && !st.tapped) {
        const b2 = Math.sin(now() * 6) * 5, col = I.mix('ink', 'bg', 0.45);
        I.arrow(c, [[ball.x.x + 120 + b2, ball.x.y - 90 - b2], [ball.x.x + 62 + b2, ball.x.y - 40 - b2]], col, 4, 65, 13);
      }
    }
  }
  function drawLine(c) {
    const vis = st.lineVis.x;
    if (vis < 0.01) return;
    const end = lineEnd(), xL = X0 - 70, xR = I.lerp(X0, end + 70, vis);
    I.line(c, [[xL, LY], [xR, LY]], 'ink', 3.6, 3);
    // 整数刻度：干净的小墨条，位置由数算
    for (let k = 0; k <= MAXK; k++) {
      const x = X0 + k * st.unit.x;
      const a = k === 0 ? vis : I.clamp01(1 - (x - end - 6) / 90) * vis;
      if (a < 0.02 || x > 1900) continue;
      c.save(); c.globalAlpha *= a;
      c.fillStyle = I.col('ink'); c.fillRect(x - 3, LY - 34, 6, 68);
      c.restore();
    }
  }
  // 整数的数字最后画，垫一块底色，旗杆从它后面过去也看得清
  function drawIntLabels(c) {
    const vis = st.lineVis.x, end = lineEnd();
    for (let k = 0; k <= MAXK; k++) {
      const x = X0 + k * st.unit.x;
      const a = k === 0 ? vis : I.clamp01(1 - (x - end - 6) / 90) * vis;
      if (a < 0.02 || x > 1900) continue;
      c.save(); c.globalAlpha *= a;
      c.fillStyle = I.col('bg'); c.fill(I.polyPath(I.rrectPts(x - 22, LY + 46, 44, 60, 12)));
      S.text(c, String(k), x, LY + 76, { size: 58 });
      c.restore();
    }
  }
  function drawReveal(c, rv, alpha) {
    if (alpha < 0.01) return;
    c.save(); c.globalAlpha *= alpha;
    for (const t of rv.ticks) {
      const a = Math.max(0, t.vis.x);
      if (a < 0.01) continue;
      const x = xOf(t.v), k = I.backOut(I.clamp01((now() - t.t0) / 0.25));
      // 并组：粗的那道变高变粗，其余的缩成细短的
      const mg = t.merge ? t.merge.x : 0, hh = 22 * k * (mg > 0 ? 1 + 0.5 * mg : 1 + 0.45 * mg), ww = mg > 0 ? 5 + 3 * mg : 5 + 2 * mg;
      c.save(); c.globalAlpha *= a * (mg < 0 ? 1 + 0.4 * mg : 1);
      c.fillStyle = I.col('cobalt'); c.fillRect(x - ww / 2, LY - hh, ww, 2 * hh);
      c.restore();
    }
    // 并组的括号：每 g 小份一组，上面写「g 份」
    for (const gr of rv.groups) {
      const xa = xOf(gr.a), xb = xOf(gr.b), k = I.clamp01((now() - gr.t0) / 0.25), y = LY - 52;
      if (xb > lineEnd() + 4) continue;
      c.save(); c.globalAlpha *= k;
      I.line(c, [[xa + 6, y + 14], [xa + 6, y], [xb - 6, y], [xb - 6, y + 14]], 'cobalt', 2.6, 30 + gr.a[0]);
      if (xb - xa > 96) S.pill(c, `${gr.g} 份`, (xa + xb) / 2, y, { size: 22, fill: 'ice', seed: 31 });
      c.restore();
    }
    // 除号球的长条
    const sp = rv.strip;
    if (sp) {
      const a = Math.max(0, sp.vis.x);
      if (a > 0.01) {
        c.save(); c.globalAlpha *= Math.min(1, a);
        const cols = ['ice', 'foam', 'mist'];
        for (let k = 0; k < sp.a; k++) {
          const xa = xOf([k, 1]), xb = xOf([k + 1, 1]);
          const pts = I.rrectPts(xa + 2, 400, xb - xa - 4, 58 * a, 10), p = I.polyPath(pts);
          S.shadow(c, p, 0.6); c.fillStyle = I.col(cols[k % 3]); c.fill(p); I.drawStroke(c, I.stroke(I.closed(pts), 3, 50 + k), 'ink');
        }
        for (const ct of sp.cuts) {
          const x = xOf([sp.a * ct.j, sp.b]), k = I.clamp01((now() - ct.t0) / 0.3);
          I.dashed(c, [[x, 388], [x, I.lerp(388, LY - 24, k)]], 'cobalt', 2.6, 9, 7, ct.j);
        }
        if (sp.cuts.length >= sp.b - 1) {
          for (let j = 0; j < sp.b; j++) {
            const x = xOf([sp.a * (2 * j + 1), 2 * sp.b]);
            c.fillStyle = I.col('sky'); c.beginPath(); c.arc(x, 364, 19, 0, Math.PI * 2); c.fill();
            I.drawStroke(c, I.stroke(I.closed(I.ellPts(x, 364, 19, 19)), 2.4, j), 'ink');
            S.text(c, String(j + 1), x, 366, { size: 24, weight: 600 });
          }
        }
        c.restore();
      }
    }
    // 跳过的弧（虚线）和头顶冒出的黄色数
    for (const h of rv.hops) {
      const xa = xOf(h.from), xb = xOf(h.to), pts = [];
      for (let i = 0; i <= 20; i++) { const k = i / 20; pts.push([I.lerp(xa, xb, k), LY - 4 - h.h * 4 * k * (1 - k)]); }
      I.dashed(c, pts, I.mix('ink', 'bg', 0.5), 2.2, 8, 7, h.i);
    }
    const crowd = rv.nums.length > 8;
    rv.nums.forEach((n, i) => {
      if (crowd && i < rv.nums.length - 1 && i % 2) return;
      const x = xOf(n.x), y = LY - n.h - 58, k = I.backOut(I.clamp01((now() - n.t0) / 0.3));
      const s = String(n.n), r = s.length > 1 ? 25 : 21;
      c.save(); c.translate(x, y); c.scale(k, k);
      c.fillStyle = I.col('yellow'); c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
      I.drawStroke(c, I.stroke(I.closed(I.ellPts(0, 0, r, r)), 2.6, n.n), 'ink');
      S.text(c, s, 0, 2, { size: s.length > 1 ? 24 : 28, weight: 600 });
      c.restore();
    });
    // 加法球：第一跳落地留下的小点和小签
    if (rv.mark) {
      const x = xOf(rv.mark.v), k = I.backOut(I.clamp01((now() - rv.mark.t0) / 0.3));
      c.fillStyle = I.col('paper'); c.beginPath(); c.arc(x, LY, 9 * k, 0, Math.PI * 2); c.fill();
      I.drawStroke(c, I.stroke(I.closed(I.ellPts(x, LY, 9, 9)), 2.4, 5), 'ink');
      FX.tag(c, x, LY - 120, [rv.mark.name], { size: 22, scale: k, seed: 41 });
    }
    // 「整整 1」有多长：从第一跳的落点量过去
    if (rv.one) {
      const xa = xOf(rv.one.from), xb = xa + st.unit.x, y = LY - 250, k = I.easeOut(I.clamp01((now() - rv.one.t0) / 0.3));
      const xe = I.lerp(xa, xb, k);
      const col = I.mix('ink', 'bg', 0.45);
      I.line(c, [[xa, y + 14], [xa, y], [xe, y]], col, 2.6, 44);
      if (k > 0.95) I.line(c, [[xb, y], [xb, y + 14]], col, 2.6, 45);
      if (k > 0.5) S.pill(c, '1', (xa + xb) / 2, y, { size: 24, fill: 'ice', seed: 46, minW: 40 });
    }
    // 没接住：一段虚线量出差多少
    const ms = rv.measure;
    if (ms) {
      const a = Math.max(0, ms.vis.x);
      const y = LY + 44, xa = ms.a, xb = I.lerp(ms.a, ms.b, a);
      if (Math.abs(xb - xa) > 4) {
        c.fillStyle = I.col('ink'); c.fillRect(xa - 1.5, y - 12, 3, 24);
        I.dashed(c, [[xa, y], [xb, y]], 'ink', 2.6, 9, 6, 4);
        const d = Math.sign(xb - xa);
        c.fill(I.polyPath([[xb + d * 4, y], [xb - d * 12, y - 9], [xb - d * 12, y + 9]]));
      }
    }
    c.restore();
  }
  function flagLayout() {
    const end = lineEnd();
    const list = st.flags.filter(f => Math.max(0, f.vis.x) > 0.01).map(f => {
      const x = xOf(f.v), [w] = FX.tagSize(f.names, 24);
      return { f, x, w, a: Math.max(0, f.vis.x) * I.clamp01(1 - (x - end - 4) / 40) };
    }).filter(o => o.a > 0.01);
    const prio = o => o.f.born + (o.f.names.length > 1 ? 30 : 0);   // 有好几个名字的旗多留一会儿
    list.sort((p, q) => prio(q) - prio(p));
    // 新插的旗优先摆；一面旗的签子既不能压住别的签子，它的杆也不能穿过别的签子。摆不下就只留线上的小圆点和一小截杆（旗还在，不是撤掉）
    const placed = [];
    for (let k = 0; k <= MAXK; k++) { const x = X0 + k * st.unit.x; if (x <= end + 6) placed.push({ x, w: 50, level: 0, num: true }); }
    for (const o of list) {
      o.level = -1;
      // 签子不出画面
      const lo = 40 + o.w / 2, hi = 1880 - o.w / 2;
      o.tx = S.clamp(o.x, lo, hi);
      for (let L = 0; L < 3; L++) {
        const clash = placed.some(q =>
          (q.level === L && Math.abs((q.tx || q.x) - o.tx) < (q.w + o.w) / 2 + 6) ||
          (q.level < L && !q.num && Math.abs(o.x - (q.tx || q.x)) < q.w / 2 + 5) ||
          (q.level > L && Math.abs(q.x - o.tx) < o.w / 2 + 5));
        if (!clash) { o.level = L; placed.push(o); break; }
      }
    }
    return list;
  }
  function drawFlags(c) {
    // 收旗的时候签子不重新排（不然剩下的签子会跳位），只跟着各自的 vis 缩回去
    const list = st.clearing && st.lastLayout ? st.lastLayout : flagLayout();
    if (!st.clearing) st.lastLayout = list;
    for (const o of list) {
      const { f, x } = o;
      const a = st.clearing ? Math.max(0, f.vis.x) * I.clamp01(1 - (x - lineEnd() - 4) / 40) : o.a;
      if (a < 0.01) continue;
      c.save(); c.globalAlpha *= a;
      const ty = o.level < 0 ? LY + 40 : 888 + o.level * 76;
      c.fillStyle = I.col('ink'); c.fillRect(x - 1.5, LY, 3, (o.level < 0 ? 26 : ty - LY - 30) * Math.min(1, f.vis.x));
      c.fillStyle = I.col(f.mark ? 'sky' : f.yellow ? 'yellow' : 'paper');
      const dr = 7 * Math.min(1, Math.max(0, f.vis.x));
      c.beginPath(); c.arc(x, LY, dr, 0, Math.PI * 2); c.fill();
      if (dr > 1) I.drawStroke(c, I.stroke(I.closed(I.ellPts(x, LY, 7, 7)), 2.2, 3), 'ink');
      if (o.level >= 0) {
        const [sx, sy] = I.squash((now() - f.t0) / 0.5, 0.18);
        FX.tag(c, o.tx, ty, f.names, { size: 24, fill: f.mark ? 'ice' : f.yellow ? 'cream' : 'paper', scale: Math.max(0, f.vis.x), sx, sy, seed: 60 + f.v[1], lw: 2.4, sh: 0.5 });
      }
      c.restore();
    }
  }
  function drawCup(c) {
    const cp = st.cup, v = Math.max(0, cp.vis.x);
    if (v < 0.01) return;
    const x = cp.x.x, w = cp.w.x;
    const [sx, sy] = I.squash((now() - cp.t0) / 0.45, 0.18);
    if (cp.judge) { drawJudgeCup(c, cp, x, w, v, sx, sy); return; }
    c.save(); c.translate(x, LY); c.scale(v * sx, v * sy);
    const pts = [[-w / 2, -70], [w / 2, -70], [w * 0.39, -2], [-w * 0.39, -2]], p = I.polyPath(pts);
    S.shadow(c, p, cp.locked ? 0.4 : 1);
    c.fillStyle = I.col(cp.locked ? I.mix('mint', 'green', 0.45) : 'mint'); c.fill(p);
    I.drawStroke(c, I.stroke(I.closed(pts), cp.locked ? 4.2 : 3.4, 9), 'ink');
    // 杯底小三角：「我猜在这儿」
    c.fillStyle = I.col('ink'); c.fill(I.polyPath([[0, 12], [11, 30], [-11, 30]]));
    c.restore();
    // 还没拖过：杯子两边轻轻晃两只箭头
    if (!st.touched && !cp.locked && v > 0.5) {
      const b = Math.sin(now() * 5) * 8, col = I.mix('ink', 'bg', 0.45);
      I.arrow(c, [[x - w / 2 - 30 - b, LY - 36], [x - w / 2 - 110 - b, LY - 36]], col, 4, 63, 13);
      I.arrow(c, [[x + w / 2 + 30 + b, LY - 36], [x + w / 2 + 110 + b, LY - 36]], col, 4, 64, 13);
    }
  }
  // 判断关的杯子：一只宽篮子，口沿正好张满这一格。between 两头是两根小立柱（就立在两面旗上）；near 底下一只小三角指着管的那面旗
  function drawJudgeCup(c, cp, x, w, v, sx, sy) {
    const J = cp.judge;
    c.save(); c.translate(x, LY); c.scale(v * sx, v * sy);
    const hw = w / 2, pts = [[-hw, -62], [hw, -62], [hw - 12, -2], [-hw + 12, -2]], p = I.polyPath(pts);
    S.shadow(c, p, cp.locked ? 0.4 : 1);
    c.fillStyle = I.col(cp.locked ? I.mix('mint', 'green', 0.45) : 'mint'); c.fill(p);
    I.drawStroke(c, I.stroke(I.closed(pts), cp.locked ? 4.2 : 3.4, 9), 'ink');
    if (J.ask === 'between') {
      for (const sg of [-1, 1]) { c.fillStyle = I.col('ink'); c.fillRect(sg * hw - 3, -84, 6, 84); c.beginPath(); c.arc(sg * hw, -86, 7, 0, Math.PI * 2); c.fill(); }
    } else if (cp.idx >= 0) {
      const mx = xOf(J.marks[cp.idx]) - x;
      c.fillStyle = I.col('ink'); c.fill(I.polyPath([[mx, 12], [mx + 12, 32], [mx - 12, 32]]));
      for (const sg of [-1, 1]) I.dashed(c, [[sg * hw, -78], [sg * hw, 0]], I.mix('ink', 'bg', 0.4), 2.4, 7, 6, 70 + sg);
    }
    c.restore();
    if (!st.touched && !cp.locked && v > 0.5) {
      const b = Math.sin(now() * 5) * 8, col = I.mix('ink', 'bg', 0.45);
      I.arrow(c, [[x - w / 2 - 30 - b, LY - 36], [x - w / 2 - 110 - b, LY - 36]], col, 4, 63, 13);
      I.arrow(c, [[x + w / 2 + 30 + b, LY - 36], [x + w / 2 + 110 + b, LY - 36]], col, 4, 64, 13);
    }
  }
  const DECO = [['squiggle', 84, 138, 'green'], ['dots', 1820, 128, 'lilac'], ['ring', 46, 226, 'peach'], ['tri', 1864, 226, 'pink', -30]];
  function draw(c, t) {
    FX.deco(c, t, DECO);
    st.prog.draw(c);
    const sv = st.slots.length ? Math.max(0, st.slots[0].vis.x) : 0;
    S.pill(c, '下一个', 126, 246, { size: 28, alpha: Math.min(1, sv * 1.4), scale: Math.min(1, sv) });
    drawLine(c);
    drawFlags(c);
    drawIntLabels(c);
    for (const b of st.slots) drawBall(c, b);
    // 落进杯子的球画在杯子后面，像掉进去了
    for (const b of st.oldBalls) if (b.inCup) drawBall(c, b);
    if (st.ball && st.ball.inCup) drawBall(c, st.ball);
    drawCup(c);
    for (const rv of st.ghosts) drawReveal(c, rv, 1 - I.smooth((now() - rv.fadeT0) / 0.5));
    if (st.rv) drawReveal(c, st.rv, 1);
    for (const b of st.oldBalls) if (!b.inCup) drawBall(c, b);
    if (st.ball && !st.ball.inCup) drawBall(c, st.ball);
    if (st.replay) st.replay.draw(c);
    if (st.over) { const k = I.backOut((now() - st.overT0 - 0.1) / 0.6); if (k > 0) FX.star(c, 960, 300, 70 * k, { sh: 1 }); }
    FX.draw(c);
  }

  // ---------------------------------------------------------------- 输入
  let dragging = false;
  function ballHit(x, y) {
    const b = st.ball;
    if (!b || !sgNow().fast || st.phase !== 'beat' || b.jumped) return false;
    const r = b.b.sum ? BR * 1.9 : BR;
    return Math.abs(x - b.x.x) < r + 24 && Math.abs(y - (b.x.y - 17)) < BR + 40;
  }
  function down(x, y) {
    if (st.replay && st.replay.hit(x, y)) { st.replay.press(); SFX.da(12); st.replay = null; return true; }
    if (ballHit(x, y)) { st.tapped = true; jumpNow(); return true; }
    if (y > 470 && y < 1060 && !st.cup.locked && st.state !== 'over') {
      dragging = true; st.touched = true; st.cup.x.w = 30; setCup(x); event('cupDown');
    }
    return true;
  }
  function move(x) { if (dragging) setCup(x); }
  function up() { dragging = false; st.cup.x.w = 9; }
  function key(k, isDown) {
    if (!st) return;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { const d = k === 'ArrowLeft' ? -1 : 1; if (isDown) st.keyDir = d; else if (st.keyDir === d) st.keyDir = 0; }
    else if (k === 'blur') st.keyDir = 0;
    else if (isDown && k === 'Enter' && st.replay) { st.replay.press(); st.replay = null; }
    else if (isDown && (k === ' ' || k === 'ArrowDown' || k === 'Enter')) { if (jumpNow()) st.tapped = true; }
  }
  function cursor(x, y) {
    if (st.replay && st.replay.hit(x, y)) return 'pointer';
    if (ballHit(x, y)) return 'pointer';
    if (y > 470 && y < 1060 && !st.cup.locked) return 'ew-resize';
    return 'default';
  }
  function leave() { dragging = false; if (st) st.keyDir = 0; }

  function thumb(c) {
    c.save(); c.scale(0.4, 0.4);
    const y = 130;
    I.line(c, [[-620, y], [620, y]], 'ink', 4.5, 3);
    for (const [k, x] of [[0, -540], [1, 540]]) { c.fillStyle = I.col('ink'); c.fillRect(x - 4, y - 40, 8, 80); S.text(c, String(k), x, y + 96, { size: 70 }); }
    c.fillStyle = I.col('cobalt'); for (let k = 1; k < 4; k++) c.fillRect(-540 + k * 270 - 3, y - 26, 6, 52);
    const pts = [[90, y - 84], [270, y - 84], [250, y - 3], [110, y - 3]];
    c.fillStyle = I.col('mint'); c.fill(I.polyPath(pts)); I.drawStroke(c, I.stroke(I.closed(pts), 4.5, 2), 'ink');
    const bp = I.ellPts(-540, y - 76, 72, 72);
    S.shadow(c, I.polyPath(bp), 1); c.fillStyle = I.col('paper'); c.fill(I.polyPath(bp)); I.drawStroke(c, I.stroke(I.closed(bp), 4.5, 4), 'ink');
    FX.drawItem(c, [3, 4], -540, y - 76, 42);
    for (let i = 0; i < 3; i++) { const xa = -540 + i * 270, pts2 = []; for (let j = 0; j <= 16; j++) { const k = j / 16; pts2.push([xa + 270 * k, y - 10 - 180 * 4 * k * (1 - k)]); } I.dashed(c, pts2, I.mix('ink', 'bg', 0.5), 3, 10, 8, i); }
    c.restore();
  }

  const api = { get st() { return st; }, xOf, xOfT, LY, setCup, BR, jumpNow, caughtNow, takenVals };
  const game = { id: 'g3', name: '跳到哪儿', color: 'green', segs: D3.segs.length, start, leave, thumb, cursor, down, move, up, key, update, draw, api };
  return game;
})();
SHELL.register(G3);
