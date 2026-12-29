import { describe, expect, it } from 'vitest';
import {
  getDailySalt,
  isAllowedMutatingOrigin,
  readBoundedUtf8Text,
} from '../functions/_lib/security';
import {
  decodeBouquetPayload,
  MAX_DECOMPRESSED_BYTES,
  MAX_ENCODED_TOKEN_LENGTH,
} from '../src/storage/urlCodec';
import { getBaseSpriteDimensions, PIXEL_GRID_SIZE } from '../src/ui/pixelFlorist';
import { parseCurrentRoute } from '../src/ui/router';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

describe('security hardening, zip-bomb guard & pixel sprite integrity', () => {
  it('blocks decompression bombs that expand beyond MAX_DECOMPRESSED_BYTES', async () => {
    // 100 KB of repeated zeroes compresses to ~120 bytes -> classic decompression bomb
    const bombBytes = new Uint8Array(MAX_DECOMPRESSED_BYTES * 3);
    const stream = new Blob([bombBytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    const token = `z1.${toBase64Url(compressed)}`;

    expect(token.length).toBeLessThan(1000);
    expect(await decodeBouquetPayload(token)).toBeNull();
  });

  it('rejects tokens exceeding MAX_ENCODED_TOKEN_LENGTH', async () => {
    const oversized = `r1.${'A'.repeat(MAX_ENCODED_TOKEN_LENGTH + 10)}`;
    expect(await decodeBouquetPayload(oversized)).toBeNull();
  });

  it('enforces same-origin requests on mutating edge endpoints', () => {
    const sameOriginReq = new Request('https://buki.example/api/bouquet', {
      method: 'POST',
      headers: { Origin: 'https://buki.example' },
    });
    expect(isAllowedMutatingOrigin(sameOriginReq)).toBe(true);

    const crossOriginReq = new Request('https://buki.example/api/bouquet', {
      method: 'POST',
      headers: { Origin: 'https://evil-attacker.example' },
    });
    expect(isAllowedMutatingOrigin(crossOriginReq)).toBe(false);
  });

  it('rotates rate-limit IP salt cleanly once per UTC day for all scopes', () => {
    const morning = new Date('2026-12-29T08:15:00Z');
    const night = new Date('2026-12-29T23:55:00Z');
    const nextDay = new Date('2026-12-30T00:05:00Z');

    expect(getDailySalt('sec', 'create', morning)).toBe(getDailySalt('sec', 'create', night));
    expect(getDailySalt('sec', 'love', morning)).toBe(getDailySalt('sec', 'love', night));
    expect(getDailySalt('sec', 'love', morning)).not.toBe(getDailySalt('sec', 'love', nextDay));
    expect(getDailySalt('sec', 'create', morning)).not.toBe(getDailySalt('sec', 'love', morning));
  });

  it('enforces UTF-8 byte ceiling on streamed request bodies', async () => {
    const okReq = new Request('https://buki.example/api/bouquet', {
      method: 'POST',
      body: JSON.stringify({ note: 'çiçek' }),
    });
    expect(await readBoundedUtf8Text(okReq, 64)).toBe('{"note":"çiçek"}');

    const bigReq = new Request('https://buki.example/api/bouquet', {
      method: 'POST',
      body: 'ü'.repeat(40), // 80 UTF-8 bytes
    });
    expect(await readBoundedUtf8Text(bigReq, 64)).toBeNull();
  });

  it('keeps the procedural pixel-art florist grid strictly 24x24', () => {
    expect(getBaseSpriteDimensions()).toEqual({
      width: PIXEL_GRID_SIZE,
      height: PIXEL_GRID_SIZE,
    });
  });

  it('handles GitHub Pages /buki/ subpath routes cleanly', () => {
    expect(parseCurrentRoute('/buki/', '')).toEqual({ kind: 'workshop' });
    expect(parseCurrentRoute('/buki/', '#b=z1.abc123')).toEqual({
      kind: 'bouquet-hash',
      token: 'z1.abc123',
    });
    expect(parseCurrentRoute('/b/aB9_x2K1', '')).toEqual({
      kind: 'bouquet-id',
      id: 'aB9_x2K1',
    });
  });
});
