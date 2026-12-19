import { describe, expect, it } from 'vitest';
import { createDefaultBouquetConfig } from '../src/shared/constants';
import type { BouquetPayload } from '../src/shared/types';
import { decodeBouquetPayload, encodeBouquetPayload } from '../src/storage/urlCodec';

describe('stateless URL-hash codec', () => {
  it('round-trips a rich bouquet payload with drawings, charms, labels, Turkish UTF-8 & YouTube link', async () => {
    const payload: BouquetPayload = {
      config: {
        ...createDefaultBouquetConfig(777),
        theme: 'velvet',
        wrap: 'constellation',
        ribbonText: 'İyi ki varsın!',
        musicLink: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        seal: { style: 'monogram', monogram: 'ED' },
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
    expect(token.startsWith('z1.') || token.startsWith('r1.')).toBe(true);

    const decoded = await decodeBouquetPayload(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.note).toBe(payload.note);
    expect(decoded?.recipientName).toBe('Çağla');
    expect(decoded?.config.drawings).toHaveLength(1);
    expect(decoded?.config.charms[0]?.kind).toBe('butterfly');
    expect(decoded?.config.labels[0]?.text).toBe('Çiçek gibi kal');
    expect(decoded?.config.musicLink).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('safely returns null on corrupted or tampered tokens', async () => {
    expect(await decodeBouquetPayload('')).toBeNull();
    expect(await decodeBouquetPayload('invalid-token')).toBeNull();
    expect(await decodeBouquetPayload('z1.!!!not-base64!!!')).toBeNull();
    expect(await decodeBouquetPayload('r1.e30')).toBeNull(); // valid JSON `{}` but invalid schema
  });
});
