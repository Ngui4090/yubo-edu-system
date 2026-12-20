(function (global) {
  'use strict';

  var ctx = null;
  var enabled = true;
  var noiseBuffer = null;

  // 五声音阶（宫商角徵羽）频率表，让翻签亮名声音温润悦耳
  var PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    if (!noiseBuffer && ctx) {
      var len = Math.floor(ctx.sampleRate * 0.2);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = !!val;
  }

  function unlock() {
    ensureContext();
  }

  // 竹签相互撞击的清脆木声
  function playShakeTick(intensity) {
    var c = ensureContext();
    if (!c || !noiseBuffer) return;
    var now = c.currentTime;
    var vol = Math.min(1, Math.max(0.18, intensity || 0.6));

    // 短促噪声点击
    var src = c.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150 + Math.random() * 900;
    filter.Q.value = 5.5 + Math.random() * 3.5;

    var gain = c.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16 * vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045 + Math.random() * 0.025);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + 0.08);

    // 筒身木质低频共振
    var osc = c.createOscillator();
    osc.type = 'triangle';
    var baseFreq = 230 + Math.random() * 110;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, now + 0.05);

    var oGain = c.createGain();
    oGain.gain.setValueAtTime(0.001, now);
    oGain.gain.exponentialRampToValueAtTime(0.09 * vol, now + 0.003);
    oGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    osc.connect(oGain);
    oGain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // 签子滑出筒口的轻快响声
  function playStickEject() {
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;

    var osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(980 + Math.random() * 180, now + 0.075);

    var gain = c.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // 签子落地轻叩声
  function playStickLand(index) {
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var pitchJitter = (Math.random() - 0.5) * 60 + ((index || 0) % 5) * 28;

    var osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340 + pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(160 + pitchJitter * 0.3, now + 0.055);

    var gain = c.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  // 拿起翻面亮名的清脆玉磬泛音
  function playReveal(index) {
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var freq = PENTATONIC[(index || 0) % PENTATONIC.length];

    // 基频
    var osc1 = c.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // 高泛音
    var osc2 = c.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    var g1 = c.createGain();
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.exponentialRampToValueAtTime(0.13, now + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);

    var g2 = c.createGain();
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(c.destination);
    g2.connect(c.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.58);
    osc2.stop(now + 0.28);
  }

  // 全部翻开/完成的温和收尾和弦
  function playComplete() {
    var c = ensureContext();
    if (!c) return;
    var notes = [523.25, 659.25, 783.99, 1046.5];
    var now = c.currentTime;
    notes.forEach(function (f, i) {
      var t = now + i * 0.065;
      var osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);

      var gain = c.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.06, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  global.LuckyAudio = {
    setEnabled: setEnabled,
    unlock: unlock,
    playShakeTick: playShakeTick,
    playStickEject: playStickEject,
    playStickLand: playStickLand,
    playReveal: playReveal,
    playComplete: playComplete
  };
})(window);
