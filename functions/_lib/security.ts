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
