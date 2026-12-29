import { LIMITS } from '../shared/constants';
import type {
  BouquetCharm,
  BouquetLabel,
  BouquetLock,
  BouquetPayload,
  CharmKind,
  ColorKey,
  DrawingStroke,
  FlowerSpecies,
  FlowerStem,
  LabelFont,
  MusicPresetId,
  ParticleEffect,
  SealStyle,
  ThemeId,
  WrapStyle,
} from '../shared/types';
import { parseMusicLink, validateBouquetPayload } from '../shared/validation';

export const MAX_ENCODED_TOKEN_LENGTH = 12_000;
export const MAX_DECOMPRESSED_BYTES = 32_768;

const DEFAULT_SEED = 202604;

// Append-only stable enum tables for v2 binary URL packing (never reorder existing entries!)
const SPECIES_ORDER: readonly FlowerSpecies[] = [
  'tulip',
  'rose',
  'daisy',
  'lavender',
  'lily',
  'sunflower',
  'orchid',
  'peony',
  'babysbreath',
  'eucalyptus',
];
const COLORS_ORDER: readonly ColorKey[] = [
  'crimson',
  'blush',
  'ivory',
  'gold',
  'violet',
  'cyan',
  'sunset',
  'emerald',
];
const WRAPS_ORDER: readonly WrapStyle[] = ['none', 'mesh', 'origami', 'constellation'];
const THEMES_ORDER: readonly ThemeId[] = ['night', 'paper', 'aurora', 'velvet'];
const PARTICLES_ORDER: readonly ParticleEffect[] = [
  'fireflies',
  'stardust',
  'rain',
  'petals',
  'none',
];
const MUSIC_ORDER: readonly MusicPresetId[] = [
  'yagmurlu-aksam',
  'sicak-nostalji',
  'gece-yuruyusu',
  'bahar-sabahi',
  'sessiz',
];
const CHARMS_ORDER: readonly CharmKind[] = [
  'heart',
  'butterfly',
  'star',
  'moon',
  'infinity',
  'note',
];
const SEALS_ORDER: readonly SealStyle[] = ['heart', 'flower', 'star', 'moon', 'monogram'];
const FONTS_ORDER: readonly LabelFont[] = ['handwriting', 'serif', 'modern'];

const FLAG_NOTE = 1 << 0;
const FLAG_RECIPIENT = 1 << 1;
const FLAG_SENDER = 1 << 2;
const FLAG_RIBBON_TEXT = 1 << 3;
const FLAG_MUSIC_LINK = 1 << 4;
const FLAG_MONOGRAM = 1 << 5;
const FLAG_LOCK = 1 << 6;
const FLAG_DRAWINGS = 1 << 7;
const FLAG_CHARMS = 1 << 8;
const FLAG_LABELS = 1 << 9;
const FLAG_SEED = 1 << 10;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function indexOrZero<T>(arr: readonly T[], value: T): number {
  const idx = arr.indexOf(value);
  return idx >= 0 ? idx : 0;
}

function quantizeCoord(v: number): number {
  const clamped = Math.max(-1.2, Math.min(1.2, v));
  return Math.round(((clamped + 1.2) / 2.4) * 240);
}

function dequantizeCoord(b: number): number {
  return Number(((Math.min(240, b) / 240) * 2.4 - 1.2).toFixed(3));
}

function quantizeScale(v: number): number {
  const clamped = Math.max(0.5, Math.min(2.0, v));
  return Math.round(((clamped - 0.5) / 1.5) * 150);
}

function dequantizeScale(b: number): number {
  return Number((0.5 + (Math.min(150, b) / 150) * 1.5).toFixed(2));
}

function pushVarint(out: number[], value: number): void {
  let n = Math.max(0, Math.floor(value));
  while (n >= 0x80) {
    out.push((n % 0x80) | 0x80);
    n = Math.floor(n / 0x80);
  }
  out.push(n);
}

function pushString(out: number[], str: string): void {
  const bytes = textEncoder.encode(str);
  pushVarint(out, bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out.push(bytes[i]!);
  }
}

class BinaryReader {
  private offset = 0;
  constructor(private readonly data: Uint8Array) {}

  public readByte(): number {
    if (this.offset >= this.data.length) throw new Error('EOF');
    return this.data[this.offset++]!;
  }

  public readBytes(count: number): Uint8Array {
    if (count < 0 || this.offset + count > this.data.length) throw new Error('EOF');
    const slice = this.data.subarray(this.offset, this.offset + count);
    this.offset += count;
    return slice;
  }

  public readVarint(): number {
    let result = 0;
    let mul = 1;
    for (let i = 0; i < 8; i++) {
      const b = this.readByte();
      result += (b & 0x7f) * mul;
      if ((b & 0x80) === 0) return result;
      mul *= 128;
    }
    throw new Error('Varint overflow');
  }

  public readString(maxBytes = 2048): string {
    const len = this.readVarint();
    if (len > maxBytes) throw new Error('String too long');
    return textDecoder.decode(this.readBytes(len));
  }
}

function encodePayloadBinaryV2(payload: BouquetPayload): Uint8Array {
  const cfg = payload.config;
  const out: number[] = [];

  let flags = 0;
  if (payload.note) flags |= FLAG_NOTE;
  if (payload.recipientName) flags |= FLAG_RECIPIENT;
  if (payload.senderName) flags |= FLAG_SENDER;
  if (cfg.ribbonText) flags |= FLAG_RIBBON_TEXT;
  if (cfg.musicLink) flags |= FLAG_MUSIC_LINK;
  if (cfg.seal.monogram) flags |= FLAG_MONOGRAM;
  if (cfg.lock && cfg.lock.mode !== 'none') flags |= FLAG_LOCK;
  if (cfg.drawings.length > 0) flags |= FLAG_DRAWINGS;
  if (cfg.charms.length > 0) flags |= FLAG_CHARMS;
  if (cfg.labels.length > 0) flags |= FLAG_LABELS;
  if (cfg.seed !== DEFAULT_SEED) flags |= FLAG_SEED;

  // 2-byte little-endian flags bitmask
  out.push(flags & 0xff, (flags >> 8) & 0xff);

  // 3 compact packed config bytes (theme + wrap + ribbonColor + particles + music + seal + flowerCount)
  const themeIdx = indexOrZero(THEMES_ORDER, cfg.theme);
  const wrapIdx = indexOrZero(WRAPS_ORDER, cfg.wrap);
  const ribbonColorIdx = indexOrZero(COLORS_ORDER, cfg.ribbonColor);
  const particlesIdx = indexOrZero(PARTICLES_ORDER, cfg.particles);
  const musicIdx = indexOrZero(MUSIC_ORDER, cfg.musicPreset);
  const sealIdx = indexOrZero(SEALS_ORDER, cfg.seal.style);
  const flowerCount = Math.min(LIMITS.MAX_FLOWERS, cfg.flowers.length);

  out.push((themeIdx & 3) | ((wrapIdx & 3) << 2) | ((ribbonColorIdx & 7) << 4));
  out.push((particlesIdx & 7) | ((musicIdx & 7) << 3));
  out.push((sealIdx & 7) | ((flowerCount & 15) << 3));

  if (flags & FLAG_SEED) {
    pushVarint(out, cfg.seed);
  }

  // 1 byte per flower stem (4-bit species + 3-bit color)
  for (let i = 0; i < flowerCount; i++) {
    const f = cfg.flowers[i]!;
    const spIdx = indexOrZero(SPECIES_ORDER, f.species);
    const colIdx = indexOrZero(COLORS_ORDER, f.color);
    out.push((spIdx & 15) | ((colIdx & 7) << 4));
  }

  if (flags & FLAG_NOTE) pushString(out, payload.note);
  if (flags & FLAG_RECIPIENT) pushString(out, payload.recipientName);
  if (flags & FLAG_SENDER) pushString(out, payload.senderName);
  if (flags & FLAG_RIBBON_TEXT) pushString(out, cfg.ribbonText);
  if (flags & FLAG_MONOGRAM) pushString(out, cfg.seal.monogram);

  if (flags & FLAG_MUSIC_LINK) {
    const parsed = parseMusicLink(cfg.musicLink);
    if (parsed?.provider === 'youtube') {
      out.push(1);
      pushString(out, parsed.id);
    } else if (parsed?.provider === 'spotify') {
      out.push(2);
      pushString(out, parsed.id);
    } else {
      out.push(0);
      pushString(out, cfg.musicLink);
    }
  }

  if (flags & FLAG_LOCK && cfg.lock) {
    if (cfg.lock.mode === 'time' && typeof cfg.lock.unlockAt === 'number') {
      out.push(1);
      pushVarint(out, Math.round(cfg.lock.unlockAt / 1000));
    } else if (cfg.lock.mode === 'question' && cfg.lock.answerHash) {
      out.push(2);
      const hex = cfg.lock.answerHash.padStart(16, '0').slice(0, 16);
      for (let i = 0; i < 16; i += 2) {
        out.push(Number.parseInt(hex.slice(i, i + 2), 16) || 0);
      }
      pushString(out, cfg.lock.question ?? '');
      pushString(out, cfg.lock.hint ?? '');
    } else {
      out.push(0);
    }
  }

  if (flags & FLAG_DRAWINGS) {
    const count = Math.min(LIMITS.MAX_STROKES, cfg.drawings.length);
    out.push(count);
    for (let i = 0; i < count; i++) {
      const st = cfg.drawings[i]!;
      const colIdx = indexOrZero(COLORS_ORDER, st.color);
      const sizeQ = Math.max(0, Math.min(30, Math.round((st.size - 0.5) / 0.05)));
      out.push((colIdx & 7) | ((sizeQ & 31) << 3));
      const pCount = Math.min(LIMITS.MAX_POINTS_PER_STROKE, st.points.length);
      out.push(pCount);
      for (let p = 0; p < pCount; p++) {
        const pt = st.points[p]!;
        out.push(quantizeCoord(pt[0]), quantizeCoord(pt[1]));
      }
    }
  }

  if (flags & FLAG_CHARMS) {
    const count = Math.min(LIMITS.MAX_CHARMS, cfg.charms.length);
    out.push(count);
    for (let i = 0; i < count; i++) {
      const ch = cfg.charms[i]!;
      const kindIdx = indexOrZero(CHARMS_ORDER, ch.kind);
      const colIdx = indexOrZero(COLORS_ORDER, ch.color);
      out.push((kindIdx & 7) | ((colIdx & 7) << 3));
      out.push(quantizeCoord(ch.x), quantizeCoord(ch.y), quantizeScale(ch.scale));
    }
  }

  if (flags & FLAG_LABELS) {
    const count = Math.min(LIMITS.MAX_LABELS, cfg.labels.length);
    out.push(count);
    for (let i = 0; i < count; i++) {
      const lb = cfg.labels[i]!;
      const fontIdx = indexOrZero(FONTS_ORDER, lb.font);
      const colIdx = indexOrZero(COLORS_ORDER, lb.color);
      out.push((fontIdx & 3) | ((colIdx & 7) << 2));
      out.push(quantizeCoord(lb.x), quantizeCoord(lb.y));
      pushString(out, lb.text);
    }
  }

  return new Uint8Array(out);
}

function decodePayloadBinaryV2(bytes: Uint8Array): BouquetPayload | null {
  try {
    const r = new BinaryReader(bytes);
    const flags = r.readByte() | (r.readByte() << 8);

    const bA = r.readByte();
    const bB = r.readByte();
    const bC = r.readByte();

    const theme = THEMES_ORDER[bA & 3] ?? 'night';
    const wrap = WRAPS_ORDER[(bA >> 2) & 3] ?? 'mesh';
    const ribbonColor = COLORS_ORDER[(bA >> 4) & 7] ?? 'blush';
    const particles = PARTICLES_ORDER[bB & 7] ?? 'fireflies';
    const musicPreset = MUSIC_ORDER[(bB >> 3) & 7] ?? 'yagmurlu-aksam';
    const sealStyle = SEALS_ORDER[bC & 7] ?? 'heart';
    const flowerCount = (bC >> 3) & 15;
    if (flowerCount < LIMITS.MIN_FLOWERS || flowerCount > LIMITS.MAX_FLOWERS) return null;

    const seed = flags & FLAG_SEED ? r.readVarint() : DEFAULT_SEED;

    const flowers: FlowerStem[] = [];
    for (let i = 0; i < flowerCount; i++) {
      const fb = r.readByte();
      const species = SPECIES_ORDER[fb & 15];
      const color = COLORS_ORDER[(fb >> 4) & 7];
      if (!species || !color) return null;
      flowers.push({ species, color });
    }

    const note = flags & FLAG_NOTE ? r.readString(2048) : '';
    const recipientName = flags & FLAG_RECIPIENT ? r.readString(256) : '';
    const senderName = flags & FLAG_SENDER ? r.readString(256) : '';
    const ribbonText = flags & FLAG_RIBBON_TEXT ? r.readString(256) : '';
    const monogram = flags & FLAG_MONOGRAM ? r.readString(32) : '';

    let musicLink = '';
    if (flags & FLAG_MUSIC_LINK) {
      const providerCode = r.readByte();
      const rawId = r.readString(512);
      if (providerCode === 1) {
        musicLink = `https://www.youtube.com/watch?v=${rawId}`;
      } else if (providerCode === 2) {
        musicLink = `https://open.spotify.com/track/${rawId}`;
      } else {
        musicLink = rawId;
      }
    }

    let lock: BouquetLock | undefined;
    if (flags & FLAG_LOCK) {
      const lockCode = r.readByte();
      if (lockCode === 1) {
        const unlockSec = r.readVarint();
        lock = { mode: 'time', unlockAt: unlockSec * 1000 };
      } else if (lockCode === 2) {
        const hashBytes = r.readBytes(8);
        let answerHash = '';
        for (let i = 0; i < 8; i++) {
          answerHash += hashBytes[i]!.toString(16).padStart(2, '0');
        }
        const question = r.readString(512);
        const hint = r.readString(256);
        lock = { mode: 'question', question, answerHash, hint };
      }
    }

    const drawings: DrawingStroke[] = [];
    if (flags & FLAG_DRAWINGS) {
      const count = r.readByte();
      if (count > LIMITS.MAX_STROKES) return null;
      for (let i = 0; i < count; i++) {
        const meta = r.readByte();
        const color = COLORS_ORDER[meta & 7] ?? 'gold';
        const size = Number((0.5 + ((meta >> 3) & 31) * 0.05).toFixed(2));
        const pCount = r.readByte();
        if (pCount > LIMITS.MAX_POINTS_PER_STROKE) return null;
        const points: Array<[number, number]> = [];
        for (let p = 0; p < pCount; p++) {
          points.push([dequantizeCoord(r.readByte()), dequantizeCoord(r.readByte())]);
        }
        drawings.push({ color, size, points });
      }
    }

    const charms: BouquetCharm[] = [];
    if (flags & FLAG_CHARMS) {
      const count = r.readByte();
      if (count > LIMITS.MAX_CHARMS) return null;
      for (let i = 0; i < count; i++) {
        const meta = r.readByte();
        const kind = CHARMS_ORDER[meta & 7] ?? 'heart';
        const color = COLORS_ORDER[(meta >> 3) & 7] ?? 'gold';
        const x = dequantizeCoord(r.readByte());
        const y = dequantizeCoord(r.readByte());
        const scale = dequantizeScale(r.readByte());
        charms.push({ id: `ch_${i}`, kind, color, x, y, scale });
      }
    }

    const labels: BouquetLabel[] = [];
    if (flags & FLAG_LABELS) {
      const count = r.readByte();
      if (count > LIMITS.MAX_LABELS) return null;
      for (let i = 0; i < count; i++) {
        const meta = r.readByte();
        const font = FONTS_ORDER[meta & 3] ?? 'handwriting';
        const color = COLORS_ORDER[(meta >> 2) & 7] ?? 'ivory';
        const x = dequantizeCoord(r.readByte());
        const y = dequantizeCoord(r.readByte());
        const text = r.readString(256);
        labels.push({ id: `lb_${i}`, text, font, color, x, y });
      }
    }

    const validated = validateBouquetPayload({
      config: {
        version: 1,
        seed,
        flowers,
        wrap,
        ribbonColor,
        ribbonText,
        theme,
        particles,
        musicPreset,
        musicLink,
        seal: { style: sealStyle, monogram },
        ...(lock ? { lock } : {}),
        drawings,
        charms,
        labels,
      },
      note,
      recipientName,
      senderName,
    });
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}

/**
 * Pipes bytes through CompressionStream via Blob.stream().pipeThrough(...)
 * to avoid TransformStream writer backpressure deadlocks in Chromium.
 */
async function compressDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const copy = new Uint8Array(data);
    const stream = new Blob([copy]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * Decompresses deflate-raw streams with a hard byte ceiling (32 KB) to prevent
 * malicious zip/decompression-bomb links from exhausting client browser memory.
 */
async function decompressDeflateRawBounded(
  data: Uint8Array,
  maxBytes = MAX_DECOMPRESSED_BYTES,
): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const copy = new Uint8Array(data);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }

    const out = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Encodes a BouquetPayload into an ultra-compact v2 binary URL-safe token (`b2.` or `c2.`),
 * cutting stateless share links by ~3x-4x compared to JSON while remaining 100% serverless.
 */
export async function encodeBouquetPayload(payload: BouquetPayload): Promise<string> {
  const binary = encodePayloadBinaryV2(payload);

  // Prefer universal `b2.` (decodes on every browser including older iOS/Safari < 16.4
  // without needing DecompressionStream) unless deflate saves substantial length on huge notes/drawings.
  if (binary.length > 220) {
    const compressed = await compressDeflateRaw(binary);
    if (compressed && compressed.length < binary.length * 0.86) {
      return `c2.${bytesToBase64Url(compressed)}`;
    }
  }
  return `b2.${bytesToBase64Url(binary)}`;
}

/**
 * Decodes and strictly validates both v2 compact binary (`b2.` / `c2.`) and
 * legacy v1 JSON (`z1.` / `r1.`) stateless `#b=<token>` bouquet links.
 */
export async function decodeBouquetPayload(token: string): Promise<BouquetPayload | null> {
  if (!token || token.length > MAX_ENCODED_TOKEN_LENGTH) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx !== 2) return null;

  const prefix = token.slice(0, 2);
  const body = token.slice(3);
  if (!body) return null;

  try {
    const bytes = base64UrlToBytes(body);
    if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) return null;

    // Compact v2 binary tokens (`b2.` raw binary, `c2.` deflate-raw compressed binary)
    if (prefix === 'b2') {
      return decodePayloadBinaryV2(bytes);
    }
    if (prefix === 'c2') {
      const plainBytes = await decompressDeflateRawBounded(bytes, MAX_DECOMPRESSED_BYTES);
      if (!plainBytes || plainBytes.byteLength > MAX_DECOMPRESSED_BYTES) return null;
      return decodePayloadBinaryV2(plainBytes);
    }

    // Backwards-compatible legacy v1 JSON tokens (`z1.` compressed, `r1.` raw)
    let plainBytes: Uint8Array | null = null;
    if (prefix === 'z1') {
      plainBytes = await decompressDeflateRawBounded(bytes, MAX_DECOMPRESSED_BYTES);
    } else if (prefix === 'r1') {
      plainBytes = bytes;
    }
    if (!plainBytes || plainBytes.byteLength > MAX_DECOMPRESSED_BYTES) return null;

    const json = textDecoder.decode(plainBytes);
    const parsed: unknown = JSON.parse(json);
    const validated = validateBouquetPayload(parsed);
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}
