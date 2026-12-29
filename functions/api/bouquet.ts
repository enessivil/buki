import { validateBouquetPayload } from '../../src/shared/validation';
import { generateShortId } from '../_lib/escape';
import { checkAndIncrementRateLimit, pruneExpiredRateLimits } from '../_lib/rateLimit';
import { isAllowedMutatingOrigin, readBoundedUtf8Text } from '../_lib/security';
import { verifyTurnstileIfConfigured } from '../_lib/turnstile';
import { jsonResponse, type Env } from '../_lib/types';

const MAX_BODY_BYTES = 24_576;

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ error: 'Veritabanı bağlı değil.' }, 503);
  }

  if (!isAllowedMutatingOrigin(context.request)) {
    return jsonResponse({ error: 'Geçersiz istek kaynağı.' }, 403);
  }

  const contentLength = Number(context.request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Buket verisi çok büyük.' }, 413);
  }

  const rawText = await readBoundedUtf8Text(context.request, MAX_BODY_BYTES);
  if (rawText === null) {
    return jsonResponse({ error: 'Buket verisi çok büyük.' }, 413);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return jsonResponse({ error: 'Geçersiz JSON gövdesi.' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Geçersiz JSON gövdesi.' }, 400);
  }

  // Anti-bot honeypot trap: automated bots filling hidden fields are rejected cleanly
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return jsonResponse({ error: 'İstek reddedildi.' }, 400);
  }

  // Optional Turnstile anti-bot check
  const turnstileOk = await verifyTurnstileIfConfigured(
    context.env.TURNSTILE_SECRET_KEY,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    context.request.headers.get('CF-Connecting-IP'),
  );
  if (!turnstileOk) {
    return jsonResponse({ error: 'Güvenlik doğrulaması başarısız oldu.' }, 403);
  }

  // Privacy-first hashed IP rate limit + non-blocking expired bucket cleanup
  const rate = await checkAndIncrementRateLimit(
    db,
    context.request,
    context.env.IP_HASH_SALT,
    'create',
  );
  context.waitUntil(pruneExpiredRateLimits(db, 'create'));
  if (!rate.allowed) {
    return jsonResponse(
      { error: 'Çok fazla buket oluşturuldu. Lütfen biraz sonra tekrar dene.' },
      429,
    );
  }

  const validated = validateBouquetPayload(body);
  if (!validated.ok) {
    return jsonResponse({ error: validated.error }, 400);
  }

  const { config, note, recipientName, senderName } = validated.data;
  const flowerCount = config.flowers.length;
  const configJson = JSON.stringify(config);

  // Retry once on the negligible chance of an 8-char ID collision
  let createdId = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = generateShortId(8);
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO bouquets (id, config_json, note, recipient_name, sender_name, flower_count)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(candidate, configJson, note, recipientName, senderName, flowerCount),
        db
          .prepare(
            `UPDATE global_stats
             SET total_bouquets = total_bouquets + 1,
                 total_flowers_saved = total_flowers_saved + ?,
                 updated_at = datetime('now')
             WHERE id = 1`,
          )
          .bind(flowerCount),
      ]);
      createdId = candidate;
      break;
    } catch {
      if (attempt === 2) {
        return jsonResponse({ error: 'Buket kaydedilemedi, lütfen tekrar dene.' }, 500);
      }
    }
  }

  return jsonResponse(
    {
      id: createdId,
      url: `/b/${createdId}`,
      flowersSaved: flowerCount,
    },
    201,
  );
};
