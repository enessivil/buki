import type { MusicPresetId } from '../shared/types';
import { midiToFreq, PROCEDURAL_THEMES, type ProceduralThemeSpec } from './themes';

/**
 * Zero-KB procedural Web Audio ambient/felt-piano synthesizer with in-memory
 * algorithmic reverb, optional soft rain bed, and interactive pentatonic touch chimes.
 */
export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  private timerId: number | null = null;
  private activePreset: MusicPresetId = 'sessiz';
  private chordIndex = 0;
  private muted = false;
  private volume = 0.55;
  private isPlaying = false;

  public async start(preset: MusicPresetId): Promise<void> {
    this.activePreset = preset;
    if (preset === 'sessiz') {
      this.stop();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    this.stopSchedulerOnly();
    const spec = PROCEDURAL_THEMES[preset];
    this.isPlaying = true;
    this.chordIndex = 0;

    if (this.wetGain && this.dryGain) {
      const now = ctx.currentTime;
      this.wetGain.gain.setTargetAtTime(spec.reverbMix, now, 0.2);
      this.dryGain.gain.setTargetAtTime(1 - spec.reverbMix * 0.45, now, 0.2);
    }

    this.toggleRain(spec.hasRainTexture);
    this.applyVolume();

    // Play first lush chord immediately on user click (zero autoplay latency)
    this.scheduleBar(spec);
    const barMs = (60 / spec.tempoBpm) * 4 * 1000;
    this.timerId = window.setInterval(() => {
      if (!this.isPlaying || document.hidden) return;
      this.scheduleBar(spec);
    }, barMs);
  }

  public stop(): void {
    this.isPlaying = false;
    this.stopSchedulerOnly();
    this.toggleRain(false);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolume();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  /**
   * Plays a gentle pentatonic sparkle chime when the recipient taps/swipes on the bouquet.
   */
  public playTouchChime(normX: number, normY: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const presetKey = this.activePreset === 'sessiz' ? 'gece-yuruyusu' : this.activePreset;
    const scale = PROCEDURAL_THEMES[presetKey].melodyScale;
    const idx = Math.min(scale.length - 1, Math.max(0, Math.floor(normX * scale.length)));
    const octaveShift = normY < 0.45 ? 12 : 0;
    const midi = (scale[idx] ?? 72) + octaveShift;

    this.triggerVoice(midiToFreq(midi), ctx.currentTime + 0.005, 1.4, 0.12, 'sine', 2400);
  }

  /**
   * Plays an enchanting ascending pentatonic harp glissando for the recipient's "Dilek Tut" moment.
   */
  public playWishGlissando(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const notes = [72, 74, 76, 79, 81, 84, 88, 91];
    const base = ctx.currentTime + 0.02;
    notes.forEach((midi, idx) => {
      this.triggerVoice(
        midiToFreq(midi),
        base + idx * 0.075,
        2.1,
        0.095 - idx * 0.004,
        'sine',
        3200,
      );
    });
  }

  public destroy(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.volume;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 3;

    const dry = ctx.createGain();
    dry.gain.value = 0.72;

    const wet = ctx.createGain();
    wet.gain.value = 0.4;

    const convolver = ctx.createConvolver();
    convolver.buffer = createAlgorithmicReverbBuffer(ctx, 2.8, 2.6);

    dry.connect(compressor);
    wet.connect(convolver);
    convolver.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.dryGain = dry;
    this.wetGain = wet;
    return ctx;
  }

  private stopSchedulerOnly(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private applyVolume(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
  }

  private scheduleBar(spec: ProceduralThemeSpec): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const chord = spec.chords[this.chordIndex % spec.chords.length]!;
    this.chordIndex += 1;
    const now = ctx.currentTime + 0.03;
    const beatSec = 60 / spec.tempoBpm;

    // Warm rolled felt-piano chord with gentle human rubato
    chord.forEach((midi, idx) => {
      const strumOffset = idx * 0.075 + Math.random() * 0.02;
      const gain = idx === 0 ? 0.13 : 0.085;
      this.triggerVoice(
        midiToFreq(midi),
        now + strumOffset,
        beatSec * 3.85,
        gain,
        spec.waveform,
        spec.filterCutoff,
      );
    });

    // Sparse delicate upper melody notes over the bar
    const melodyCount = 2 + (this.chordIndex % 2);
    for (let m = 0; m < melodyCount; m++) {
      const beatPos = 1.0 + m * 1.15 + Math.random() * 0.18;
      const pickMidi = spec.melodyScale[(this.chordIndex * 2 + m * 3) % spec.melodyScale.length]!;
      this.triggerVoice(
        midiToFreq(pickMidi),
        now + beatPos * beatSec,
        beatSec * 1.9,
        0.075,
        'sine',
        spec.filterCutoff * 1.35,
      );
    }
  }

  private triggerVoice(
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    waveform: OscillatorType,
    cutoff: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.dryGain || !this.wetGain) return;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = waveform;
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    // Subtle chorus detuning for warm acoustic felt-piano bloom
    osc2.frequency.setValueAtTime(freq * 1.0022, startTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoff * 0.35), startTime + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.045);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.32, startTime + duration * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    env.connect(this.dryGain);
    env.connect(this.wetGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  private toggleRain(enable: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    if (!enable) {
      if (this.rainGain) {
        this.rainGain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      }
      if (this.rainSource) {
        try {
          this.rainSource.stop(ctx.currentTime + 0.4);
        } catch {
          // already stopped
        }
        this.rainSource = null;
      }
      return;
    }

    if (this.rainSource) return;

    // Generate 3-second soft pink-noise rain texture in memory (0 KB external asset)
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.22;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 980;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.048, ctx.currentTime + 1.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.rainSource = src;
    this.rainGain = gain;
  }
}

function createAlgorithmicReverbBuffer(
  ctx: AudioContext,
  durationSec: number,
  decay: number,
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      channelData[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}
