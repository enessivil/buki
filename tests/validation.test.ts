import { describe, expect, it } from 'vitest';
import { createDefaultBouquetConfig, LIMITS } from '../src/shared/constants';
import {
  computeFloriography,
  hashSecretAnswer,
  isValidBouquetId,
  parseMusicLink,
  sanitizeMonogram,
  sanitizeText,
  validateBouquetPayload,
  verifySecretAnswer,
} from '../src/shared/validation';
import { buildWizardBouquet, createReplyBouquetPayload } from '../src/shared/wizard';

describe('validation & sanitization', () => {
  it('accepts valid YouTube and Spotify links and rejects unsafe URLs', () => {
    const ytWatch = parseMusicLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s');
    expect(ytWatch).toEqual({
      provider: 'youtube',
      id: 'dQw4w9WgXcQ',
      canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1',
    });

    const ytShort = parseMusicLink('https://youtu.be/dQw4w9WgXcQ');
    expect(ytShort?.provider).toBe('youtube');
    expect(ytShort?.id).toBe('dQw4w9WgXcQ');

    const ytMusic = parseMusicLink('https://music.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(ytMusic?.provider).toBe('youtube');

    const ytShorts = parseMusicLink('https://www.youtube.com/shorts/dQw4w9WgXcQ');
    expect(ytShorts?.id).toBe('dQw4w9WgXcQ');

    const spotify = parseMusicLink(
      'https://open.spotify.com/intl-tr/track/4cOdK2wGLETKBW3PvgPWqT?si=1234',
    );
    expect(spotify?.provider).toBe('spotify');
    expect(spotify?.id).toBe('4cOdK2wGLETKBW3PvgPWqT');

    // Unsafe & malformed URLs must be rejected
    expect(parseMusicLink('javascript:alert(1)')).toBeNull();
    expect(parseMusicLink('https://evil.example/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseMusicLink('https://youtube.com/watch?v=tooShort')).toBeNull();
    expect(parseMusicLink('https://open.spotify.com/playlist/4cOdK2wGLETKBW3PvgPWqT')).toBeNull();
  });

  it('strips control characters and enforces strict length limits', () => {
    const dirty = '  Merhaba\u0000\u0007\nDünya  ';
    expect(sanitizeText(dirty, 50, false)).toBe('Merhaba Dünya');
    expect(sanitizeText(dirty, 50, true)).toBe('Merhaba\nDünya');
    expect(sanitizeText('a'.repeat(600), LIMITS.MAX_NOTE_LENGTH, true).length).toBe(
      LIMITS.MAX_NOTE_LENGTH,
    );
    expect(sanitizeMonogram('  e&a! ')).toBe('E&');
  });

  it('validates a full bouquet payload and rejects invalid species or empty bouquets', () => {
    const valid = validateBouquetPayload({
      config: {
        ...createDefaultBouquetConfig(42),
        musicLink: 'https://youtu.be/dQw4w9WgXcQ',
      },
      note: 'Senin için solmayan çiçekler',
      recipientName: 'Asya Alizade',
      senderName: 'Enes',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.config.musicLink).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    }

    const empty = validateBouquetPayload({
      config: { ...createDefaultBouquetConfig(), flowers: [] },
      note: '',
      recipientName: '',
      senderName: '',
    });
    expect(empty.ok).toBe(false);

    const badSpecies = validateBouquetPayload({
      config: {
        ...createDefaultBouquetConfig(),
        flowers: [{ species: 'cactus-not-real', color: 'crimson' }],
      },
      note: '',
      recipientName: '',
      senderName: '',
    });
    expect(badSpecies.ok).toBe(false);
  });

  it('computes floriography summary without duplicating repeated species', () => {
    const summary = computeFloriography([
      { species: 'rose', color: 'crimson' },
      { species: 'rose', color: 'blush' },
      { species: 'lavender', color: 'violet' },
    ]);
    expect(summary.details).toHaveLength(2);
    expect(summary.headline).toContain('Tutku');
    expect(isValidBouquetId('aB9_x2K1')).toBe(true);
    expect(isValidBouquetId('../etc')).toBe(false);
  });

  it('hashes and verifies Turkish secret lock answers and validates lock payloads', () => {
    const hash = hashSecretAnswer('  Kadıköy İskele! ');
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
    expect(verifySecretAnswer('kadıköy iskele', hash)).toBe(true);
    expect(verifySecretAnswer('Beşiktaş', hash)).toBe(false);

    const lockedValid = validateBouquetPayload({
      config: {
        ...createDefaultBouquetConfig(99),
        lock: {
          mode: 'question',
          question: 'İlk kahve içtiğimiz yer?',
          answerHash: hash,
          hint: 'Sahil tarafı',
        },
      },
      note: 'Sürpriz!',
      recipientName: 'Asya Alizade',
      senderName: 'Enes',
    });
    expect(lockedValid.ok).toBe(true);
    if (lockedValid.ok) {
      expect(lockedValid.data.config.lock?.mode).toBe('question');
      expect(lockedValid.data.config.lock?.answerHash).toBe(hash);
    }

    const timeValid = validateBouquetPayload({
      config: {
        ...createDefaultBouquetConfig(99),
        lock: {
          mode: 'time',
          unlockAt: 1_900_000_000_000,
        },
      },
      note: '',
      recipientName: '',
      senderName: '',
    });
    expect(timeValid.ok).toBe(true);
    if (timeValid.ok) {
      expect(timeValid.data.config.lock?.mode).toBe('time');
    }
  });

  it('generates valid wizard bouquets and swaps sender/recipient on reply bouquets', () => {
    const rec = buildWizardBouquet({
      recipient: 'sevgili',
      occasion: 'ozur',
      mood: 'sicak',
    });
    expect(rec.config.flowers.length).toBeGreaterThanOrEqual(5);
    expect(rec.config.theme).toBe('paper');
    expect(rec.sampleNote.length).toBeGreaterThan(20);
    expect(rec.floristReason.length).toBeGreaterThan(20);

    const reply = createReplyBouquetPayload({
      config: createDefaultBouquetConfig(12),
      note: 'Merhaba',
      recipientName: 'Asya Alizade',
      senderName: 'Enes',
    });
    expect(reply.recipientName).toBe('Enes');
    expect(reply.senderName).toBe('Asya Alizade');
    expect(reply.config.flowers.length).toBeGreaterThanOrEqual(2);
  });
});
