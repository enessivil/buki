import type {
  BouquetConfig,
  CharmKind,
  ColorKey,
  FlowerSpecies,
  LabelFont,
  MusicPresetId,
  ParticleEffect,
  SealStyle,
  ThemeId,
  WrapStyle,
} from './types';

export const LIMITS = {
  MIN_FLOWERS: 1,
  MAX_FLOWERS: 14,
  MAX_NOTE_LENGTH: 450,
  MAX_NAME_LENGTH: 50,
  MAX_RIBBON_TEXT: 64,
  MAX_MONOGRAM_LENGTH: 2,
  MAX_STROKES: 18,
  MAX_POINTS_PER_STROKE: 72,
  MAX_CHARMS: 12,
  MAX_LABELS: 4,
  MAX_LABEL_LENGTH: 36,
  MAX_MUSIC_LINK_LENGTH: 240,
  MAX_LOCK_QUESTION: 90,
  MAX_LOCK_HINT: 60,
  MAX_LOCK_ANSWER: 48,
} as const;

export interface SpeciesMeta {
  id: FlowerSpecies;
  name: string;
  role: 'hero' | 'filler';
  defaultColor: ColorKey;
  meaning: string;
  shortTag: string;
  floriographyDetail: string;
}

export const SPECIES_CATALOG: readonly SpeciesMeta[] = [
  {
    id: 'tulip',
    name: 'Lale',
    role: 'hero',
    defaultColor: 'blush',
    meaning: 'Derin ve zarif sevgi',
    shortTag: 'Zarif sevgi',
    floriographyDetail: 'Lale, kelimelere sığmayan derin ve sıcak bir bağlılığı fısıldar.',
  },
  {
    id: 'rose',
    name: 'Gül',
    role: 'hero',
    defaultColor: 'crimson',
    meaning: 'Tutku ve adanmışlık',
    shortTag: 'Tutku',
    floriographyDetail: 'Gül, kalpten gelen tutkunun ve zamansız romantizmin simgesidir.',
  },
  {
    id: 'daisy',
    name: 'Papatya',
    role: 'hero',
    defaultColor: 'ivory',
    meaning: 'Masumiyet ve içtenlik',
    shortTag: 'İçtenlik',
    floriographyDetail: 'Papatya, temiz bir gülümsemeyi ve yalın bir içtenliği temsil eder.',
  },
  {
    id: 'lavender',
    name: 'Lavanta',
    role: 'hero',
    defaultColor: 'violet',
    meaning: 'Huzur ve dinginlik',
    shortTag: 'Huzur',
    floriographyDetail: 'Lavanta, yanında nefes alınan sakin bir huzuru ve sadakati taşır.',
  },
  {
    id: 'lily',
    name: 'Zambak',
    role: 'hero',
    defaultColor: 'ivory',
    meaning: 'Asalet ve hayranlık',
    shortTag: 'Asalet',
    floriographyDetail: 'Zambak, sessiz bir hayranlık ve göz alıcı zarafetin ifadesidir.',
  },
  {
    id: 'sunflower',
    name: 'Ayçiçeği',
    role: 'hero',
    defaultColor: 'gold',
    meaning: 'Neşe ve sadık ışık',
    shortTag: 'Neşe',
    floriographyDetail: 'Ayçiçeği, yönünü hep sana dönen sıcacık bir enerji ve vefa taşır.',
  },
  {
    id: 'orchid',
    name: 'Orkide',
    role: 'hero',
    defaultColor: 'violet',
    meaning: 'Nadir güzellik',
    shortTag: 'Nadir zarafet',
    floriographyDetail: 'Orkide, eşi benzeri olmayan özel bir kişiye duyulan incelikli hayranlıktır.',
  },
  {
    id: 'peony',
    name: 'Şakayık',
    role: 'hero',
    defaultColor: 'blush',
    meaning: 'Şans ve bereketli aşk',
    shortTag: 'Şans & aşk',
    floriographyDetail: 'Şakayık, birlikte kurulacak güzel yarınların ve şefkatin müjdecisidir.',
  },
  {
    id: 'babysbreath',
    name: 'Cipso',
    role: 'filler',
    defaultColor: 'ivory',
    meaning: 'Sonsuz saflık',
    shortTag: 'Yıldız tozu',
    floriographyDetail: 'Cipso (gelin çiçeği), aradaki boşlukları ışık gibi dolduran sonsuz inceliktir.',
  },
  {
    id: 'eucalyptus',
    name: 'Okaliptüs',
    role: 'filler',
    defaultColor: 'emerald',
    meaning: 'Yenilenme ve koruma',
    shortTag: 'Taze nefes',
    floriographyDetail: 'Okaliptüs, bukete taze bir nefes ve koruyucu bir dinginlik katar.',
  },
] as const;

export const SPECIES_MAP: Readonly<Record<FlowerSpecies, SpeciesMeta>> = Object.fromEntries(
  SPECIES_CATALOG.map((item) => [item.id, item]),
) as Record<FlowerSpecies, SpeciesMeta>;

export interface ColorPaletteEntry {
  id: ColorKey;
  name: string;
  meaning: string;
  swatch: string;
  darkPrimary: string;
  darkHighlight: string;
  lightPrimary: string;
  lightHighlight: string;
}

export const COLOR_CATALOG: readonly ColorPaletteEntry[] = [
  {
    id: 'crimson',
    name: 'Kızıl',
    meaning: 'Tutkulu aşk',
    swatch: '#FF4B77',
    darkPrimary: '#FF4F7A',
    darkHighlight: '#FFD0DC',
    lightPrimary: '#B8254A',
    lightHighlight: '#E65378',
  },
  {
    id: 'blush',
    name: 'Pudra',
    meaning: 'Zarif şefkat',
    swatch: '#FF8EB8',
    darkPrimary: '#FF8EB8',
    darkHighlight: '#FFE4F0',
    lightPrimary: '#C84F7D',
    lightHighlight: '#E785A9',
  },
  {
    id: 'ivory',
    name: 'Fildişi',
    meaning: 'Saf niyet ve barışma',
    swatch: '#F8F4EC',
    darkPrimary: '#F3EEE6',
    darkHighlight: '#FFFFFF',
    lightPrimary: '#6B6258',
    lightHighlight: '#9C8E7D',
  },
  {
    id: 'gold',
    name: 'Altın',
    meaning: 'Neşe ve sadık dostluk',
    swatch: '#FFCC57',
    darkPrimary: '#FFCA57',
    darkHighlight: '#FFF3C4',
    lightPrimary: '#B77B14',
    lightHighlight: '#D99B29',
  },
  {
    id: 'violet',
    name: 'Eflatun',
    meaning: 'İlk görüşte büyü',
    swatch: '#B58CFF',
    darkPrimary: '#B58CFF',
    darkHighlight: '#ECE0FF',
    lightPrimary: '#6943B5',
    lightHighlight: '#8D67D9',
  },
  {
    id: 'cyan',
    name: 'Buz Mavi',
    meaning: 'Derin güven ve huzur',
    swatch: '#6CE3FF',
    darkPrimary: '#63DFFF',
    darkHighlight: '#D9F8FF',
    lightPrimary: '#1E7A96',
    lightHighlight: '#3BA3C2',
  },
  {
    id: 'sunset',
    name: 'Mercan',
    meaning: 'Heyecan ve enerji',
    swatch: '#FF8A5B',
    darkPrimary: '#FF8758',
    darkHighlight: '#FFE0CC',
    lightPrimary: '#C55128',
    lightHighlight: '#E67A52',
  },
  {
    id: 'emerald',
    name: 'Adaçayı',
    meaning: 'Yenilenme ve denge',
    swatch: '#6EE0B2',
    darkPrimary: '#6EE0B2',
    darkHighlight: '#D6FFF0',
    lightPrimary: '#2D7D5F',
    lightHighlight: '#4FA080',
  },
] as const;

export const COLOR_MAP: Readonly<Record<ColorKey, ColorPaletteEntry>> = Object.fromEntries(
  COLOR_CATALOG.map((item) => [item.id, item]),
) as Record<ColorKey, ColorPaletteEntry>;

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  isLight: boolean;
  bgTop: string;
  bgBottom: string;
  ambientGlow: string;
  stemPrimary: string;
  stemHighlight: string;
  wrapStroke: string;
  inkText: string;
}

export const THEME_CATALOG: readonly ThemeMeta[] = [
  {
    id: 'night',
    name: 'Gece Serası',
    isLight: false,
    bgTop: '#0E1324',
    bgBottom: '#1B233C',
    ambientGlow: 'rgba(243, 166, 158, 0.21)',
    stemPrimary: '#63D6A6',
    stemHighlight: '#C6FBE2',
    wrapStroke: 'rgba(235, 243, 255, 0.4)',
    inkText: '#F7F4EE',
  },
  {
    id: 'paper',
    name: 'Sıcak Kâğıt',
    isLight: true,
    bgTop: '#FBF1D7',
    bgBottom: '#F2E0B6',
    ambientGlow: 'rgba(232, 132, 53, 0.16)',
    stemPrimary: '#3F6F49',
    stemHighlight: '#64925E',
    wrapStroke: 'rgba(84, 68, 44, 0.36)',
    inkText: '#251E18',
  },
  {
    id: 'aurora',
    name: 'Kuzey Mavisi',
    isLight: false,
    bgTop: '#0A162C',
    bgBottom: '#142F4E',
    ambientGlow: 'rgba(122, 216, 255, 0.22)',
    stemPrimary: '#69DBBE',
    stemHighlight: '#CEFFF2',
    wrapStroke: 'rgba(190, 236, 255, 0.4)',
    inkText: '#F0F7FF',
  },
  {
    id: 'velvet',
    name: 'Gül Kurusu',
    isLight: false,
    bgTop: '#1D0E1A',
    bgBottom: '#33182B',
    ambientGlow: 'rgba(247, 135, 173, 0.23)',
    stemPrimary: '#73D0A6',
    stemHighlight: '#D2F8E5',
    wrapStroke: 'rgba(255, 220, 234, 0.4)',
    inkText: '#FDF2F6',
  },
] as const;

export const THEME_MAP: Readonly<Record<ThemeId, ThemeMeta>> = Object.fromEntries(
  THEME_CATALOG.map((item) => [item.id, item]),
) as Record<ThemeId, ThemeMeta>;

export const WRAP_CATALOG: readonly { id: WrapStyle; name: string }[] = [
  { id: 'mesh', name: 'Işık Tülü' },
  { id: 'origami', name: 'Kâğıt Külah' },
  { id: 'constellation', name: 'Yıldız Tülü' },
  { id: 'none', name: 'Saf Demet' },
] as const;

export const PARTICLE_CATALOG: readonly { id: ParticleEffect; name: string }[] = [
  { id: 'fireflies', name: 'Ateşböceği' },
  { id: 'stardust', name: 'Yıldız Tozu' },
  { id: 'petals', name: 'Taç Yaprak' },
  { id: 'rain', name: 'Hafif Yağmur' },
  { id: 'none', name: 'Sakin' },
] as const;

export const MUSIC_CATALOG: readonly { id: MusicPresetId; name: string; mood: string }[] = [
  { id: 'yagmurlu-aksam', name: 'Yağmurlu Akşam', mood: 'Lo-fi piyano & hafif yağmur' },
  { id: 'sicak-nostalji', name: 'Sıcak Nostalji', mood: 'Yumuşak vals arpej' },
  { id: 'gece-yuruyusu', name: 'Gece Yürüyüşü', mood: 'Dingin ambient & kristal tını' },
  { id: 'bahar-sabahi', name: 'Bahar Sabahı', mood: 'Aydınlık akustik akorlar' },
  { id: 'sessiz', name: 'Sessiz', mood: 'Yalnızca görsel deneyim' },
] as const;

export const CHARM_CATALOG: readonly { id: CharmKind; name: string }[] = [
  { id: 'heart', name: 'Kalp' },
  { id: 'butterfly', name: 'Kelebek' },
  { id: 'star', name: 'Yıldız' },
  { id: 'moon', name: 'Hilal' },
  { id: 'infinity', name: 'Sonsuzluk' },
  { id: 'note', name: 'Nota' },
] as const;

export const SEAL_CATALOG: readonly { id: SealStyle; name: string }[] = [
  { id: 'heart', name: 'Kalp' },
  { id: 'flower', name: 'Çiçek' },
  { id: 'star', name: 'Yıldız' },
  { id: 'moon', name: 'Hilal' },
  { id: 'monogram', name: 'Baş Harf' },
] as const;

export const LABEL_FONT_CATALOG: readonly { id: LabelFont; name: string }[] = [
  { id: 'handwriting', name: 'El Yazısı' },
  { id: 'serif', name: 'Klasik' },
  { id: 'modern', name: 'Modern' },
] as const;

export interface BouquetRecipe {
  id: string;
  name: string;
  subtitle: string;
  config: Omit<BouquetConfig, 'version' | 'seed' | 'drawings' | 'charms' | 'labels'>;
  sampleNote: string;
}

export const BOUQUET_RECIPES: readonly BouquetRecipe[] = [
  {
    id: 'ilk-bulusma',
    name: 'İlk Buluşma',
    subtitle: 'Lale, papatya & cipso',
    config: {
      flowers: [
        { species: 'tulip', color: 'blush' },
        { species: 'tulip', color: 'ivory' },
        { species: 'daisy', color: 'ivory' },
        { species: 'peony', color: 'blush' },
        { species: 'babysbreath', color: 'ivory' },
        { species: 'eucalyptus', color: 'emerald' },
      ],
      wrap: 'mesh',
      ribbonColor: 'blush',
      ribbonText: 'İyi ki tanıştık',
      theme: 'night',
      particles: 'fireflies',
      musicPreset: 'sicak-nostalji',
      musicLink: '',
      seal: { style: 'flower', monogram: '' },
    },
    sampleNote: 'Bugün seninle geçirdiğim her dakika çiçek açtı. Hiç solmasın diye bunu yaptım.',
  },
  {
    id: 'gece-romantigi',
    name: 'Gece Romantiği',
    subtitle: 'Kızıl gül, orkide & lavanta',
    config: {
      flowers: [
        { species: 'rose', color: 'crimson' },
        { species: 'rose', color: 'crimson' },
        { species: 'orchid', color: 'violet' },
        { species: 'lavender', color: 'violet' },
        { species: 'lily', color: 'blush' },
        { species: 'babysbreath', color: 'gold' },
      ],
      wrap: 'constellation',
      ribbonColor: 'crimson',
      ribbonText: 'Gece seninle güzel',
      theme: 'velvet',
      particles: 'stardust',
      musicPreset: 'gece-yuruyusu',
      musicLink: '',
      seal: { style: 'heart', monogram: '' },
    },
    sampleNote: 'Gerçek çiçekler birkaç günde solar ama sana olan hislerim bu buket gibi hep canlı kalsın.',
  },
  {
    id: 'ozur-dilerim',
    name: 'Gönül Alma',
    subtitle: 'Beyaz zambak, lavanta & papatya',
    config: {
      flowers: [
        { species: 'lily', color: 'ivory' },
        { species: 'daisy', color: 'ivory' },
        { species: 'daisy', color: 'gold' },
        { species: 'lavender', color: 'violet' },
        { species: 'eucalyptus', color: 'emerald' },
      ],
      wrap: 'origami',
      ribbonColor: 'violet',
      ribbonText: 'Barışalım mı?',
      theme: 'paper',
      particles: 'petals',
      musicPreset: 'yagmurlu-aksam',
      musicLink: '',
      seal: { style: 'moon', monogram: '' },
    },
    sampleNote: 'Kırdıysam affet; bazen kelimeler yetmiyor, belki bu solmayan demet yüzünde ufak bir tebessüm açtırır.',
  },
  {
    id: 'dogum-gunu',
    name: 'Doğum Günü',
    subtitle: 'Ayçiçeği, şakayık & mercan lale',
    config: {
      flowers: [
        { species: 'sunflower', color: 'gold' },
        { species: 'peony', color: 'sunset' },
        { species: 'tulip', color: 'sunset' },
        { species: 'tulip', color: 'gold' },
        { species: 'babysbreath', color: 'ivory' },
        { species: 'eucalyptus', color: 'emerald' },
      ],
      wrap: 'mesh',
      ribbonColor: 'gold',
      ribbonText: 'İyi ki doğdun!',
      theme: 'aurora',
      particles: 'stardust',
      musicPreset: 'bahar-sabahi',
      musicLink: '',
      seal: { style: 'star', monogram: '' },
    },
    sampleNote: 'Yeni yaşın en az bu buket kadar parlak, neşeli ve umut dolu geçsin. İyi ki varsın!',
  },
  {
    id: 'icimden-geldi',
    name: 'İçimden Geldi',
    subtitle: 'Karışık kır bahçesi',
    config: {
      flowers: [
        { species: 'daisy', color: 'ivory' },
        { species: 'lavender', color: 'violet' },
        { species: 'tulip', color: 'cyan' },
        { species: 'sunflower', color: 'gold' },
        { species: 'babysbreath', color: 'ivory' },
      ],
      wrap: 'origami',
      ribbonColor: 'emerald',
      ribbonText: 'Öylesine, içimden',
      theme: 'night',
      particles: 'fireflies',
      musicPreset: 'bahar-sabahi',
      musicLink: '',
      seal: { style: 'flower', monogram: '' },
    },
    sampleNote: 'Özel bir gün olmasına gerek yok; bugün aklıma düştün ve gülümse istedim.',
  },
] as const;

export function createDefaultBouquetConfig(seed = 202604): BouquetConfig {
  return {
    version: 1,
    seed,
    flowers: [
      { species: 'lily', color: 'crimson' },
      { species: 'rose', color: 'blush' },
      { species: 'tulip', color: 'sunset' },
      { species: 'lily', color: 'blush' },
      { species: 'lavender', color: 'violet' },
      { species: 'eucalyptus', color: 'emerald' },
    ],
    wrap: 'mesh',
    ribbonColor: 'blush',
    ribbonText: 'Solmasın diye',
    theme: 'night',
    particles: 'fireflies',
    musicPreset: 'yagmurlu-aksam',
    musicLink: '',
    seal: {
      style: 'heart',
      monogram: '',
    },
    drawings: [],
    charms: [],
    labels: [],
  };
}
