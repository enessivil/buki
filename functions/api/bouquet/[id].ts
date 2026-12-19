import { isValidBouquetId } from '../../../src/shared/validation';
import { jsonResponse, type Env } from '../../_lib/types';

interface BouquetRow {
  id: string;
  config_json: string;
  note: string;
  recipient_name: string;
  sender_name: string;
  flower_count: number;
  views: number;
  loves: number;
  created_at: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ error: 'Veritabanı bağlı değil.' }, 503);
  }

  const id = String(context.params.id ?? '');
  if (!isValidBouquetId(id)) {
    return jsonResponse({ error: 'Geçersiz buket kimliği.' }, 400);
  }

  const row = await db
    .prepare(
      `SELECT id, config_json, note, recipient_name, sender_name, flower_count, views, loves, created_at
       FROM bouquets
       WHERE id = ?`,
    )
    .bind(id)
    .first<BouquetRow>();

  if (!row) {
    return jsonResponse({ error: 'Buket bulunamadı.' }, 404);
  }

  // Non-blocking view counter increment bound to request lifetime
  context.waitUntil(
    db
      .prepare('UPDATE bouquets SET views = views + 1 WHERE id = ?')
      .bind(id)
      .run()
      .catch(() => {}),
  );

  let parsedConfig: unknown;
  try {
    parsedConfig = JSON.parse(row.config_json);
  } catch {
    return jsonResponse({ error: 'Buket verisi bozulmuş.' }, 500);
  }

  return jsonResponse({
    id: row.id,
    config: parsedConfig,
    note: row.note,
    recipientName: row.recipient_name,
    senderName: row.sender_name,
    flowerCount: row.flower_count,
    views: row.views + 1,
    loves: row.loves,
    createdAt: row.created_at,
  });
};
