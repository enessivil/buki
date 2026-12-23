import './styles/tokens.css';
import './styles/base.css';
import './styles/workshop.css';
import './styles/surprise.css';

import type { BouquetPayload } from './shared/types';
import { fetchBouquetById, sendBouquetLove } from './storage/apiClient';
import { decodeBouquetPayload } from './storage/urlCodec';
import { createLiquidOrb, createSvgIcon, el, ICONS, initLiquidSpecularTracking } from './ui/dom';
import { parseCurrentRoute } from './ui/router';
import { SurpriseView } from './ui/surpriseView';
import { WorkshopView } from './ui/workshopView';

const APP_HOME = import.meta.env.BASE_URL || '/';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('#app kapsayıcısı bulunamadı.');
}

let activeView: { destroy(): void } | null = null;
let cachedWorkshopPayload: BouquetPayload | undefined;

function mountWorkshop(initialPayload?: BouquetPayload): void {
  activeView?.destroy();
  activeView = new WorkshopView({
    container: appRoot!,
    initialPayload: initialPayload ?? cachedWorkshopPayload,
    onPreview: (payload) => {
      cachedWorkshopPayload = payload;
      mountPreviewSurprise(payload);
    },
    onOpenUrl: (url) => {
      const target = new URL(url, window.location.origin);
      window.history.pushState({}, '', `${target.pathname}${target.hash}`);
      void resolveAndMount();
    },
  });
}

function mountReplyWorkshop(replyPayload: BouquetPayload): void {
  cachedWorkshopPayload = replyPayload;
  window.history.pushState({}, '', APP_HOME);
  mountWorkshop(replyPayload);
}

function mountPreviewSurprise(payload: BouquetPayload): void {
  activeView?.destroy();
  activeView = new SurpriseView({
    container: appRoot!,
    payload,
    isPreview: true,
    onBackToWorkshop: () => mountWorkshop(payload),
  });
}

function mountStatusScreen(title: string, description: string, showRetryHome: boolean): void {
  activeView?.destroy();
  activeView = null;
  const card = el('div', { className: 'envelope-card glass-panel' }, [
    el('div', { className: 'wax-seal' }, [createSvgIcon(ICONS.flower, 32)]),
    el('h1', { className: 'envelope-title', text: title }),
    el('p', { className: 'envelope-sub', text: description }),
    showRetryHome
      ? el(
          'button',
          {
            className: 'btn btn-primary envelope-cta',
            type: 'button',
            onClick: () => {
              window.history.pushState({}, '', APP_HOME);
              mountWorkshop();
            },
          },
          [createLiquidOrb(undefined, 15), 'Yeni Buket Hazırla'],
        )
      : null,
  ]);
  appRoot!.replaceChildren(el('div', { className: 'seal-curtain' }, [card]));
}

async function resolveAndMount(): Promise<void> {
  const route = parseCurrentRoute();

  if (route.kind === 'workshop') {
    mountWorkshop();
    return;
  }

  if (route.kind === 'bouquet-hash') {
    const decoded = await decodeBouquetPayload(route.token);
    if (!decoded) {
      mountStatusScreen(
        'Bu sürpriz linki açılmadı',
        'Bağlantı eksik kopyalanmış veya bozulmuş görünüyor. İstersen hemen yeni bir buket hazırlayabilirsin.',
        true,
      );
      return;
    }

    activeView?.destroy();
    activeView = new SurpriseView({
      container: appRoot!,
      payload: decoded,
      onBackToWorkshop: () => {
        window.history.pushState({}, '', APP_HOME);
        mountWorkshop();
      },
      onReplyBouquet: (replyPayload) => mountReplyWorkshop(replyPayload),
    });
    return;
  }

  // Cloudflare D1 short link: /b/:id
  mountStatusScreen('Buketin hazırlanıyor...', 'Sürpriz zarfın tezgâhtan getiriliyor.', false);
  const stored = await fetchBouquetById(route.id);
  if (!stored) {
    mountStatusScreen(
      'Bu buket bulunamadı',
      'Bağlantı geçersiz olabilir veya bu sunucu henüz D1 veritabanına bağlı olmayabilir.',
      true,
    );
    return;
  }

  activeView?.destroy();
  activeView = new SurpriseView({
    container: appRoot!,
    payload: {
      config: stored.config,
      note: stored.note,
      recipientName: stored.recipientName,
      senderName: stored.senderName,
    },
    bouquetId: stored.id,
    initialLoves: stored.loves,
    onSendLove: (id) => sendBouquetLove(id),
    onBackToWorkshop: () => {
      window.history.pushState({}, '', APP_HOME);
      mountWorkshop();
    },
    onReplyBouquet: (replyPayload) => mountReplyWorkshop(replyPayload),
  });
}

initLiquidSpecularTracking();
window.addEventListener('popstate', () => void resolveAndMount());
window.addEventListener('hashchange', () => void resolveAndMount());

// Register lightweight network-first PWA service worker in production
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${APP_HOME}sw.js`).catch(() => {});
  });
}

void resolveAndMount();
