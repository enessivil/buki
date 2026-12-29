/**
 * Enforces same-origin requests for mutating API endpoints to block cross-site
 * CSRF/bot submission abuse while permitting legitimate browser requests.
 */
export function isAllowedMutatingOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) {
    // Non-browser curl/health checks without Origin are allowed only if Sec-Fetch-Site is absent or same-origin
    const secFetchSite = request.headers.get('Sec-Fetch-Site');
    return !secFetchSite || secFetchSite === 'same-origin' || secFetchSite === 'none';
  }
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    return originUrl.origin === reqUrl.origin;
  } catch {
    return false;
  }
}

/**
 * Generates a UTC-daily scope-namespaced salt so hashed IP rate limits rotate
 * cleanly once per calendar day regardless of scope name length.
 */
export function getDailySalt(
  saltSecret: string | undefined,
  scope: string,
  now = new Date(),
): string {
  const utcDay = now.toISOString().slice(0, 10); // YYYY-MM-DD
  return `${saltSecret ?? 'buki-window-salt'}-${scope}:${utcDay}`;
}

/**
 * Reads a request body stream with a strict UTF-8 byte ceiling so chunked
 * requests without Content-Length cannot exhaust Worker memory.
 */
export async function readBoundedUtf8Text(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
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
  return new TextDecoder().decode(out);
}
