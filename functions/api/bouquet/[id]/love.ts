import { isValidBouquetId } from '../../../../src/shared/validation';
import { checkAndIncrementRateLimit, pruneExpiredRateLimits } from '../../../_lib/rateLimit';
import { isAllowedMutatingOrigin } from '../../../_lib/security';
import { jsonResponse, type Env } from '../../../_lib/types';

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ error: 'Veritabanı bağlı değil.' }, 503);
  }

  if (!isAllowedMutatingOrigin(context.request)) {
    return jsonResponse({ error: 'Geçersiz istek kaynağı.' }, 403);
  }

  const id = String(context.params.id ?? '');
  if (!isValidBouquetId(id)) {
    return jsonResponse({ error: 'Geçersiz buket kimliği.' }, 400);
  }

  const rate = await checkAndIncrementRateLimit(
    db,
    context.request,
    context.env.IP_HASH_SALT,
    'love',
  );
  context.waitUntil(pruneExpiredRateLimits(db, 'love'));
  if (!rate.allowed) {
    return jsonResponse({ error: 'Çok hızlı istek gönderildi.' }, 429);
  }

  const row = await db
    .prepare('UPDATE bouquets SET loves = loves + 1 WHERE id = ? RETURNING loves')
    .bind(id)
    .first<{ loves: number }>();

  if (!row) {
    return jsonResponse({ error: 'Buket bulunamadı.' }, 404);
  }

  return jsonResponse({ id, loves: row.loves });
};
