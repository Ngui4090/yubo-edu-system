/**
 * 纯 Web Audio API 合成音效引擎（零外部音频依赖）
 * - 扭蛋翻滚“哗啦”声
 * - 机械爪移动齿轮嘀嗒声
 * - 抓取卡嗒声
 * - 手滑掉落的滑稽下滑音
 * - 胶囊弹开揭晓时的欢快叮咚 + 礼炮音效
 */
class ClawAudio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('claw_rollcall_muted') === '1';
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(value) {
    this.muted = !!value;
    localStorage.setItem('claw_rollcall_muted', this.muted ? '1' : '0');
  }

  toggleMute() {
    this.setMuted(!this.muted);
    if (!this.muted) this.playTick(760, 0.06);
    return this.muted;
  }

  // 单个清脆齿轮嘀嗒声
  playTick(freq = 640, duration = 0.045) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + duration);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  // 扭蛋翻滚“哗啦哗啦”声（轻快塑料碰撞 + 吹风白噪）
  playShuffle(durationMs = 1150) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const total = durationMs / 1000;

    // 空气吹风柔噪
    const bufLen = Math.floor(ctx.sampleRate * total);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.linearRampToValueAtTime(1600, now + total * 0.5);
    filter.frequency.linearRampToValueAtTime(750, now + total);
    filter.Q.value = 1.4;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.09, now + 0.12);
    nGain.gain.setValueAtTime(0.07, now + total - 0.18);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + total);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + total + 0.02);

    // 随机塑料扭蛋互碰“咕噜哗啦”清脆小音符
    const clicks = 16;
    for (let i = 0; i < clicks; i++) {
      const t = now + (i / clicks) * (total - 0.08) + Math.random() * 0.04;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const base = 520 + Math.random() * 680;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * (0.72 + Math.random() * 0.18), t + 0.045);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    }
  }

  // 抓取合拢“卡嗒”声
  playGrab() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [320, 480].forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, t + 0.055);
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  // 手滑掉落的滑稽下滑音 + 回弹 boing
  playSlip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.42);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);

    // 底部小反弹音
    const bTime = now + 0.46;
    const bOsc = ctx.createOscillator();
    const bGain = ctx.createGain();
    bOsc.type = 'triangle';
    bOsc.frequency.setValueAtTime(180, bTime);
    bOsc.frequency.exponentialRampToValueAtTime(340, bTime + 0.08);
    bOsc.frequency.exponentialRampToValueAtTime(210, bTime + 0.18);
    bGain.gain.setValueAtTime(0.11, bTime);
    bGain.gain.exponentialRampToValueAtTime(0.001, bTime + 0.22);
    bOsc.connect(bGain);
    bGain.connect(ctx.destination);
    bOsc.start(bTime);
    bOsc.stop(bTime + 0.24);
  }

  // 扭蛋“砰”地弹开 + 欢快叮咚礼炮音效
  playPopAndCelebrate() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. 胶囊弹出“砰”
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(220, now);
    popOsc.frequency.exponentialRampToValueAtTime(620, now + 0.06);
    popOsc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
    popGain.gain.setValueAtTime(0.22, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    popOsc.connect(popGain);
    popGain.connect(ctx.destination);
    popOsc.start(now);
    popOsc.stop(now + 0.19);

    // 2. 礼炮沙沙纸屑绽放
    const burstLen = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, burstLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < burstLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / burstLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now + 0.02);

    // 3. 欢快上升大三和弦叮咚（C5 - E5 - G5 - C6）
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + 0.08 + i * 0.095;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }
}

window.clawAudio = new ClawAudio();
