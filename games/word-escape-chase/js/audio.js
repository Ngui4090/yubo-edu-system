/**
 * Lightweight Web Audio SFX + SpeechSynthesis helper (zero external assets).
 */
const GameAudio = (() => {
  let ctx = null;
  let soundEnabled = true;
  let voiceEnabled = true;

  function getCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration = 0.12, type = 'sine', volume = 0.12, delay = 0) {
    if (!soundEnabled) return;
    const ac = getCtx();
    if (!ac) return;
    const start = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function playDice() {
    for (let i = 0; i < 6; i++) {
      tone(320 + Math.random() * 260, 0.045, 'triangle', 0.08, i * 0.065);
    }
    tone(660, 0.14, 'triangle', 0.12, 0.44);
  }

  function playCorrect() {
    tone(523.25, 0.12, 'triangle', 0.14, 0);
    tone(659.25, 0.14, 'triangle', 0.14, 0.09);
    tone(783.99, 0.22, 'sine', 0.16, 0.18);
  }

  function playWrong() {
    tone(260, 0.16, 'sawtooth', 0.08, 0);
    tone(200, 0.26, 'sawtooth', 0.08, 0.12);
  }

  function playStep(isCop = false) {
    if (isCop) {
      tone(220, 0.08, 'square', 0.05, 0);
      tone(277, 0.07, 'square', 0.04, 0.05);
    } else {
      tone(440, 0.06, 'sine', 0.09, 0);
      tone(587, 0.06, 'sine', 0.07, 0.04);
    }
  }

  function playGem() {
    tone(880, 0.12, 'sine', 0.14, 0);
    tone(1174.66, 0.16, 'sine', 0.14, 0.08);
    tone(1567.98, 0.28, 'triangle', 0.15, 0.16);
  }

  function playAlert() {
    tone(660, 0.12, 'square', 0.04, 0);
    tone(520, 0.12, 'square', 0.04, 0.14);
  }

  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.52, 0.64];
    notes.forEach((n, idx) => tone(n, 0.26, 'triangle', 0.15, times[idx]));
  }

  function playCaught() {
    tone(440, 0.18, 'sawtooth', 0.09, 0);
    tone(330, 0.18, 'sawtooth', 0.09, 0.18);
    tone(220, 0.38, 'sawtooth', 0.1, 0.36);
  }

  function speak(word, force = false) {
    if (!force && !voiceEnabled) return;
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(word));
      utter.lang = 'en-US';
      utter.rate = 0.88;
      utter.pitch = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted environments
    }
  }

  return {
    playDice,
    playCorrect,
    playWrong,
    playStep,
    playGem,
    playAlert,
    playWin,
    playCaught,
    speak,
    toggleSound() {
      soundEnabled = !soundEnabled;
      return soundEnabled;
    },
    toggleVoice() {
      voiceEnabled = !voiceEnabled;
      return voiceEnabled;
    },
    isSoundEnabled: () => soundEnabled,
    isVoiceEnabled: () => voiceEnabled,
  };
})();
