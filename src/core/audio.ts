import { makeRng, pick } from './rng';

/**
 * 音樂與音效全部以 Web Audio 即時合成，不使用任何音檔或取樣；
 * 旋律由本專案的和弦進行與固定 seed 產生。開關只存記憶體。
 */

const MASTER_VOLUME = 0.5;
const MUSIC_VOLUME = 0.16;
const SFX_VOLUME = 0.32;
/** 同一種音效的最短間隔（秒），避免連續觸發時疊得太大聲 */
const MIN_GAP = 0.06;

export type SoundChannel = 'music' | 'sfx';

const enabled: Record<SoundChannel, boolean> = { music: true, sfx: true };

let ctx: AudioContext | undefined;
let musicBus: GainNode;
let sfxBus: GainNode;
let noise: AudioBuffer;

export const isSoundOn = (channel: SoundChannel): boolean => enabled[channel];

export function toggleSound(channel: SoundChannel): void {
  enabled[channel] = !enabled[channel];
  if (!ctx) return;
  if (channel === 'sfx') sfxBus.gain.value = enabled.sfx ? SFX_VOLUME : 0;
  else if (enabled.music) startMusic();
  else stopMusic();
}

/** 瀏覽器規定要有使用者操作才能出聲，第一次點擊或按鍵時才建立 */
export function installAudio(): void {
  const unlock = () => {
    if (!ctx) createContext();
    if (ctx?.state === 'suspended' && !document.hidden) void ctx.resume();
  };
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    void (document.hidden ? ctx.suspend() : ctx.resume());
  });
}

function createContext(): void {
  if (typeof AudioContext === 'undefined') return;
  ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = MASTER_VOLUME;
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  sfxBus.gain.value = enabled.sfx ? SFX_VOLUME : 0;
  musicBus.connect(master);
  sfxBus.connect(master);

  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  const rng = makeRng(7);
  for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1;

  if (enabled.music) startMusic();
}

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface Tone {
  at: number;
  freq: number;
  /** 結束時的頻率，用於滑音 */
  to?: number;
  length: number;
  volume: number;
  type?: OscillatorType;
  attack?: number;
}

function tone(bus: GainNode, t: Tone): void {
  const audio = ctx!;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = t.type ?? 'sine';
  osc.frequency.setValueAtTime(t.freq, t.at);
  if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, t.at + t.length);
  gain.gain.setValueAtTime(0.0001, t.at);
  gain.gain.exponentialRampToValueAtTime(t.volume, t.at + (t.attack ?? 0.008));
  gain.gain.exponentialRampToValueAtTime(0.0001, t.at + t.length);
  osc.connect(gain).connect(bus);
  osc.start(t.at);
  osc.stop(t.at + t.length + 0.02);
}

interface Hiss {
  at: number;
  freq: number;
  to?: number;
  length: number;
  volume: number;
  filter?: BiquadFilterType;
}

function hiss(bus: GainNode, h: Hiss): void {
  const audio = ctx!;
  const source = audio.createBufferSource();
  source.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = h.filter ?? 'bandpass';
  filter.frequency.setValueAtTime(h.freq, h.at);
  if (h.to) filter.frequency.exponentialRampToValueAtTime(h.to, h.at + h.length);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, h.at);
  gain.gain.exponentialRampToValueAtTime(h.volume, h.at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, h.at + h.length);
  source.connect(filter).connect(gain).connect(bus);
  source.start(h.at);
  source.stop(h.at + h.length + 0.02);
}

// ---- 音效 ----

/** 依序彈出一串音 */
function arpeggio(t: number, notes: number[], step: number, length: number, type: OscillatorType = 'triangle'): void {
  notes.forEach((n, i) => tone(sfxBus, { at: t + i * step, freq: frequency(n), length, volume: 0.5, type }));
}

const SOUNDS = {
  click: (t: number) => tone(sfxBus, { at: t, freq: 660, to: 440, length: 0.07, volume: 0.45 }),
  pop: (t: number) => tone(sfxBus, { at: t, freq: 330, to: 720, length: 0.09, volume: 0.5 }),
  turn: (t: number) => {
    tone(sfxBus, { at: t, freq: 520, to: 780, length: 0.06, volume: 0.35, type: 'triangle' });
    hiss(sfxBus, { at: t, freq: 2600, length: 0.04, volume: 0.15 });
  },
  slide: (t: number) => hiss(sfxBus, { at: t, freq: 500, to: 2200, length: 0.2, volume: 0.45 }),
  bump: (t: number) => tone(sfxBus, { at: t, freq: 170, to: 80, length: 0.16, volume: 0.6, type: 'triangle' }),
  hit: (t: number) => {
    hiss(sfxBus, { at: t, freq: 900, to: 200, length: 0.14, volume: 0.6, filter: 'lowpass' });
    tone(sfxBus, { at: t, freq: 200, to: 90, length: 0.12, volume: 0.45 });
  },
  coin: (t: number) => arpeggio(t, [83, 88], 0.06, 0.12, 'sine'),
  success: (t: number) => arpeggio(t, [76, 79, 84], 0.06, 0.16),
  level: (t: number) => arpeggio(t, [67, 72, 76, 79, 84], 0.07, 0.2),
  win: (t: number) => {
    arpeggio(t, [72, 76, 79, 84], 0.11, 0.24);
    for (const n of [72, 76, 79, 84]) {
      tone(sfxBus, { at: t + 0.48, freq: frequency(n), length: 0.7, volume: 0.26, type: 'triangle' });
    }
  },
  lose: (t: number) => arpeggio(t, [67, 63, 60, 55], 0.15, 0.28),
  pour: (t: number) => {
    for (let i = 0; i < 7; i++) {
      const f = 380 + i * 55 + (i % 2) * 90;
      tone(sfxBus, { at: t + i * 0.05, freq: f, to: f * 1.5, length: 0.07, volume: 0.22 });
    }
  },
  gulp: (t: number) => tone(sfxBus, { at: t, freq: 420, to: 130, length: 0.13, volume: 0.45 }),
  boom: (t: number) => {
    hiss(sfxBus, { at: t, freq: 1200, to: 80, length: 0.5, volume: 0.8, filter: 'lowpass' });
    tone(sfxBus, { at: t, freq: 110, to: 40, length: 0.45, volume: 0.7 });
  },
  pin: (t: number) => {
    tone(sfxBus, { at: t, freq: 1320, to: 1760, length: 0.14, volume: 0.25, type: 'triangle' });
    hiss(sfxBus, { at: t, freq: 3200, to: 1400, length: 0.16, volume: 0.25 });
  },
  screw: (t: number) => {
    for (let i = 0; i < 4; i++) hiss(sfxBus, { at: t + i * 0.045, freq: 1500 + i * 350, length: 0.035, volume: 0.45 });
  },
  drop: (t: number) => tone(sfxBus, { at: t, freq: 240, to: 110, length: 0.2, volume: 0.4, type: 'triangle' }),
  buzz: (t: number) => {
    tone(sfxBus, { at: t, freq: 190, to: 240, length: 0.5, volume: 0.14, type: 'sawtooth', attack: 0.1 });
    tone(sfxBus, { at: t, freq: 197, to: 228, length: 0.5, volume: 0.14, type: 'sawtooth', attack: 0.1 });
  },
  horn: (t: number) => {
    for (const at of [t, t + 0.16]) {
      tone(sfxBus, { at, freq: frequency(69), length: 0.12, volume: 0.2, type: 'square' });
      tone(sfxBus, { at, freq: frequency(73), length: 0.12, volume: 0.2, type: 'square' });
    }
  },
};

export type SoundName = keyof typeof SOUNDS;

const lastPlayed = new Map<SoundName, number>();

export function playSound(name: SoundName): void {
  if (!ctx || ctx.state !== 'running' || !enabled.sfx) return;
  const now = ctx.currentTime;
  if (now - (lastPlayed.get(name) ?? -1) < MIN_GAP) return;
  lastPlayed.set(name, now);
  SOUNDS[name](now);
}

// ---- 背景音樂 ----

const BPM = 96;
/** 一步為八分音符 */
const STEP = 60 / BPM / 2;
const BAR = 8;
const LOOKAHEAD = 0.3;

/** 每小節一個和弦（MIDI 音高），前後各 8 小節 */
const CHORDS = [
  [48, 52, 55], [45, 48, 52], [50, 53, 57], [43, 47, 50], [48, 52, 55], [52, 55, 59], [53, 57, 60], [43, 47, 50],
  [53, 57, 60], [43, 47, 50], [52, 55, 59], [45, 48, 52], [50, 53, 57], [43, 47, 50], [48, 52, 55], [43, 47, 50],
];

/** C 大調五聲音階 */
const SCALE = [67, 69, 72, 74, 76, 79, 81, 84];

const RHYTHMS = [
  [0, 3, 4, 6],
  [0, 2, 3, 6],
  [0, 4, 5, 6],
  [2, 3, 4],
  [0, 6],
];

/** 每小節的旋律：步數 → 音高。第 5、6 小節重複開頭動機，讓曲子有記憶點 */
function composeMelody(): Map<number, number>[] {
  const rng = makeRng(20261205);
  let last = 3;
  const bars = CHORDS.map((chord) => {
    const tones = new Set(chord.map((n) => n % 12));
    return new Map(pick(rng, RHYTHMS).map((step) => {
      // 在目前音附近走動；重拍優先落在和弦音
      let near = SCALE.map((_, i) => i).filter((i) => i !== last && Math.abs(i - last) <= 2);
      const inChord = near.filter((i) => tones.has(SCALE[i] % 12));
      if (step % 4 === 0 && inChord.length > 0) near = inChord;
      last = pick(rng, near);
      return [step, SCALE[last]] as const;
    }));
  });
  bars[4] = bars[0];
  bars[5] = bars[1];
  return bars;
}

const MELODY = composeMelody();

let timer: number | undefined;
let nextStep = 0;
let nextTime = 0;

function startMusic(): void {
  if (!ctx || timer !== undefined) return;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
  musicBus.gain.linearRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 1.2);
  nextStep = 0;
  nextTime = ctx.currentTime + 0.05;
  timer = window.setInterval(schedule, 80);
}

function stopMusic(): void {
  if (!ctx) return;
  window.clearInterval(timer);
  timer = undefined;
  // 已排程的音符一併淡出
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}

function schedule(): void {
  const now = ctx!.currentTime;
  if (nextTime < now) nextTime = now + 0.05;
  while (nextTime < now + LOOKAHEAD) {
    playStep(nextStep, nextTime);
    nextStep = (nextStep + 1) % (CHORDS.length * BAR);
    nextTime += STEP;
  }
}

function playStep(index: number, at: number): void {
  const bar = Math.floor(index / BAR);
  const step = index % BAR;
  const chord = CHORDS[bar];
  if (step % 4 === 0) {
    const root = step === 0 ? chord[0] : chord[2];
    tone(musicBus, { at, freq: frequency(root - 12), length: STEP * 3.4, volume: 0.5, attack: 0.02 });
  }
  if (step % 2 === 1) {
    const note = chord[((step - 1) / 2) % chord.length] + 12;
    tone(musicBus, { at, freq: frequency(note), length: STEP * 1.5, volume: 0.17, type: 'triangle' });
  }
  const melody = MELODY[bar].get(step);
  if (melody !== undefined) {
    tone(musicBus, { at, freq: frequency(melody), length: STEP * 2.4, volume: 0.32, attack: 0.025 });
  }
  if (step % 2 === 0) {
    hiss(musicBus, { at, freq: 7000, length: 0.05, volume: step % 4 === 2 ? 0.09 : 0.035, filter: 'highpass' });
  }
}
