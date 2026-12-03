// 数学自检：node build/selfcheck.js
// 只用 js/rules.js（浏览器里三款游戏用的就是这一份）。判相等、判进带一律整数交叉相乘；这里另用 BigInt 有理数独立再算一遍。
'use strict';
const R = require('../js/rules.js');
let n = 0, bad = 0;
const ok = (c, msg) => { n++; if (!c) bad++; console.log(c ? '  ✓' : '  ✗', msg); };
const say = msg => console.log('  ·', msg);
const Q = (a, b) => [BigInt(a), BigInt(b)];
const qeq = (p, q) => p[0] * q[1] === q[0] * p[1];
const qcmp = (p, q) => { const d = p[0] * q[1] - q[0] * p[1]; return d > 0n ? 1 : d < 0n ? -1 : 0; };
const qadd = (p, q) => [p[0] * q[1] + q[0] * p[1], p[1] * q[1]];

console.log('== 分数工具');
ok(R.eq([1, 2], [2, 4]) && R.eq([3, 6], [1, 2]) && R.eq([4, 4], [1, 1]), '等值判相等');
ok(!R.eq([1, 3], [333, 1000]) && !R.eq([1, 8], [1, 5]), '不等值不能判成相等');
ok(R.cmp([1, 8], [1, 5]) < 0 && R.cmp([5, 4], [1, 1]) > 0, '比大小：1/8 < 1/5（8 比 5 大，1/8 反而小）');
let agree = true;
for (let a = 0; a <= 30; a++) for (let b = 1; b <= 30; b++) for (let c = 0; c <= 30; c++) for (let d = 1; d <= 12; d++) {
  if (R.eq([a, b], [c, d]) !== qeq(Q(a, b), Q(c, d))) agree = false;
  if (R.cmp([a, b], [c, d]) !== qcmp(Q(a, b), Q(c, d))) agree = false;
}
ok(agree, '0–30 / 1–30 与 0–30 / 1–12 全部组合：相等、比大小与 BigInt 一致');
ok(R.same(R.add([26, 7], [9, 10]), [323, 70]) && qeq(qadd(Q(26, 7), Q(9, 10)), Q(323, 70)), '26/7 + 9/10 = 323/70');

console.log('== 游戏一 凑整块（一盘：几只框 + 架子上定好的胶囊，正好装满；每粒都要挑对的空）');
const G1 = R.G1;
// 独立的判定（不用 rules.js 的穷举）：把每粒胶囊分给某只框的所有分法都试一遍，BigInt 有理数判「每只框正好补满」
function brute(frames, rack) {
  const n = rack.length, k = frames.length;
  if (n === 0) return frames.every(f => f.gap === 0);
  const total = k ** n;
  for (let code = 0; code < total; code++) {
    let c = code; const sum = frames.map(() => Q(0, 1)); let okFit = true;
    for (let i = 0; i < n; i++) {
      const j = c % k; c = Math.floor(c / k);
      if (frames[j].W % rack[i]) { okFit = false; break; }
      sum[j] = qadd(sum[j], Q(1, rack[i]));
    }
    if (!okFit) continue;
    if (frames.every((f, j) => qeq(sum[j], Q(f.gap, f.W)))) return true;
  }
  return false;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
ok(G1.BASE === 720 && [2, 3, 4, 5, 6, 8].every(d => 720 % d === 0), '标准框 720 个基本单位：1/2、1/3、1/4、1/5、1/6、1/8 都是整数份');
ok(G1.segs.map(s => s.fall).join() === '7,6,5.2,4.6', '第一关下落 7 秒（rev2 原样，热身）；第二关起改成几粒同时慢慢落（下面另查）');
ok(!G1.segs[0].multi && G1.segs[0].boards.every(b => b.frames.length === 2), '第一关一行不动：一次一粒、两只框排在最下面（不按「每次都能全填上」改）');
ok(G1.segs[1].multi && G1.segs[1].multi.n === 2 && G1.segs[1].boards.every(b => b.frames.length === 2), '第二关：两只槽，两粒同时落');
ok(G1.segs[2].multi && G1.segs[2].multi.n === 3 && G1.segs[2].boards.every(b => b.frames.length === 3), '第三关：三只槽，三粒同时落');
ok(G1.segs[3].multi && G1.segs[3].multi.n === 2, '第四关（接长截短）也按几粒同时落、槽位每盘换（「第二关往后」）');
ok(G1.segs.slice(1).every(sg => sg.multi.speed <= 70), `第二关起落得慢：每秒 ${G1.segs.slice(1).map(sg => sg.multi.speed).join(' / ')} 像素（第一关 484 像素 7 秒，约每秒 69）`);
{
  // 手算的几个例子
  const F = (W, gap) => ({ W, gap });
  ok(G1.place([F(720, 360), F(720, 180)], 0, 4, [2]) === 'stuck' && G1.place([F(720, 360), F(720, 180)], 1, 4, [2]) === 'full',
    '一只框空 1/2、一只空 1/4，架子上还有 1/2：这粒 1/4 放进空 1/2 的框也放得下，但 1/2 就没地方了（退回）；放进空 1/4 的框正好装满');
  ok(G1.place([F(720, 480), F(720, 360)], 0, 2, [3, 2]) === 'stuck', '三分之一的框空 2/3：放进 1/2 剩 1/6，架子上只有 1/3、1/2，凑不满（退回）');
  ok(G1.place([F(720, 180)], 0, 2, []) === 'over', '空 1/4 的框放 1/2：放不下（退回）');
  ok(G1.place([F(360, 180), F(720, 360)], 0, 2, [2]) === 'full' && G1.place([F(360, 180), F(720, 360)], 1, 2, [2]) === 'full',
    '小框（360）空一半、大框（720）空一半：同一粒 1/2 放哪只都正好装满（在小框占 180，在大框占 360）');
  ok(G1.place([F(360, 180), F(720, 360)], 1, 2, [4]) === 'stuck', '同样两只框、架子上只剩 1/4：这粒 1/2 放进大框，剩下的 1/4 在小框只占 90，补不满小框（退回）');
  ok(G1.place([F(360, 180), F(720, 360)], 0, 4, [4, 2]) === 'ok', '1/4 先放进小框（占 90），剩下 1/4、1/2 还能补满两只框');
  const ct = G1.count([360, 180], 720);
  ok(ct.n === 3 && ct.d === 4, '1/2 旁落进 1/4：签子写 3/4（按最细的一份来数）');
  ok(G1.size(2, 360) * 2 === G1.size(2, 720), '同一粒 1/2：落进小框（360）占 180，落进 2 倍大框（720）占 360');
  ok(G1.size(2, 480) * 3 === G1.size(2, 720) * 2, '1.5 倍关系：同一粒 1/2 在小框占 240，在大框占 360');
  const a = G1.count([180], 360), b = G1.count([180], 720);
  ok(a.n === 1 && a.d === 2 && b.n === 1 && b.d === 4, '第 4 段：装了 1/2 的小框接长一倍，那一份没动，签子改口叫 1/4');
  ok(G1.segs[0].boards[2].dens.includes(5) && !G1.segs[0].boards[0].dens.includes(5), '第 1 段第 3 盘起才有 1/5');
  ok(G1.segs[0].help === 3 && G1.segs.slice(1).every(sg => !sg.help), '只有第 1 段头 3 框有格线和预览');
  ok(Math.abs(0.72 * 720 / 8 - 64.8) < 1e-9, '标准框 518.4 像素，1/8 宽 64.8 像素');
}
// 每段每盘各生成 150 盘（固定种子），逐盘核对
G1.segs.forEach((sg, si) => {
  sg.boards.forEach((cfg, bi) => {
    const rnd = mulberry(1000 + si * 97 + bi * 13);
    let boards = 0, fitBad = 0, preBad = 0, solveBad = 0, stuckNodes = 0, nodes = 0, agree = 0, disagree = 0, decoyOk = 0, maxRack = 0, kindBad = 0;
    for (let t = 0; t < 150; t++) {
      const bd = G1.board(si, bi, rnd);
      boards++;
      maxRack = Math.max(maxRack, bd.rack.length);
      // 已经装了的每一份都是开始那只框的 1/d（d 在这只框能用的切法里），装的量比框小
      bd.frames.forEach(f => {
        const c = f.pre.reduce((x, y) => x + y, 0);
        if (c <= 0 || c >= Math.min(f.W, f.W0)) preBad++;
        for (const s of f.pre) if (f.W0 % s || !sg.all.includes(f.W0 / s)) preBad++;
        if (f.kind && f.pre.some(s => f.W0 / s !== f.kind)) kindBad++;
      });
      if (sg.kinds && new Set(bd.frames.map(f => f.kind)).size !== bd.frames.length) kindBad++;
      if (bd.rack.some(d => !sg.all.includes(d))) fitBad++;
      const st0 = bd.frames.map(f => ({ W: f.W, gap: f.W - f.pre.reduce((x, y) => x + y, 0) }));
      if (!brute(st0, bd.rack)) solveBad++;
      if (bd.decoys >= cfg.decoy[0] && bd.decoys <= cfg.decoy[1]) decoyOk++;
      // 把玩家所有可能的放法都走一遍：每一步，当前这粒至少有一只框不退回；退不退回和独立穷举一致
      const seen = new Set();
      const walk = (frames, i) => {
        if (i === bd.rack.length) return;
        const key = i + '|' + frames.map(f => f.gap).join(',');
        if (seen.has(key)) return; seen.add(key);
        nodes++;
        const rest = bd.rack.slice(i + 1), d = bd.rack[i];
        const opts = G1.options(frames, d, rest);
        if (!opts.some(v => v === 'ok' || v === 'full')) stuckNodes++;
        opts.forEach((v, j) => {
          const fits = frames[j].W % d === 0 && frames[j].W / d <= frames[j].gap;
          const next = frames.map((f, q) => q === j ? { W: f.W, gap: f.gap - f.W / d } : f);
          const want = !fits ? 'over' : !brute(next, rest) ? 'stuck' : next[j].gap === 0 ? 'full' : 'ok';
          if (want === v) agree++; else disagree++;
          if (v === 'ok' || v === 'full') walk(next, i + 1);
        });
      };
      walk(st0, 0);
    }
    const nm = `第${si + 1}段第${bi + 1}种盘`;
    ok(preBad === 0 && kindBad === 0 && fitBad === 0, `${nm}：${boards} 盘，框里已经装的都是整份、装的比框小${sg.kinds ? '；两只框切法不同' : ''}`);
    ok(solveBad === 0, `${nm}：每一盘开局时，架子上的胶囊都正好能把所有框补满（独立穷举 + BigInt 有理数核对）`);
    ok(stuckNodes === 0 && nodes > 0, `${nm}：玩家每一种可能的放法走下去（${nodes} 个局面），当前这粒都至少有一个能放的空`);
    ok(disagree === 0, `${nm}：${agree} 次「放这只框退不退回」与独立穷举一致`);
    ok(decoyOk >= boards * 0.9, `${nm}：${decoyOk}/${boards} 盘的「诱饵」（放得进但会退回）数在 ${cfg.decoy[0]}–${cfg.decoy[1]} 之间`);
    ok(maxRack <= (cfg.max || 99) && maxRack <= 6, `${nm}：架子上最多 ${maxRack} 粒`);
  });
});

{
  // 槽的排法：每种盘各排 300 次，都在画面里、互不相压、不压左上角的架子；连着两盘不重样；每种排法都用得上
  const g = G1.GEO;
  let bad = 0, same = 0, total = 0, fail = 0;
  const used = { 2: new Set(), 3: new Set() };
  const rnd = mulberry(4242);
  for (const sg of G1.segs.slice(1)) for (const cfg of sg.boards) {
    const Ws = cfg.frames.map(f => typeof f === 'number' ? f : Math.max(f.W0, f.W));
    let prev = null;
    for (let t = 0; t < 300; t++) {
      const L = G1.layout(Ws, prev, rnd);
      total++;
      if (!L) { fail++; continue; }
      used[Ws.length].add(L.key);
      if (L.key === prev) same++;
      prev = L.key;
      const boxes = L.slots.map((sl, i) => G1.boxOf(sl.x0, sl.y, Ws[i]));
      for (const bs of boxes) {
        if (bs[0][0] < g.xMin - 0.5 || bs[0][2] > g.xMax + 0.5 || bs[0][1] < 0 || bs[0][3] > 1080) bad++;
        for (const b of bs) if (G1.clash(b, g.shelf, 0)) bad++;
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) for (const a of boxes[i]) for (const b of boxes[j]) if (G1.clash(a, b)) bad++;
      // 位置由框长算出：框外宽 = 框长 × P + 两边框沿
      L.slots.forEach((sl, i) => { if (Math.abs(G1.boxOf(sl.x0, sl.y, Ws[i])[0][2] - G1.boxOf(sl.x0, sl.y, Ws[i])[0][0] - (Ws[i] * g.P + 2 * g.RIM)) > 1e-9) bad++; });
    }
  }
  ok(fail === 0 && bad === 0, `第二关起槽的排法：${total} 次都排得下，都在画面里、互不相压、不压架子`);
  ok(same === 0, '连着两盘的排法不重样');
  ok(used[2].size === Object.keys(G1.TEMPLATES[2]).length && used[3].size === Object.keys(G1.TEMPLATES[3]).length,
    `两只槽用到 ${used[2].size} 种排法（${[...used[2]].join('、')}），三只槽用到 ${used[3].size} 种（${[...used[3]].join('、')}）`);
  ok(Object.values(G1.TEMPLATES).every(set => Object.values(set).every(t => new Set(t.map(r => r[0])).size > 1)), '每种排法都有高有低（不是一字排在最下面）');
}
{
  // 几粒同时在落：任何时候、空中任何一粒，把「剩下的」算成 架子上的 + 空中别的几粒，它都至少有一只槽能放；
  // 随便哪粒先落、落进哪只能放的槽，走下去都能装满（随机走 200 盘 × 每段，独立穷举核对每一步）
  let nodes = 0, stuck = 0, disagree = 0, finished = 0, boards = 0;
  G1.segs.forEach((sg, si) => {
    if (!sg.multi) return;
    sg.boards.forEach((cfg, bi) => {
      const rnd = mulberry(7000 + si * 31 + bi);
      for (let t = 0; t < 200; t++) {
        const bd = G1.board(si, bi, rnd);
        boards++;
        let frames = bd.frames.map(f => ({ W: f.W, gap: f.W - f.pre.reduce((x, y) => x + y, 0) }));
        const rack = bd.rack.slice(), air = [];
        while (rack.length || air.length) {
          while (air.length < sg.multi.n && rack.length) air.push(rack.shift());
          for (let a = 0; a < air.length; a++) {
            const rest = rack.concat(air.filter((_, q) => q !== a));
            const opts = G1.options(frames, air[a], rest);
            nodes++;
            if (!opts.some(v => v === 'ok' || v === 'full')) stuck++;
            opts.forEach((v, j) => {
              const fits = frames[j].W % air[a] === 0 && frames[j].W / air[a] <= frames[j].gap;
              const next = frames.map((f, q) => q === j ? { W: f.W, gap: f.gap - f.W / air[a] } : f);
              const want = !fits ? 'over' : !brute(next, rest) ? 'stuck' : next[j].gap === 0 ? 'full' : 'ok';
              if (want !== v) disagree++;
            });
          }
          const a = Math.floor(rnd() * air.length), d = air[a];
          const rest = rack.concat(air.filter((_, q) => q !== a));
          const good = G1.options(frames, d, rest).map((v, j) => v === 'ok' || v === 'full' ? j : -1).filter(j => j >= 0);
          if (!good.length) break;
          const j = good[Math.floor(rnd() * good.length)];
          frames = frames.map((f, q) => q === j ? { W: f.W, gap: f.gap - f.W / d } : f);
          air.splice(a, 1);
        }
        if (!rack.length && !air.length && frames.every(f => f.gap === 0)) finished++;
      }
    });
  });
  ok(stuck === 0 && nodes > 0, `几粒同时在落：${nodes} 个局面里，空中每一粒都至少有一只槽能放`);
  ok(disagree === 0, '「放这只槽退不退回」把空中别的几粒算进剩下的，与独立穷举（BigInt）一致');
  ok(finished === boards, `随便哪粒先落、落进哪只能放的槽：${finished}/${boards} 盘都能走到全部装满`);
}

console.log('== 游戏二 够星星（先定数、再放行）');
const G2 = R.G2;
G2.segs.forEach((sg, i) => {
  sg.stars.forEach((s, j) => {
    const r = G2.reachable(s, sg);
    const nm = s.band ? `带 ${s.band.lo.join('/')}–${s.band.hi.join('/')}` : `高度 ${s.v.join('/')}`;
    ok(r != null, `第${i + 1}段 第${j + 1}颗 ${nm}${s.lockM != null ? `（上面锁 ${s.lockM}）` : ''}${s.lockD != null ? `（下面锁 ${s.lockD}）` : ''} 够得着${r ? '，例如 ' + r.join('/') : ''}`);
  });
  if (sg.mode === 'aim') {
    ok(sg.dR[1] <= 6 && sg.stars.every(s => R.cmp(s.v, [3, 2]) <= 0), `第${i + 1}段（对准）下面的数最大 6，高度不超过 3/2`);
    const vals = []; sg.stars.forEach(s => { if (!vals.some(v => R.eq(v, s.v))) vals.push(R.red(s.v)); });
    vals.sort((a, b) => R.cmp(a, b));
    let minGap = Infinity;
    for (let k = 1; k < vals.length; k++) { const g = R.add(vals[k], [-vals[k - 1][0], vals[k - 1][1]]); minGap = Math.min(minGap, g[0] / g[1]); }
    ok(minGap >= 1 / 12 - 1e-12, `第${i + 1}段 候选高度两两至少差柱高的 1/12（最小差 ${minGap.toFixed(4)}）`);
  } else {
    ok(sg.big && sg.dR[1] === 100 && sg.mR[1] === 120, `第${i + 1}段（进区间）下面 1 到 100，上面 0 到 120，有大步钮`);
  }
});
ok(G2.segs.map(s => s.speed).join() === '86,107.5,86,107.5', '星星速度沿用 rev2 每段的速度（每秒 86 / 107.5 / 86 / 107.5 像素，rev2 的 430 像素 ÷ 5 / 4 / 5 / 4 秒），不加快');
ok(G2.segs.every((s, i) => i === 0 || s.wait > G2.segs[i - 1].wait) && G2.segs[0].wait < 5, `小旗子给的时间开头短、后面长：${G2.segs.map(s => s.wait).join(' / ')} 秒（rev2 第一关是 5 秒）`);
{
  const gx = G2.segs.map(sg => G2.gateX(sg, 1940));
  ok(gx.every((x, i) => Math.abs((1940 - x) / G2.segs[i].speed - G2.segs[i].wait) < 1e-9) && gx.every(x => x > 1150 && x < 1900),
    `小旗子的位置由「速度 × 秒数」算出：x = ${gx.map(x => Math.round(x * 10) / 10).join(' / ')}（星星从 1940 出发）`);
}
ok(G2.segs[0].ruler && G2.segs[1].ruler && !G2.segs[2].ruler && !G2.segs[3].ruler, '「那条线是几分之几」的小尺只在对准的两关（进区间练趋势，不给）');
{
  // 过渡星：只拨分母，分子自动数到离那条线最近的刻度。分母选对（线出现）就正好接住；选错就接不住
  const s1 = G2.segs[1], autos = s1.stars.filter(s => s.auto);
  ok(autos.length >= 3 && s1.stars.findIndex(s => !s.auto) === autos.length, `第二关开头 ${autos.length} 颗是调分母的过渡星，之后才两个都自己动`);
  let bad = 0, rows = [];
  for (const s of autos) {
    const good = [];
    for (let d = s1.dR[0]; d <= s1.dR[1]; d++) {
      const m = G2.autoM(s.v, d), k = G2.lineAt(s.v, d);
      // 独立核对：m 是离 v×d 最近的整数（BigInt：|2(m·b − a·d)| ≤ b）
      const a = BigInt(s.v[0]) * BigInt(d), b = BigInt(s.v[1]), diff = 2n * (BigInt(m) * b - a);
      if ((diff < 0n ? -diff : diff) > b) bad++;
      if ((k != null) !== G2.hit(m, d, s)) bad++;
      if (k != null && k !== m) bad++;
      if (k != null) good.push(d);
    }
    rows.push(`${s.v.join('/')}：分母 ${good.join('、')}`);
  }
  ok(bad === 0, `过渡星的分子自动数对（与 BigInt 最近整数一致），线出现了才接得住：${rows.join('；')}`);
  ok(G2.lineAt([2, 3], 6) === 4 && G2.lineAt([2, 3], 4) === null && G2.lineAt([3, 4], 4) === 3, '2/3：分母 6 时第 4 道刻度就是那根线，分母 4 时没有；3/4：分母 4 第 3 道');
}
ok(G2.segs[0].demo === 2, '第 1 段头两颗是演示（按一下动一下）');
{
  // 进带判定与 BigInt 一致；带的两头含不含按开闭来
  let same = true, zeroIn = false;
  for (const sg of G2.segs) for (const s of sg.stars) {
    if (!s.band) continue;
    const b = s.band;
    for (let d = 1; d <= 100; d++) for (let m = 0; m <= Math.min(120, 2 * d); m++) {
      const a = qcmp(Q(m, d), Q(...b.lo)), z = qcmp(Q(m, d), Q(...b.hi));
      const want = (b.loOpen ? a > 0 : a >= 0) && (b.hiOpen ? z < 0 : z <= 0);
      if (G2.inBand(m, d, b) !== want) same = false;
      if (m === 0 && G2.inBand(m, d, b)) zeroIn = true;
    }
  }
  ok(same, '进带判定（整数交叉相乘）与 BigInt 有理数逐个 m/d 一致（m 0–120，d 1–100）');
  ok(!zeroIn, '贴着 0 的带不含 0：台面到不了 0 才算贴地');
  const ds = []; for (let d = 1; d <= 100; d++) if (G2.inBand(10, d, G2.band([9, 20], [11, 20]))) ds.push(d);
  ok(ds.join() === '19,20,21,22', `上面是 10 要进 0.45–0.55：下面得 19 到 22（算出 ${ds.join('、')}）`);
  const d2 = []; for (let d = 1; d <= 100; d++) if (G2.inBand(1, d, G2.band([0, 1], [1, 50]))) d2.push(d);
  ok(d2[0] === 50 && d2.length === 51, '上面是 1 要贴地（不超过 1/50）：下面至少 50');
  ok(!G2.inBand(1, 1, G2.band([9, 10], [1, 1], { hiOpen: true })) && G2.inBand(9, 10, G2.band([9, 10], [1, 1], { hiOpen: true })), '「贴在 1 的下面」不含 1 本身');
  ok(!G2.inBand(1, 1, G2.band([1, 1], [11, 10], { loOpen: true })) && G2.inBand(21, 20, G2.band([1, 1], [11, 10], { loOpen: true })), '「刚过 1」不含 1 本身');
  ok(G2.hit(2, 4, { v: [1, 2] }) && G2.hit(3, 6, { v: [1, 2] }) && !G2.hit(1, 3, { v: [1, 2] }), '对准段：2/4、3/6 也接得住 1/2 那颗（交叉相乘）');
}

{
  // 拨一格：拉杆、键盘、点数字窗、±10 都走 RULES.G2.step。范围里一定真的变；拨小下面的数时上面的数跟着让
  let bad = 0, cases = 0, carries = 0;
  for (const sg of G2.segs) {
    for (let d = sg.dR[0]; d <= sg.dR[1]; d++) for (let m = sg.mR[0]; m <= Math.min(sg.mR[1], 2 * d); m++) {
      for (const lk of [[null, null], [m, null], [null, d]]) for (const which of ['m', 'd']) for (const step of sg.big ? [1, -1, 10, -10] : [1, -1]) {
        cases++;
        const r = G2.step(m, d, which, step, sg, lk[0], lk[1]);
        // 结果合法：在范围里、台面不超过 2、锁住的数没动
        if (r.d < sg.dR[0] || r.d > sg.dR[1] || r.m < sg.mR[0] || r.m > sg.mR[1] || r.m > 2 * r.d) bad++;
        if ((lk[0] != null && r.m !== m) || (lk[1] != null && r.d !== d)) bad++;
        if (r.ok === (r.m === m && r.d === d)) bad++;               // ok 就一定变了；没变就一定 ok: false
        if (r.carry) carries++;
        // 该动的时候一定动：往下拉分母，只要还没到下限（上面的数锁住时下限是 上面÷2 往上取整），分母就一定变小
        if (which === 'd' && lk[1] == null) {
          const lo = Math.max(sg.dR[0], lk[0] != null ? Math.ceil(m / 2) : sg.dR[0]);
          if (step < 0 && (d > lo) !== (r.ok && r.d < d)) bad++;
          if (step > 0 && (d < sg.dR[1]) !== (r.ok && r.d > d)) bad++;
          if (r.ok && r.d !== Math.max(lo, Math.min(sg.dR[1], d + step))) bad++;
        }
        if (which === 'm' && lk[0] == null) {
          const hi = Math.min(sg.mR[1], 2 * d);
          if (step < 0 && (m > sg.mR[0]) !== (r.ok && r.m < m)) bad++;
          if (step > 0 && (m < hi) !== (r.ok && r.m > m)) bad++;
        }
        if (!r.ok && !['lock', 'min', 'max', 'two'].includes(r.hit)) bad++;
      }
    }
  }
  ok(bad === 0, `拨一格：四段全部合法状态 × 三种锁 × 两个数 × ±1（进区间段再加 ±10），共 ${cases} 种，结果都合法；在范围里一定真的变，到头时说清楚是哪一头（其中 ${carries} 种是上面的数跟着让）`);
  const s1 = G2.segs[1];
  const a = G2.step(6, 4, 'd', -1, s1, null, null), b = G2.step(a.m, a.d, 'd', -1, s1, null, null);
  ok(a.ok && a.m === 6 && a.d === 3 && b.ok && b.m === 4 && b.d === 2 && b.carry, '第 2 段从 6/4 往下拉分母：6/3，再拉变 4/2（上面的数跟着让到 4，台面不超过 2），不会拉了没反应');
  const c = G2.step(1, 2, 'd', -1, G2.segs[0], 1, null), e = G2.step(1, 1, 'd', -1, G2.segs[0], 1, null);
  ok(c.ok && c.d === 1 && !e.ok && e.hit === 'min', '第 1 段 1/2 往下拉分母：变成 1/1（整根柱子）；再拉到底：拉杆撞挡头，说「到最小」');
  const f = G2.step(2, 1, 'm', 1, s1, null, null), g = G2.step(10, 5, 'd', -1, G2.segs[2], 10, null);
  ok(!f.ok && f.hit === 'two' && !g.ok && g.hit === 'two', '2/1 再推分子、上面锁 10 时分母拉到 5 以下：都说「到 2 了」（柱子只到 2）');
  const h = G2.step(1, 95, 'd', 10, G2.segs[2], 1, null);
  ok(h.ok && h.d === 100 && h.hit === 'max', '分母 95 按 +10：停在 100，并说到头了');
  ok(G2.segs.slice(0, 2).every(sg => sg.dR[0] === 1 && sg.dR[1] === 6), '对准段下面的数 1 到 6（从 2 再往下拉也要真的变）');
}

console.log('== 游戏三 跳到哪儿');
const G3 = R.G3;
ok(G3.segs.length === 7, '6 段之后加第 7 段（离哪个数近、在哪两个数之间）');
const ballsOf = sg => sg.balls || sg.groups.flatMap(g => g.balls.map(b => ({ ...b, range: g.range })));
ok(G3.segs[0].beat === 1.2 && G3.segs[1].beat === 1.2 && !G3.segs[0].fast && !G3.segs[1].fast, '第 1、2 段节奏不改（每拍 1.2 秒，演示）');
ok(G3.segs.slice(2).every(s => s.fast && s.beat === 0.7), '第 3 段起：点球即跳、每拍 0.7 秒、接住快放');
ok(G3.segs.slice(3).every(s => s.cup === 120), '第 4–6 段杯口 120');
G3.segs.forEach((sg, i) => {
  let allOk = true, inRange = true, n0 = 0;
  for (const b of ballsOf(sg)) {
    n0++;
    const v = G3.value(b), plan = G3.plan(b, sg);
    // 跳法：每一跳首尾相接，从 0 出发，最后一跳正好落在球的值上（BigInt 验算）
    let cur = Q(0, 1);
    for (const [f, t] of plan.hops) { if (!qeq(Q(...f), cur)) allOk = false; cur = Q(...t); }
    let want = b.sum ? qadd(Q(...b.sum[0]), Q(...b.sum[1])) : b.div ? Q(b.div[0], b.div[1]) : Q(...b.v);
    if (!qeq(cur, want) || !R.eq(v, [Number(want[0]), Number(want[1])])) allOk = false;
    if (R.cmp(v, [b.range, 1]) > 0) inRange = false;
    if (b.div && b.div[0] > b.range) inRange = false;          // 除号球浮出的 a 整块都在线上
    if (plan.kind === 'plain') for (const [f, t] of plan.hops) if (!R.eq(R.add(t, [-f[0], f[1]]), [1, b.v[1]])) allOk = false;
  }
  ok(allOk, `第${i + 1}段 ${n0} 个球：每一跳首尾相接，从 0 跳到球的值`);
  ok(inRange, `第${i + 1}段 每个球都落在线上（不超过线伸到的地方）`);
});
{
  const s5 = G3.segs[4], s6 = G3.segs[5];
  const p = G3.plan({ v: [18, 27] }, s5);
  ok(p.kind === 'merge' && p.merge === 9 && p.hops.length === 2 && p.counts.join() === '9,18' && R.same(p.hops[1][1], [2, 3]), '18/27：27 道细刻度每 9 道并一道，跳 2 大步（头顶 9、18），落在 2/3');
  ok(s5.balls.every(b => R.gcd(b.v[0], b.v[1]) > 1), '第 5 段的球都没约分');
  ok(s5.balls.some(b => R.same(b.v, [18, 27])), '第 5 段有记录里点名的 18/27');
  const q = G3.plan({ v: [26, 7] }, s6);
  ok(q.kind === 'wholes' && q.hops.length === 8 && q.counts.join() === '7,14,21,22,23,24,25,26' && q.cells.join() === '3', '26/7：先跳 3 个整的（7、14、21），再跳 5 个 1/7，只切 3 到 4 那一格');
  const sm = G3.plan({ sum: [[26, 7], [9, 10]] }, s6);
  ok(sm.kind === 'sum' && R.same(sm.hops[0][1], [26, 7]) && R.same(sm.hops[1][1], [323, 70]) && sm.cells.join() === '3', '26/7 + 9/10：先一大步到 26/7（只切 3 到 4 那一格），再从那儿接着跳 9/10，落在 323/70');
  ok(s6.balls.slice(0, 8).some(b => b.sum && R.same(b.sum[0], [26, 7]) && R.same(b.sum[1], [9, 10])), '第 6 段前 8 个球里就有记录里点名的 26/7 + 9/10');
  ok(Math.max(...s6.balls.map(b => b.range)) === 5 && 1400 / 5 === 280, '线伸到 5 时单位长 280');
  ok(Math.abs(60 / 280 - 0.2142857) < 1e-6, '线伸到 5 时杯口 120 相当于正负 0.21');
  ok(Math.abs(323 / 70 - 4.6142857) < 1e-6, '26/7 + 9/10 约是 4.61，在 4 和 5 之间');
  // 等值的球在不同单位长下算出同一个点
  let pos = true;
  for (const unit of [1400, 700, 560, 466.6666666666667, 280]) {
    if (G3.pos([18, 27], 260, unit) !== G3.pos([2, 3], 260, unit)) pos = false;
    if (G3.pos([12, 8], 260, unit) !== G3.pos([3, 2], 260, unit)) pos = false;
    if (G3.pos(G3.value({ sum: [[3, 4], [3, 4]] }), 260, unit) !== G3.pos([3, 2], 260, unit)) pos = false;
  }
  ok(pos, '18/27 和 2/3、12/8 和 3/2、3/4 + 3/4 和 3/2，在各种单位长下算出完全相同的位置（落在同一面旗上）');
  ok(R.eq(G3.value({ div: [3, 4] }), [3, 4]), '3÷4 = 3/4');
}

{
  // rev3：前面各段（dedupe）去掉已经出现过的数：球单两两不等值（BigInt），没接住不重来；球单不够时现算的也不和线上的重
  const fr = b => b.sum ? qadd(Q(...b.sum[0]), Q(...b.sum[1])) : b.div ? Q(...b.div) : Q(...b.v);
  const early = G3.segs.filter(sg => !sg.judge);
  ok(early.every(sg => sg.dedupe) && !G3.segs[6].dedupe, '前 6 段去重；第 7 段（判断关）允许重复（不全程硬性要求不重复）');
  let dup = 0, list = [];
  early.forEach((sg, i) => {
    const vs = sg.balls.map(fr);
    for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) if (qeq(vs[a], vs[b])) { dup++; list.push(`第${i + 1}段 ${JSON.stringify(sg.balls[a])} = ${JSON.stringify(sg.balls[b])}`); }
  });
  ok(dup === 0, `前 6 段每段球单两两不等值（约分以后一样的也算重复）${list.length ? '：' + list.join('；') : ''}，各 ${early.map(sg => sg.balls.length).join(' / ')} 个`);
  let genBad = 0, genN = 0;
  const rnd = mulberry(99);
  early.forEach(sg => {
    for (let t = 0; t < 60; t++) {
      // 线上已经有球单里随便几个、外加现算过的
      const avoid = sg.balls.filter(() => rnd() < 0.8).map(G3.value);
      for (let k = 0; k < 6; k++) {
        const b = G3.gen(sg, avoid, rnd);
        if (!b) continue;
        genN++;
        const v = G3.value(b);
        if (avoid.some(a => R.eq(a, v)) || R.cmp(v, [b.range, 1]) > 0 || R.cmp(v, [0, 1]) <= 0) genBad++;
        if (b.div && b.div[0] > b.range) genBad++;
        if (sg.merge && R.gcd(b.v[0], b.v[1]) === 1) genBad++;
        if (sg.wholes && !(b.v[0] > b.v[1])) genBad++;
        const plan = G3.plan(b, sg); let cur = Q(0, 1);
        for (const [f, t2] of plan.hops) { if (!qeq(Q(...f), cur)) genBad++; cur = Q(...t2); }
        if (!qeq(cur, fr(b))) genBad++;
        avoid.push(v);
      }
    }
  });
  ok(genBad === 0 && genN > 300, `球单不够时现算的 ${genN} 个球：都不和线上已有的重、在线上、跳法首尾相接（没约分段仍没约分、假分数段仍是假分数）`);
  ok(Math.abs(G3.pos([1, 2], 260, 1400) - G3.cup0) > 150 / 2 + 40 && R.same(G3.segs[0].balls[0].v, [1, 2]),
    `第一个球仍是 1/2（落在 x ${G3.pos([1, 2], 260, 1400)}），杯子开局停在 x ${G3.cup0}（靠 0），不在 1/2，先得挪一次`);
}
{
  // 判断关：每组的旗从小到大、含 0 到线尾的整数；每个球的答案唯一（不落在旗上、near 不在两旗正中间），与 BigInt 独立算的一致
  const J = G3.segs[6];
  ok(J.judge && J.fast && J.groups.length >= 3, `第 7 段判断关：${J.groups.length} 组旗`);
  let bad = 0, rows = [];
  J.groups.forEach((g, gi) => {
    const ms = g.marks.map(m => Q(...m));
    for (let k = 1; k < ms.length; k++) if (qcmp(ms[k - 1], ms[k]) >= 0) bad++;
    for (let k = 0; k <= g.range; k++) if (!g.marks.some(m => R.eq(m, [k, 1]))) bad++;
    if (g.marks.some(m => R.cmp(m, [g.range, 1]) > 0)) bad++;
    for (const b of g.balls) {
      const v = G3.value(b), V = Q(...v);
      // 独立：between → 严格夹在哪两面旗之间；near → 到每面旗的距离（BigInt）最小且唯一
      let want = -1;
      if (b.ask === 'between') { for (let k = 0; k + 1 < ms.length; k++) if (qcmp(V, ms[k]) > 0 && qcmp(V, ms[k + 1]) < 0) want = k; }
      else {
        const dist = ms.map(m => { const d = [V[0] * m[1] - m[0] * V[1], V[1] * m[1]]; return d[0] < 0n ? [-d[0], d[1]] : d; });
        let best = 0; for (let k = 1; k < dist.length; k++) if (qcmp(dist[k], dist[best]) < 0) best = k;
        const ties = dist.filter(d => qeq(d, dist[best])).length;
        want = ties === 1 ? best : -1;
      }
      const got = G3.region(g.marks, v, b.ask);
      if (want < 0 || got !== want) bad++;
      const [lo, hi] = G3.regionEnds(g.marks, got, b.ask);
      if (!(R.cmp(v, lo) > 0 && R.cmp(v, hi) < 0)) bad++;            // 球的值严格落在杯子张开的那一格里
      if (R.cmp(v, [g.range, 1]) > 0) bad++;
      rows.push(`${b.sum ? b.sum.map(x => x.join('/')).join('+') : b.v.join('/')}${b.ask === 'between' ? '在' + g.marks[got].join('/') + '和' + g.marks[got + 1].join('/') + '之间' : '离' + g.marks[got].join('/') + '最近'}`);
    }
  });
  ok(bad === 0, `判断关每个球的答案唯一、与 BigInt 独立算的一致：${rows.join('；')}`);
  // 杯子张开的格子：between 两头是两面旗；near 两头是到左右旗的正中间，相邻两格首尾相接、铺满整条线
  let tile = true;
  for (const g of J.groups) for (const ask of ['between', 'near']) {
    const n = G3.regionCount(g.marks, ask);
    for (let k = 0; k < n; k++) {
      const [a, b] = G3.regionEnds(g.marks, k, ask);
      if (k === 0 && !R.eq(a, [0, 1])) tile = false;
      if (k === n - 1 && !R.eq(b, [g.range, 1])) tile = false;
      if (k > 0 && !R.eq(G3.regionEnds(g.marks, k - 1, ask)[1], a)) tile = false;
    }
  }
  ok(tile, '杯子能张的格子从 0 到线尾首尾相接、不重不漏（按区间、按最近两种）');
  ok(J.groups.every(g => g.balls.some(b => b.ask === 'between') && g.balls.some(b => b.ask === 'near')), '每组都有「在哪两个数之间」和「离哪个数近」');
  ok(J.groups.some(g => g.balls.some(b => b.sum)), '判断关里也有加法球（接着跳），判断加和在哪两个数之间');
}

console.log(`\n${n} 项检查，${bad ? bad + ' 项不通过' : '全部通过'}`);
process.exit(bad ? 1 : 0);
