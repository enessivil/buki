import type { BouquetPayload } from '../shared/types';
import { validateBouquetPayload } from '../shared/validation';

export const MAX_ENCODED_TOKEN_LENGTH = 12_000;
export const MAX_DECOMPRESSED_BYTES = 32_768;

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
 * Encodes a BouquetPayload into a compact URL-safe token for stateless sharing (`#b=...`).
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
 * Decodes and strictly validates a stateless `#b=<token>` bouquet string with
 * strict token-size and decompression-bomb limits.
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

    let plainBytes: Uint8Array | null = null;
    if (prefix === 'z1') {
      plainBytes = await decompressDeflateRawBounded(bytes, MAX_DECOMPRESSED_BYTES);
    } else if (prefix === 'r1') {
      plainBytes = bytes;
    }
    if (!plainBytes || plainBytes.byteLength > MAX_DECOMPRESSED_BYTES) return null;

    const json = new TextDecoder().decode(plainBytes);
    const parsed: unknown = JSON.parse(json);
    const validated = validateBouquetPayload(parsed);
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}
