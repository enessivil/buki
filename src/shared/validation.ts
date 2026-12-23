import {
  CHARM_CATALOG,
  COLOR_CATALOG,
  LABEL_FONT_CATALOG,
  LIMITS,
  MUSIC_CATALOG,
  PARTICLE_CATALOG,
  SEAL_CATALOG,
  SPECIES_CATALOG,
  SPECIES_MAP,
  THEME_CATALOG,
  WRAP_CATALOG,
} from './constants';
import type {
  BouquetCharm,
  BouquetConfig,
  BouquetLabel,
  BouquetLock,
  BouquetPayload,
  CharmKind,
  ColorKey,
  DrawingStroke,
  FlowerSpecies,
  FlowerStem,
  LabelFont,
  LockMode,
  MusicPresetId,
  ParsedMusicLink,
  ParticleEffect,
  SealStyle,
  ThemeId,
  WrapStyle,
} from './types';

const VALID_SPECIES = new Set<string>(SPECIES_CATALOG.map((item) => item.id));
const VALID_COLORS = new Set<string>(COLOR_CATALOG.map((item) => item.id));
const VALID_WRAPS = new Set<string>(WRAP_CATALOG.map((item) => item.id));
const VALID_THEMES = new Set<string>(THEME_CATALOG.map((item) => item.id));
const VALID_PARTICLES = new Set<string>(PARTICLE_CATALOG.map((item) => item.id));
const VALID_MUSIC = new Set<string>(MUSIC_CATALOG.map((item) => item.id));
const VALID_CHARMS = new Set<string>(CHARM_CATALOG.map((item) => item.id));
const VALID_SEALS = new Set<string>(SEAL_CATALOG.map((item) => item.id));
const VALID_FONTS = new Set<string>(LABEL_FONT_CATALOG.map((item) => item.id));

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const SPOTIFY_TRACK_RE = /^[A-Za-z0-9]{22}$/;
const BOUQUET_ID_RE = /^[A-Za-z0-9_-]{6,16}$/;
const ANSWER_HASH_RE = /^[0-9a-f]{16}$/;

export function isValidBouquetId(id: string): boolean {
  return BOUQUET_ID_RE.test(id);
}

/**
 * Normalizes Turkish secret-question answers forgivingly (case-insensitive tr-TR,
 * collapsed whitespace, strips trailing punctuation) so small typos don't lock out recipients.
 */
export function normalizeSecretAnswer(raw: string): string {
  return raw
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .slice(0, LIMITS.MAX_LOCK_ANSWER);
}

/**
 * Deterministic 64-bit dual-lane FNV-1a salted digest so secret answers are never stored
 * in raw plaintext inside shared URL hashes or D1 configs.
 */
export function hashSecretAnswer(raw: string): string {
  const norm = normalizeSecretAnswer(raw);
  if (!norm) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  const salted = `buki::lock::${norm}`;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function verifySecretAnswer(attempt: string, expectedHash: string): boolean {
  if (!ANSWER_HASH_RE.test(expectedHash)) return false;
  return hashSecretAnswer(attempt) === expectedHash;
}

/**
 * Removes ASCII control chars (except newlines in multiline notes) and trims safely.
 * Note: UI must still ALWAYS render text with textContent (never innerHTML).
 */
export function sanitizeText(input: unknown, maxLength: number, allowNewlines = false): string {
  if (typeof input !== 'string') return '';
  const cleaned = allowNewlines
    ? input.replace(/[^\P{Cc}\n]/gu, '').replace(/\r\n?/g, '\n')
    : input.replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ');
  return cleaned.trim().slice(0, maxLength);
}

export function sanitizeMonogram(input: unknown): string {
  if (typeof input !== 'string') return '';
  const letters = input
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/[^\p{L}\p{N}&+]/gu, '');
  return letters.slice(0, LIMITS.MAX_MONOGRAM_LENGTH);
}

export function parseMusicLink(rawUrl: string): ParsedMusicLink | null {
  const trimmed = sanitizeText(rawUrl, LIMITS.MAX_MUSIC_LINK_LENGTH, false);
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube formats: youtube.com/watch?v=..., m.youtube.com/watch?v=..., music.youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be'
  ) {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') ?? '';
    } else if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/').filter(Boolean)[1] ?? '';
    }

    if (YOUTUBE_ID_RE.test(videoId)) {
      return {
        provider: 'youtube',
        id: videoId,
        canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
      };
    }
    return null;
  }

  // Spotify track format: open.spotify.com/track/<22-char-id> (supports locale prefix like /intl-tr/track/...)
  if (host === 'open.spotify.com') {
    const segments = parsed.pathname.split('/').filter(Boolean);
    const trackIdx = segments.indexOf('track');
    const trackId = trackIdx >= 0 ? (segments[trackIdx + 1] ?? '') : '';
    if (SPOTIFY_TRACK_RE.test(trackId)) {
      return {
        provider: 'spotify',
        id: trackId,
        canonicalUrl: `https://open.spotify.com/track/${trackId}`,
        embedUrl: `https://open.spotify.com/embed/track/${trackId}?utm_source=generator&theme=0`,
      };
    }
    return null;
  }

  return null;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(min, Math.min(max, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export type ValidationResult =
  | { ok: true; data: BouquetPayload }
  | { ok: false; error: string };

export function validateBouquetPayload(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Geçersiz buket verisi.' };
  }

  const obj = raw as Record<string, unknown>;
  const rawConfig = obj.config;
  if (!rawConfig || typeof rawConfig !== 'object') {
    return { ok: false, error: 'Buket yapılandırması eksik.' };
  }

  const cfg = rawConfig as Record<string, unknown>;
  if (!Array.isArray(cfg.flowers)) {
    return { ok: false, error: 'Bukette en az bir çiçek bulunmalıdır.' };
  }

  const flowers: FlowerStem[] = [];
  for (const item of cfg.flowers.slice(0, LIMITS.MAX_FLOWERS)) {
    if (!item || typeof item !== 'object') continue;
    const stem = item as Record<string, unknown>;
    if (typeof stem.species !== 'string' || !VALID_SPECIES.has(stem.species)) {
      return { ok: false, error: 'Tanınmayan çiçek türü.' };
    }
    const species = stem.species as FlowerSpecies;
    const rawColor = typeof stem.color === 'string' && VALID_COLORS.has(stem.color)
      ? (stem.color as ColorKey)
      : SPECIES_MAP[species].defaultColor;
    flowers.push({ species, color: rawColor });
  }

  if (flowers.length < LIMITS.MIN_FLOWERS) {
    return { ok: false, error: 'Bukette en az 1 çiçek olmalıdır.' };
  }

  const wrap: WrapStyle =
    typeof cfg.wrap === 'string' && VALID_WRAPS.has(cfg.wrap) ? (cfg.wrap as WrapStyle) : 'mesh';
  const ribbonColor: ColorKey =
    typeof cfg.ribbonColor === 'string' && VALID_COLORS.has(cfg.ribbonColor)
      ? (cfg.ribbonColor as ColorKey)
      : 'blush';
  const theme: ThemeId =
    typeof cfg.theme === 'string' && VALID_THEMES.has(cfg.theme) ? (cfg.theme as ThemeId) : 'night';
  const particles: ParticleEffect =
    typeof cfg.particles === 'string' && VALID_PARTICLES.has(cfg.particles)
      ? (cfg.particles as ParticleEffect)
      : 'fireflies';
  const musicPreset: MusicPresetId =
    typeof cfg.musicPreset === 'string' && VALID_MUSIC.has(cfg.musicPreset)
      ? (cfg.musicPreset as MusicPresetId)
      : 'yagmurlu-aksam';

  const rawMusicLink = sanitizeText(cfg.musicLink, LIMITS.MAX_MUSIC_LINK_LENGTH, false);
  let musicLink = '';
  if (rawMusicLink) {
    const parsedLink = parseMusicLink(rawMusicLink);
    if (!parsedLink) {
      return {
        ok: false,
        error: 'Müzik bağlantısı yalnızca geçerli bir YouTube veya Spotify parça linki olabilir.',
      };
    }
    musicLink = parsedLink.canonicalUrl;
  }

  const rawSeal = cfg.seal && typeof cfg.seal === 'object' ? (cfg.seal as Record<string, unknown>) : {};
  const sealStyle: SealStyle =
    typeof rawSeal.style === 'string' && VALID_SEALS.has(rawSeal.style)
      ? (rawSeal.style as SealStyle)
      : 'heart';
  const sealMonogram = sanitizeMonogram(rawSeal.monogram);

  let lock: BouquetLock | undefined;
  if (cfg.lock && typeof cfg.lock === 'object') {
    const rawLock = cfg.lock as Record<string, unknown>;
    const mode: LockMode =
      rawLock.mode === 'time' || rawLock.mode === 'question' ? rawLock.mode : 'none';
    if (mode === 'time') {
      const ts = Number(rawLock.unlockAt);
      // Accept valid epoch ms between year 2020 and 2100
      if (Number.isFinite(ts) && ts >= 1_577_836_800_000 && ts <= 4_102_444_800_000) {
        lock = { mode: 'time', unlockAt: Math.round(ts) };
      }
    } else if (mode === 'question') {
      const question = sanitizeText(rawLock.question, LIMITS.MAX_LOCK_QUESTION, false);
      const answerHash =
        typeof rawLock.answerHash === 'string' && ANSWER_HASH_RE.test(rawLock.answerHash)
          ? rawLock.answerHash
          : '';
      const hint = sanitizeText(rawLock.hint, LIMITS.MAX_LOCK_HINT, false);
      if (question && answerHash) {
        lock = {
          mode: 'question',
          question,
          answerHash,
          ...(hint ? { hint } : {}),
        };
      }
    }
  }

  const drawings: DrawingStroke[] = [];
  if (Array.isArray(cfg.drawings)) {
    for (const s of cfg.drawings.slice(0, LIMITS.MAX_STROKES)) {
      if (!s || typeof s !== 'object') continue;
      const stroke = s as Record<string, unknown>;
      const color: ColorKey =
        typeof stroke.color === 'string' && VALID_COLORS.has(stroke.color)
          ? (stroke.color as ColorKey)
          : 'gold';
      const size = clamp(typeof stroke.size === 'number' ? stroke.size : 1, 0.6, 2.2);
      if (!Array.isArray(stroke.points)) continue;
      const points: Array<[number, number]> = [];
      for (const pt of stroke.points.slice(0, LIMITS.MAX_POINTS_PER_STROKE)) {
        if (!Array.isArray(pt) || pt.length < 2) continue;
        const x = Number(pt[0]);
        const y = Number(pt[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          points.push([round3(clamp(x, -1.2, 1.2)), round3(clamp(y, -1.2, 1.2))]);
        }
      }
      if (points.length >= 2) {
        drawings.push({ color, size: round3(size), points });
      }
    }
  }

  const charms: BouquetCharm[] = [];
  if (Array.isArray(cfg.charms)) {
    for (let i = 0; i < Math.min(cfg.charms.length, LIMITS.MAX_CHARMS); i++) {
      const item = cfg.charms[i];
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      if (typeof c.kind !== 'string' || !VALID_CHARMS.has(c.kind)) continue;
      const color: ColorKey =
        typeof c.color === 'string' && VALID_COLORS.has(c.color) ? (c.color as ColorKey) : 'blush';
      charms.push({
        id: sanitizeText(c.id, 16) || `c${i}`,
        kind: c.kind as CharmKind,
        color,
        x: round3(clamp(Number(c.x), -0.95, 0.95)),
        y: round3(clamp(Number(c.y), -0.95, 0.95)),
        scale: round3(clamp(Number(c.scale || 1), 0.6, 1.8)),
      });
    }
  }

  const labels: BouquetLabel[] = [];
  if (Array.isArray(cfg.labels)) {
    for (let i = 0; i < Math.min(cfg.labels.length, LIMITS.MAX_LABELS); i++) {
      const item = cfg.labels[i];
      if (!item || typeof item !== 'object') continue;
      const l = item as Record<string, unknown>;
      const text = sanitizeText(l.text, LIMITS.MAX_LABEL_LENGTH, false);
      if (!text) continue;
      const font: LabelFont =
        typeof l.font === 'string' && VALID_FONTS.has(l.font)
          ? (l.font as LabelFont)
          : 'handwriting';
      const color: ColorKey =
        typeof l.color === 'string' && VALID_COLORS.has(l.color) ? (l.color as ColorKey) : 'ivory';
      labels.push({
        id: sanitizeText(l.id, 16) || `l${i}`,
        text,
        font,
        color,
        x: round3(clamp(Number(l.x), -0.9, 0.9)),
        y: round3(clamp(Number(l.y), -0.9, 0.9)),
      });
    }
  }

  const seed =
    typeof cfg.seed === 'number' && Number.isFinite(cfg.seed)
      ? Math.abs(Math.floor(cfg.seed)) % 2_147_483_647 || 1337
      : 1337;

  const config: BouquetConfig = {
    version: 1,
    seed,
    flowers,
    wrap,
    ribbonColor,
    ribbonText: sanitizeText(cfg.ribbonText, LIMITS.MAX_RIBBON_TEXT, false),
    theme,
    particles,
    musicPreset,
    musicLink,
    seal: {
      style: sealStyle,
      monogram: sealMonogram,
    },
    ...(lock ? { lock } : {}),
    drawings,
    charms,
    labels,
  };

  return {
    ok: true,
    data: {
      config,
      note: sanitizeText(obj.note, LIMITS.MAX_NOTE_LENGTH, true),
      recipientName: sanitizeText(obj.recipientName, LIMITS.MAX_NAME_LENGTH, false),
      senderName: sanitizeText(obj.senderName, LIMITS.MAX_NAME_LENGTH, false),
    },
  };
}

export interface FloriographySummary {
  headline: string;
  tags: string[];
  details: Array<{ species: FlowerSpecies; name: string; meaning: string; detail: string }>;
}

export function computeFloriography(flowers: readonly FlowerStem[]): FloriographySummary {
  const seen = new Set<FlowerSpecies>();
  const unique: FlowerSpecies[] = [];
  for (const f of flowers) {
    if (!seen.has(f.species)) {
      seen.add(f.species);
      unique.push(f.species);
    }
  }

  const details = unique.map((species) => {
    const meta = SPECIES_MAP[species];
    return {
      species,
      name: meta.name,
      meaning: meta.meaning,
      detail: meta.floriographyDetail,
    };
  });

  const tags = unique.map((s) => SPECIES_MAP[s].shortTag);
  let headline = 'Sessiz ama derin bir niyet';
  if (tags.length === 1) {
    headline = `${SPECIES_MAP[unique[0]!].meaning} taşıyan yalın bir demet`;
  } else if (tags.length === 2) {
    headline = `${tags[0]} ve ${tags[1]!.toLocaleLowerCase('tr-TR')} bir arada`;
  } else if (tags.length >= 3) {
    headline = `${tags[0]}, ${tags[1]!.toLocaleLowerCase('tr-TR')} ve ${tags[2]!.toLocaleLowerCase('tr-TR')} uyumu`;
  }

  return { headline, tags, details };
}
