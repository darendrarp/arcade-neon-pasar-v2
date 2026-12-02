// NEON PASAR audio: every sound is synthesized with WebAudio — laser zaps,
// dash whooshes, graze ticks, bomb booms, boss-phase alarms and a pentatonic
// market groove that thickens on boss waves. No audio files, nothing to
// load. Sounds start after the first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = 0;
  let step = 0;
  let lastGraze = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'square', vol = 0.5, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.4, delay = 0, cutoff = 2400) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  const SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
  const BASS = [65, 65, 98, 65, 73, 73, 110, 98];

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.32;
      return muted;
    },
    get muted() { return muted; },
    /** Play the sounds for one step's engine events. */
    playEvents(events) {
      if (!ensure()) return;
      for (const ev of events) {
        if (ev === 'shoot') tone(880, 0.06, 'square', 0.07, 320);
        else if (ev === 'kill') { noise(0.12, 0.2); tone(520, 0.09, 'triangle', 0.15, 180); }
        else if (ev === 'dash') noise(0.14, 0.16, 0, 3200);
        else if (ev === 'graze') {
          const now = performance.now();
          if (now - lastGraze > 90) {
            lastGraze = now;
            tone(1568, 0.05, 'sine', 0.12, 2093);
          }
        }
        else if (ev === 'bomb') { noise(0.5, 0.5, 0, 1400); tone(90, 0.45, 'sawtooth', 0.4, 35); }
        else if (ev.startsWith('weapon:')) { tone(700, 0.07, 'square', 0.16, 1050); tone(1050, 0.08, 'square', 0.12, 1400, 0.05); }
        else if (ev.startsWith('comboTier:')) { tone(784, 0.1, 'square', 0.2); tone(1047, 0.14, 'square', 0.2, null, 0.07); }
        else if (ev.startsWith('bossPhase:')) { tone(196, 0.22, 'sawtooth', 0.32, 98); tone(196, 0.22, 'sawtooth', 0.32, 98, 0.24); }
        else if (ev.startsWith('pickup:')) { tone(660, 0.09, 'sine', 0.24); tone(880, 0.1, 'sine', 0.24, null, 0.06); tone(1320, 0.14, 'sine', 0.2, null, 0.12); }
        else if (ev === 'playerHit') { tone(220, 0.3, 'sawtooth', 0.4, 60); noise(0.25, 0.35); }
        else if (ev === 'shieldBlock') tone(1180, 0.12, 'sine', 0.3, 700);
        else if (ev === 'explode') { noise(0.3, 0.42); tone(120, 0.28, 'sawtooth', 0.3, 40); }
        else if (ev === 'bossDown') { tone(392, 0.16, 'square', 0.3); tone(523, 0.16, 'square', 0.3, null, 0.13); tone(659, 0.16, 'square', 0.3, null, 0.26); tone(784, 0.3, 'square', 0.34, null, 0.39); }
        else if (ev === 'waveClear') { tone(523, 0.12, 'triangle', 0.3); tone(784, 0.2, 'triangle', 0.3, null, 0.1); }
        else if (ev === 'gameover') { tone(330, 0.3, 'sawtooth', 0.3, 110); tone(165, 0.5, 'sawtooth', 0.3, 55, 0.25); }
        else if (ev === 'victory') { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'square', 0.28, null, i * 0.14)); }
        else if (ev.startsWith('achievement:')) { tone(1047, 0.12, 'sine', 0.24); tone(1568, 0.18, 'sine', 0.2, null, 0.09); }
        else if (ev.startsWith('ladderMedal:')) { tone(880, 0.12, 'triangle', 0.26); tone(1175, 0.18, 'triangle', 0.24, null, 0.1); }
      }
    },
    /** Market groove while playing; boss waves add a driving drum line. */
    tickMusic(dt, playing, bossActive = false) {
      if (!ctx || muted || !playing) return;
      musicTimer -= dt;
      if (musicTimer > 0) return;
      musicTimer = bossActive ? 0.17 : 0.21;
      step += 1;
      if (step % 2 === 0) tone(BASS[(step / 2) % BASS.length | 0], 0.19, 'triangle', 0.32);
      if (step % 3 === 0) tone(SCALE[(step * 7) % SCALE.length] * 2, 0.12, 'sine', 0.1);
      if (bossActive && step % 2 === 1) noise(0.05, 0.12, 0, 3600);
      if (step % 16 === 0) tone(1568, 0.3, 'sine', 0.07);
    },
  };
}
