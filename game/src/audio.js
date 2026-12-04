// Synthesised sound: every effect is built with WebAudio oscillators and
// filtered noise at run time. The game ships no audio files and makes no
// network request; sound starts only after the player's first gesture.
export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustNodes = null;
  let enabled = true;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Call from any user gesture so the browser unlocks audio. */
  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!enabled || !ensure()) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!enabled || !ensure()) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock,
    toggle() {
      enabled = !enabled;
      if (!enabled) this.stopThrust();
      return enabled;
    },
    get enabled() {
      return enabled;
    },
    /** Short UI blip when a panel opens or a selection changes. */
    blip() {
      tone(740, 0.07, 'sine', 0.12);
    },
    /** The scan ping: a bright tone that falls as the ring expands. */
    scan() {
      tone(1180, 0.5, 'sine', 0.16, 320);
      tone(1760, 0.35, 'triangle', 0.07, 880);
    },
    /** A discovery lands: a small rising arpeggio. */
    discovery() {
      tone(523, 0.16, 'triangle', 0.18);
      setTimeout(() => tone(659, 0.16, 'triangle', 0.18), 90);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.2), 180);
      setTimeout(() => tone(1046, 0.4, 'sine', 0.14), 270);
    },
    /** Landing thud plus a soft settle. */
    land() {
      noiseBurst(0.25, 0.25, 300);
      tone(140, 0.3, 'sine', 0.2, 60);
    },
    /** Docking chime at the home station. */
    dock() {
      tone(392, 0.2, 'sine', 0.16);
      setTimeout(() => tone(523, 0.35, 'sine', 0.16), 140);
    },
    /** Hull hit: a harsh knock. */
    hit() {
      noiseBurst(0.18, 0.3, 900);
      tone(90, 0.22, 'square', 0.12, 45);
    },
    /** Low-fuel / danger alarm, two short beeps. */
    alarm() {
      tone(880, 0.12, 'square', 0.08);
      setTimeout(() => tone(880, 0.12, 'square', 0.08), 160);
    },
    /** Mission complete fanfare. */
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.18), i * 130));
    },
    /** Continuous engine hum while thrusting; call every frame. */
    setThrust(on) {
      if (!enabled || !ensure()) return;
      if (on && !thrustNodes) {
        const len = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.value = 0.0;
        gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.15);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start();
        thrustNodes = { src, gain };
      } else if (!on && thrustNodes) {
        this.stopThrust();
      }
    },
    stopThrust() {
      if (!thrustNodes || !ctx) return;
      const { src, gain } = thrustNodes;
      thrustNodes = null;
      try {
        gain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.12);
        src.stop(ctx.currentTime + 0.15);
      } catch {
        // Already stopped.
      }
    },
  };
}
