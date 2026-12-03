// 三款游戏的数学和分段数值（改法页 DESIGN-REVISION.md 附录 B，新前提见 FEEDBACK 第二批）。纯数据 + 纯函数，不碰画布：浏览器和 node 自检共用。
// 分数一律是整数对 [上面的数, 下面的数]。判相等、判进带一律整数交叉相乘，不比小数；小数只用来换算像素位置。
'use strict';

const RULES = (() => {
  // ---------------------------------------------------------------- 整数分数
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const lcm = (a, b) => a / gcd(a, b) * b;
  const red = ([n, d]) => { const g = gcd(n, d) || 1; return [n / g, d / g]; };
  const eq = (p, q) => p[0] * q[1] === q[0] * p[1];          // 交叉相乘
  const cmp = (p, q) => Math.sign(p[0] * q[1] - q[0] * p[1]);  // 分母都为正
  const same = (p, q) => p[0] === q[0] && p[1] === q[1];       // 写法完全一样
  const add = (p, q) => red([p[0] * q[1] + q[0] * p[1], p[1] * q[1]]);
  const val = p => p[0] / p[1];                                // 只用于换算像素

  // 用一组块长（整数单位）能不能正好拼满 gap（可以重复用）
  const _fill = new Map();
  function fillable(gap, sizes) {
    if (gap === 0) return true;
    if (gap < 0) return false;
    const key = gap + '|' + sizes.slice().sort((a, b) => a - b).join(',');
    if (_fill.has(key)) return _fill.get(key);
    const ok = new Array(gap + 1).fill(false); ok[0] = true;
    for (let g = 1; g <= gap; g++) for (const s of sizes) if (s <= g && ok[g - s]) { ok[g] = true; break; }
    _fill.set(key, ok[gap]);
    return ok[gap];
  }
  // 把 total 拆成若干块（随机，保证能拆）；拆不出返回 null
  function compose(total, sizes, rnd = Math.random) {
    if (total === 0) return [];
    const opts = sizes.filter(s => s <= total && fillable(total - s, sizes));
    if (!opts.length) return null;
    const s = opts[Math.floor(rnd() * opts.length)];
    return [s, ...compose(total - s, sizes, rnd)];
  }

  // ================================================================ 游戏一 凑整块
  // 分数胶囊（1/d）落进单位 1 框，占这只框的 1/d。框长用整数「基本单位」：标准框 720 份
  // （720 是 2、3、4、5、6、8 的公倍数；小框 360 = 一半，1.5 倍关系时小框 480）。一份 = 框长 ÷ d，全是整数。
  // 第二轮（FEEDBACK t1781u）：一盘一盘玩。一盘 = 几只已经装了一些的框 + 左上角一排定好的胶囊；
  // 胶囊正好能把所有框都装满（生成时先定好一种放法）。每粒落下来都要挑对的空：放不下、没落进框、
  // 或放进去以后剩下的胶囊凑不满了，都退回上面重落。所以每一粒落下来都至少有一个能放的空。
  const G1 = {
    need: 6,                          // 每段 6 颗星（装满一只框一颗，金边框两颗）
    BASE: 720,
    segs: [
      // 第 1 段：两只框各按一种切法；头 3 框有格线和预览；第 3 盘起加 1/5
      { fall: 7.0, kinds: true, help: 3, all: [2, 3, 4, 5], boards: [
        { frames: [720, 720], dens: [2, 3, 4], k: [1, 2], decoy: [0, 1] },
        { frames: [720, 720], dens: [2, 3, 4], k: [1, 2], decoy: [1, 2] },
        { frames: [720, 720], dens: [2, 3, 4, 5], k: [1, 2], decoy: [1, 2] }] },
      // 第二关起（rev3，FEEDBACK t1795u、t1798u）：架子上的胶囊同时放出 2 到 3 粒（multi.n），各走一道慢慢落（multi.speed 像素/秒）；
      // 按住哪粒就把它拉进任意一只槽（框）。槽的位置和排列每盘换一种（G1.layout），不再一字排在最下面。
      // 第 2 段：两只槽；1/2、1/4、1/8 一组，1/3、1/6 一组（两只槽各分到一组）
      { fall: 6.0, groups: [[2, 4, 8], [3, 6]], all: [2, 3, 4, 6, 8], multi: { n: 2, speed: 60 }, boards: [
        { frames: [720, 720], k: [1, 3], decoy: [1, 2], max: 5 }] },
      // 第 3 段：三只槽，不一样大：小的是大的一半，或 2/3（同一粒胶囊落进去占的不一样多）
      { fall: 5.2, all: [2, 3, 4, 6], multi: { n: 3, speed: 64 }, boards: [
        { frames: [360, 720, 720], dens: [2, 3, 4, 6], k: [1, 2], decoy: [1, 3], max: 6 },
        { frames: [480, 720, 720], dens: [2, 3, 4, 6], k: [1, 2], decoy: [1, 3], max: 6 },
        { frames: [360, 480, 720], dens: [2, 3, 4, 6], k: [1, 2], decoy: [1, 3], max: 6 }] },
      // 第 4 段：一盘开始时框被接长（360→720）或截短（720→360），框里的填充不动、签子改口；胶囊按变了以后的框定
      { fall: 4.6, all: [2, 3, 4, 6], multi: { n: 2, speed: 68 }, boards: [
        { frames: [{ W0: 360, W: 720 }, { W0: 720, W: 360 }], dens: [2, 3, 4, 6], k: [1, 2], decoy: [1, 2] }] },
    ],
  };
  // 一粒 1/d 落进长 W 的框，占几个基本单位
  G1.size = (d, W) => W / d;
  G1.sizes = (dens, W) => dens.filter(d => W % d === 0).map(d => W / d);
  // 一份（s 单位）是一只框（W 单位）的几分之几
  G1.label = (s, W) => red([s, W]);
  // 框里装了这些份，签子怎么写：按最细的那一份来数。返回 { n, d, unit }（unit 为一份的单位长度）
  G1.count = (pieces, W) => {
    if (!pieces.length) return null;
    let D = 1;
    for (const s of pieces) D = lcm(D, red([s, W])[1]);
    const c = pieces.reduce((a, b) => a + b, 0);
    return { n: c * D / W, d: D, unit: W / D };
  };
  // 一粒 1/d 放得进还空着 gap 的框（长 W）吗：整除，而且一份不比空着的长
  G1.fits = (W, gap, d) => W % d === 0 && W / d <= gap;
  // 剩下这些胶囊（rack，写下面的数）能不能把每只框（{ W, gap }）都正好装满。整数，穷举（一盘最多 6 粒、3 只框）
  G1.solvable = (frames, rack) => {
    const ds = rack.slice().sort((a, b) => a - b);
    const gaps = frames.map(f => f.gap);
    const memo = new Map();
    const go = i => {
      if (i === ds.length) return gaps.every(g => g === 0);
      const key = i + '|' + gaps.join(',');
      if (memo.has(key)) return memo.get(key);
      let ok = false;
      for (let j = 0; j < frames.length && !ok; j++) {
        if (!G1.fits(frames[j].W, gaps[j], ds[i])) continue;
        // 同样长、同样空的框只试一只
        if (frames.slice(0, j).some((f, q) => f.W === frames[j].W && gaps[q] === gaps[j])) continue;
        const s = frames[j].W / ds[i];
        gaps[j] -= s; ok = go(i + 1); gaps[j] += s;
      }
      memo.set(key, ok);
      return ok;
    };
    return go(0);
  };
  // 当前这粒 1/d 落进第 i 只框会怎样（rest 是架子上还没落的胶囊）：
  //   'over' 放不下；'stuck' 放得下，但剩下的胶囊就凑不满了；'full' 正好装满这只框；'ok' 放得下
  G1.place = (frames, i, d, rest) => {
    const f = frames[i];
    if (!G1.fits(f.W, f.gap, d)) return 'over';
    const after = frames.map((q, j) => j === i ? { W: q.W, gap: q.gap - q.W / d } : q);
    if (!G1.solvable(after, rest)) return 'stuck';
    return after[i].gap === 0 ? 'full' : 'ok';
  };
  // 这粒能放进哪几只框（自检、试玩脚本用）
  G1.options = (frames, d, rest) => frames.map((f, i) => G1.place(frames, i, d, rest));

  // 第二关起槽（框）的排法（rev3）：几行高低（rows 是框顶的 y），每只框按「在这一行里靠左还是靠右」（0 到 1）摆。
  // 框的外宽 = 框长（基本单位）× P + 两边框沿；位置全由框长算出，不手摆。每盘换一种排法，和上一盘不重样。
  // 一只框占的地方 = 框本身（连左上角的「1」）+ 右上角挂的签子。任意两只框占的地方都不能叠，也不压左上角的架子；全在画面里。
  G1.GEO = { P: 0.72, RIM: 16, H: 124, rows: [528, 684, 840], xMin: 60, xMax: 1860, pad: 10, shelf: [60, 230, 560, 412] };
  G1.TEMPLATES = {
    2: { hiLo: [[0, 0.1], [2, 0.9]], loHi: [[2, 0.1], [0, 0.9]], stack: [[0, 0.5], [2, 0.5]], midLo: [[1, 0], [2, 1]], loMid: [[2, 0], [1, 1]] },
    3: { tri: [[2, 0], [0, 0.5], [2, 1]], vee: [[0, 0], [2, 0.5], [0, 1]], up: [[2, 0], [1, 0.5], [0, 1]], down: [[0, 0], [1, 0.5], [2, 1]], zig: [[0, 0], [2, 0.36], [1, 1]] },
  };
  // 每只框占的矩形：[左, 上, 右, 下]（框身连「1」一块，签子一块）
  G1.boxOf = (x0, y, W) => { const g = G1.GEO, x1 = x0 + W * g.P; return [[x0 - g.RIM, y - 34, x1 + g.RIM, y + g.H], [x1 - 100, y - 112, x1 + 24, y]]; };
  G1.clash = (a, b, pad = G1.GEO.pad) => a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;
  // Ws：每只框最长时的长（基本单位）。返回 { key, slots: [{ x0 框里面的左端, y 框顶, row }] }；排不下返回 null
  G1.layout = (Ws, prevKey = null, rnd = Math.random) => {
    const g = G1.GEO, set = G1.TEMPLATES[Ws.length];
    if (!set) return null;
    const keys = Object.keys(set);
    for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
    keys.sort((a, b) => (a === prevKey) - (b === prevKey));            // 上一盘用过的排到最后
    for (const key of keys) {
      for (let t = 0; t < 24; t++) {
        const jit = t === 23 ? 0 : 0.08;
        const slots = set[key].map(([row, h], i) => {
          const Lo = Ws[i] * g.P + 2 * g.RIM, hh = Math.max(0, Math.min(1, h + (rnd() * 2 - 1) * jit));
          const c = (g.xMin + Lo / 2) + hh * ((g.xMax - Lo / 2) - (g.xMin + Lo / 2));
          return { x0: Math.round(c - Lo / 2 + g.RIM), y: g.rows[row], row };
        });
        const boxes = slots.map((s, i) => G1.boxOf(s.x0, s.y, Ws[i]));
        let ok = boxes.every(bs => bs[0][0] >= g.xMin - 0.5 && bs[0][2] <= g.xMax + 0.5 && bs.every(b => !G1.clash(b, g.shelf, 0)));
        const hit = (p, q) => p.some(a => q.some(b => G1.clash(a, b)));
        for (let i = 0; i < boxes.length && ok; i++) for (let j = i + 1; j < boxes.length && ok; j++) if (hit(boxes[i], boxes[j])) ok = false;
        if (ok) return { key, slots };
      }
    }
    return null;
  };

  // 从 sizes 里挑 k 个（可重复）凑成 total；挑不出返回 null。随机。
  function composeK(total, sizes, k, rnd) {
    if (k === 0) return total === 0 ? [] : null;
    const opts = sizes.filter(s => s <= total);
    for (let t = opts.length; t > 0; t--) {
      const s = opts.splice(Math.floor(rnd() * opts.length), 1)[0];
      const rest = composeK(total - s, sizes, k - 1, rnd);
      if (rest) return [s, ...rest];
    }
    return null;
  }
  // 一盘：框（W0 开始的长、W 变了以后的长、已经装了的 prefill）和架子上的胶囊（按落下的先后）。
  // 生成时先给每只框定好补满它的胶囊（这就是保证有解的那一种放法），再把它们打乱排上架子。
  // 再按这一盘该有的「诱饵」数（某一粒放得进好几只框，但只有一只是对的）挑一盘。
  G1.board = (sgi, bi, rnd = Math.random, opt = {}) => {
    const sg = G1.segs[sgi], cfg = sg.boards[Math.min(bi, sg.boards.length - 1)];
    let best = null;
    for (let tries = 0; tries < 160; tries++) {
      const frames = [], plan = [];
      // 每只框用哪些胶囊：第 1 段一只框一种切法（两只框不一样），第 2 段按组，其余用这一盘的全部
      let kinds = null;
      if (sg.kinds) {
        const pool = cfg.dens.slice(), pick = [];
        for (let i = 0; i < cfg.frames.length; i++) pick.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
        if (opt.kinds) for (let i = 0; i < pick.length; i++) if (opt.kinds[i]) pick[i] = opt.kinds[i];
        kinds = pick;
      }
      let groups = null;
      if (sg.groups) {
        groups = cfg.frames.map((_, i) => i < sg.groups.length ? i : Math.floor(rnd() * sg.groups.length));
        for (let i = groups.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [groups[i], groups[j]] = [groups[j], groups[i]]; }
      }
      let bad = false;
      cfg.frames.forEach((fr, i) => {
        if (bad) return;
        const W = typeof fr === 'number' ? fr : fr.W, W0 = typeof fr === 'number' ? fr : fr.W0;
        const dens = kinds ? [kinds[i]] : groups ? sg.groups[groups[i]] : cfg.dens;
        const s0 = G1.sizes(dens, W0), s1 = G1.sizes(dens, W);
        // 已经装了的：1 到 3 份（按开始时的框长切），装的量比两种框长都小
        let pre = null;
        for (let t = 0; t < 30 && !pre; t++) {
          const n = 1 + Math.floor(rnd() * (W0 === W ? 3 : 2));
          const p = []; let c = 0;
          for (let q = 0; q < n; q++) { const s = s0[Math.floor(rnd() * s0.length)]; p.push(s); c += s; }
          if (c >= Math.min(W, W0)) continue;
          if (W0 !== W && W0 < W && c * 2 < W0) continue;      // 接长的框：装到一半以上才接长
          pre = p;
        }
        if (!pre) { bad = true; return; }
        const gap = W - pre.reduce((a, b) => a + b, 0);
        const k = cfg.k[0] + Math.floor(rnd() * (cfg.k[1] - cfg.k[0] + 1));
        const caps = composeK(gap, s1, k, rnd) || composeK(gap, s1, cfg.k[1], rnd) || composeK(gap, s1, cfg.k[0], rnd);
        if (!caps) { bad = true; return; }
        frames.push({ W, W0, pre, kind: kinds ? kinds[i] : null, group: groups ? groups[i] : null });
        for (const s of caps) plan.push({ d: W / s, frame: i });
      });
      if (bad) continue;
      if (cfg.max && plan.length > cfg.max) continue;
      for (let i = plan.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [plan[i], plan[j]] = [plan[j], plan[i]]; }
      const rack = plan.map(p => p.d);
      // 照定好的放法走一遍，数一数诱饵（这一粒放得进的框不止对的那几只）
      let st = frames.map(f => ({ W: f.W, gap: f.W - f.pre.reduce((a, b) => a + b, 0) }));
      if (!G1.solvable(st, rack)) continue;
      let decoys = 0;
      for (let t = 0; t < plan.length; t++) {
        const opts = G1.options(st, rack[t], rack.slice(t + 1));
        if (opts.some(v => v === 'stuck')) decoys++;
        st = st.map((f, j) => j === plan[t].frame ? { W: f.W, gap: f.gap - f.W / rack[t] } : f);
      }
      const want = cfg.decoy, miss = decoys < want[0] ? want[0] - decoys : decoys > want[1] ? decoys - want[1] : 0;
      const cand = { frames, rack, plan: plan.map(p => p.frame), decoys, cfg };
      if (!best || miss < best.miss) best = { ...cand, miss };
      if (miss === 0) break;
    }
    return best;
  };
  // ================================================================ 游戏二 够星星
  // 台面高度（以柱子高为 1）= 上面的数 ÷ 下面的数。先定数、再放行；对准段判相等，进区间段判进带（都用交叉相乘）。
  // 带：{ lo, hi, loOpen, hiOpen }，两头是分数。lo 为 0 时一律不含 0（台面到不了 0 才算贴地）。
  const band = (lo, hi, o = {}) => ({ lo, hi, loOpen: lo[0] === 0 || !!o.loOpen, hiOpen: !!o.hiOpen });
  const G2 = {
    need: 8,
    segs: [
      // rev3（FEEDBACK t1798u）：小旗子（闸门）给的时间开头短、后面长（wait 秒）；星星速度（speed 像素/秒）沿用 rev2 每段的速度不改，
      // 改的是小旗子插在轨道的哪儿：闸门 x = 星星出发的 x − speed × wait（G2.gateX）。
      // ruler：柱子右墙挂一把小尺，按眼下拨的下面的数画刻度（「那条线是几分之几」的辅助，只在对准段）。
      // 第 1 段 对准：先只动下面的数（上面锁 1），再只动上面的数（下面锁 4）。头两颗是演示：按一下动一下
      // 下面的数 1 到 6（第二轮：从 2 再往下拉也要真的变，1/1 就是整根柱子）
      { mode: 'aim', speed: 86, wait: 3.5, demo: 2, mR: [0, 8], dR: [1, 6], start: [1, 2], ruler: true,
        stars: [{ v: [1, 3], lockM: 1 }, { v: [1, 4], lockM: 1 }, { v: [1, 2], lockM: 1 }, { v: [1, 6], lockM: 1 }, { v: [1, 3], lockM: 1 },
          { v: [2, 4], lockD: 4 }, { v: [4, 4], lockD: 4 }, { v: [3, 4], lockD: 4 }, { v: [1, 4], lockD: 4 }, { v: [1, 4], lockM: 1 }] },
      // 第 2 段 对准：开头几颗是过渡（auto）——只开下面的数那根杆，上面的数是问号；放行时柱子按你的下面的数切开，
      // 上面的数自动数到星星那根线（G2.autoM），你只管让那根线出现。之后两个都自己动（先下面、后上面），不降难度。
      { mode: 'aim', speed: 107.5, wait: 5, mR: [0, 8], dR: [1, 6], ruler: true,
        stars: [{ v: [2, 3], auto: true }, { v: [3, 4], auto: true }, { v: [5, 6], auto: true }, { v: [1, 3], auto: true },
          { v: [1, 2] }, { v: [2, 3] }, { v: [3, 4] }, { v: [2, 4] }, { v: [1, 6] }, { v: [4, 6] },
          { v: [5, 4], lockD: 4 }, { v: [6, 4], lockD: 4 }, { v: [1, 3] }, { v: [5, 6] }, { v: [1, 4] }, { v: [3, 6] }] },
      // 第 3 段 进区间：一个数锁住，另一个用大步钮
      { mode: 'band', speed: 86, wait: 6, mR: [0, 120], dR: [1, 100], big: true,
        stars: [
          { band: band([0, 1], [1, 20]), lockM: 1 }, { band: band([0, 1], [1, 50]), lockM: 1 }, { band: band([1, 40], [1, 20]), lockM: 1 },
          { band: band([9, 20], [11, 20]), lockM: 10 }, { band: band([1, 5], [3, 10]), lockM: 10 },
          { band: band([1, 5], [3, 10]), lockD: 40 }, { band: band([9, 20], [11, 20]), lockD: 50 }, { band: band([7, 10], [4, 5]), lockD: 40 }] },
      // 第 4 段 进区间：两个都动；带贴在 1 的下面、刚过 1、贴着 0，越来越窄
      { mode: 'band', speed: 107.5, wait: 7, mR: [0, 120], dR: [1, 100], big: true,
        stars: [
          { band: band([9, 10], [1, 1], { hiOpen: true }) }, { band: band([1, 1], [11, 10], { loOpen: true }) }, { band: band([0, 1], [1, 50]) },
          { band: band([3, 5], [7, 10]) }, { band: band([19, 20], [1, 1], { hiOpen: true }) }, { band: band([4, 5], [9, 10]) },
          { band: band([1, 1], [21, 20], { loOpen: true }) }, { band: band([0, 1], [1, 30]) }] },
    ],
  };
  G2.band = band;
  G2.inBand = (m, d, b) => {
    const p = [m, d];
    const a = cmp(p, b.lo), z = cmp(p, b.hi);
    return (b.loOpen ? a > 0 : a >= 0) && (b.hiOpen ? z < 0 : z <= 0);
  };
  // 一颗星接不接得住（星带的是一个高度 v，或者一条带 band）
  G2.hit = (m, d, star) => star.band ? G2.inBand(m, d, star.band) : eq([m, d], star.v);
  // 闸门（小旗）插在哪儿：星星从 x0 出发，按这段的速度走 wait 秒正好到闸门
  G2.gateX = (sg, x0) => x0 - sg.speed * sg.wait;
  // 过渡星（auto）：放行时上面的数自动数到「离星星那根线最近的那道刻度」。下面的数选对了（星星的高度正好是 1/d 的整数倍）就正好落在线上。
  // 四舍五入用整数：round(a/b) = floor((2a + b) / (2b))；台面最多到 2
  G2.autoM = (v, d) => { const a = v[0] * d, b = v[1]; return Math.max(0, Math.min(2 * d, Math.floor((2 * a + b) / (2 * b)))); };
  // 那根线出现了没有：按下面的数 d 切开，星星的高度 v 正好落在第几道刻度上（落不上返回 null）
  G2.lineAt = (v, d) => (v[0] * d) % v[1] === 0 ? (v[0] * d) / v[1] : null;
  // 能不能拨：上面的数 0 到 mR，下面的数 dR 范围内，台面最多到 2（柱子画到 2）
  G2.canSet = (m, d, sg, lockM, lockD) => {
    if (lockM != null && m !== lockM) return false;
    if (lockD != null && d !== lockD) return false;
    return m >= sg.mR[0] && m <= sg.mR[1] && d >= sg.dR[0] && d <= sg.dR[1] && m <= 2 * d;
  };
  // 拨一格（拉杆、键盘、点数字窗都是 ±1，大步钮 ±10）。拉杆、钮、键盘都走这一个函数。
  // 规则：在范围里就一定真的变；跨过头停在边上。台面最多到 2（柱子画到 2），所以
  //   · 把下面的数拨小、上面的数会超过「下面 × 2」时，上面的数跟着让到「下面 × 2」（carry，看得见地一起滚）；
  //     上面的数锁住时，下面的数最小只能到「上面 ÷ 2」往上取整；
  //   · 一点都动不了时返回 ok: false 和原因 hit：'lock' 锁住、'min' 到最小、'max' 到最大、'two' 到 2 了。
  G2.step = (m, d, which, step, sg, lockM, lockD) => {
    if (which === 'm' ? lockM != null : lockD != null) return { m, d, ok: false, hit: 'lock', carry: false };
    if (which === 'd') {
      let lo = sg.dR[0];
      if (lockM != null) lo = Math.max(lo, Math.ceil(m / 2));
      const want = d + step, nd = Math.max(lo, Math.min(sg.dR[1], want));
      if (nd === d) return { m, d, ok: false, hit: step > 0 ? 'max' : (lo > sg.dR[0] && d === lo ? 'two' : 'min'), carry: false };
      const nm = Math.min(m, 2 * nd);
      return { m: nm, d: nd, ok: true, hit: nd !== want ? (step > 0 ? 'max' : 'min') : null, carry: nm !== m };
    }
    const hi = Math.min(sg.mR[1], 2 * d), want = m + step, nm = Math.max(sg.mR[0], Math.min(hi, want));
    if (nm === m) return { m, d, ok: false, hit: step < 0 ? 'min' : (2 * d < sg.mR[1] && m === 2 * d ? 'two' : 'max'), carry: false };
    return { m: nm, d, ok: true, hit: nm !== want ? (step < 0 ? 'min' : (hi === 2 * d && hi < sg.mR[1] ? 'two' : 'max')) : null, carry: false };
  };
  // 在这一段的范围和锁定条件下，这颗星够得着吗（自检用）。返回一个够得着的 [m, d]
  G2.reachable = (star, sg) => {
    if (star.auto) {
      for (let d = sg.dR[0]; d <= sg.dR[1]; d++) { const m = G2.autoM(star.v, d); if (G2.hit(m, d, star)) return [m, d]; }
      return null;
    }
    for (let d = sg.dR[0]; d <= sg.dR[1]; d++) {
      if (star.lockD != null && d !== star.lockD) continue;
      for (let m = sg.mR[0]; m <= Math.min(sg.mR[1], 2 * d); m++) {
        if (star.lockM != null && m !== star.lockM) continue;
        if (G2.hit(m, d, star)) return [m, d];
      }
    }
    return null;
  };
  // 星的高度（带取中间）：分数
  G2.mid = star => star.band ? red([star.band.lo[0] * star.band.hi[1] + star.band.hi[0] * star.band.lo[1], 2 * star.band.lo[1] * star.band.hi[1]]) : star.v;
  // 星要不要柱子长到 2
  G2.over1 = star => star.band ? cmp(star.band.hi, [1, 1]) > 0 : cmp(star.v, [1, 1]) > 0;

  // ================================================================ 游戏三 跳到哪儿
  // 位置 = 0 的位置 + 数值 × 单位长。等值的球落在同一面旗上（交叉相乘判同一面旗）。
  // 第 1、2 段节奏不动（演示）；第 3 段起 fast：点球即跳、每拍 0.7 秒、接住了快放。
  // rev3（FEEDBACK t1796u、t1798u）：前面各段（dedupe）去掉已经出现过的数——这一段线上已经有旗的数、等值的不同写法（约分）都不再出；
  // 每段的球单两两不等值，没接住的球也不再隔两个重来；球单不够时按 gen 现算一个线上没有的。
  // 只有最后加的一关（judge）「离哪个数近、在哪两个数之间」：一开始线上就插好写着数的旗（marks），杯子按区间或最近的旗来放；这一关允许重复。
  const G3 = {
    need: 8, x0: 260, span: 1400,
    cup0: 540,                                   // 杯子开局停在 0 和 1/2 之间靠 0 的地方（第一个球是 1/2，在 960），先得挪一次
    segs: [
      { beat: 1.2, cup: 150, dedupe: true, gen: { kind: 'v', dens: [2, 3, 4, 5, 6, 8], range: 1 },
        balls: [[1, 2], [1, 4], [3, 4], [1, 3], [2, 3], [1, 5], [3, 5], [2, 5], [4, 5], [1, 6], [5, 6], [3, 8]].map(v => ({ v, range: 1 })) },
      { beat: 1.2, cup: 150, dedupe: true, gen: { kind: 'v', dens: [4, 6, 8, 10], range: 1 },
        balls: [[2, 4], [2, 6], [6, 8], [4, 6], [2, 8], [2, 10], [4, 10], [6, 10], [3, 8], [5, 8], [7, 8], [8, 10], [5, 6], [1, 6]].map(v => ({ v, range: 1 })) },
      { beat: 0.7, cup: 150, fast: true, dedupe: true, gen: { kind: 'v', dens: [2, 3, 4, 6], range: 2 }, balls: [
        { v: [5, 4], range: 2 }, { v: [3, 2], range: 2 }, { v: [1, 2], range: 2 }, { v: [7, 4], range: 2 },
        { v: [4, 4], range: 2, unit: 560 }, { v: [4, 3], range: 2, unit: 640 }, { v: [3, 4], range: 2, unit: 520 },
        { v: [5, 3], range: 2, unit: 600 }, { v: [2, 3], range: 2, unit: 540 }, { v: [1, 4], range: 2 },
        { v: [7, 6], range: 2, unit: 620 }, { v: [5, 6], range: 2, unit: 560 }, { v: [1, 3], range: 2 }, { v: [11, 6], range: 2, unit: 660 }] },
      // 除号球 a÷b：线上方浮出 a 整块，线至少伸到 a（整块都在画面里）
      { beat: 0.7, cup: 120, fast: true, dedupe: true, gen: { kind: 'div', dens: [2, 3, 4], range: 3 }, balls: [
        { v: [3, 4], range: 2 }, { v: [5, 3], range: 3 }, { div: [3, 2], range: 3 }, { v: [7, 4], range: 2 },
        { div: [2, 3], range: 2 }, { v: [5, 2], range: 3 }, { div: [4, 3], range: 4 }, { v: [9, 4], range: 3 },
        { div: [5, 4], range: 5 }, { v: [7, 3], range: 3 }, { div: [3, 5], range: 3 }, { v: [1, 4], range: 2 },
        { div: [1, 2], range: 2 }, { v: [11, 4], range: 3 }] },
      // 第 5 段：没约分的球。揭晓时细刻度按最大公因数并成粗刻度，球按并组以后的大步跳。约分以后两两不等
      { beat: 0.7, cup: 120, fast: true, merge: true, dedupe: true, gen: { kind: 'merge', dens: [2, 3, 4, 5, 6], range: 1 }, balls: [
        { v: [9, 12], range: 1 }, { v: [18, 27], range: 1 }, { v: [4, 10], range: 1 }, { v: [15, 10], range: 2 },
        { v: [10, 8], range: 2 }, { v: [6, 16], range: 1 }, { v: [10, 12], range: 1 }, { v: [12, 20], range: 1 },
        { v: [8, 10], range: 1 }, { v: [5, 15], range: 1 }, { v: [3, 12], range: 1 }, { v: [14, 8], range: 2 },
        { v: [20, 12], range: 2 }, { v: [2, 12], range: 1 }] },
      // 第 6 段：大的假分数（先跳整的，再跳零头）；加法球「接着跳」。线伸到 3，再到 5
      { beat: 0.7, cup: 120, fast: true, wholes: true, dedupe: true, gen: { kind: 'wholes', dens: [3, 4, 5, 6], range: 5 }, balls: [
        { v: [7, 3], range: 3 }, { sum: [[1, 2], [1, 4]], range: 3 }, { v: [11, 4], range: 3 }, { sum: [[3, 4], [3, 4]], range: 3 },
        { v: [17, 5], range: 5 }, { sum: [[7, 3], [3, 4]], range: 5 }, { v: [26, 7], range: 5 }, { sum: [[26, 7], [9, 10]], range: 5 },
        { sum: [[2, 3], [1, 2]], range: 3 }, { sum: [[17, 5], [5, 6]], range: 5 }, { v: [13, 4], range: 5 }, { v: [9, 2], range: 5 },
        { sum: [[5, 3], [1, 2]], range: 3 }, { v: [19, 6], range: 5 }] },
      // 第 7 段（rev3 新加）：离哪个数近、在哪两个数之间。每组先在线上插好写着数的旗（marks，含 0 到线尾的整数），
      // ask: 'between' 杯子张在相邻两面旗之间；'near' 杯子扣在一面旗上，管到它和左右旗的正中间。球的值不等于任何一面旗，也不在两旗正中间
      { beat: 0.7, cup: 120, fast: true, judge: true, groups: [
        { range: 1, marks: [[0, 1], [1, 3], [1, 2], [3, 4], [1, 1]], balls: [
          { v: [2, 5], ask: 'between' }, { v: [3, 5], ask: 'near' }, { v: [5, 6], ask: 'between' }, { v: [1, 5], ask: 'near' },
          { sum: [[1, 4], [1, 3]], ask: 'between' }, { v: [9, 10], ask: 'near' }] },
        { range: 2, marks: [[0, 1], [2, 3], [1, 1], [5, 4], [2, 1]], balls: [
          { v: [4, 5], ask: 'between' }, { v: [3, 2], ask: 'near' }, { sum: [[1, 2], [2, 3]], ask: 'between' }, { v: [1, 4], ask: 'near' },
          { v: [7, 4], ask: 'between' }, { v: [11, 10], ask: 'near' }] },
        { range: 2, marks: [[0, 1], [2, 5], [3, 4], [1, 1], [4, 3], [2, 1]], balls: [
          { v: [3, 5], ask: 'between' }, { v: [5, 4], ask: 'near' }, { v: [7, 6], ask: 'between' }, { v: [1, 2], ask: 'near' },
          { sum: [[3, 4], [3, 4]], ask: 'between' }, { v: [5, 6], ask: 'near' }] },
      ] },
    ],
  };
  // 判断关：球的值 v 落在哪一格。marks 从小到大。
  //   between：落在第 i 面和第 i+1 面旗之间（严格在中间）→ i；正好落在旗上 → −1
  //   near：离第 i 面旗最近 → i；比较 v − a 和 b − v 就是比较 2v 和 a + b（交叉相乘）；两边一样近 → −1
  G3.region = (marks, v, ask) => {
    let i = -1;
    for (let k = 0; k + 1 < marks.length; k++) if (cmp(v, marks[k]) > 0 && cmp(v, marks[k + 1]) < 0) { i = k; break; }
    if (i < 0) return -1;
    if (ask === 'between') return i;
    const c = cmp(add(v, v), add(marks[i], marks[i + 1]));
    return c < 0 ? i : c > 0 ? i + 1 : -1;
  };
  // 杯子张开的那一格的两头（分数）：between 是两面旗；near 是到左右旗的正中间（最左、最右那面旗到它自己为止）
  G3.regionEnds = (marks, idx, ask) => {
    if (ask === 'between') return [marks[idx], marks[idx + 1]];
    const half = (p, q) => red([p[0] * q[1] + q[0] * p[1], 2 * p[1] * q[1]]);
    return [idx > 0 ? half(marks[idx - 1], marks[idx]) : marks[idx], idx < marks.length - 1 ? half(marks[idx], marks[idx + 1]) : marks[idx]];
  };
  G3.regionCount = (marks, ask) => ask === 'between' ? marks.length - 1 : marks.length;
  // 球单不够时现算一个：线上（avoid）没有的值。kind：v 普通、div 除号、merge 没约分、wholes 大假分数
  G3.gen = (sg, avoid, rnd = Math.random) => {
    const g = sg.gen;
    if (!g) return null;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const taken = v => avoid.some(a => eq(a, v));
    for (let t = 0; t < 400; t++) {
      const d = pick(g.dens);
      let b = null;
      if (g.kind === 'v') { const m = 1 + Math.floor(rnd() * (d * g.range - 1)); if (m % d === 0 && g.range === 1) continue; b = { v: [m, d], range: g.range }; }
      else if (g.kind === 'div') { const a = 1 + Math.floor(rnd() * g.range); if (a >= d && a % d === 0) continue; b = { div: [a, d], range: g.range }; }
      else if (g.kind === 'merge') {
        const p = 1 + Math.floor(rnd() * (d * 2 - 1)); if (gcd(p, d) !== 1) continue;
        const k = 2 + Math.floor(rnd() * 3), range = p > d ? 2 : 1;
        b = { v: [p * k, d * k], range };
      } else if (g.kind === 'wholes') { const m = d + 1 + Math.floor(rnd() * (d * (g.range - 1) - 1)); if (m % d === 0) continue; b = { v: [m, d], range: m < 3 * d ? 3 : 5 }; }
      if (!b) continue;
      const v = G3.value(b);
      if (cmp(v, [b.range, 1]) > 0 || cmp(v, [0, 1]) <= 0 || taken(v)) continue;
      return b;
    }
    return null;
  };
  // 球的值（除号球 a÷b 的商就是 a/b；加法球是两个数的和）
  G3.value = b => b.div ? [b.div[0], b.div[1]] : b.sum ? add(b.sum[0], b.sum[1]) : b.v;
  // 揭晓怎么演。返回 { kind, cuts, cells, hops: [[from, to], ...], counts: [头顶冒的数...], merge, strip }
  //   cuts：一个 1 切成几份；cells：只切哪几格（null = 线上每一格都切）；merge：几道细刻度并成一道粗的
  G3.plan = (b, seg = {}) => {
    if (b.div) return { kind: 'div', cuts: b.div[1], cells: null, strip: b.div[0], hops: [[[0, 1], [b.div[0], b.div[1]]]], counts: [1] };
    if (b.sum) {
      const [a, c] = b.sum, s = add(a, c), cell = Math.floor(val(a));
      return { kind: 'sum', cuts: a[1], cells: [cell], hops: [[[0, 1], red(a)], [red(a), s]], counts: null };
    }
    const [m, n] = b.v, g = gcd(m, n);
    if (seg.merge && g > 1) {
      const hops = [], counts = [];
      for (let i = 1; i * g <= m; i++) { hops.push([red([(i - 1) * g, n]), red([i * g, n])]); counts.push(i * g); }
      return { kind: 'merge', cuts: n, cells: null, merge: g, hops, counts };
    }
    if (seg.wholes && m >= 2 * n) {
      const w = Math.floor(m / n), hops = [], counts = [];
      for (let i = 1; i <= w; i++) { hops.push([[i - 1, 1], [i, 1]]); counts.push(i * n); }
      for (let k = w * n + 1; k <= m; k++) { hops.push([red([k - 1, n]), red([k, n])]); counts.push(k); }
      return { kind: 'wholes', cuts: n, cells: m % n ? [w] : [], hops, counts };
    }
    const hops = [], counts = [];
    for (let k = 1; k <= m; k++) { hops.push([red([k - 1, n]), red([k, n])]); counts.push(k); }
    return { kind: 'plain', cuts: n, cells: null, hops, counts };
  };
  G3.pos = (frac, x0, unit) => x0 + val(red(frac)) * unit;
  G3.caught = (landX, cupX, cupW) => Math.abs(landX - cupX) <= cupW / 2;
  G3.bull = (landX, cupX) => Math.abs(landX - cupX) <= 15;
  // 名字：除号球写 a÷b，加法球写 a + b
  G3.name = b => b.div ? { div: b.div.slice() } : b.sum ? { sum: [b.sum[0].slice(), b.sum[1].slice()] } : b.v.slice();

  return { gcd, lcm, red, eq, cmp, same, add, val, fillable, compose, G1, G2, G3 };
})();
if (typeof module !== 'undefined') module.exports = RULES;
