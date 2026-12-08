// faceplate.js — studio-style plugin fronts for every effect: a branded header, a live display that
// draws what the effect is doing, big "hero" knobs for the main controls, and switches instead of menus.
import { h, knob, fitCanvas, select, fmtParam, drawWave } from '../util.js';
import { FX_DEFS, SYNC, GEQ, GATES, PUMP_RATES, softClip } from '../fx.js';

/* ---------- skins: color, one-line description, hero controls, display ---------- */
const S = (color, tag, hero, disp, opts = {}) => ({ color, tag, hero, disp, ...opts });
export const SKINS = {
  eq: S('#7fd1ff', 'Five-band parametric equalizer', ['lsg', 'p1g', 'p2g', 'p3g', 'hsg'], 'eqresp', { groups: [['Low cut', ['hpf']], ['Low shelf', ['lsg', 'lsf']], ['Bell 1', ['p1g', 'p1f', 'p1q']], ['Bell 2', ['p2g', 'p2f', 'p2q']], ['Bell 3', ['p3g', 'p3f', 'p3q']], ['High shelf', ['hsg', 'hsf']], ['High cut', ['lpf']], ['Output', ['out']]] }),
  comp: S('#ffb547', 'Glue, punch and control', ['thr', 'ratio'], 'comp', { live: true }),
  limiter: S('#ff6b8b', 'Brickwall loudness', ['gain', 'ceil'], 'limiter', { live: true }),
  delay: S('#5ee0c8', 'Tempo-synced echoes', ['time', 'fb', 'wet'], 'delay'),
  reverb: S('#a98bff', 'Rooms, halls and plates', ['decay', 'size', 'wet'], 'reverb'),
  conv: S('#c3adff', 'Real spaces from impulse files', ['wet'], 'conv'),
  dist: S('#ff7a45', 'Drive from warm to wrecked', ['drive', 'tone'], 'dist'),
  clip: S('#ffd84d', 'Rounds off peaks before they crackle', ['thr', 'post'], 'clip'),
  chorus: S('#6fe3ff', 'Thick, wide, shimmering', ['rate', 'depth', 'wet'], 'lfo', { live: true }),
  phaser: S('#b6ff6a', 'Sweeping notches', ['rate', 'depth', 'center'], 'phaser', { live: true }),
  filter: S('#ff5fd2', 'Moving low/high/band-pass', ['cut', 'res', 'depth'], 'filter', { live: true }),
  crusher: S('#9cff57', 'Bits and sample-rate crunch', ['bits', 'down'], 'crusher'),
  stereo: S('#7fa8ff', 'Width and placement', ['width', 'pan'], 'stereo'),
  tape: S('#e8b07a', 'Wobble, hiss and warmth', ['wow', 'sat', 'tone'], 'tape', { live: true }),
  flanger: S('#ff9de2', 'Jet-plane comb sweeps', ['rate', 'depth', 'fb'], 'lfo', { live: true }),
  tremolo: S('#ffcf6b', 'Rhythmic volume', ['rate', 'depth'], 'trem', { live: true }),
  autopan: S('#79f2c0', 'Left-right motion', ['rate', 'depth'], 'pan', { live: true }),
  ringmod: S('#ff8f5e', 'Metallic sidebands', ['freq', 'wet'], 'ring'),
  comb: S('#8ef0ff', 'Pitched resonances', ['freq', 'fb'], 'comb'),
  formant: S('#ff9f9f', 'Talking vowel filter', ['vowel', 'shift'], 'formant', { live: true }),
  multitap: S('#63f5b0', 'Three synced echo taps', ['l1', 'l2', 'l3'], 'multitap', { groups: [['Tap 1', ['t1', 'l1', 'p1']], ['Tap 2', ['t2', 'l2', 'p2']], ['Tap 3', ['t3', 'l3', 'p3']], ['Echoes', ['fb', 'lc', 'hc']], ['Mix', ['wet', 'dry']]] }),
  geq: S('#ffb547', 'Ten fixed bands', [], 'geq'),
  multiband: S('#ff9f43', 'Three-band dynamics', ['tL', 'tM', 'tH'], 'multiband', { live: true, groups: [['Low', ['tL', 'gL']], ['Mid', ['tM', 'gM']], ['High', ['tH', 'gH']], ['Crossover', ['x1', 'x2']], ['Dynamics', ['ratio', 'att', 'rel']]] }),
  exciter: S('#fff07a', 'Air and sparkle', ['freq', 'amount'], 'exciter'),
  subenh: S('#8e7dff', 'Deeper low end', ['freq', 'boost'], 'subenh'),
  pump: S('#4dd8ff', 'Sidechain-style ducking', ['depth', 'release'], 'pump', { live: true }),
  stutter: S('#ff6fb0', 'Rhythmic gate patterns', ['depth'], 'stutter', { live: true }),
  gate: S('#b4c2d6', 'Silence between hits', ['thr', 'range'], 'gate'),
  trans: S('#ffa36b', 'Shape attack and sustain', ['attack', 'sustain'], 'trans'),
  wah: S('#d0ff5e', 'Envelope-driven wah', ['sens', 'base', 'range'], 'wah', { live: true })
};
export const hasFace = type => !!SKINS[type];
export const FACE_SIZE = { geq: [660, 450], multitap: [700, 480], multiband: [700, 480], eq: [820, 500] };

/* ---------- drawing helpers ---------- */
const lg = (x, a, b) => Math.log(x / a) / Math.log(b / a);
const dB = v => 20 * Math.log10(Math.max(1e-6, v));
function screen(c, w, H, col) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120f18'); g.addColorStop(1, '#0c0a11'); c.fillStyle = g; c.fillRect(0, 0, w, H);
  c.strokeStyle = 'rgba(255,255,255,.045)'; c.lineWidth = 1;
  for (let i = 1; i < 8; i++) { const x = Math.round(i / 8 * w) + 0.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  for (let i = 1; i < 4; i++) { const y = Math.round(i / 4 * H) + 0.5; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  c.font = '10px Manrope, system-ui'; c.textBaseline = 'alphabetic'; c.strokeStyle = col; c.fillStyle = col;
}
function glow(c, col, fn, width = 2) { c.save(); c.strokeStyle = col; c.lineWidth = width; c.shadowColor = col; c.shadowBlur = 8; c.beginPath(); fn(); c.stroke(); c.restore(); }
function fillUnder(c, col, H, fn) { c.save(); const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, col + '55'); g.addColorStop(1, col + '05'); c.fillStyle = g; c.beginPath(); fn(); c.fill(); c.restore(); }
function plot(c, w, H, f, steps = 240, y0 = null) { for (let i = 0; i <= steps; i++) { const u = i / steps, y = f(u); i ? c.lineTo(u * w, y) : c.moveTo(u * w, y); } if (y0 != null) { c.lineTo(w, y0); c.lineTo(0, y0); c.closePath(); } }
const label = (c, t, x, y, col = '#8f84a3') => { c.save(); c.font = '600 10.5px Manrope, system-ui'; const w = c.measureText(t).width; c.fillStyle = 'rgba(8,6,11,.78)'; c.fillRect(x - 3, y - 11, w + 6, 15); c.fillStyle = col; c.fillText(t, x, y); c.restore(); };
function freqAxis(c, w, H) { for (const [f, t] of [[100, '100'], [1000, '1k'], [10000, '10k']]) { const x = lg(f, 20, 20000) * w; c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(Math.round(x), 0, 1, H); label(c, t, x + 3, H - 4); } }
const lfoVal = (shape, ph) => { ph = ((ph % 1) + 1) % 1; return shape === 1 ? 1 - 4 * Math.abs(ph - 0.5) : shape === 2 ? (ph < 0.5 ? 1 : -1) : shape === 3 ? 2 * ph - 1 : Math.sin(ph * Math.PI * 2); };
const syncHz = (p, bpm, key = 'sync') => { const b = SYNC[p[key] | 0]?.[1]; return b ? bpm / 60 / b : p.rate; };
let scratch = null;
function biquadResp(ctx, type, f, q, gain = 0, N = 200) {
  if (!ctx) return null; scratch ||= ctx.createBiquadFilter(); scratch.type = type; scratch.frequency.value = f; scratch.Q.value = q; scratch.gain.value = gain;
  const fr = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N); for (let i = 0; i < N; i++) fr[i] = 20 * Math.pow(1000, i / (N - 1)); scratch.getFrequencyResponse(fr, mag, ph); return mag;
}
function distCurve(type, k, x) { return type === 1 ? Math.max(-1, Math.min(1, k * x)) : type === 2 ? Math.sin(k * x * Math.PI / 2) : type === 3 ? (1 + k) * x / (1 + k * Math.abs(x)) : type === 4 ? (x >= 0 ? Math.tanh(k * x) : Math.tanh(k * x * 0.4) * 0.8) : Math.tanh(k * x); }
function grMeter(c, w, H, red, col) { const r = Math.min(24, Math.max(0, -red || 0)), hh = r / 24 * (H - 20); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(w - 16, 10, 8, H - 20); c.fillStyle = col; c.fillRect(w - 16, 10, 8, hh); label(c, 'GR', w - 19, H - 3); if (r > 0.1) label(c, '-' + r.toFixed(1), w - 52, 20, col); }
const VOWELS = [[800, 1150, 2900], [400, 1600, 2700], [350, 1700, 2700], [450, 800, 2830], [325, 700, 2530]];

/* ---------- displays: (c, w, H, p, x) where x = { col, t, fx, bpm, ctx, app } ---------- */
const DISP = {
  eqresp(c, w, H, p, x) {
    freqAxis(c, w, H); const fx = x.fx; if (!fx?.response) return; const N = 200, fr = new Float32Array(N); for (let i = 0; i < N; i++) fr[i] = 20 * Math.pow(1000, i / (N - 1));
    const mag = fx.response(fr), Y = v => H / 2 - Math.max(-18, Math.min(18, dB(v))) / 40 * H;
    label(c, '+12', 4, H / 2 - 12 / 40 * H + 3); label(c, '-12', 4, H / 2 + 12 / 40 * H + 3);
    fillUnder(c, x.col, H, () => { for (let i = 0; i < N; i++) { const xx = i / (N - 1) * w; i ? c.lineTo(xx, Y(mag[i])) : c.moveTo(xx, Y(mag[i])); } c.lineTo(w, H / 2); c.lineTo(0, H / 2); });
    glow(c, x.col, () => { for (let i = 0; i < N; i++) { const xx = i / (N - 1) * w; i ? c.lineTo(xx, Y(mag[i])) : c.moveTo(xx, Y(mag[i])); } });
  },
  comp(c, w, H, p, x, lim = false) {
    const W2 = w - 28, X = d => (d + 60) / 60 * W2, Y = d => H - (d + 60) / 60 * H;
    const thr = lim ? p.ceil : p.thr, ratio = lim ? 50 : p.ratio, knee = lim ? 0 : p.knee || 0, pre = lim ? p.gain : 0;
    const out = d => { d += pre; const o = d - thr; if (2 * o < -knee) return d; if (2 * Math.abs(o) <= knee) return d + (1 / ratio - 1) * (o + knee / 2) ** 2 / (2 * knee); return thr + o / ratio; };
    glow(c, 'rgba(255,255,255,.14)', () => { c.moveTo(X(-60), Y(-60)); c.lineTo(X(0), Y(0)); }, 1);
    c.fillStyle = x.col + '22'; c.fillRect(X(thr), 0, W2 - X(thr), H);
    glow(c, x.col, () => { for (let d = -60; d <= 0; d += 0.5) { const yy = Y(Math.min(0, out(d))); d > -60 ? c.lineTo(X(d), yy) : c.moveTo(X(d), yy); } });
    label(c, (lim ? 'ceiling ' : 'threshold ') + thr.toFixed(1) + ' dB', Math.min(X(thr) + 4, W2 - 110), 14, x.col);
    grMeter(c, w, H, x.fx?.comp?.reduction, x.col);
  },
  limiter(c, w, H, p, x) { DISP.comp(c, w, H, p, x, true); },
  gate(c, w, H, p, x) {
    const X = d => (d + 80) / 80 * w, Y = d => H - (d + 80) / 80 * H;
    glow(c, 'rgba(255,255,255,.14)', () => { c.moveTo(X(-80), Y(-80)); c.lineTo(X(0), Y(0)); }, 1);
    glow(c, x.col, () => { for (let d = -80; d <= 0; d += 0.5) { const o = d < p.thr ? Math.max(-80, d + p.range) : d; d > -80 ? c.lineTo(X(d), Y(o)) : c.moveTo(X(d), Y(o)); } });
    c.fillStyle = x.col + '22'; c.fillRect(0, 0, X(p.thr), H); label(c, 'closed below ' + p.thr.toFixed(0) + ' dB', 6, 14, x.col);
  },
  delay(c, w, H, p, x) {
    const beats = SYNC[p.sync | 0]?.[1], sec = beats ? beats * 60 / x.bpm : p.time / 1000, span = Math.max(2, sec * 8);
    label(c, beats ? SYNC[p.sync | 0][0] + ' · ' + Math.round(sec * 1000) + ' ms' : Math.round(p.time) + ' ms', 6, 14, x.col);
    let a = p.wet; for (let k = 1; k * sec < span && a > 0.01; k++) { const xx = k * sec / span * (w - 20) + 10, hh = a * (H - 30); c.fillStyle = p.pp ? (k % 2 ? x.col : '#ffffffaa') : x.col; c.shadowColor = x.col; c.shadowBlur = 8; c.fillRect(xx - 3, H - 10 - hh, 6, hh); a *= p.fb; }
    c.shadowBlur = 0; c.fillStyle = '#ffffffcc'; c.fillRect(8, H - 10 - p.dry * (H - 30), 6, p.dry * (H - 30)); label(c, 'dry', 4, H - 2);
  },
  multitap(c, w, H, p, x) {
    const taps = [1, 2, 3].map(i => ({ s: (SYNC[(p['t' + i] | 0) + 1]?.[1] || 0.5) * 60 / x.bpm, l: p['l' + i], pan: p['p' + i] })), span = Math.max(...taps.map(t => t.s)) * 2.4;
    for (const t of taps) { let a = t.l * p.wet; for (let k = 0; k < 4 && a > 0.02; k++) { const xx = (t.s * (k + 1)) / span * (w - 20) + 10, hh = a * (H - 34); c.globalAlpha = 1 - k * 0.22; c.fillStyle = t.pan < -0.2 ? '#7fa8ff' : t.pan > 0.2 ? '#ff8fb8' : x.col; c.fillRect(xx - 3, H - 12 - hh, 6, hh); a *= p.fb; } }
    c.globalAlpha = 1; label(c, 'blue = left  ·  pink = right', 6, 14);
  },
  reverb(c, w, H, p, x) {
    const pre = (p.pre || 0) / 1000, span = Math.max(1.5, pre + p.decay * 1.3), X = t => t / span * w;
    fillUnder(c, x.col, H, () => { c.moveTo(X(pre), H); for (let t = pre; t <= span; t += span / 200) c.lineTo(X(t), H - 8 - (H - 28) * Math.exp(-(t - pre) * 6.9 / p.decay) * (1 - p.damp * 0.3 * (t - pre) / span)); c.lineTo(w, H); });
    glow(c, x.col, () => { for (let t = pre; t <= span; t += span / 200) { const y = H - 8 - (H - 28) * Math.exp(-(t - pre) * 6.9 / p.decay); t > pre ? c.lineTo(X(t), y) : c.moveTo(X(t), y); } });
    for (let i = 0; i < 9; i++) { const t = pre + (0.004 + i * 0.011) * (0.5 + p.size); c.fillStyle = '#ffffffaa'; c.fillRect(X(t), H - 8 - (H - 28) * (0.9 - i * 0.07), 2, (H - 28) * (0.9 - i * 0.07)); }
    label(c, p.decay.toFixed(1) + ' s decay · ' + Math.round(p.pre) + ' ms pre-delay', 6, 14, x.col);
  },
  conv(c, w, H, p, x) {
    const s = x.app.samples.get(p.ir); if (!s) return label(c, 'Choose an impulse below', 10, H / 2);
    if (!s.buffer) { x.app.loadSample(p.ir).then(() => x.redraw()); return label(c, 'Loading ' + s.name + '…', 10, H / 2); }
    c.save(); if (p.rev) { c.translate(w, 0); c.scale(-1, 1); } drawWave(c, s.buffer, 0, 18, w, H - 22, x.col); c.restore(); label(c, s.name + (p.rev ? ' (reversed)' : ''), 6, 14, x.col);
  },
  dist(c, w, H, p, x) {
    const k = Math.pow(10, p.drive / 20), g = Math.pow(10, p.out / 20), t = p.type | 0;
    glow(c, 'rgba(255,255,255,.18)', () => plot(c, w, H, u => H / 2 - Math.sin(u * Math.PI * 4) * 0.42 * H), 1);
    glow(c, x.col, () => plot(c, w, H, u => H / 2 - Math.max(-1.1, Math.min(1.1, distCurve(t, k, Math.sin(u * Math.PI * 4) * 0.9) * g * 1.6)) * 0.42 * H));
    label(c, ['Soft', 'Hard clip', 'Fold', 'Tube', 'Asym'][t] + ' · +' + p.drive.toFixed(0) + ' dB drive', 6, 14, x.col);
  },
  clip(c, w, H, p, x) {
    const T = Math.max(0.02, p.thr), g = Math.pow(10, p.post / 20), IN = 1.6, X = v => v / IN * w, Y = v => H - 8 - v / 1.1 * (H - 16);
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, Math.round(Y(1)), w, 1); label(c, '0 dB', 4, Y(1) - 3);
    glow(c, 'rgba(255,255,255,.14)', () => { c.moveTo(0, Y(0)); c.lineTo(X(1.1), Y(1.1)); }, 1);
    c.fillStyle = x.col + '22'; c.fillRect(X(T), 0, w - X(T), H);
    glow(c, x.col, () => plot(c, w, H, u => Y(Math.min(1.1, softClip(u * IN, T) * g))));
    label(c, 'threshold ' + dB(T).toFixed(1) + ' dB', X(T) + 4, 14, x.col);
  },
  crusher(c, w, H, p, x) {
    const lv = Math.pow(2, p.bits) / 2, d = p.down | 0 || 1, N = 360;
    glow(c, 'rgba(255,255,255,.15)', () => plot(c, w, H, u => H / 2 - Math.sin(u * Math.PI * 4) * 0.4 * H), 1);
    glow(c, x.col, () => { let held = 0; for (let i = 0; i <= N; i++) { if (i % d === 0) held = Math.round(Math.sin(i / N * Math.PI * 4) * lv) / lv; const xx = i / N * w, y = H / 2 - held * 0.4 * H; i ? (c.lineTo(xx, c._ly ?? y), c.lineTo(xx, y)) : c.moveTo(xx, y); c._ly = y; } c._ly = null; });
    label(c, (p.bits | 0) + ' bits · ' + d + '× downsample', 6, 14, x.col);
  },
  stereo(c, w, H, p, x) {
    const cx = w / 2 + p.pan * w * 0.3, cy = H / 2, rx = Math.max(4, p.width * w * 0.18), ry = H * 0.36;
    c.strokeStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w / 2, H - 6); c.stroke(); label(c, 'L', 8, cy + 4); label(c, 'R', w - 14, cy + 4);
    fillUnder(c, x.col, H, () => c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)); glow(c, x.col, () => c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2));
    label(c, (p.width < 0.02 ? 'mono' : Math.round(p.width * 100) + '% width'), 6, 14, x.col);
  },
  tape(c, w, H, p, x) {
    const ph = x.t * 0.6;
    glow(c, x.col, () => plot(c, w, H, u => { const wob = Math.sin((u + ph) * Math.PI * 2 * 1.5) * p.wow * 0.08 + Math.sin((u + ph) * Math.PI * 60) * p.flutter * 0.01; return H / 2 - Math.tanh(Math.sin((u + wob) * Math.PI * 6) * (1 + p.sat * 3)) / Math.tanh(1 + p.sat * 3) * 0.36 * H; }));
    c.fillStyle = x.col + '66'; for (let i = 0; i < p.noise * 160; i++) { const r = Math.sin(i * 12.9898 + Math.floor(x.t * 20) * 78.233) * 43758.5453; const fr = r - Math.floor(r); c.fillRect(fr * w, ((r * 7) % 1 + 1) % 1 * H, 1.5, 1.5); }
    // reels
    for (const rx of [w * 0.12, w * 0.88]) { c.save(); c.translate(rx, 22); c.rotate(x.t * 3); c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); for (let k = 0; k < 3; k++) { c.moveTo(0, 0); c.lineTo(Math.cos(k * 2.09) * 11, Math.sin(k * 2.09) * 11); } c.stroke(); c.restore(); }
  },
  lfo(c, w, H, p, x) {
    const hz = syncHz(p, x.bpm), now = x.t * hz;
    label(c, (SYNC[p.sync | 0]?.[1] ? SYNC[p.sync | 0][0] : hz.toFixed(2) + ' Hz') + ' · depth ' + (+p.depth).toFixed(2) + ' ms', 6, 14, x.col);
    glow(c, x.col, () => plot(c, w, H, u => H / 2 - Math.sin((u * 2 + now) * Math.PI * 2) * 0.3 * H * Math.min(1, p.depth / 5 + 0.3)));
    const yy = H / 2 - Math.sin((now) * Math.PI * 2) * 0.3 * H * Math.min(1, p.depth / 5 + 0.3); c.fillStyle = '#fff'; c.beginPath(); c.arc(2, yy, 4, 0, 7); c.fill();
  },
  phaser(c, w, H, p, x) {
    freqAxis(c, w, H); const mod = Math.pow(2, Math.sin(x.t * p.rate * Math.PI * 2) * p.depth * 2), fc = p.center * mod;
    glow(c, x.col, () => plot(c, w, H, u => { const f = 20 * Math.pow(1000, u); let m = 1; for (const k of [0.5, 1, 2, 4]) { const d = Math.log2(f / (fc * k)); m *= 1 - 0.9 * Math.exp(-d * d * 6 * p.q) * p.wet; } return 12 + (1 - m) * (H - 30); }));
    label(c, 'notches around ' + Math.round(fc) + ' Hz', 6, 14, x.col);
  },
  filter(c, w, H, p, x) {
    freqAxis(c, w, H); const hz = syncHz(p, x.bpm), lfo = lfoVal(p.shape | 0, x.t * hz), cut = Math.max(30, Math.min(18000, p.cut * Math.pow(2, lfo * p.depth * 3)));
    const mag = biquadResp(x.ctx, ['lowpass', 'highpass', 'bandpass'][p.type | 0], cut, p.res); if (!mag) return;
    const Y = v => H / 2 - Math.max(-30, Math.min(24, dB(v))) / 60 * H;
    fillUnder(c, x.col, H, () => { for (let i = 0; i < mag.length; i++) { const xx = i / (mag.length - 1) * w; i ? c.lineTo(xx, Y(mag[i])) : c.moveTo(xx, Y(mag[i])); } c.lineTo(w, H); c.lineTo(0, H); });
    glow(c, x.col, () => { for (let i = 0; i < mag.length; i++) { const xx = i / (mag.length - 1) * w; i ? c.lineTo(xx, Y(mag[i])) : c.moveTo(xx, Y(mag[i])); } });
    label(c, ['Low-pass', 'High-pass', 'Band-pass'][p.type | 0] + ' · ' + (cut >= 1000 ? (cut / 1000).toFixed(1) + ' kHz' : Math.round(cut) + ' Hz'), 6, 14, x.col);
  },
  trem(c, w, H, p, x) {
    const hz = syncHz(p, x.bpm), ph = x.t * hz;
    fillUnder(c, x.col, H, () => plot(c, w, H, u => 10 + (H - 20) * (1 - (1 - p.depth * (0.5 - 0.5 * lfoVal(p.shape | 0, u * 4 + ph)))), 240, H));
    glow(c, x.col, () => plot(c, w, H, u => 10 + (H - 20) * (1 - (1 - p.depth * (0.5 - 0.5 * lfoVal(p.shape | 0, u * 4 + ph)))))); label(c, SYNC[p.sync | 0]?.[1] ? SYNC[p.sync | 0][0] : hz.toFixed(1) + ' Hz', 6, 14, x.col);
  },
  pan(c, w, H, p, x) {
    const hz = syncHz(p, x.bpm), ph = x.t * hz; label(c, 'L', 8, H / 2 + 4); label(c, 'R', w - 14, H / 2 + 4);
    glow(c, x.col + '88', () => { for (let i = 0; i <= 120; i++) { const v = i / 120, xx = w / 2 + lfoVal(p.shape | 0, v * 2 + ph) * p.depth * w * 0.4; i ? c.lineTo(xx, v * H) : c.moveTo(xx, 0); } }, 1.5);
    const bx = w / 2 + lfoVal(p.shape | 0, ph) * p.depth * w * 0.4; c.save(); c.fillStyle = x.col; c.shadowColor = x.col; c.shadowBlur = 14; c.beginPath(); c.arc(bx, 4, 7, 0, 7); c.fill(); c.restore();
  },
  ring(c, w, H, p, x) {
    const cyc = Math.max(1, Math.min(40, p.freq / 55));
    glow(c, 'rgba(255,255,255,.15)', () => plot(c, w, H, u => H / 2 - Math.sin(u * Math.PI * 4) * 0.38 * H), 1);
    glow(c, x.col, () => plot(c, w, H, u => H / 2 - Math.sin(u * Math.PI * 4) * lfoVal(p.shape | 0, u * cyc) * 0.38 * H * p.wet - Math.sin(u * Math.PI * 4) * 0.38 * H * p.dry * 0.3, 400)); label(c, Math.round(p.freq) + ' Hz carrier', 6, 14, x.col);
  },
  comb(c, w, H, p, x) {
    freqAxis(c, w, H);
    glow(c, x.col, () => plot(c, w, H, u => { const f = 20 * Math.pow(1000, u), wv = 2 * Math.PI * f / p.freq, lp = 1 / Math.sqrt(1 + (f / p.damp) ** 2), re = 1 - p.fb * lp * Math.cos(wv), im = p.fb * lp * Math.sin(wv), m = 1 / Math.sqrt(re * re + im * im); return H - 8 - Math.min(1, dB(m) / 26 + 0.3) * (H - 26); }, 600));
    label(c, 'resonates at ' + Math.round(p.freq) + ' Hz and harmonics', 6, 14, x.col);
  },
  formant(c, w, H, p, x) {
    freqAxis(c, w, H); const hz = syncHz(p, x.bpm), v = Math.max(0, Math.min(4, p.vowel + (p.depth || 0) * 2 * Math.sin(x.t * hz * Math.PI * 2))), i0 = Math.floor(Math.min(3.999, v)), fr = v - i0, sh = Math.pow(2, p.shift / 12);
    const F = [0, 1, 2].map(k => (VOWELS[i0][k] * (1 - fr) + VOWELS[i0 + 1 > 4 ? 4 : i0 + 1][k] * fr) * sh);
    glow(c, x.col, () => plot(c, w, H, u => { const f = 20 * Math.pow(1000, u); let m = 0; F.forEach((fc, k) => { const d = Math.log2(f / fc); m += Math.exp(-d * d * p.q * 1.4) * [1, 0.7, 0.45][k]; }); return H - 8 - Math.min(1, m) * (H - 26); }));
    label(c, 'vowel ' + 'AEIOU'[Math.round(v)] + ' · formants ' + F.map(f => Math.round(f)).join(' / ') + ' Hz', 6, 14, x.col);
  },
  multiband(c, w, H, p, x) {
    const X = f => lg(f, 20, 20000) * w, b = [[20, p.x1, p.tL, p.gL], [p.x1, p.x2, p.tM, p.gM], [p.x2, 20000, p.tH, p.gH]];
    b.forEach(([a, z, t, g], i) => { const y = (-t) / 60 * (H - 24) + 18; c.fillStyle = x.col + ['30', '22', '16'][i]; c.fillRect(X(a), y, X(z) - X(a), H - y); glow(c, x.col, () => { c.moveTo(X(a) + 2, y); c.lineTo(X(z) - 2, y); }); label(c, ['Low', 'Mid', 'High'][i] + ' ' + t.toFixed(0) + ' dB' + (g ? (g > 0 ? ' +' : ' ') + g.toFixed(1) : ''), X(a) + 6, y - 5, x.col); });
    for (const f of [p.x1, p.x2]) { c.fillStyle = '#fff'; c.fillRect(X(f), 0, 1, H); label(c, f >= 1000 ? (f / 1000).toFixed(1) + 'k' : Math.round(f) + '', X(f) + 3, H - 4, '#fff'); }
  },
  exciter(c, w, H, p, x) {
    freqAxis(c, w, H); const xf = lg(p.freq, 20, 20000) * w; c.fillStyle = x.col + '1c'; c.fillRect(xf, 0, w - xf, H);
    for (let k = 1; k <= 8; k++) { const f = p.freq * k * 0.75; if (f > 20000) break; const xx = lg(f, 20, 20000) * w, hh = p.amount * p.drive * (H - 30) / k + 6; c.fillStyle = x.col; c.fillRect(xx - 2, H - 8 - hh, 4, hh); }
    label(c, 'adds harmonics above ' + (p.freq / 1000).toFixed(1) + ' kHz', 6, 14, x.col);
  },
  subenh(c, w, H, p, x) {
    const X = f => lg(f, 20, 2000) * w; for (const f of [50, 100, 200, 500, 1000]) { c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(X(f), 0, 1, H); label(c, String(f), X(f) + 3, H - 4); }
    glow(c, x.col, () => plot(c, w, H, u => { const f = 20 * Math.pow(100, u), d = Math.log2(f / p.freq); return H * 0.62 - p.boost / 15 * (H * 0.45) * Math.exp(-d * d * 1.5); }));
    for (let k = 2; k <= 4; k++) { const xx = X(p.freq * k), hh = p.harm * (H * 0.35) / (k - 1); c.fillStyle = x.col + 'aa'; c.fillRect(xx - 2, H - 8 - hh, 4, hh); }
    label(c, '+' + p.boost.toFixed(1) + ' dB at ' + Math.round(p.freq) + ' Hz', 6, 14, x.col);
  },
  pump(c, w, H, p, x) {
    const per = PUMP_RATES[p.rate | 0]?.[1] || 1, n = Math.max(1, Math.round(4 / per)), env = u => { const ph = (u * n) % 1, r = Math.max(0.02, p.release); return 1 - p.depth * (1 - Math.pow(Math.min(1, ph / r), 1 / p.curve)); };
    fillUnder(c, x.col, H, () => plot(c, w, H, u => 12 + (1 - env(u)) * (H - 24), 400, H)); glow(c, x.col, () => plot(c, w, H, u => 12 + (1 - env(u)) * (H - 24), 400));
    if (x.playing) { const ph = (x.beat % 4) / 4; c.fillStyle = '#fff'; c.fillRect(ph * w, 0, 2, H); } label(c, 'ducks every ' + PUMP_RATES[p.rate | 0]?.[0], 6, 14, x.col);
  },
  stutter(c, w, H, p, x) {
    const pat = Object.values(GATES)[p.pattern | 0] || '1', n = pat.length, bars = [0.5, 1, 2][p.len | 0] || 1;
    for (let i = 0; i < n; i++) { const on = pat[i] === '1', xx = i / n * w; c.fillStyle = on ? x.col : x.col + '1a'; c.globalAlpha = on ? 1 : 1; c.fillRect(xx + 2, on ? 22 : H - 18 - (1 - p.depth) * (H - 40), w / n - 4, on ? H - 40 : (1 - p.depth) * (H - 40) + 4); }
    if (x.playing) { const ph = (x.beat % (bars * 4)) / (bars * 4); c.fillStyle = '#fff'; c.fillRect(ph * w, 0, 2, H); } label(c, Object.keys(GATES)[p.pattern | 0] + ' · ' + ['1/2 bar', '1 bar', '2 bars'][p.len | 0], 6, 14, x.col);
  },
  trans(c, w, H, p, x) {
    const env = (u, a, s) => { const att = Math.min(1, u / 0.03), dec = Math.exp(-(u - 0.03) * 7); return u < 0.03 ? att : (0.25 + 0.75 * dec) * (1 + a * 0.8 * Math.exp(-(u - 0.03) * 30)) * (1 + s * 0.7 * (1 - dec)); };
    const Y = v => H - 8 - Math.min(1.25, v) / 1.3 * (H - 22);
    glow(c, 'rgba(255,255,255,.2)', () => plot(c, w, H, u => Y(env(u, 0, 0) * (u < 1 ? 1 : 0))), 1);
    fillUnder(c, x.col, H, () => plot(c, w, H, u => Y(env(u, p.attack, p.sustain)), 240, H)); glow(c, x.col, () => plot(c, w, H, u => Y(env(u, p.attack, p.sustain))));
    label(c, 'grey = original hit', 6, 14);
  },
  wah(c, w, H, p, x) {
    freqAxis(c, w, H); const sweep = (x.level ?? (0.5 + 0.5 * Math.sin(x.t * 2))) * p.sens, fc = Math.min(18000, p.base * Math.pow(2, sweep * p.range));
    const mag = biquadResp(x.ctx, 'bandpass', fc, p.q); if (!mag) return; const Y = v => H - 8 - Math.min(1, v) * (H - 26);
    fillUnder(c, x.col, H, () => { for (let i = 0; i < mag.length; i++) { const xx = i / (mag.length - 1) * w; i ? c.lineTo(xx, Y(mag[i])) : c.moveTo(xx, Y(mag[i])); } c.lineTo(w, H); c.lineTo(0, H); });
    glow(c, x.col, () => { for (let i = 0; i < mag.length; i++) { const xx = i / (mag.length - 1) * w; i ? c.lineTo(xx, Y(mag[i])) : c.moveTo(xx, Y(mag[i])); } }); label(c, 'peak ' + Math.round(fc) + ' Hz', 6, 14, x.col);
  },
  geq(c, w, H, p, x) {
    const pts = GEQ.map(f => [lg(f, 20, 20000) * w, H / 2 - (p['g' + f] || 0) / 32 * H]);
    c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(0, H / 2, w, 1); freqAxis(c, w, H);
    const curve = () => { c.moveTo(0, pts[0][1]); for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1] || [w, pts[i][1]]; c.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); } c.lineTo(w, pts.at(-1)[1]); };
    fillUnder(c, x.col, H, () => { curve(); c.lineTo(w, H / 2); c.lineTo(0, H / 2); }); glow(c, x.col, curve);
  }
};

/* ---------- controls ---------- */
function studioKnob(d, p, size, col, onInput, onCommit, menu) {
  const val = h('div', { class: 'pf-val' }, fmtParam(d, p[d.k] ?? d.def));
  const k = knob({ label: d.label, min: d.min, max: d.max, def: d.def, value: p[d.k] ?? d.def, unit: d.unit, curve: d.curve, step: d.step, size, menu,
    onInput: v => { val.textContent = fmtParam(d, v); onInput(v); }, onCommit });
  k.classList.add('pf-knob'); k.append(val); return k;
}
function segmented(d, value, onPick) {
  const opts = d.options; if (opts.length > 6) { const s = select(opts, value, v => onPick(+v), 'sm pf-sel'); return h('div', { class: 'pf-seg-wrap' }, h('div', { class: 'pf-cap' }, d.label), s); }
  const wrap = h('div', { class: 'pf-seg' }); const btns = opts.map(([lab, v]) => { const b = h('button', { class: 'pf-segb' + (v === value ? ' on' : '') }, lab); b.onclick = () => { btns.forEach(x => x.classList.toggle('on', x === b)); onPick(v); }; return b; });
  wrap.append(...btns); return h('div', { class: 'pf-seg-wrap' }, h('div', { class: 'pf-cap' }, d.label), wrap);
}
function ledSwitch(label, on, onToggle) { const b = h('button', { class: 'pf-led' + (on ? ' on' : '') }, h('i'), label); b.onclick = () => { on = !on; b.classList.toggle('on', on); onToggle(on); }; return b; }

/* ---------- the faceplate ---------- */
// env: { app, f, W, def, stripIdx, slot, touch, commit, special(d) → element for non-knob params, autoMenu(d) }
export function faceplate(env) {
  const { app, f, W, def, touch, commit } = env, p = f.params, sk = SKINS[f.type], col = sk.color;
  const cv = h('canvas', { class: 'pf-screen' });
  const fxNode = () => app.engine.graph?.strips[env.stripIdx]?.slots[env.slot]?.fx;
  const redraw = () => {
    if (!cv.isConnected) return; const { c, w, h: H } = fitCanvas(cv); screen(c, w, H, col);
    const pos = app.engine.pos(), x = { col, t: performance.now() / 1000, fx: fxNode(), bpm: app.p.bpm, ctx: app.engine.ctx, app, redraw, playing: !!pos, beat: pos ? pos.tick / 96 : 0 };
    try { DISP[sk.disp]?.(c, w, H, p, x); } catch (e) { console.warn(e); }
  };
  // live displays animate while the song plays; everything redraws on edits
  let run = false; const loop = () => { if (!cv.isConnected || !app.engine.playing) { run = false; redraw(); return; } redraw(); requestAnimationFrame(loop); };
  const kick = () => { if (sk.live && !run && app.engine.playing && cv.isConnected) { run = true; requestAnimationFrame(loop); } else redraw(); };
  const offT = app.on('transport', () => { if (!cv.isConnected) { offT(); return; } kick(); });
  W.onResize(redraw); requestAnimationFrame(() => { redraw(); kick(); });
  const changed = () => { touch(); redraw(); };

  const hero = new Set(sk.hero), heroK = [], restK = [], switches = [];
  // grouped layout (EQ bands, taps, multiband sections): each section is its own labelled panel
  let groups = null;
  if (sk.groups) {
    const used = new Set(sk.groups.flatMap(g => g[1]));
    groups = h('div', { class: 'pf-groups' }, ...sk.groups.map(([title, keys]) => h('div', { class: 'pf-grp' }, h('div', { class: 'pf-gt' }, title),
      h('div', { class: 'pf-gk' }, ...keys.map(k => { const d = def.params.find(q => q.k === k); if (!d) return '';
        if (d.type === 'select') { const sel = select(d.options, p[k] ?? d.def, v => { p[k] = +v; changed(); commit(); }, 'sm pf-sel'); return h('div', { class: 'pf-gsel' }, sel); }
        return studioKnob(d, p, hero.has(k) ? 46 : 32, col, v => { p[k] = v; changed(); }, commit, env.autoMenu(d)); })))));
    for (const d of def.params) if (!used.has(d.k)) restK.push(studioKnob(d, p, 34, col, v => { p[d.k] = v; changed(); }, commit, env.autoMenu(d)));
  }
  if (!groups) for (const d of def.params) {
    if (d.type === 'select') switches.push(segmented(d, p[d.k] ?? d.def, v => { p[d.k] = v; changed(); commit(); }));
    else if (d.type === 'toggle') switches.push(ledSwitch(d.label, !!(p[d.k] ?? d.def), v => { p[d.k] = v ? 1 : 0; changed(); commit(); }));
    else if (d.type === 'ir' || d.type === 'curve') switches.push(env.special(d, redraw));
    else if (f.type === 'geq' && d.k !== 'out') continue;
    else (hero.has(d.k) ? heroK : restK).push(studioKnob(d, p, hero.has(d.k) ? 58 : 38, col, v => { p[d.k] = v; changed(); }, commit, env.autoMenu(d)));
  }
  // Graphic EQ: a real fader bank
  let faders = null;
  if (f.type === 'geq') {
    faders = h('div', { class: 'pf-faders' }, ...GEQ.map(fq => {
      const d = def.params.find(q => q.k === 'g' + fq), r = h('input', { type: 'range', min: -15, max: 15, step: 0.1, value: p[d.k] ?? 0, class: 'pf-fader' });
      const val = h('div', { class: 'pf-val' }, (p[d.k] ?? 0).toFixed(1));
      r.oninput = () => { p[d.k] = +r.value; val.textContent = (+r.value).toFixed(1); changed(); }; r.onchange = commit;
      r.ondblclick = () => { r.value = 0; r.oninput(); commit(); };
      return h('div', { class: 'pf-fcol' }, val, r, h('div', { class: 'pf-cap' }, d.label));
    }));
  }
  const power = ledSwitch(f.on === false ? 'Off' : 'On', f.on !== false, v => { f.on = v; power.lastChild.textContent = v ? 'On' : 'Off'; commit(); }); power.classList.add('pf-power');
  const mix = studioKnob({ k: 'mix', label: 'Mix', min: 0, max: 1, def: 1, unit: '%' }, { mix: f.mix ?? 1 }, 30, col, v => { f.mix = v; app.touch('param'); }, commit);
  const name = def.name.replace(/ \(.*\)$/, '');
  const root = h('div', { class: 'pf pf-' + f.type },
    h('div', { class: 'pf-head' }, h('div', { class: 'pf-brand' }, h('div', { class: 'pf-name' }, name), h('div', { class: 'pf-tag' }, sk.tag)), power, mix),
    h('div', { class: 'pf-screenwrap' }, cv),
    faders || '', groups || '',
    switches.length ? h('div', { class: 'pf-switches' }, ...switches) : '',
    h('div', { class: 'pf-ctrls' }, heroK.length ? h('div', { class: 'pf-hero' }, ...heroK) : '', restK.length ? h('div', { class: 'pf-rest' }, ...restK) : ''));
  root.style.setProperty('--pc', col); return root;
}
