import { jsonResponse, type Env } from '../_lib/types';

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const db = context.env.DB;
  if (!db) {
    return jsonResponse(
      { totalBouquets: 0, totalFlowersSaved: 0 },
      200,
      { 'Cache-Control': 'public, max-age=30' },
    );
  }

  const row = await db
    .prepare('SELECT total_bouquets, total_flowers_saved FROM global_stats WHERE id = 1')
    .first<{ total_bouquets: number; total_flowers_saved: number }>();

  return jsonResponse(
    {
      totalBouquets: row?.total_bouquets ?? 0,
      totalFlowersSaved: row?.total_flowers_saved ?? 0,
    },
    200,
    { 'Cache-Control': 'public, max-age=30' },
  );
};
