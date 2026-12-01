// Emberfall Vale — synthesized sound. One clear job: every sound the game
// makes, built from oscillators and filtered noise, with no audio files and
// no network. Silent until the player's first gesture (browsers demand it),
// and M mutes everything.

/** Build the sound board. Safe to call before any gesture; it stays quiet. */
export function createAudio() {
  const sfx = {
    ctx: null,
    master: null,
    fireGain: null,
    muted: false,
    started: false,
  };

  /** Open the AudioContext on the player's first click or keypress. */
  sfx.unlock = () => {
    if (sfx.started) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      sfx.ctx = new Ctx();
      sfx.master = sfx.ctx.createGain();
      sfx.master.gain.value = sfx.muted ? 0 : 0.5;
      sfx.master.connect(sfx.ctx.destination);
      // A looping whisper of noise, gain-driven, for the campfire crackle.
      const length = sfx.ctx.sampleRate;
      const buffer = sfx.ctx.createBuffer(1, length, sfx.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = sfx.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = sfx.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      sfx.fireGain = sfx.ctx.createGain();
      sfx.fireGain.gain.value = 0;
      noise.connect(filter);
      filter.connect(sfx.fireGain);
      sfx.fireGain.connect(sfx.master);
      noise.start();
      sfx.started = true;
    } catch {
      // Headless or no audio device: the game plays on silently.
    }
  };

  /** Flip mute; returns the new muted state. */
  sfx.toggleMute = () => {
    sfx.muted = !sfx.muted;
    if (sfx.master) sfx.master.gain.value = sfx.muted ? 0 : 0.5;
    return sfx.muted;
  };

  /** How close the nearest lit fire is: drives the crackle volume. */
  sfx.setFireDistance = (distance) => {
    if (!sfx.fireGain || !sfx.ctx) return;
    const closeness = Math.max(0, 1 - distance / 320);
    sfx.fireGain.gain.setTargetAtTime(closeness * closeness * 0.12, sfx.ctx.currentTime, 0.3);
  };

  /** One short tone: a frequency slide with an exponential fade. */
  function tone(freqFrom, freqTo, seconds, type, volume) {
    if (!sfx.ctx || !sfx.master || sfx.muted) return;
    try {
      const now = sfx.ctx.currentTime;
      const osc = sfx.ctx.createOscillator();
      const gain = sfx.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), now + seconds);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
      osc.connect(gain);
      gain.connect(sfx.master);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    } catch {
      // Ignore audio errors; the game must never fail over sound.
    }
  }

  /** One burst of noise through a band-pass filter: thocks and crunches. */
  function thud(freq, seconds, volume) {
    if (!sfx.ctx || !sfx.master || sfx.muted) return;
    try {
      const now = sfx.ctx.currentTime;
      const length = Math.floor(sfx.ctx.sampleRate * seconds);
      const buffer = sfx.ctx.createBuffer(1, length, sfx.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = sfx.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = sfx.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 1.2;
      const gain = sfx.ctx.createGain();
      gain.gain.value = volume;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(sfx.master);
      src.start(now);
    } catch {
      // Ignore audio errors; the game must never fail over sound.
    }
  }

  sfx.swing = () => tone(320, 140, 0.12, 'sine', 0.10);
  sfx.chop = () => { thud(900, 0.08, 0.5); tone(180, 90, 0.08, 'triangle', 0.18); };
  sfx.stone = () => { thud(2400, 0.05, 0.4); tone(520, 300, 0.05, 'square', 0.06); };
  sfx.pickup = () => tone(660, 990, 0.09, 'sine', 0.14);
  sfx.eat = () => { tone(300, 420, 0.1, 'sine', 0.14); setTimeout(() => tone(360, 520, 0.1, 'sine', 0.12), 110); };
  sfx.build = () => { thud(500, 0.12, 0.55); tone(140, 90, 0.14, 'triangle', 0.2); };
  sfx.hurt = () => tone(220, 70, 0.25, 'sawtooth', 0.22);
  sfx.wolfDie = () => tone(300, 60, 0.35, 'sawtooth', 0.16);
  sfx.growl = () => tone(90, 55, 0.7, 'sawtooth', 0.10);
  sfx.cook = () => tone(500, 760, 0.15, 'sine', 0.14);
  sfx.win = () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.3, 'triangle', 0.18), i * 140)); };
  sfx.lose = () => { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, f * 0.9, 0.35, 'triangle', 0.16), i * 170)); };
  return sfx;
}
