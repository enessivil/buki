import type { MusicPresetId } from '../shared/types';

export interface ProceduralThemeSpec {
  id: Exclude<MusicPresetId, 'sessiz'>;
  tempoBpm: number;
  chords: readonly (readonly number[])[]; // MIDI note numbers
  melodyScale: readonly number[];
  waveform: OscillatorType;
  filterCutoff: number;
  hasRainTexture: boolean;
  reverbMix: number;
}

export const PROCEDURAL_THEMES: Readonly<
  Record<Exclude<MusicPresetId, 'sessiz'>, ProceduralThemeSpec>
> = {
  'yagmurlu-aksam': {
    id: 'yagmurlu-aksam',
    tempoBpm: 62,
    // Dm9 -> G13 -> Cmaj9 -> Am9
    chords: [
      [50, 57, 60, 64, 69],
      [43, 53, 59, 64, 67],
      [48, 55, 59, 62, 67],
      [45, 52, 55, 59, 64],
    ],
    melodyScale: [62, 64, 67, 69, 72, 74, 76],
    waveform: 'triangle',
    filterCutoff: 1150,
    hasRainTexture: true,
    reverbMix: 0.42,
  },
  'sicak-nostalji': {
    id: 'sicak-nostalji',
    tempoBpm: 72,
    // Fmaj7 -> Dm7 -> Bbmaj7 -> C6/9
    chords: [
      [53, 57, 60, 64, 69],
      [50, 57, 60, 65, 69],
      [46, 53, 57, 62, 65],
      [48, 55, 57, 62, 64],
    ],
    melodyScale: [65, 67, 69, 72, 74, 77, 81],
    waveform: 'sine',
    filterCutoff: 1450,
    hasRainTexture: false,
    reverbMix: 0.36,
  },
  'gece-yuruyusu': {
    id: 'gece-yuruyusu',
    tempoBpm: 56,
    // Ebmaj7 -> Cm9 -> Abmaj7 -> Bb6
    chords: [
      [51, 58, 62, 67, 70],
      [48, 55, 58, 62, 67],
      [44, 51, 55, 60, 63],
      [46, 53, 58, 62, 67],
    ],
    melodyScale: [63, 65, 67, 70, 72, 75, 79],
    waveform: 'sine',
    filterCutoff: 1280,
    hasRainTexture: false,
    reverbMix: 0.52,
  },
  'bahar-sabahi': {
    id: 'bahar-sabahi',
    tempoBpm: 78,
    // Gmaj7 -> Em9 -> Cmaj9 -> D6/9
    chords: [
      [55, 59, 62, 66, 71],
      [52, 59, 62, 66, 71],
      [48, 55, 59, 62, 67],
      [50, 57, 61, 64, 69],
    ],
    melodyScale: [67, 69, 71, 74, 76, 79, 83],
    waveform: 'triangle',
    filterCutoff: 1680,
    hasRainTexture: false,
    reverbMix: 0.32,
  },
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
