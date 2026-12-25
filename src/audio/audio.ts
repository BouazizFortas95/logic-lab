/** All sound is synthesised with Web Audio, so the game ships no audio files. */
let ctx: AudioContext | null = null, out: GainNode, on = true;
export const setSound = (v: boolean) => { on = v; if (ctx) out.gain.setTargetAtTime(v ? 0.45 : 0, ctx.currentTime, 0.05); };
/** Browsers only allow sound after a user gesture, so this runs from clicks. */
function ac() {
  if (!ctx) try { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.45; out.connect(ctx.destination); } catch { return null; }
  void ctx!.resume(); return ctx;
}
function tone(f: number, at: number, len: number, type: OscillatorType, vol: number, slide = f) {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function click(at: number, len: number, freq: number, vol: number) {
  const buf = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * len), ctx!.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.6; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(ctx!.currentTime + at);
}
export type Sfx = 'place' | 'plug' | 'unplug' | 'punch' | 'error' | 'step' | 'lost' | 'win' | 'switch' | 'press' | 'key' | 'tick';
export function sfx(n: Sfx) {
  if (!on || !ac()) return;
  if (n === 'place') { click(0, 0.06, 500, 1); tone(120, 0, 0.12, 'sine', 0.4, 60); }
  if (n === 'plug') { click(0, 0.035, 1300, 0.8); tone(240, 0, 0.05, 'sine', 0.2, 160); }
  if (n === 'unplug') click(0, 0.05, 1800, 0.7);
  if (n === 'punch') { click(0, 0.03, 900, 0.9); click(0.035, 0.02, 3000, 0.4); }
  if (n === 'switch') { click(0, 0.03, 1500, 0.8); click(0.035, 0.025, 800, 0.5); }
  if (n === 'press') { click(0, 0.03, 2400, 0.6); click(0.09, 0.025, 1700, 0.4); }
  if (n === 'key') { click(0, 0.05, 700, 1); click(0.07, 0.04, 420, 0.7); }
  if (n === 'tick') click(0, 0.012, 3400, 0.14);
  if (n === 'error') { tone(210, 0, 0.16, 'triangle', 0.35, 150); tone(150, 0.14, 0.2, 'triangle', 0.35, 105); }
  if (n === 'step') { tone(880, 0, 0.09, 'sine', 0.2); tone(1320, 0.08, 0.16, 'sine', 0.2); }
  if (n === 'lost') tone(420, 0, 0.35, 'sine', 0.3, 140);
  if (n === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.45, 'triangle', 0.22));
}
