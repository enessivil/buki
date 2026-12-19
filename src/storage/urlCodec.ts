import type { BouquetPayload } from '../shared/types';
import { validateBouquetPayload } from '../shared/validation';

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

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const copy = new Uint8Array(data);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * Encodes a BouquetPayload into a compact URL-safe token for stateless sharing (`/#b=...`).
 * Uses native deflate-raw CompressionStream when available, falling back seamlessly to raw UTF-8.
 */
export async function encodeBouquetPayload(payload: BouquetPayload): Promise<string> {
  const json = JSON.stringify(payload);
  const rawBytes = new TextEncoder().encode(json);
  const compressed = await compressDeflateRaw(rawBytes);

  if (compressed && compressed.length < rawBytes.length) {
    return `z1.${bytesToBase64Url(compressed)}`;
  }
  return `r1.${bytesToBase64Url(rawBytes)}`;
}

/**
 * Decodes and strictly validates a stateless `#b=<token>` bouquet string.
 */
export async function decodeBouquetPayload(token: string): Promise<BouquetPayload | null> {
  if (!token || token.length > 24000) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx !== 2) return null;

  const prefix = token.slice(0, 2);
  const body = token.slice(3);
  if (!body) return null;

  try {
    const bytes = base64UrlToBytes(body);
    let plainBytes: Uint8Array | null = null;
    if (prefix === 'z1') {
      plainBytes = await decompressDeflateRaw(bytes);
    } else if (prefix === 'r1') {
      plainBytes = bytes;
    }
    if (!plainBytes) return null;

    const json = new TextDecoder().decode(plainBytes);
    const parsed: unknown = JSON.parse(json);
    const validated = validateBouquetPayload(parsed);
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}
