// Short envelopes only. No looping source or audio network requests.
let ctx;
let enabled = false;
export function toggleAudio() {
  if (!ctx) ctx = new AudioContext();
  enabled = !enabled;
  if (enabled) ctx.resume();
  else ctx.suspend();
  chime("play");
  return enabled;
}

function note(hz, end, offset, length, type = "sine", volume = 0.085) {
  const start = ctx.currentTime + offset;
  const oscillator = ctx.createOscillator(),
    gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(hz, start);
  oscillator.frequency.exponentialRampToValueAtTime(end, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + length);
}

export function chime(event, pigHit = false) {
  if (!enabled) return;
  if (event === "bonk") {
    note(390, 49, 0, 0.34, "triangle", 0.24);
    note(810, 217, 0.05, 0.17, "square", 0.04);
    if (pigHit) {
      note(165, 380, 0.16, 0.14, "sawtooth", 0.04);
      note(230, 110, 0.26, 0.21, "triangle", 0.13);
    }
    return;
  }
  const tunes = {
    play: [523, 784],
    pause: [587, 392],
    replay: [659, 523, 659],
    new: [392, 523, 659, 987],
    enter: [784, 1175, 988],
    fade: [784, 622, 466, 349, 233],
    survived: [523, 659, 784, 1047, 1319, 1568, 2093],
  };
  tunes[event].forEach((hz, i) =>
    note(hz, event === "fade" ? hz * 0.77 : hz, 0.106 * i, event === "survived" ? 0.74 : 0.4),
  );
}
