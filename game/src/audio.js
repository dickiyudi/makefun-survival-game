// All sound is synthesised with WebAudio: no audio files, no network. The context is
// created on the first user gesture (browsers block sound before one), and every effect
// is a short envelope over an oscillator or a burst of filtered noise.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** A short tone that slides from `from` Hz to `to` Hz. */
  function tone(from, to, seconds, type, volume, delay = 0) {
    if (!ensure() || muted) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  /** A burst of noise through a low-pass filter: chops, thuds, splashes, fire. */
  function noise(seconds, filterHz, volume, delay = 0) {
    if (!ensure() || muted) return;
    const start = context.currentTime + delay;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterHz;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    /** Call from any key or click handler so the context may start. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    chop() {
      noise(0.09, 900, 0.5);
      tone(180, 90, 0.08, 'triangle', 0.25);
    },
    pickup() {
      tone(660, 660, 0.07, 'sine', 0.3);
      tone(990, 990, 0.1, 'sine', 0.25, 0.07);
    },
    eat() {
      tone(300, 180, 0.12, 'sine', 0.3);
      noise(0.08, 1200, 0.2, 0.05);
    },
    drink() {
      tone(500, 900, 0.18, 'sine', 0.2);
      tone(700, 1100, 0.15, 'sine', 0.15, 0.12);
    },
    /** A splash when the player drinks from the pond. */
    splash() {
      noise(0.2, 1400, 0.3);
      tone(400, 700, 0.15, 'sine', 0.15, 0.05);
    },
    craft() {
      tone(523, 523, 0.09, 'triangle', 0.3);
      tone(659, 659, 0.09, 'triangle', 0.3, 0.09);
      tone(784, 784, 0.16, 'triangle', 0.3, 0.18);
    },
    fire() {
      noise(0.25, 2400, 0.3);
      tone(220, 440, 0.2, 'sawtooth', 0.12);
    },
    swing() {
      noise(0.12, 1800, 0.25);
    },
    hit() {
      noise(0.08, 700, 0.5);
      tone(140, 70, 0.1, 'square', 0.2);
    },
    hurt() {
      tone(220, 110, 0.25, 'sawtooth', 0.35);
      noise(0.15, 500, 0.3);
    },
    wolfDie() {
      tone(300, 60, 0.4, 'sawtooth', 0.25);
    },
    /** A distant wolf howl: two rising-falling sines a fifth apart. */
    howl() {
      tone(420, 620, 1.1, 'sine', 0.16);
      tone(630, 880, 1.0, 'sine', 0.09, 0.15);
      tone(520, 380, 0.7, 'sine', 0.1, 0.9);
    },
    dayChime() {
      tone(523, 523, 0.15, 'sine', 0.25);
      tone(659, 659, 0.15, 'sine', 0.25, 0.14);
      tone(784, 784, 0.3, 'sine', 0.25, 0.28);
    },
    nightFall() {
      tone(392, 392, 0.2, 'triangle', 0.25);
      tone(311, 311, 0.35, 'triangle', 0.25, 0.18);
    },
    gameOver() {
      tone(392, 392, 0.25, 'triangle', 0.3);
      tone(330, 330, 0.25, 'triangle', 0.3, 0.24);
      tone(262, 196, 0.7, 'triangle', 0.3, 0.48);
    },
    /** Campfire crackle while the player stands near a lit fire: soft random pops. */
    startCrackle() {
      if (crackleTimer !== null) return;
      crackleTimer = window.setInterval(() => {
        if (!muted) noise(0.05, 3000, 0.06 + Math.random() * 0.08);
      }, 260);
    },
    stopCrackle() {
      if (crackleTimer !== null) {
        window.clearInterval(crackleTimer);
        crackleTimer = null;
      }
    },
  };
}
