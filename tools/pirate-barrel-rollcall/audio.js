// 纯 Web Audio API 合成课堂音效，无需外部音频文件
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  playClick() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.055);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  playHover() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.03);
    gain.gain.setValueAtTime(0.035, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  // 安全插签：嗖 -> 木桶咔嗒声
  playStabSafe() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Whoosh noise
    const bufSize = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1200, t);
    filter.frequency.exponentialRampToValueAtTime(420, t + 0.13);
    filter.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.18, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(t);

    // Wood thud + mechanical click
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(210, t + 0.06);
    thud.frequency.exponentialRampToValueAtTime(75, t + 0.18);
    thudGain.gain.setValueAtTime(0.28, t + 0.06);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    thud.connect(thudGain).connect(ctx.destination);
    thud.start(t + 0.06);
    thud.stop(t + 0.2);

    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = "square";
    click.frequency.setValueAtTime(520, t + 0.09);
    click.frequency.exponentialRampToValueAtTime(260, t + 0.125);
    clickGain.gain.setValueAtTime(0.08, t + 0.09);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    click.connect(clickGain).connect(ctx.destination);
    click.start(t + 0.09);
    click.stop(t + 0.135);
  }

  // 海盗弹出：紧张咔嚓 -> 弹簧 BOING -> 欢呼号角
  playPiratePop() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;

    // 1. Impact boom
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = "sawtooth";
    boom.frequency.setValueAtTime(160, t);
    boom.frequency.exponentialRampToValueAtTime(42, t + 0.28);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(520, t);
    boomGain.gain.setValueAtTime(0.32, t);
    boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    boom.connect(lp).connect(boomGain).connect(ctx.destination);
    boom.start(t);
    boom.stop(t + 0.32);

    // 2. Spring BOING!
    const boing = ctx.createOscillator();
    const boingLfo = ctx.createOscillator();
    const boingLfoGain = ctx.createGain();
    const boingGain = ctx.createGain();

    boing.type = "sine";
    boing.frequency.setValueAtTime(180, t + 0.02);
    boing.frequency.exponentialRampToValueAtTime(640, t + 0.22);
    boing.frequency.exponentialRampToValueAtTime(360, t + 0.65);

    boingLfo.frequency.setValueAtTime(18, t + 0.02);
    boingLfoGain.gain.setValueAtTime(95, t + 0.02);
    boingLfoGain.gain.exponentialRampToValueAtTime(10, t + 0.65);
    boingLfo.connect(boingLfoGain).connect(boing.frequency);

    boingGain.gain.setValueAtTime(0.28, t + 0.02);
    boingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
    boing.connect(boingGain).connect(ctx.destination);
    boing.start(t + 0.02);
    boingLfo.start(t + 0.02);
    boing.stop(t + 0.7);
    boingLfo.stop(t + 0.7);

    // 3. Cheerful brass fanfare (C5 - E5 - G5 - C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = t + 0.14 + idx * 0.085;
      const dur = idx === notes.length - 1 ? 0.55 : 0.18;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      o.connect(g).connect(ctx.destination);
      o.start(start);
      o.stop(start + dur + 0.02);
    });
  }

  playReset() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392, 523.25, 659.25].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      const s = t + i * 0.06;
      o.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.12, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(s);
      o.stop(s + 0.2);
    });
  }
}

export const sound = new SoundEngine();
