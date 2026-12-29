import { getDailySalt } from './security';

const SCOPE_LIMITS = {
  create: 15,
  love: 30,
} as const;

export type RateLimitScope = keyof typeof SCOPE_LIMITS;

async function hashIp(rawIp: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${rawIp}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < 16; i++) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

function getHourlyWindowKey(now = new Date()): string {
  return now.toISOString().slice(0, 13); // YYYY-MM-DDTHH
}

function getPruneCutoffWindow(now = new Date()): string {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return cutoff.toISOString().slice(0, 13);
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
}

/**
 * Privacy-first D1 sliding hourly rate limit storing only daily-salted SHA-256 IP hashes.
 */
export async function checkAndIncrementRateLimit(
  db: D1Database,
  request: Request,
  saltSecret: string | undefined,
  scope: RateLimitScope = 'create',
): Promise<RateLimitResult> {
  const maxAllowed = SCOPE_LIMITS[scope];
  const now = new Date();
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local-dev';
  const windowKey = `${scope}:${getHourlyWindowKey(now)}`;
  const salt = getDailySalt(saltSecret, scope, now);
  const ipHash = await hashIp(ip, salt);

  const row = await db
    .prepare(
      `INSERT INTO rate_limits (ip_hash, window_key, request_count)
       VALUES (?, ?, 1)
       ON CONFLICT (ip_hash, window_key)
       DO UPDATE SET request_count = request_count + 1
       RETURNING request_count`,
    )
    .bind(ipHash, windowKey)
    .first<{ request_count: number }>();

  const count = row?.request_count ?? 1;
  return {
    allowed: count <= maxAllowed,
    remaining: Math.max(0, maxAllowed - count),
  };
}

/**
 * Prevents D1 storage bloat by pruning rate_limits buckets older than 24 hours.
 * Intended to be passed into `context.waitUntil(...)`.
 */
export async function pruneExpiredRateLimits(
  db: D1Database,
  scope: RateLimitScope = 'create',
): Promise<void> {
  const cutoff = `${scope}:${getPruneCutoffWindow()}`;
  await db
    .prepare('DELETE FROM rate_limits WHERE window_key LIKE ? AND window_key < ?')
    .bind(`${scope}:%`, cutoff)
    .run()
    .catch(() => {});
}
