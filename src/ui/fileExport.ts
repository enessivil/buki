import { buildColorfulText, createLiquidOrb, createSvgIcon, el, ICONS, showToast } from './dom';

export interface VideoReadyModalOptions {
  blob: Blob;
  filename: string;
  extension: 'mp4' | 'webm';
  fps: number;
  durationSec?: number;
  title?: string;
}

/**
 * Triggers a cross-browser reliable file download (appends anchor to DOM for Firefox/Safari
 * and keeps the blob URL alive for 60s so iOS Safari confirmation sheets never expire).
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Triggers a cross-browser reliable PNG download from a Canvas data URL, using Blob
 * (more reliable than huge data: URIs on mobile Safari & Android Chrome).
 */
export function downloadDataUrlPng(dataUrl: string, filename: string): void {
  try {
    const parts = dataUrl.split(',');
    const byteString = atob(parts[1] ?? '');
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'image/png' });
    triggerBlobDownload(blob, filename);
  } catch {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

function canNativeShareFile(file: File): boolean {
  try {
    const nav = navigator as Navigator & {
      canShare?: (data: { files?: File[] }) => boolean;
      share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
    };
    return typeof nav.share === 'function' && Boolean(nav.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

/**
 * Presents a sleek cross-browser "Story Video Ready" modal with live <video> playback,
 * a fresh-gesture native Share button (iOS Photos / Instagram Story / WhatsApp Status),
 * and a reliable direct Download button (solves iOS Safari & in-app WebView async download blocks).
 */
export function openVideoReadyModal(options: VideoReadyModalOptions): void {
  const { blob, filename, extension, fps } = options;
  const videoUrl = URL.createObjectURL(blob);
  const file = new File([blob], filename, { type: blob.type || `video/${extension}` });
  const shareSupported = canNativeShareFile(file);

  // On desktop browsers, also kick off automatic download immediately;
  // on mobile/iOS, keep the fresh-gesture buttons front-and-center in the preview sheet.
  const isTouchDevice =
    (window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
    Math.min(window.screen?.width || 1200, window.screen?.height || 1200) <= 820;
  if (!isTouchDevice) {
    triggerBlobDownload(blob, filename);
    showToast(`9:16 Story videosu (.${extension}) hazır ve indirildi!`);
  } else {
    showToast(`9:16 Story videosu (.${extension}) hazır!`);
  }

  let closing = false;
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') {
      ev.stopImmediatePropagation();
      close();
    }
  };
  const close = (): void => {
    if (closing) return;
    closing = true;
    document.removeEventListener('keydown', onKeyDown);
    backdrop.classList.add('is-closing');
    window.setTimeout(() => {
      backdrop.remove();
      URL.revokeObjectURL(videoUrl);
    }, 200);
  };
  document.addEventListener('keydown', onKeyDown);

  const videoEl = document.createElement('video');
  videoEl.className = 'video-preview-player';
  videoEl.src = videoUrl;
  videoEl.autoplay = true;
  videoEl.loop = true;
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.controls = true;
  videoEl.setAttribute('playsinline', '');
  videoEl.setAttribute('webkit-playsinline', '');

  const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
  const durPart = options.durationSec ? ` · ${options.durationSec} sn` : '';
  const metaText = `${extension.toUpperCase()} · ${fps} FPS${durPart} · ${sizeMb} MB`;

  const shareBtn = shareSupported
    ? el(
        'button',
        {
          className: 'btn btn-primary',
          type: 'button',
          onClick: async () => {
            try {
              await navigator.share({
                files: [file],
                title: options.title ?? 'Buki — Solmayan 3B Çiçek Buketi',
              });
              showToast('Paylaşım penceresi açıldı!');
            } catch (err) {
              if (err instanceof Error && err.name === 'AbortError') return;
              triggerBlobDownload(blob, filename);
              showToast('Video cihaza indirildi!');
            }
          },
        },
        [createLiquidOrb(ICONS.share, 15), 'Paylaş / Galeriye Kaydet'],
      )
    : null;

  const downloadBtn = el(
    'button',
    {
      className: shareSupported ? 'btn' : 'btn btn-primary',
      type: 'button',
      onClick: () => {
        triggerBlobDownload(blob, filename);
        showToast(`9:16 Story videosu (.${extension}) indirildi!`);
      },
    },
    shareSupported
      ? [createSvgIcon(ICONS.download, 15), 'Cihaza İndir']
      : [createLiquidOrb(ICONS.download, 15), 'Tekrar İndir'],
  );

  const titleEl = el('h2', { className: 'envelope-title' });
  titleEl.appendChild(buildColorfulText('Story Videon Hazır!', 'words'));

  const card = el('div', { className: 'modal-card video-ready-card' }, [
    titleEl,
    el('span', { className: 'pill-badge', text: metaText }),
    videoEl,
    el('div', { className: 'inline-row video-ready-actions' }, [
      shareBtn,
      downloadBtn,
      el('button', {
        className: 'btn btn-ghost btn-sm',
        type: 'button',
        text: 'Kapat',
        onClick: close,
      }),
    ]),
    el('span', {
      className: 'input-hint',
      text: isTouchDevice
        ? 'Instagram Story veya WhatsApp Durum için "Paylaş / Galeriye Kaydet" ya da "Cihaza İndir"e dokun.'
        : 'Video otomatik indirildi; buradan önizleyip tekrar indirebilirsin.',
    }),
  ]);

  const backdrop = el('div', { className: 'modal-backdrop' }, [card]);
  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) close();
  });
  document.body.appendChild(backdrop);
}
