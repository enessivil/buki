import type { CreateBouquetResponse } from '../shared/types';
import { createSvgIcon, el, ICONS, showToast } from './dom';

export interface ShareModalOptions {
  result: CreateBouquetResponse;
  recipientName: string;
  onOpenSurprise: () => void;
  onExportImage: (format: 'story' | 'square') => void;
}

export function openShareModal(options: ShareModalOptions): void {
  const { result, recipientName, onOpenSurprise, onExportImage } = options;

  const close = (): void => {
    backdrop.remove();
  };

  const urlInput = el('input', {
    className: 'text-input',
    type: 'text',
    value: result.url,
    ariaLabel: 'Paylaşım bağlantısı',
  });
  urlInput.readOnly = true;
  urlInput.addEventListener('focus', () => urlInput.select());

  const copyLink = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(result.url);
      showToast('Sürpriz linki kopyalandı!');
    } catch {
      urlInput.select();
      document.execCommand('copy');
      showToast('Link kopyalandı!');
    }
  };

  const waGreeting = recipientName
    ? `${recipientName}, sana solmayan bir demet sürpriz hazırladım:`
    : 'Sana hiç solmayan bir demet sürpriz hazırladım:';
  const waHref = `https://wa.me/?text=${encodeURIComponent(`${waGreeting} ${result.url}`)}`;

  const modeBadge = el('span', {
    className: 'pill-badge',
    text:
      result.mode === 'd1'
        ? 'Kısa Link · WhatsApp Önizlemeli (Cloudflare D1)'
        : 'Hızlı Çevrimdışı Link · Veriler Linke Gömülü',
  });

  const card = el('div', { className: 'modal-card' }, [
    el('div', { className: 'inline-row' }, [
      el('h2', {
        text: 'Buket Sarıldı ve Mühürlendi',
        className: 'envelope-title',
      }),
    ]),
    el('p', {
      className: 'envelope-sub',
      text: `Bu buket için 0 çiçek koparıldı, 0 gr ambalaj harcandı. (${result.flowersSaved} dijital çiçek hazırlandı.)`,
    }),
    el('div', { className: 'field-group' }, [modeBadge, urlInput]),
    el('div', { className: 'inline-row' }, [
      el(
        'button',
        {
          className: 'btn btn-primary',
          type: 'button',
          onClick: () => void copyLink(),
        },
        [createSvgIcon(ICONS.copy, 15), 'Linki Kopyala'],
      ),
      el(
        'a',
        {
          className: 'btn',
          href: waHref,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
        [createSvgIcon(ICONS.share, 15), "WhatsApp'ta Gönder"],
      ),
    ]),
    el('div', { className: 'inline-row' }, [
      el(
        'button',
        {
          className: 'btn btn-sm',
          type: 'button',
          onClick: () => onExportImage('story'),
        },
        [createSvgIcon(ICONS.download, 14), '9:16 Story PNG'],
      ),
      el(
        'button',
        {
          className: 'btn btn-sm',
          type: 'button',
          onClick: () => onExportImage('square'),
        },
        [createSvgIcon(ICONS.download, 14), '1:1 Kare PNG'],
      ),
    ]),
    el('div', { className: 'inline-row' }, [
      el(
        'button',
        {
          className: 'btn',
          type: 'button',
          onClick: () => {
            close();
            onOpenSurprise();
          },
        },
        [createSvgIcon(ICONS.eye, 15), 'Sürprizi Şimdi Aç'],
      ),
      el(
        'button',
        {
          className: 'btn',
          type: 'button',
          onClick: close,
        },
        ['Kapat'],
      ),
    ]),
  ]);

  card.style.display = 'flex';
  card.style.flexDirection = 'column';
  card.style.gap = '14px';

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      onClick: (ev) => {
        if (ev.target === backdrop) close();
      },
    },
    [card],
  );

  document.body.appendChild(backdrop);
}
