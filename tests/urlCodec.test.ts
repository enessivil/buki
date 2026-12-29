import { describe, expect, it } from 'vitest';
import { createDefaultBouquetConfig } from '../src/shared/constants';
import type { BouquetPayload } from '../src/shared/types';
import { hashSecretAnswer } from '../src/shared/validation';
import { decodeBouquetPayload, encodeBouquetPayload } from '../src/storage/urlCodec';

describe('stateless URL-hash codec (v2 compact binary + v1 legacy)', () => {
  it('round-trips a rich bouquet payload with drawings, charms, labels, lock, Turkish UTF-8 & YouTube link in a compact token', async () => {
    const answerHash = hashSecretAnswer('Moda Sahili');
    const payload: BouquetPayload = {
      config: {
        ...createDefaultBouquetConfig(777),
        theme: 'velvet',
        wrap: 'constellation',
        ribbonText: 'İyi ki varsın!',
        musicLink: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        seal: { style: 'monogram', monogram: 'EA' },
        lock: {
          mode: 'question',
          question: 'İlk kahve içtiğimiz yer?',
          answerHash,
          hint: 'Kadıköy tarafı',
        },
        drawings: [
          {
            color: 'gold',
            size: 1.2,
            points: [
              [-0.2, -0.1],
              [0, 0.15],
              [0.25, -0.05],
            ],
          },
        ],
        charms: [{ id: 'c1', kind: 'butterfly', color: 'cyan', x: 0.3, y: -0.4, scale: 1.1 }],
        labels: [{ id: 'l1', text: 'Çiçek gibi kal', font: 'handwriting', color: 'ivory', x: 0, y: -0.5 }],
      },
      note: 'Şeker gibi bir gün olsun, hiç solmasın!',
      recipientName: 'Çağla',
      senderName: 'Ömer',
    };

    const token = await encodeBouquetPayload(payload);
    expect(token.startsWith('b2.') || token.startsWith('c2.')).toBe(true);
    // Compact v2 binary must stay dramatically shorter than raw JSON (~950+ chars)
    expect(token.length).toBeLessThan(280);

    const decoded = await decodeBouquetPayload(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.note).toBe(payload.note);
    expect(decoded?.recipientName).toBe('Çağla');
    expect(decoded?.senderName).toBe('Ömer');
    expect(decoded?.config.ribbonText).toBe('İyi ki varsın!');
    expect(decoded?.config.theme).toBe('velvet');
    expect(decoded?.config.wrap).toBe('constellation');
    expect(decoded?.config.seal).toEqual({ style: 'monogram', monogram: 'EA' });
    expect(decoded?.config.lock).toEqual(payload.config.lock);
    expect(decoded?.config.drawings).toHaveLength(1);
    expect(decoded?.config.drawings[0]?.points).toHaveLength(3);
    expect(decoded?.config.charms[0]?.kind).toBe('butterfly');
    expect(decoded?.config.labels[0]?.text).toBe('Çiçek gibi kal');
    expect(decoded?.config.musicLink).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('produces an ultra-short link for a standard bouquet and supports time locks', async () => {
    const unlockAt = 1_900_000_000_000;
    const payload: BouquetPayload = {
      config: {
        ...createDefaultBouquetConfig(),
        lock: { mode: 'time', unlockAt },
      },
      note: 'İyi ki varsın!',
      recipientName: 'Asya Alizade',
      senderName: 'Enes',
    };

    const token = await encodeBouquetPayload(payload);
    expect(token.length).toBeLessThan(100);

    const decoded = await decodeBouquetPayload(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.config.lock?.mode).toBe('time');
    expect(decoded?.config.lock?.unlockAt).toBe(unlockAt);
  });

  it('preserves full backwards compatibility with legacy v1 r1. tokens', async () => {
    const payload: BouquetPayload = {
      config: createDefaultBouquetConfig(202604),
      note: 'Eski link testi',
      recipientName: 'Asya Alizade',
      senderName: 'Enes',
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
    let bin = '';
    for (let i = 0; i < jsonBytes.length; i++) bin += String.fromCharCode(jsonBytes[i]!);
    const legacyToken = `r1.${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;

    const decoded = await decodeBouquetPayload(legacyToken);
    expect(decoded).not.toBeNull();
    expect(decoded?.note).toBe('Eski link testi');
  });

  it('safely returns null on corrupted or tampered tokens', async () => {
    expect(await decodeBouquetPayload('')).toBeNull();
    expect(await decodeBouquetPayload('invalid-token')).toBeNull();
    expect(await decodeBouquetPayload('z1.!!!not-base64!!!')).toBeNull();
    expect(await decodeBouquetPayload('b2.!!!not-base64!!!')).toBeNull();
    expect(await decodeBouquetPayload('b2.AA')).toBeNull();
    expect(await decodeBouquetPayload('r1.e30')).toBeNull(); // valid JSON `{}` but invalid schema
  });
});
