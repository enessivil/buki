export type FlowerSpecies =
  | 'tulip'
  | 'rose'
  | 'daisy'
  | 'lavender'
  | 'lily'
  | 'sunflower'
  | 'orchid'
  | 'peony'
  | 'babysbreath'
  | 'eucalyptus';

export type ColorKey =
  | 'crimson'
  | 'blush'
  | 'ivory'
  | 'gold'
  | 'violet'
  | 'cyan'
  | 'sunset'
  | 'emerald';

export type WrapStyle = 'none' | 'mesh' | 'origami' | 'constellation';

export type ThemeId = 'night' | 'paper' | 'aurora' | 'velvet';

export type ParticleEffect = 'fireflies' | 'stardust' | 'rain' | 'petals' | 'none';

export type MusicPresetId =
  | 'yagmurlu-aksam'
  | 'sicak-nostalji'
  | 'gece-yuruyusu'
  | 'bahar-sabahi'
  | 'sessiz';

export type FloristTone = 'sokak' | 'butik';

export type CharmKind = 'heart' | 'butterfly' | 'star' | 'moon' | 'infinity' | 'note';

export type SealStyle = 'heart' | 'flower' | 'star' | 'moon' | 'monogram';

export type LabelFont = 'handwriting' | 'serif' | 'modern';

export interface FlowerStem {
  species: FlowerSpecies;
  color: ColorKey;
}

export interface DrawingStroke {
  color: ColorKey;
  size: number;
  points: Array<[number, number]>;
}

export interface BouquetCharm {
  id: string;
  kind: CharmKind;
  color: ColorKey;
  x: number;
  y: number;
  scale: number;
}

export interface BouquetLabel {
  id: string;
  text: string;
  font: LabelFont;
  color: ColorKey;
  x: number;
  y: number;
}

export interface SealConfig {
  style: SealStyle;
  monogram: string;
}

export interface ParsedMusicLink {
  provider: 'youtube' | 'spotify';
  id: string;
  canonicalUrl: string;
  embedUrl: string;
}

export interface BouquetConfig {
  version: 1;
  seed: number;
  flowers: FlowerStem[];
  wrap: WrapStyle;
  ribbonColor: ColorKey;
  ribbonText: string;
  theme: ThemeId;
  particles: ParticleEffect;
  musicPreset: MusicPresetId;
  musicLink: string;
  seal: SealConfig;
  drawings: DrawingStroke[];
  charms: BouquetCharm[];
  labels: BouquetLabel[];
}

export interface BouquetPayload {
  config: BouquetConfig;
  note: string;
  recipientName: string;
  senderName: string;
}

export interface StoredBouquetResponse {
  id: string;
  config: BouquetConfig;
  note: string;
  recipientName: string;
  senderName: string;
  flowerCount: number;
  views: number;
  loves: number;
  createdAt: string;
}

export interface CreateBouquetResponse {
  id: string;
  url: string;
  flowersSaved: number;
  mode: 'd1' | 'hash';
}

export interface GlobalStatsResponse {
  totalBouquets: number;
  totalFlowersSaved: number;
  source: 'd1' | 'local';
}
