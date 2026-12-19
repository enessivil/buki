import { ProceduralAudioEngine } from '../audio/synth';
import { BouquetRenderer } from '../engine/renderer';
import type { BouquetPayload, SealConfig } from '../shared/types';
import { computeFloriography, parseMusicLink } from '../shared/validation';
import {
  buildColorfulText,
  createLiquidOrb,
  createSvgIcon,
  el,
  ICONS,
  showToast,
} from './dom';
import { openLegalModal } from './legalModal';

export interface SurpriseViewOptions {
  container: HTMLElement;
  payload: BouquetPayload;
  bouquetId?: string;
  initialLoves?: number;
  isPreview?: boolean;
  onBackToWorkshop: () => void;
  onSendLove?: (id: string) => Promise<number | null>;
}

export class SurpriseView {
  private readonly renderer: BouquetRenderer;
  private readonly audio: ProceduralAudioEngine;
  private readonly root: HTMLElement;
  private loves: number;
  private hasLoved = false;
  private floriographyOpen = false;
  private noteCollapsed = false;
  private lastExportAt = 0;

  constructor(options: SurpriseViewOptions) {
    const { container, payload, bouquetId, initialLoves = 0, isPreview = false } = options;
    this.loves = initialLoves;

    document.documentElement.setAttribute('data-theme', payload.config.theme);

    const canvas = el('canvas', { className: 'stage-canvas' });
    container.replaceChildren(canvas);

    this.audio = new ProceduralAudioEngine();
    this.renderer = new BouquetRenderer(canvas, payload.config, {
      onTouchSparkle: (nx, ny) => {
        this.audio.playTouchChime(nx, ny);
      },
    });
    // Hold bouquet dormant until recipient breaks the wax seal
    this.renderer.setGrowthImmediate(0);

    const floriography = computeFloriography(payload.config.flowers);
    const parsedMusic = parseMusicLink(payload.config.musicLink);

    // Top controls bar
    const muteBtn = el(
      'button',
      {
        className: 'btn btn-sm',
        type: 'button',
        onClick: () => {
          const nextMuted = !this.audio.isMuted();
          this.audio.setMuted(nextMuted);
          muteBtn.replaceChildren(
            createSvgIcon(nextMuted ? ICONS.mute : ICONS.volume, 14),
            nextMuted ? 'Sesi Aç' : 'Sessize Al',
          );
        },
      },
      [createSvgIcon(ICONS.volume, 14), 'Sessize Al'],
    );

    const floriographyDrawer = el('aside', { className: 'floriography-drawer glass-panel' }, [
      el('div', { className: 'floriography-label', text: 'Çiçeklerin Dili' }),
      el('div', { className: 'floriography-title', text: floriography.headline }),
      ...floriography.details.map((item) =>
        el('div', { className: 'floriography-item' }, [
          el('div', { className: 'dialogue-name', text: `${item.name} · ${item.meaning}` }),
          el('div', { className: 'species-meaning', text: item.detail }),
        ]),
      ),
    ]);
    floriographyDrawer.style.display = 'none';

    const downloadPoster = (format: 'story' | 'square'): void => {
      const now = Date.now();
      if (now - this.lastExportAt < 1200) return;
      this.lastExportAt = now;
      const dataUrl = this.renderer.exportPosterDataUrl({
        format,
        note: payload.note,
        recipientName: payload.recipientName,
        senderName: payload.senderName,
        floriographyHeadline: floriography.headline,
      });
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `buki-hatira-${format}.png`;
      a.click();
      showToast(format === 'story' ? '9:16 Story hatıra kartı indirildi!' : 'Kare hatıra kartı indirildi!');
    };

    const brandWordmark = el('span', { className: 'brand-title' });
    brandWordmark.appendChild(buildColorfulText('Buki', 'letters'));

    const topbar = el('header', { className: 'surprise-topbar' }, [
      el('div', { className: 'brand-mark glass-panel' }, [
        createSvgIcon(ICONS.flower, 18),
        brandWordmark,
      ]),
      el('div', { className: 'surprise-actions' }, [
        payload.config.musicPreset !== 'sessiz' ? muteBtn : null,
        el(
          'button',
          {
            className: 'btn btn-sm',
            type: 'button',
            onClick: () => {
              this.renderer.replayGrowth(0.32);
              showToast('Buket yeniden filizleniyor...');
            },
          },
          [createSvgIcon(ICONS.refresh, 14), 'Tekrar Büyüt'],
        ),
        el(
          'button',
          {
            className: 'btn btn-sm',
            type: 'button',
            onClick: () => {
              this.floriographyOpen = !this.floriographyOpen;
              floriographyDrawer.style.display = this.floriographyOpen ? 'block' : 'none';
            },
          },
          [createSvgIcon(ICONS.sparkle, 14), 'Çiçeklerin Dili'],
        ),
        el(
          'button',
          {
            className: 'btn btn-sm',
            type: 'button',
            onClick: () => downloadPoster('story'),
          },
          [createSvgIcon(ICONS.download, 14), 'Story İndir'],
        ),
        el(
          'button',
          {
            className: 'btn btn-sm btn-primary',
            type: 'button',
            onClick: () => options.onBackToWorkshop(),
          },
          [createLiquidOrb(ICONS.flower, 12), isPreview ? 'Tezgâha Dön' : 'Sen de Hazırla'],
        ),
      ]),
    ]);

    // Interactive "Water / Love the Bouquet" button
    const loveLabel = el('span', {
      text: this.loves > 0 ? `Çiçeklere Su Ver (${this.loves})` : 'Çiçeklere Su Ver',
    });
    const loveBtn = el(
      'button',
      {
        className: 'btn btn-sm',
        type: 'button',
        onClick: async () => {
          this.renderer.emitCelebrationBurst();
          this.audio.playTouchChime(0.5, 0.35);
          if (!this.hasLoved) {
            this.hasLoved = true;
            this.loves += 1;
            loveLabel.textContent = `Can Suyu Verildi (${this.loves})`;
            if (bouquetId && options.onSendLove) {
              const serverCount = await options.onSendLove(bouquetId);
              if (serverCount !== null) {
                this.loves = serverCount;
                loveLabel.textContent = `Can Suyu Verildi (${this.loves})`;
              }
            }
          }
          showToast('Buket ışıkla tazelendi!');
        },
      },
      [createSvgIcon(ICONS.heart, 14), loveLabel],
    );

    // Optional external YouTube / Spotify minimalist card (strict click-to-load consent)
    let musicCard: HTMLElement | null = null;
    if (parsedMusic) {
      let playerOpen = false;
      const frameHolder = el('div');
      const togglePlayBtn = el(
        'button',
        {
          className: 'btn btn-sm btn-primary',
          type: 'button',
          onClick: () => {
            playerOpen = !playerOpen;
            if (playerOpen) {
              // Automatically mute procedural synth so tracks never clash
              this.audio.setMuted(true);
              muteBtn.replaceChildren(createSvgIcon(ICONS.mute, 14), 'Sesi Aç');
              const iframe = document.createElement('iframe');
              iframe.className = 'music-embed-frame';
              iframe.src = parsedMusic.embedUrl;
              iframe.height = parsedMusic.provider === 'youtube' ? '185' : '80';
              iframe.allow =
                'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
              iframe.referrerPolicy = 'strict-origin-when-cross-origin';
              iframe.title =
                parsedMusic.provider === 'youtube' ? 'YouTube Müzik Oynatıcı' : 'Spotify Oynatıcı';
              frameHolder.replaceChildren(iframe);
              togglePlayBtn.replaceChildren(createLiquidOrb(ICONS.music, 12), 'Oynatıcıyı Gizle');
            } else {
              frameHolder.replaceChildren();
              togglePlayBtn.replaceChildren(createLiquidOrb(ICONS.music, 12), 'Burada Dinle');
            }
          },
        },
        [createLiquidOrb(ICONS.music, 12), 'Burada Dinle'],
      );

      musicCard = el('div', { className: 'music-card' }, [
        el('div', { className: 'music-card-row' }, [
          el('span', {
            className: 'music-card-title',
            text:
              parsedMusic.provider === 'youtube'
                ? 'Göndericinin Seçtiği YouTube Parçası'
                : 'Göndericinin Seçtiği Spotify Parçası',
          }),
          el('div', { className: 'inline-row' }, [
            togglePlayBtn,
            el(
              'a',
              {
                className: 'btn btn-sm',
                href: parsedMusic.canonicalUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              [parsedMusic.provider === 'youtube' ? "YouTube'da Aç" : "Spotify'da Aç"],
            ),
          ]),
        ]),
        el('span', {
          className: 'input-hint',
          text: 'Harici oynatıcı yalnızca "Burada Dinle" düğmesine tıkladığında yüklenir.',
        }),
        frameHolder,
      ]);
    }

    // Editorial note card + explicit UGC disclaimer
    const noteBodyWrap = el('div', {}, [
      el('p', {
        className: 'note-body',
        text:
          payload.note ||
          'Sana solmayan bir demet çiçek bıraktım. Ekrana dokunarak çiçekleri sallayabilir, tınılar çıkarabilirsin.',
      }),
      el('div', { className: 'note-footer' }, [
        el('span', {
          className: 'note-sender',
          text: payload.senderName ? `— ${payload.senderName}` : '— Sana özel hazırlandı',
        }),
        loveBtn,
      ]),
      musicCard,
      el('div', {
        className: 'note-ugc-notice',
        text: 'Bu mesaj ve süslemeler gönderici tarafından oluşturulmuştur; Buki kullanıcı içeriklerinden sorumlu değildir.',
      }),
    ]);

    const collapseNoteBtn = el('button', {
      className: 'btn btn-sm',
      type: 'button',
      text: 'Gizle',
      onClick: () => {
        this.noteCollapsed = !this.noteCollapsed;
        noteBodyWrap.style.display = this.noteCollapsed ? 'none' : 'block';
        collapseNoteBtn.textContent = this.noteCollapsed ? 'Notu Göster' : 'Gizle';
      },
    });

    const noteCard = el('section', { className: 'note-card glass-panel' }, [
      el('div', { className: 'note-card-header' }, [
        el('span', {
          className: 'note-recipient',
          text: payload.recipientName ? `${payload.recipientName} için` : 'Özel Buket Notu',
        }),
        collapseNoteBtn,
      ]),
      noteBodyWrap,
    ]);

    const ecoStamp = el('div', { className: 'eco-stamp glass-panel' }, [
      el('span', { className: 'eco-dot' }),
      el('span', {
        text: `Bu buket için 0 çiçek koparıldı, 0 gr ambalaj harcandı · ${payload.config.flowers.length} dal`,
      }),
    ]);

    const legalBtn = el(
      'button',
      {
        className: 'btn btn-sm',
        type: 'button',
        onClick: () => openLegalModal(),
      },
      [createSvgIcon(ICONS.shield, 13), 'Yasal & Gizlilik'],
    );

    const shell = el('div', { className: 'surprise-shell' }, [
      topbar,
      floriographyDrawer,
      el('div', { className: 'surprise-bottom' }, [
        noteCard,
        el('div', { className: 'surprise-bottom-right' }, [legalBtn, ecoStamp]),
      ]),
    ]);
    shell.style.opacity = '0';
    shell.style.transition = 'opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1) 0.22s';

    // Stage 1: Sealed Wax Envelope Curtain with multicolor Sour Gummy headline
    const sealBadge = renderWaxSeal(payload.config.seal);
    const envelopeTitleText = payload.recipientName
      ? `${payload.recipientName}, sana bir demet sürpriz var...`
      : 'Sana bir demet sürpriz var...';
    const envelopeTitleEl = el('h1', { className: 'envelope-title' });
    envelopeTitleEl.appendChild(buildColorfulText(envelopeTitleText, 'words'));

    const envelopeSub = payload.senderName
      ? `${payload.senderName} senin için doğaya zarar vermeden, hiç solmayan bir buket hazırladı.`
      : 'Senin için doğaya zarar vermeden, nokta ve çizgilerden filizlenen bir buket hazırlandı.';

    const openBtn = el(
      'button',
      {
        className: 'btn btn-primary envelope-cta',
        type: 'button',
        onClick: () => {
          // Cinematic expanding shockwave ring
          const ring = el('div', { className: 'seal-shockwave' });
          document.body.appendChild(ring);
          window.setTimeout(() => ring.remove(), 900);

          curtain.classList.add('is-opening');
          shell.style.opacity = '1';
          // Solves mobile autoplay restrictions immediately on tap
          void this.audio.start(payload.config.musicPreset);
          this.renderer.replayGrowth(0.32);
          window.setTimeout(() => {
            this.renderer.emitCelebrationBurst();
          }, 520);
          window.setTimeout(() => {
            curtain.remove();
          }, 760);
        },
      },
      [createLiquidOrb(ICONS.sparkle, 15), 'Buketi Aç'],
    );

    const curtain = el('div', { className: 'seal-curtain' }, [
      el('div', { className: 'envelope-card glass-panel' }, [
        el('div', { className: 'ribbon-hairline' }),
        sealBadge,
        envelopeTitleEl,
        el('p', { className: 'envelope-sub', text: envelopeSub }),
        openBtn,
        el('span', {
          className: 'input-hint',
          text: 'Açıldıktan sonra buketi döndürebilir, dokunarak tını çıkarabilirsin.',
        }),
      ]),
    ]);

    this.root = el('div', {}, [shell, curtain]);
    container.appendChild(this.root);
  }

  public destroy(): void {
    this.audio.destroy();
    this.renderer.destroy();
    this.root.remove();
  }
}

function renderWaxSeal(seal: SealConfig): HTMLElement {
  const sealEl = el('div', { className: 'wax-seal' });
  if (seal.style === 'monogram' && seal.monogram) {
    sealEl.textContent = seal.monogram;
    return sealEl;
  }

  const iconMap = {
    heart: ICONS.heart,
    flower: ICONS.flower,
    star: ICONS.star,
    moon: ICONS.moon,
    monogram: ICONS.heart,
  } as const;

  sealEl.appendChild(createSvgIcon(iconMap[seal.style], 32));
  return sealEl;
}
