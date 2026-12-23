import type {
  BouquetConfig,
  BouquetPayload,
  ColorKey,
  FlowerStem,
  MusicPresetId,
  ParticleEffect,
  SealStyle,
  ThemeId,
  WrapStyle,
} from './types';

export type WizardRecipient = 'sevgili' | 'hoslandigim' | 'anne' | 'arkadas';
export type WizardOccasion = 'icimden' | 'dogum-gunu' | 'ozur' | 'yildonumu';
export type WizardMood = 'romantik' | 'sicak' | 'neseli' | 'sakin';

export interface WizardAnswers {
  recipient: WizardRecipient;
  occasion: WizardOccasion;
  mood: WizardMood;
}

export interface WizardRecommendation {
  config: Omit<BouquetConfig, 'version' | 'seed' | 'drawings' | 'charms' | 'labels'>;
  sampleNote: string;
  floristReason: string;
}

export const WIZARD_RECIPIENTS: readonly { id: WizardRecipient; label: string }[] = [
  { id: 'sevgili', label: 'Sevgili / Eş' },
  { id: 'hoslandigim', label: 'Hoşlandığım' },
  { id: 'anne', label: 'Anne / Aile' },
  { id: 'arkadas', label: 'Yakın Arkadaş' },
] as const;

export const WIZARD_OCCASIONS: readonly { id: WizardOccasion; label: string }[] = [
  { id: 'icimden', label: 'İçimden geldi' },
  { id: 'dogum-gunu', label: 'Doğum günü' },
  { id: 'ozur', label: 'Özür / Barışma' },
  { id: 'yildonumu', label: 'Yıldönümü / Özel gün' },
] as const;

export const WIZARD_MOODS: readonly { id: WizardMood; label: string }[] = [
  { id: 'romantik', label: 'Romantik gece' },
  { id: 'sicak', label: 'Sıcak & şiirsel' },
  { id: 'neseli', label: 'Neşeli & parlak' },
  { id: 'sakin', label: 'Sakin & zarif' },
] as const;

/**
 * 10-second Florist Bouquet Wizard: translates (recipient, occasion, mood) into a
 * thoughtful, floriography-accurate bouquet + theme + music + heartfelt Turkish note.
 */
export function buildWizardBouquet(answers: WizardAnswers): WizardRecommendation {
  const { recipient, occasion, mood } = answers;

  // 1. Choose theme, wrap, particles, music from mood
  const moodPreset: Record<
    WizardMood,
    { theme: ThemeId; wrap: WrapStyle; particles: ParticleEffect; musicPreset: MusicPresetId }
  > = {
    romantik: {
      theme: 'velvet',
      wrap: 'constellation',
      particles: 'stardust',
      musicPreset: 'gece-yuruyusu',
    },
    sicak: {
      theme: 'paper',
      wrap: 'origami',
      particles: 'petals',
      musicPreset: 'sicak-nostalji',
    },
    neseli: {
      theme: 'aurora',
      wrap: 'mesh',
      particles: 'fireflies',
      musicPreset: 'bahar-sabahi',
    },
    sakin: {
      theme: 'night',
      wrap: 'mesh',
      particles: 'fireflies',
      musicPreset: 'yagmurlu-aksam',
    },
  };

  const baseMood = moodPreset[mood];

  // 2. Choose flowers & floriography narrative based on recipient + occasion
  let flowers: FlowerStem[];
  let ribbonColor: ColorKey = 'blush';
  let ribbonText = 'Solmasın diye';
  let sealStyle: SealStyle = 'heart';
  let floristReason = '';

  if (occasion === 'ozur') {
    flowers = [
      { species: 'lily', color: 'ivory' },
      { species: 'daisy', color: 'ivory' },
      { species: 'lavender', color: 'violet' },
      { species: 'tulip', color: 'blush' },
      { species: 'babysbreath', color: 'ivory' },
      { species: 'eucalyptus', color: 'emerald' },
    ];
    ribbonColor = 'violet';
    ribbonText = 'Barışalım mı?';
    sealStyle = 'moon';
    floristReason =
      'Beyaz zambak ve papatya saf niyeti, lavanta huzuru anlatır — gönül almak için en nazik kombinasyon!';
  } else if (occasion === 'dogum-gunu') {
    flowers =
      recipient === 'sevgili' || recipient === 'hoslandigim'
        ? [
            { species: 'peony', color: 'blush' },
            { species: 'lily', color: 'crimson' },
            { species: 'sunflower', color: 'gold' },
            { species: 'tulip', color: 'sunset' },
            { species: 'babysbreath', color: 'ivory' },
            { species: 'eucalyptus', color: 'emerald' },
          ]
        : [
            { species: 'sunflower', color: 'gold' },
            { species: 'daisy', color: 'ivory' },
            { species: 'tulip', color: 'sunset' },
            { species: 'peony', color: 'blush' },
            { species: 'babysbreath', color: 'gold' },
            { species: 'eucalyptus', color: 'emerald' },
          ];
    ribbonColor = 'gold';
    ribbonText = 'İyi ki doğdun!';
    sealStyle = 'star';
    floristReason =
      'Ayçiçeği neşe ve ışık, şakayık yeni yaşa şans getirir — kutlama enerjisi tam yerini buldu!';
  } else if (recipient === 'sevgili') {
    flowers = [
      { species: 'rose', color: 'crimson' },
      { species: 'lily', color: 'crimson' },
      { species: 'peony', color: 'blush' },
      { species: 'orchid', color: 'violet' },
      { species: 'babysbreath', color: 'ivory' },
      { species: 'eucalyptus', color: 'emerald' },
    ];
    ribbonColor = 'crimson';
    ribbonText = occasion === 'yildonumu' ? 'Nice senelerimize' : 'Hep benimle kal';
    sealStyle = 'heart';
    floristReason =
      'Kızıl gül ve zambak tutkuyu, şakayık birlikte güzel yarınları, orkide ise nadir zarafeti fısıldar.';
  } else if (recipient === 'hoslandigim') {
    flowers = [
      { species: 'tulip', color: 'blush' },
      { species: 'peony', color: 'blush' },
      { species: 'lily', color: 'blush' },
      { species: 'lavender', color: 'violet' },
      { species: 'babysbreath', color: 'ivory' },
      { species: 'eucalyptus', color: 'emerald' },
    ];
    ribbonColor = 'blush';
    ribbonText = occasion === 'yildonumu' ? 'İyi ki tanıştık' : 'Aklıma düştün';
    sealStyle = 'flower';
    floristReason =
      'Pudra lale ve şakayık abartıya kaçmadan zarif bir ilgi gösterir; eflatun lavanta ilk görüşte büyüyü ekler.';
  } else if (recipient === 'anne') {
    flowers = [
      { species: 'orchid', color: 'violet' },
      { species: 'lily', color: 'ivory' },
      { species: 'peony', color: 'blush' },
      { species: 'tulip', color: 'sunset' },
      { species: 'babysbreath', color: 'ivory' },
      { species: 'eucalyptus', color: 'emerald' },
    ];
    ribbonColor = 'sunset';
    ribbonText = 'İyi ki varsın';
    sealStyle = 'flower';
    floristReason =
      'Orkide ve zambak derin saygıyı, mercan lale sıcacık sevgiyi taşır — tam baş tacı buketi oldu!';
  } else {
    // Yakın arkadaş
    flowers = [
      { species: 'sunflower', color: 'gold' },
      { species: 'daisy', color: 'ivory' },
      { species: 'tulip', color: 'cyan' },
      { species: 'lavender', color: 'violet' },
      { species: 'babysbreath', color: 'ivory' },
      { species: 'eucalyptus', color: 'emerald' },
    ];
    ribbonColor = 'cyan';
    ribbonText = 'İyi ki dostumsun';
    sealStyle = 'star';
    floristReason =
      'Ayçiçeği ve papatya içten dostluğu, buz mavisi lale derin güveni simgeler — yüzünü hemen güldürür!';
  }

  // 3. Craft tailored natural Turkish note
  const sampleNote = craftWizardNote(recipient, occasion);

  return {
    config: {
      flowers,
      wrap: baseMood.wrap,
      ribbonColor,
      ribbonText,
      theme: baseMood.theme,
      particles: baseMood.particles,
      musicPreset: baseMood.musicPreset,
      musicLink: '',
      seal: { style: sealStyle, monogram: '' },
    },
    sampleNote,
    floristReason,
  };
}

function craftWizardNote(recipient: WizardRecipient, occasion: WizardOccasion): string {
  if (occasion === 'ozur') {
    if (recipient === 'sevgili') {
      return 'Seni kırdığım için gerçekten üzgünüm. Bazen kelimeler düğümleniyor ama bu solmayan buket kalbimin ne kadar seninle olduğunu anlatsın.';
    }
    return 'Kırdıysam affet; bazen kelimeler yetmiyor, belki bu solmayan demet yüzünde ufak bir tebessüm açtırır.';
  }

  if (occasion === 'dogum-gunu') {
    if (recipient === 'sevgili') {
      return 'İyi ki doğdun, iyi ki hayatımdasın! Yeni yaşın en az bu çiçekler kadar canlı, neşeli ve bizimle dolu geçsin.';
    }
    if (recipient === 'anne') {
      return 'İyi ki doğdun, iyi ki varsın! Varlığın bu buketten bile daha çok ışık saçıyor; nice sağlıklı, mutlu yıllara.';
    }
    return 'Yeni yaşın en az bu buket kadar parlak, neşeli ve umut dolu geçsin. İyi ki varsın!';
  }

  if (occasion === 'yildonumu') {
    if (recipient === 'sevgili') {
      return 'Seninle geçen her gün ayrı güzel. Gerçek çiçekler birkaç günde solar ama sana olan hislerim bu buket gibi hep canlı kalsın.';
    }
    return 'Birlikte biriktirdiğimiz tüm güzel anılar için... Hiç solmasın diye sana bu buketi hazırladım.';
  }

  // İçimden geldi
  if (recipient === 'sevgili') {
    return 'Özel bir gün olmasına gerek yok; bugün seni düşündüm ve yüzünde sıcacık bir gülümseme açsın istedim.';
  }
  if (recipient === 'hoslandigim') {
    return 'Bugün aklıma düştün, abartmadan ama içten bir gülümseme bırakmak istedim. Hiç solmasın.';
  }
  if (recipient === 'anne') {
    return 'Her şey için çok teşekkürler. Doğaya zarar vermeden, hiç solmayacak bir demet sevgi gönderiyorum.';
  }
  return 'Öylesine, içimden geldi! İyi ki hayatımdasın, günün bu buket kadar güzel geçsin.';
}

/**
 * Generates a 1-tap starter Reply Bouquet when a recipient clicks "Karşılık Gönder",
 * swapping sender/recipient names and offering a sweet single-stem floral reply.
 */
export function createReplyBouquetPayload(original: BouquetPayload): BouquetPayload {
  const replySpecies = original.config.flowers[0]?.species === 'rose' ? 'tulip' : 'rose';
  const replyColor = replySpecies === 'rose' ? 'crimson' : 'blush';
  return {
    config: {
      version: 1,
      seed: Math.floor(Math.random() * 9_000_000) + 1000,
      flowers: [
        { species: replySpecies, color: replyColor },
        { species: 'babysbreath', color: 'ivory' },
        { species: 'eucalyptus', color: 'emerald' },
      ],
      wrap: original.config.wrap,
      ribbonColor: replyColor,
      ribbonText: 'Benden de sana',
      theme: original.config.theme,
      particles: 'fireflies',
      musicPreset: original.config.musicPreset,
      musicLink: '',
      seal: { style: 'heart', monogram: '' },
      drawings: [],
      charms: [],
      labels: [],
    },
    recipientName: original.senderName,
    senderName: original.recipientName,
    note: 'Gönderdiğin buket yüzümü kocaman güldürdü, benden de sana hiç solmayan bir karşılık!',
  };
}
