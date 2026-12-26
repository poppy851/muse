// Synthesised sound: a gentle plucked melody by day, crickets by night,
// and small effects. No audio files; everything is WebAudio oscillators.

export function createAudio() {
  let ctx = null, master = null, muted = false, noteTimer = 0, step = 0;
  const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3];
  const MELODY = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 2, -1];

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch { return false; }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g); g.connect(master);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    update(dt, isNight) {
      if (!ctx || muted) return;
      noteTimer -= dt;
      if (noteTimer <= 0) {
        noteTimer = isNight ? 1.6 : 0.85;
        const degree = MELODY[step % MELODY.length];
        step += 1;
        if (degree >= 0) tone(SCALE[degree] * (isNight ? 0.5 : 1), 1.4, 'triangle', 0.055);
        if (isNight && step % 3 === 0) tone(4200, 0.08, 'sine', 0.012);
      }
    },
    pickup() { tone(880, 0.25, 'sine', 0.12, 1320); },
    coin() { tone(1180, 0.18, 'square', 0.05, 1560); },
    swing() { tone(320, 0.14, 'sawtooth', 0.045, 90); },
    hit() { tone(160, 0.2, 'square', 0.09, 70); },
    hurt() { tone(220, 0.3, 'sawtooth', 0.1, 110); },
    quest() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.11), i * 130)); },
    beacon() { tone(196, 1.6, 'sine', 0.16, 392); tone(587, 1.2, 'triangle', 0.08); },
    splash() { tone(500, 0.3, 'sine', 0.05, 180); },
  };
}
