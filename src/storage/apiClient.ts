import type {
  BouquetPayload,
  CreateBouquetResponse,
  GlobalStatsResponse,
  StoredBouquetResponse,
} from '../shared/types';
import { validateBouquetPayload } from '../shared/validation';
import { encodeBouquetPayload } from './urlCodec';

const LOCAL_STATS_KEY = 'buki_local_stats_v1';

interface LocalStats {
  totalBouquets: number;
  totalFlowersSaved: number;
}

function readLocalStats(): LocalStats {
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return { totalBouquets: 0, totalFlowersSaved: 0 };
    const parsed = JSON.parse(raw) as Partial<LocalStats>;
    return {
      totalBouquets: Number(parsed.totalBouquets) || 0,
      totalFlowersSaved: Number(parsed.totalFlowersSaved) || 0,
    };
  } catch {
    return { totalBouquets: 0, totalFlowersSaved: 0 };
  }
}

function recordLocalSave(flowerCount: number): void {
  try {
    const cur = readLocalStats();
    localStorage.setItem(
      LOCAL_STATS_KEY,
      JSON.stringify({
        totalBouquets: cur.totalBouquets + 1,
        totalFlowersSaved: cur.totalFlowersSaved + flowerCount,
      }),
    );
  } catch {
    // ignore storage quota / private mode
  }
}

const IS_STATIC_ONLY = import.meta.env.VITE_STATIC_ONLY === 'true';

function getAppBaseUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

/**
 * Primary persistence path: attempts Cloudflare Pages + D1 (`POST /api/bouquet`)
 * for a crisp `/b/:id` link with dynamic WhatsApp/IG OG meta preview.
 * Automatically degrades to compressed stateless `#b=...` link when running locally
 * without D1 or on static hosting (GitHub Pages).
 */
export async function saveBouquetHybrid(
  payload: BouquetPayload,
  turnstileToken?: string,
): Promise<CreateBouquetResponse> {
  const validated = validateBouquetPayload(payload);
  if (!validated.ok) {
    throw new Error(validated.error);
  }
  const cleanPayload = validated.data;

  if (!IS_STATIC_ONLY) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4500);

    try {
      const res = await fetch('/api/bouquet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...cleanPayload, turnstileToken }),
        signal: controller.signal,
      });
      window.clearTimeout(timeout);

      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = (await res.json()) as { id?: string; flowersSaved?: number };
        if (data.id) {
          recordLocalSave(cleanPayload.config.flowers.length);
          return {
            id: data.id,
            url: `${window.location.origin}/b/${data.id}`,
            flowersSaved: data.flowersSaved ?? cleanPayload.config.flowers.length,
            mode: 'd1',
          };
        }
      } else if (res.status === 400 || res.status === 429) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Buket kaydedilemedi.');
      }
    } catch (err) {
      window.clearTimeout(timeout);
      if (err instanceof Error && err.message.includes('Müzik bağlantısı')) {
        throw err;
      }
      // Otherwise fall through to stateless URL-hash mode cleanly
    }
  }

  const encoded = await encodeBouquetPayload(cleanPayload);
  recordLocalSave(cleanPayload.config.flowers.length);
  return {
    id: 'stateless',
    url: `${window.location.origin}${getAppBaseUrl()}#b=${encoded}`,
    flowersSaved: cleanPayload.config.flowers.length,
    mode: 'hash',
  };
}

export async function createStatelessShareUrl(payload: BouquetPayload): Promise<string> {
  const validated = validateBouquetPayload(payload);
  if (!validated.ok) throw new Error(validated.error);
  const encoded = await encodeBouquetPayload(validated.data);
  return `${window.location.origin}${getAppBaseUrl()}#b=${encoded}`;
}

export async function fetchBouquetById(id: string): Promise<StoredBouquetResponse | null> {
  try {
    const res = await fetch(`/api/bouquet/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    const raw = (await res.json()) as Partial<StoredBouquetResponse>;
    const validated = validateBouquetPayload({
      config: raw.config,
      note: raw.note ?? '',
      recipientName: raw.recipientName ?? '',
      senderName: raw.senderName ?? '',
    });
    if (!validated.ok) return null;

    return {
      id: raw.id ?? id,
      config: validated.data.config,
      note: validated.data.note,
      recipientName: validated.data.recipientName,
      senderName: validated.data.senderName,
      flowerCount: validated.data.config.flowers.length,
      views: Number(raw.views) || 1,
      loves: Number(raw.loves) || 0,
      createdAt: raw.createdAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function sendBouquetLove(id: string): Promise<number | null> {
  try {
    const res = await fetch(`/api/bouquet/${encodeURIComponent(id)}/love`, { method: 'POST' });
    if (!res.ok) return null;
    const data = (await res.json()) as { loves?: number };
    return typeof data.loves === 'number' ? data.loves : null;
  } catch {
    return null;
  }
}

export async function fetchGlobalStats(): Promise<GlobalStatsResponse> {
  if (!IS_STATIC_ONLY) {
    try {
      const res = await fetch('/api/stats');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = (await res.json()) as { totalBouquets?: number; totalFlowersSaved?: number };
        if (typeof data.totalFlowersSaved === 'number') {
          return {
            totalBouquets: data.totalBouquets ?? 0,
            totalFlowersSaved: data.totalFlowersSaved,
            source: 'd1',
          };
        }
      }
    } catch {
      // Fallback to local stats seamlessly
    }
  }

  const local = readLocalStats();
  return {
    totalBouquets: local.totalBouquets,
    totalFlowersSaved: local.totalFlowersSaved,
    source: 'local',
  };
}
