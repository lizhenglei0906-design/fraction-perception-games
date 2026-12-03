// 音效：全部用 WebAudio 当场合成，不读任何音频文件，不用付费音效（DESIGN.md 附录 C）。
// 同一件事永远是同一个声音，三款通用：
//   咚 落定    叮 成了    噗 没成（拉杆拨到头也是没成，同一个噗，轻一点）    嚓 切    当 踩到整数 / 越过 1（重音）
//   嗒 轻碰（悬到盘上、按下面的数、杯子吸到旗）    咔 锁住    嘭 球拍地    哗 盘子接长或截短
//   叮叮 同一个地方两个名字    对齐时的持续轻音（手还没松开就有的反馈）
// 有音高的音一律取五声音阶（C D E G A）。没有配乐，也没有任何循环底噪。
'use strict';

const SFX = (() => {
  let ac = null, master = null, muted = false;
  const log = [];                                   // 最近播过的声音（自检用）
  const PENTA = [0, 2, 4, 7, 9];
  // 五声音阶第 i 级（0 = C4）
  function note(i) {
    const o = Math.floor(i / 5), k = ((i % 5) + 5) % 5;
    return 261.63 * Math.pow(2, o + PENTA[k] / 12);
  }
  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.55;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
  }
  function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.55; }
  function rec(name, f) { log.push({ name, f: f ? Math.round(f) : null, t: performance.now() }); if (log.length > 400) log.shift(); }
  const ready = () => ac && ac.state === 'running';

  // ---- 小零件
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function tone(f, t, { type = 'sine', a = 0.004, peak = 0.3, dec = 0.3, glide = null, dest = master } = {}) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + a + dec);
    env(g, t, a, peak, dec);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + a + dec + 0.05);
  }
  let NOISE = null;
  function noiseBuf() {
    if (NOISE) return NOISE;
    const n = ac.sampleRate * 1.0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; }
    return (NOISE = b);
  }
  function noise(t, { type = 'bandpass', f = 2000, q = 1, a = 0.002, peak = 0.3, dec = 0.08, f2 = null } = {}) {
    const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf();
    flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q;
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + a + dec);
    env(g, t, a, peak, dec);
    src.connect(flt); flt.connect(g); g.connect(master);
    src.start(t, Math.random() * 0.5); src.stop(t + a + dec + 0.05);
  }
  const T = (d = 0) => ac.currentTime + 0.005 + d;

  // ---- 各个声音。deg 是五声音阶的级数（整数），给了就按它定音高
  const S = {
    // 落定：马林巴一类的短音（基音 + 约 4 倍的泛音）加一点低频垫底
    dong(deg = 0, d = 0, vol = 1) {
      const f = note(deg); rec('咚', f); if (!ready()) return;
      const t = T(d);
      tone(f, t, { peak: 0.34 * vol, dec: 0.42 });
      tone(f * 3.93, t, { peak: 0.08 * vol, dec: 0.09 });
      tone(f / 2, t, { peak: 0.12 * vol, dec: 0.16, glide: f / 2.6 });
    },
    // 成了：钟琴一类的亮音
    ding(deg = 12, d = 0, vol = 1) {
      const f = note(deg); rec('叮', f); if (!ready()) return;
      const t = T(d);
      tone(f, t, { peak: 0.26 * vol, dec: 0.9 });
      tone(f * 2.76, t, { peak: 0.07 * vol, dec: 0.35 });
      tone(f * 5.4, t, { peak: 0.03 * vol, dec: 0.12 });
    },
    // 同一个地方两个名字：两声叮叠在一起
    dingding(deg = 12, d = 0) { rec('叮叮', note(deg)); S.ding(deg, d, 0.85); S.ding(deg + 2, d + 0.11, 0.85); log.splice(log.length - 2, 2); },
    // 没成：闷的一声（低频下滑 + 闷噪）
    pu(d = 0, vol = 1) {
      rec('噗'); if (!ready()) return;
      const t = T(d);
      tone(150, t, { peak: 0.3 * vol, dec: 0.2, glide: 70 });
      noise(t, { type: 'lowpass', f: 700, q: 0.7, peak: 0.22 * vol, dec: 0.16, f2: 200 });
    },
    // 切：短促的高频擦声
    ca(d = 0, vol = 1) {
      rec('嚓'); if (!ready()) return;
      const t = T(d);
      noise(t, { type: 'highpass', f: 3200, q: 0.8, peak: 0.2 * vol, dec: 0.055 });
      noise(t, { type: 'bandpass', f: 6000, q: 2, peak: 0.08 * vol, dec: 0.03 });
    },
    // 踩到整数 / 越过 1：低沉的钟（非整数倍泛音）
    dang(deg = -5, d = 0) {
      const f = note(deg); rec('当', f); if (!ready()) return;
      const t = T(d);
      tone(f, t, { peak: 0.34, dec: 1.3 });
      tone(f * 2.4, t, { peak: 0.12, dec: 0.7 });
      tone(f * 3.01, t, { peak: 0.06, dec: 0.45 });
    },
    // 轻碰：木鱼一类的短音
    da(deg = 10, d = 0, vol = 1) {
      const f = note(deg); rec('嗒', f); if (!ready()) return;
      const t = T(d);
      tone(f, t, { peak: 0.2 * vol, dec: 0.07, glide: f * 0.8 });
      noise(t, { type: 'bandpass', f: f * 2, q: 4, peak: 0.05 * vol, dec: 0.02 });
    },
    // 锁住：两下很近的硬咔
    ka(d = 0) {
      rec('咔'); if (!ready()) return;
      const t = T(d);
      noise(t, { type: 'bandpass', f: 2600, q: 3, peak: 0.28, dec: 0.025 });
      noise(t + 0.045, { type: 'bandpass', f: 1900, q: 3, peak: 0.22, dec: 0.03 });
    },
    // 球拍地：软的低音
    peng(d = 0) {
      rec('嘭'); if (!ready()) return;
      const t = T(d);
      tone(210, t, { peak: 0.3, dec: 0.14, glide: 120 });
      noise(t, { type: 'lowpass', f: 900, q: 0.7, peak: 0.1, dec: 0.05 });
    },
    // 盘子接长或截短：一段带通噪声扫过去
    hua(d = 0) {
      rec('哗'); if (!ready()) return;
      const t = T(d);
      noise(t, { type: 'bandpass', f: 600, q: 1.2, a: 0.08, peak: 0.16, dec: 0.5, f2: 3000 });
    },
  };

  // 对齐时的持续轻音：一个很轻的正弦，对上就响，离开就收（不是底噪，只在对齐那一刻有）
  let hum = null;
  function humOn(deg) {
    if (!ready()) { if (!hum) rec('对齐轻音'); hum = hum || { fake: true }; return; }
    const f = note(deg);
    if (hum && !hum.fake && Math.abs(hum.f - f) < 0.5) return;
    humOff();
    rec('对齐轻音', f);
    const t = T(), o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 1.5;
    const g2 = ac.createGain(); g2.gain.value = 0.35;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.15);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(master);
    o.start(t); o2.start(t);
    hum = { o, o2, g, f };
  }
  function humOff() {
    if (!hum) return;
    if (!hum.fake && ac) {
      const t = T();
      hum.g.gain.cancelScheduledValues(t);
      hum.g.gain.setValueAtTime(Math.max(0.0001, hum.g.gain.value), t);
      hum.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      hum.o.stop(t + 0.15); hum.o2.stop(t + 0.15);
    }
    hum = null;
  }

  return { unlock, setMuted, get muted() { return muted; }, note, log, humOn, humOff, ...S };
})();
