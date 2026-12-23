import { ProceduralAudioEngine } from '../audio/synth';
import { BouquetRenderer } from '../engine/renderer';
import type { BouquetPayload, SealConfig } from '../shared/types';
import { parseMusicLink, verifySecretAnswer } from '../shared/validation';
import { createReplyBouquetPayload } from '../shared/wizard';
import {
  buildColorfulText,
  createLiquidOrb,
  createSvgIcon,
  el,
  ICONS,
  showToast,
} from './dom';
import { openLegalModal } from './legalModal';
import { createZoomControls, type ZoomControlsHandle } from './zoomControls';

export interface SurpriseViewOptions {
  container: HTMLElement;
  payload: BouquetPayload;
  bouquetId?: string;
  initialLoves?: number;
  isPreview?: boolean;
  onBackToWorkshop: () => void;
  onReplyBouquet?: (replyPayload: BouquetPayload) => void;
  onSendLove?: (id: string) => Promise<number | null>;
}

export class SurpriseView {
  private readonly renderer: BouquetRenderer;
  private readonly audio: ProceduralAudioEngine;
  private readonly zoomControls: ZoomControlsHandle;
  private readonly root: HTMLElement;
  private loves: number;
  private hasLoved = false;
  private noteCollapsed = false;
  private lastExportAt = 0;
  private recordingVideo = false;
  private playerHideTimer: number | null = null;
  private playerExpandRaf: number | null = null;
  private countdownTimer: number | null = null;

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
      onZoomChange: (pct) => {
        this.zoomControls.setPercent(pct);
      },
    });
    this.zoomControls = createZoomControls(this.renderer);
    // Hold bouquet dormant until recipient breaks the wax seal
    this.renderer.setGrowthImmediate(0);

    const parsedMusic = parseMusicLink(payload.config.musicLink);

    // Top controls bar
    const muteBtn = el('button', {
      className: 'btn btn-ghost btn-sm surprise-icon-btn',
      type: 'button',
      title: 'Sessize Al',
      ariaLabel: 'Sessize Al',
      onClick: () => {
        const nextMuted = !this.audio.isMuted();
        this.audio.setMuted(nextMuted);
        updateMuteButton(nextMuted);
      },
    });
    const updateMuteButton = (muted: boolean): void => {
      const label = muted ? 'Sesi Aç' : 'Sessize Al';
      muteBtn.title = label;
      muteBtn.setAttribute('aria-label', label);
      muteBtn.replaceChildren(
        createSvgIcon(muted ? ICONS.mute : ICONS.volume, 14),
        el('span', { className: 'surprise-btn-label', text: label }),
      );
    };
    updateMuteButton(false);

    const downloadPoster = (format: 'story' | 'square'): void => {
      const now = Date.now();
      if (now - this.lastExportAt < 1200) return;
      this.lastExportAt = now;
      const dataUrl = this.renderer.exportPosterDataUrl({
        format,
        note: payload.note,
        recipientName: payload.recipientName,
        senderName: payload.senderName,
        floriographyHeadline: '',
      });
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `buki-hatira-${format}.png`;
      a.click();
      showToast(format === 'story' ? '9:16 Story hatıra kartı indirildi!' : 'Kare hatıra kartı indirildi!');
    };

    const videoLabel = el('span', { className: 'surprise-btn-label', text: 'Story Video' });
    const videoBtn = el(
      'button',
      {
        className: 'btn btn-ghost btn-sm surprise-icon-btn',
        type: 'button',
        title: '9:16 Story Videosu indir',
        ariaLabel: '9:16 Story Videosu indir',
        onClick: async () => {
          if (this.recordingVideo) return;
          this.recordingVideo = true;
          videoBtn.disabled = true;
          videoBtn.classList.add('is-recording');
          videoLabel.textContent = '%0';
          showToast('9:16 canlı Story videosu hazırlanıyor (~6 sn)...');
          try {
            const { blob, extension } = await this.renderer.recordStoryVideo({
              note: payload.note,
              recipientName: payload.recipientName,
              senderName: payload.senderName,
              onProgress: (pct) => {
                videoLabel.textContent = `%${pct}`;
              },
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `buki-hatira-story.${extension}`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
            showToast(`9:16 Story videosu (.${extension}) indirildi!`);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Video kaydedilemedi; PNG indirebilirsin.');
          } finally {
            this.recordingVideo = false;
            videoBtn.disabled = false;
            videoBtn.classList.remove('is-recording');
            videoLabel.textContent = 'Story Video';
          }
        },
      },
      [createSvgIcon(ICONS.video, 14), videoLabel],
    );

    const brandWordmark = el('span', { className: 'brand-title' });
    brandWordmark.appendChild(buildColorfulText('Buki', 'letters'));

    const topbar = el('header', { className: 'surprise-topbar' }, [
      brandWordmark,
      el('div', { className: 'surprise-actions' }, [
        payload.config.musicPreset !== 'sessiz' ? muteBtn : null,
        el(
          'button',
          {
            className: 'btn btn-ghost btn-sm surprise-icon-btn',
            type: 'button',
            title: 'Tekrar büyüt',
            ariaLabel: 'Tekrar büyüt',
            onClick: () => {
              this.renderer.replayGrowth(0.32);
              showToast('Buket yeniden filizleniyor...');
            },
          },
          [
            createSvgIcon(ICONS.refresh, 14),
            el('span', { className: 'surprise-btn-label', text: 'Tekrar büyüt' }),
          ],
        ),
        videoBtn,
        el(
          'button',
          {
            className: 'btn btn-ghost btn-sm surprise-icon-btn',
            type: 'button',
            title: '9:16 Story PNG indir',
            ariaLabel: '9:16 Story PNG indir',
            onClick: () => downloadPoster('story'),
          },
          [
            createSvgIcon(ICONS.download, 14),
            el('span', { className: 'surprise-btn-label', text: 'Story PNG' }),
          ],
        ),
        el(
          'button',
          {
            className: 'btn btn-sm btn-primary surprise-back-btn',
            type: 'button',
            onClick: () => options.onBackToWorkshop(),
          },
          [createLiquidOrb(undefined, 13), isPreview ? 'Tezgâha dön' : 'Sen de hazırla'],
        ),
      ]),
    ]);

    // Interactive "Water / Love the Bouquet" button
    const loveLabel = el('span', {
      text: this.loves > 0 ? `Su Ver (${this.loves})` : 'Su Ver',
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
            loveLabel.textContent = `Can Suyu (${this.loves})`;
            if (bouquetId && options.onSendLove) {
              const serverCount = await options.onSendLove(bouquetId);
              if (serverCount !== null) {
                this.loves = serverCount;
                loveLabel.textContent = `Can Suyu (${this.loves})`;
              }
            }
          }
          showToast('Buket ışıkla tazelendi!');
        },
      },
      [createSvgIcon(ICONS.heart, 14), loveLabel],
    );

    // Interactive "Dilek Tut" wish shower + ascending harp glissando
    const wishBtn = el(
      'button',
      {
        className: 'btn btn-sm',
        type: 'button',
        onClick: () => {
          this.renderer.emitWishShower();
          this.audio.playWishGlissando();
          showToast('Dileğin yıldızlara ve yapraklara karıştı...');
        },
      },
      [createSvgIcon(ICONS.sparkle, 14), 'Dilek Tut'],
    );

    // Viral Reply Bouquet button for recipients
    const replyBtn =
      !isPreview && options.onReplyBouquet
        ? el(
            'button',
            {
              className: 'btn btn-sm btn-primary',
              type: 'button',
              onClick: () => {
                this.audio.stop();
                options.onReplyBouquet?.(createReplyBouquetPayload(payload));
              },
            },
            [createLiquidOrb(ICONS.reply, 12), 'Karşılık gönder'],
          )
        : null;

    // Optional external YouTube / Spotify minimalist card (strict click-to-load consent)
    let musicCard: HTMLElement | null = null;
    if (parsedMusic) {
      let playerOpen = false;
      const frameHolder = el('div');
      const frameCollapse = el('div', { className: 'collapsible-grid is-collapsed' }, [
        el('div', { className: 'collapsible-grid-inner' }, [frameHolder]),
      ]);
      frameCollapse.inert = true;
      frameCollapse.setAttribute('aria-hidden', 'true');

      const togglePlayBtn = el(
        'button',
        {
          className: 'btn btn-sm btn-primary',
          type: 'button',
          onClick: () => {
            playerOpen = !playerOpen;
            if (playerOpen) {
              if (this.playerHideTimer !== null) {
                window.clearTimeout(this.playerHideTimer);
                this.playerHideTimer = null;
              }
              this.audio.setMuted(true);
              updateMuteButton(true);
              if (frameHolder.childElementCount === 0) {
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
              }
              frameCollapse.inert = false;
              frameCollapse.setAttribute('aria-hidden', 'false');
              togglePlayBtn.setAttribute('aria-expanded', 'true');
              togglePlayBtn.replaceChildren(createLiquidOrb(ICONS.music, 12), 'Oynatıcıyı Gizle');
              if (this.playerExpandRaf !== null) {
                window.cancelAnimationFrame(this.playerExpandRaf);
              }
              this.playerExpandRaf = window.requestAnimationFrame(() => {
                this.playerExpandRaf = null;
                frameCollapse.classList.remove('is-collapsed');
              });
            } else {
              if (this.playerExpandRaf !== null) {
                window.cancelAnimationFrame(this.playerExpandRaf);
                this.playerExpandRaf = null;
              }
              frameCollapse.classList.add('is-collapsed');
              frameCollapse.inert = true;
              frameCollapse.setAttribute('aria-hidden', 'true');
              togglePlayBtn.setAttribute('aria-expanded', 'false');
              togglePlayBtn.replaceChildren(createLiquidOrb(ICONS.music, 12), 'Burada Dinle');
              if (this.playerHideTimer !== null) {
                window.clearTimeout(this.playerHideTimer);
              }
              this.playerHideTimer = window.setTimeout(() => {
                this.playerHideTimer = null;
                if (!playerOpen) {
                  frameHolder.replaceChildren();
                }
              }, 250);
            }
          },
        },
        [createLiquidOrb(ICONS.music, 12), 'Burada Dinle'],
      );
      togglePlayBtn.setAttribute('aria-expanded', 'false');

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
        frameCollapse,
      ]);
    }

    // Editorial note card + explicit UGC disclaimer
    const noteBodyWrap = el('div', { className: 'note-body-wrap' }, [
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
        el('div', { className: 'inline-row' }, [loveBtn, wishBtn, replyBtn]),
      ]),
      musicCard,
      el('div', {
        className: 'note-ugc-notice',
        text: 'Bu mesaj ve süslemeler gönderici tarafından oluşturulmuştur; Buki kullanıcı içeriklerinden sorumlu değildir.',
      }),
    ]);

    const noteBodyCollapse = el('div', { className: 'collapsible-grid' }, [
      el('div', { className: 'collapsible-grid-inner' }, [noteBodyWrap]),
    ]);
    noteBodyCollapse.setAttribute('aria-hidden', 'false');

    const collapseNoteBtn = el('button', {
      className: 'btn btn-sm',
      type: 'button',
      text: 'Gizle',
      onClick: () => {
        this.noteCollapsed = !this.noteCollapsed;
        noteBodyCollapse.classList.toggle('is-collapsed', this.noteCollapsed);
        noteBodyCollapse.inert = this.noteCollapsed;
        noteBodyCollapse.setAttribute('aria-hidden', String(this.noteCollapsed));
        collapseNoteBtn.setAttribute('aria-expanded', String(!this.noteCollapsed));
        collapseNoteBtn.textContent = this.noteCollapsed ? 'Notu Göster' : 'Gizle';
      },
    });
    collapseNoteBtn.setAttribute('aria-expanded', 'true');

    const noteCard = el('section', { className: 'note-card glass-panel' }, [
      el('div', { className: 'note-card-header' }, [
        el('span', {
          className: 'note-recipient',
          text: payload.recipientName ? `${payload.recipientName} için` : 'Özel Buket Notu',
        }),
        collapseNoteBtn,
      ]),
      noteBodyCollapse,
    ]);

    const ecoStamp = el('div', { className: 'eco-stamp glass-panel' }, [
      el('span', {
        text: `Bu buket için 0 çiçek koparıldı, 0 gr ambalaj harcandı (${payload.config.flowers.length} dijital dal)`,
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
      el('div', { className: 'surprise-middle' }, [this.zoomControls.element]),
      el('div', { className: 'surprise-bottom' }, [
        noteCard,
        el('div', { className: 'surprise-bottom-right' }, [legalBtn, ecoStamp]),
      ]),
    ]);
    shell.style.opacity = '0';
    shell.style.transition = 'opacity var(--dur-reveal) var(--ease-out) 180ms';

    // Stage 1: Sealed Wax Envelope Curtain (supports optional Countdown or Secret Question Lock!)
    const sealBadge = renderWaxSeal(payload.config.seal);
    const envelopeTitleText = payload.recipientName
      ? `${payload.recipientName}, sana bir demet sürpriz var...`
      : 'Sana bir demet sürpriz var...';
    const envelopeTitleEl = el('h1', { className: 'envelope-title' });
    envelopeTitleEl.appendChild(buildColorfulText(envelopeTitleText, 'words'));

    const envelopeSub = payload.senderName
      ? `${payload.senderName} senin için doğaya zarar vermeden, hiç solmayan bir buket hazırladı.`
      : 'Senin için doğaya zarar vermeden, nokta ve çizgilerden filizlenen bir buket hazırlandı.';

    const unlockAndOpen = (): void => {
      if (this.countdownTimer !== null) {
        window.clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
      const ring = el('div', { className: 'seal-shockwave' });
      document.body.appendChild(ring);
      window.setTimeout(() => ring.remove(), 900);

      curtain.classList.add('is-opening');
      shell.style.opacity = '1';
      void this.audio.start(payload.config.musicPreset);
      this.renderer.replayGrowth(0.32);
      window.setTimeout(() => {
        this.renderer.emitCelebrationBurst();
      }, 520);
      window.setTimeout(() => {
        curtain.remove();
      }, 560);
    };

    const lock = payload.config.lock;
    const isTimeLocked =
      lock?.mode === 'time' && typeof lock.unlockAt === 'number' && lock.unlockAt > Date.now();
    const isQuestionLocked =
      lock?.mode === 'question' && Boolean(lock.question) && Boolean(lock.answerHash);

    const openBtnLabel = el('span', {
      text: isTimeLocked ? 'Açılış zamanı bekleniyor' : isQuestionLocked ? 'Kilidi aç ve gör' : 'Buketi aç',
    });
    const openBtn = el(
      'button',
      {
        className: 'btn btn-primary envelope-cta',
        type: 'button',
        disabled: isTimeLocked,
        onClick: () => {
          if (isQuestionLocked && lock?.answerHash && answerInputEl) {
            if (!verifySecretAnswer(answerInputEl.value, lock.answerHash)) {
              answerInputEl.classList.remove('is-shake');
              window.requestAnimationFrame(() => answerInputEl?.classList.add('is-shake'));
              showToast('Hımm, tam o değil gibi — bir daha dene!');
              return;
            }
          }
          unlockAndOpen();
        },
      },
      [createLiquidOrb(isTimeLocked || isQuestionLocked ? ICONS.lock : undefined, 17), openBtnLabel],
    );

    let lockWidget: HTMLElement | null = null;
    let answerInputEl: HTMLInputElement | null = null;

    if (isTimeLocked && lock?.unlockAt) {
      const unlockTs = lock.unlockAt;
      const daysVal = el('strong', { text: '00' });
      const hoursVal = el('strong', { text: '00' });
      const minsVal = el('strong', { text: '00' });
      const secsVal = el('strong', { text: '00' });

      const updateTimer = (): void => {
        const diff = Math.max(0, unlockTs - Date.now());
        if (diff <= 0) {
          daysVal.textContent = '00';
          hoursVal.textContent = '00';
          minsVal.textContent = '00';
          secsVal.textContent = '00';
          openBtn.disabled = false;
          openBtnLabel.textContent = 'Buketi aç';
          if (this.countdownTimer !== null) {
            window.clearInterval(this.countdownTimer);
            this.countdownTimer = null;
          }
          return;
        }
        const totalSec = Math.floor(diff / 1000);
        const d = Math.floor(totalSec / 86400);
        const h = Math.floor((totalSec % 86400) / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        daysVal.textContent = String(d).padStart(2, '0');
        hoursVal.textContent = String(h).padStart(2, '0');
        minsVal.textContent = String(m).padStart(2, '0');
        secsVal.textContent = String(s).padStart(2, '0');
      };

      updateTimer();
      this.countdownTimer = window.setInterval(updateTimer, 1000);

      lockWidget = el('div', { className: 'lock-box' }, [
        el('span', { className: 'lock-kicker', text: 'Zaman kapsülü kilitli' }),
        el('div', { className: 'countdown-grid' }, [
          el('div', { className: 'countdown-cell' }, [daysVal, el('span', { text: 'gün' })]),
          el('div', { className: 'countdown-cell' }, [hoursVal, el('span', { text: 'saat' })]),
          el('div', { className: 'countdown-cell' }, [minsVal, el('span', { text: 'dk' })]),
          el('div', { className: 'countdown-cell' }, [secsVal, el('span', { text: 'sn' })]),
        ]),
      ]);
    } else if (isQuestionLocked && lock?.question) {
      answerInputEl = el('input', {
        className: 'text-input lock-answer-input',
        type: 'text',
        placeholder: 'Cevabını buraya yaz...',
        ariaLabel: 'Gizli soru cevabı',
      });
      answerInputEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          openBtn.click();
        }
      });

      const hintTextEl = lock.hint
        ? el('span', { className: 'input-hint lock-hint-hidden', text: `İpucu: ${lock.hint}` })
        : null;
      const hintToggleBtn =
        lock.hint && hintTextEl
          ? el('button', {
              className: 'btn btn-ghost btn-sm',
              type: 'button',
              text: 'İpucunu göster',
              onClick: () => {
                hintTextEl.classList.remove('lock-hint-hidden');
                hintToggleBtn?.remove();
              },
            })
          : null;

      lockWidget = el('div', { className: 'lock-box' }, [
        el('span', { className: 'lock-kicker', text: 'Sürprizi açmak için gizli soru' }),
        el('div', { className: 'lock-question', text: lock.question }),
        answerInputEl,
        hintToggleBtn,
        hintTextEl,
      ]);
    }

    const previewBypassBtn =
      isPreview && (isTimeLocked || isQuestionLocked)
        ? el('button', {
            className: 'btn btn-ghost btn-sm',
            type: 'button',
            text: 'Önizlemede kilidi atla',
            onClick: unlockAndOpen,
          })
        : null;

    const curtain = el('div', { className: 'seal-curtain' }, [
      el('div', { className: 'envelope-card glass-panel' }, [
        el('div', { className: 'ribbon-hairline' }),
        sealBadge,
        envelopeTitleEl,
        el('p', { className: 'envelope-sub', text: envelopeSub }),
        lockWidget,
        openBtn,
        previewBypassBtn,
        el('span', {
          className: 'input-hint',
          text: 'Açıldıktan sonra buketi döndürebilir, yakınlaştırabilir, dokunarak tını çıkarabilirsin.',
        }),
      ]),
    ]);

    this.root = el('div', {}, [shell, curtain]);
    container.appendChild(this.root);
  }

  public destroy(): void {
    if (this.playerHideTimer !== null) window.clearTimeout(this.playerHideTimer);
    if (this.playerExpandRaf !== null) window.cancelAnimationFrame(this.playerExpandRaf);
    if (this.countdownTimer !== null) window.clearInterval(this.countdownTimer);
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
