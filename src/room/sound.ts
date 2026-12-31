// The gym's few sounds: a bell, the hoop, the vending machine and something to dance to, all made on the spot
// with Web Audio, so there are no files to download. Nothing plays unless you tap for it, and it mixes with
// whatever you're already listening to instead of stopping it.

let ac: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!ac) {
      ac = new AudioContext();
      // iOS: play alongside other apps' music, and respect the silent switch.
      const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (s) s.type = 'ambient';
    }
    if (ac.state !== 'running') void ac.resume();
    return ac;
  } catch {
    return null; // no sound here: everything still works without it
  }
}

/** One note that starts at once and dies away. */
function note(a: AudioContext, out: AudioNode, f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', bend = f) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (bend !== f) o.frequency.exponentialRampToValueAtTime(bend, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + len + 0.03);
}

let hiss: AudioBuffer | null = null;
function noise(a: AudioContext, out: AudioNode, at: number, len: number, vol: number, freq: number, type: BiquadFilterType = 'highpass') {
  if (!hiss) {
    hiss = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  n.buffer = hiss;
  f.type = type;
  f.frequency.value = freq;
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  n.connect(f).connect(g).connect(out);
  n.start(at);
  n.stop(at + len);
}

/** The record bell, struck twice. */
export function ringBell() {
  const a = audio();
  if (!a) return;
  for (const [t, v] of [[0, 1], [0.3, 0.7]]) {
    // A bell's overtones aren't whole multiples of its note, which is what makes it sound like metal.
    for (const [k, vol, len] of [[1, 0.2, 2.4], [2.01, 0.1, 1.7], [2.76, 0.08, 1.2], [5.4, 0.04, 0.6]]) note(a, a.destination, 784 * k, a.currentTime + t, len, vol * v);
  }
}

export function hoopSound(how: 'in' | 'short' | 'long') {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  if (how === 'in') {
    noise(a, a.destination, t, 0.28, 0.16, 2600, 'bandpass');
    [659, 880].forEach((f, i) => note(a, a.destination, f, t + 0.12 + i * 0.09, 0.3, 0.09, 'triangle'));
  } else if (how === 'short') note(a, a.destination, 410, t, 0.4, 0.14, 'triangle', 380);
  else note(a, a.destination, 130, t, 0.22, 0.24, 'sine', 80);
}

/** A present opened: four quick notes going up. */
export function tada() {
  const a = audio();
  if (!a) return;
  [523, 659, 784, 1047].forEach((f, i) => note(a, a.destination, f, a.currentTime + i * 0.09, i === 3 ? 0.9 : 0.3, 0.11, 'triangle'));
}

/** A can landing in the tray. */
export function clunk() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.72;
  note(a, a.destination, 170, t, 0.16, 0.24, 'triangle', 70);
  noise(a, a.destination, t, 0.08, 0.1, 900, 'bandpass');
  note(a, a.destination, 120, t + 0.13, 0.12, 0.12, 'triangle', 60);
}

// ---------- Something to dance to ----------

export const BPM = 112;
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
// Four bars, sixteen steps each: a round bass, a few plucked chords and a little tune over the last two.
const BASS = [38, 43, 36, 45];
const CHORDS = [[62, 65, 69, 72], [59, 62, 65, 69], [60, 64, 67, 71], [57, 60, 64, 67]];
const TUNE: Record<number, number> = { 32: 76, 35: 74, 38: 72, 42: 67, 46: 69, 48: 72, 51: 71, 54: 69, 58: 64 };
let loop: { timer: number; out: GainNode } | null = null;

export function startMusic(): boolean {
  const a = audio();
  if (!a) return false;
  if (loop) return true;
  const out = a.createGain();
  out.gain.value = 0.55;
  const soft = a.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 5200;
  out.connect(soft).connect(a.destination);
  const step = 60 / BPM / 4;
  let i = 0, at = a.currentTime + 0.06;
  // Notes are booked a little ahead on the audio clock, so a busy frame never makes it stumble.
  const book = () => {
    if (a.currentTime > at + 1) at = a.currentTime + 0.06; // back from sleep: carry on from now
    for (; at < a.currentTime + 0.3; at += step, i = (i + 1) % 64) {
      const k = i % 16, bar = i >> 4;
      if (k % 4 === 0) note(a, out, 130, at, 0.2, 0.5, 'sine', 45);
      if (k === 4 || k === 12) noise(a, out, at, 0.13, 0.16, 1700, 'bandpass');
      if (k % 2 === 0) noise(a, out, at, k % 4 === 2 ? 0.06 : 0.025, 0.06, 7500);
      if ([0, 3, 6, 10, 11, 14].includes(k)) note(a, out, hz(BASS[bar] + (k === 10 ? 12 : 0)), at, 0.2, 0.22, 'triangle');
      if ([2, 7, 10].includes(k)) for (const n of CHORDS[bar]) note(a, out, hz(n), at, 0.22, 0.035, 'square');
      if (TUNE[i]) note(a, out, hz(TUNE[i]), at, 0.32, 0.09, 'triangle');
    }
  };
  book();
  loop = { timer: window.setInterval(book, 80), out };
  return true;
}

export function stopMusic() {
  if (!loop || !ac) return;
  clearInterval(loop.timer);
  loop.out.gain.setTargetAtTime(0, ac.currentTime, 0.05);
  const { out } = loop;
  setTimeout(() => out.disconnect(), 500);
  loop = null;
}
