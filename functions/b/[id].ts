import { isValidBouquetId } from '../../src/shared/validation';
import { escapeHtml } from '../_lib/escape';
import type { Env } from '../_lib/types';

interface BouquetMetaRow {
  recipient_name: string;
  sender_name: string;
  flower_count: number;
}

/**
 * Serves the SPA shell for `/b/:id` and injects dynamic mystery Open Graph tags
 * via Cloudflare's streaming HTMLRewriter for rich WhatsApp / Instagram link previews.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const id = String(context.params.id ?? '');

  let title = 'Buki — Sana bir demet sürpriz var...';
  let description =
    'Bu buket için 0 çiçek koparıldı, 0 gr ambalaj harcandı. Sürprizi açmak için dokun.';

  if (context.env.DB && isValidBouquetId(id)) {
    try {
      const row = await context.env.DB.prepare(
        'SELECT recipient_name, sender_name, flower_count FROM bouquets WHERE id = ?',
      )
        .bind(id)
        .first<BouquetMetaRow>();

      if (row) {
        const cleanRecipient = row.recipient_name.trim();
        const cleanSender = row.sender_name.trim();
        title = cleanRecipient
          ? `${cleanRecipient}, sana bir demet sürpriz var...`
          : 'Sana bir demet sürpriz var...';
        const senderClause = cleanSender ? `${cleanSender} senin için ` : 'Senin için ';
        description = `${senderClause}${row.flower_count} çiçekten oluşan solmayan bir buket hazırladı. 0 çiçek koparıldı, 0 gr ambalaj harcandı.`;
      }
    } catch {
      // Fall back to default mystery preview if D1 lookup fails
    }
  }

  const escapedTitle = escapeHtml(title);
  const escapedDesc = escapeHtml(description);
  const canonicalUrl = escapeHtml(url.toString());
  const ogImageUrl = escapeHtml(`${url.origin}/og-surprise.svg`);

  const assetResponse = await context.env.ASSETS.fetch(new Request(new URL('/', url.origin)));

  return new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(escapedTitle, { html: true });
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', escapedTitle);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', escapedDesc);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', ogImageUrl);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', escapedTitle);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', escapedDesc);
      },
    })
    .on('head', {
      element(el) {
        el.append(`<meta property="og:url" content="${canonicalUrl}" />`, { html: true });
      },
    })
    .transform(assetResponse);
};
