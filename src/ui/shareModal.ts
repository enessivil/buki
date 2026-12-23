import type { CreateBouquetResponse } from '../shared/types';
import { buildColorfulText, createLiquidOrb, createSvgIcon, el, ICONS, showToast } from './dom';

export interface ShareModalOptions {
  result: CreateBouquetResponse;
  recipientName: string;
  onOpenSurprise: () => void;
  onExportImage: (format: 'story' | 'square') => void;
  onExportVideo?: (onProgress: (percent: number) => void) => Promise<void>;
}

export function openShareModal(options: ShareModalOptions): void {
  const { result, recipientName, onOpenSurprise, onExportImage, onExportVideo } = options;

  let closing = false;
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  const close = (): void => {
    if (closing) return;
    closing = true;
    document.removeEventListener('keydown', onKeyDown);
    backdrop.classList.add('is-closing');
    window.setTimeout(() => {
      backdrop.remove();
    }, 170);
  };
  document.addEventListener('keydown', onKeyDown);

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
        : 'Hızlı Gizli Link · Veriler Yalnızca Linke Gömülü (0 Sunucu)',
  });

  const videoBtnLabel = el('span', { text: '9:16 Story Video' });
  let videoBtn: HTMLButtonElement | null = null;
  if (onExportVideo) {
    const btn = el(
      'button',
      {
        className: 'btn btn-sm',
        type: 'button',
        onClick: async () => {
          if (btn.disabled) return;
          btn.disabled = true;
          videoBtnLabel.textContent = 'Video %0...';
          try {
            await onExportVideo((pct) => {
              videoBtnLabel.textContent = `Video %${pct}...`;
            });
          } finally {
            btn.disabled = false;
            videoBtnLabel.textContent = '9:16 Story Video';
          }
        },
      },
      [createSvgIcon(ICONS.video, 14), videoBtnLabel],
    );
    videoBtn = btn;
  }

  const titleEl = el('h2', { className: 'envelope-title' });
  titleEl.appendChild(buildColorfulText('Buket Sarıldı ve Mühürlendi!', 'words'));

  const card = el('div', { className: 'modal-card' }, [
    titleEl,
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
        [createLiquidOrb(undefined, 15), 'Linki kopyala'],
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
      videoBtn,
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
    el('p', {
      className: 'input-hint',
      text: 'Not: Paylaştığın yazı, çizim ve bağlantıların tüm hukuki sorumluluğu göndericiye aittir.',
    }),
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

  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', 'Buket Paylaşım Penceresi');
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
