// Emberfall Vale — tiny WebAudio synth: no audio files, everything is an oscillator.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, low) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = low || 900;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(c.destination);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    chop() { noise(0.08, 0.25, 700); tone(180, 0.07, 'square', 0.08, 90); },
    pickup() { tone(620, 0.09, 'sine', 0.12, 940); },
    build() { tone(240, 0.12, 'triangle', 0.14, 360); tone(360, 0.1, 'triangle', 0.1, 520); },
    eat() { tone(520, 0.08, 'sine', 0.1, 700); tone(700, 0.08, 'sine', 0.08, 880); },
    hurt() { tone(140, 0.22, 'sawtooth', 0.16, 60); noise(0.15, 0.18, 500); },
    kill() { tone(300, 0.16, 'square', 0.1, 90); },
    dawn() { tone(523, 0.18, 'sine', 0.1); setTimeout(() => tone(659, 0.22, 'sine', 0.1), 140); },
    howl() { tone(320, 0.9, 'sawtooth', 0.05, 520); },
  };
}
