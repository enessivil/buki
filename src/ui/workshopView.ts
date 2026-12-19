import { ProceduralAudioEngine } from '../audio/synth';
import { DialogueEngine } from '../dialogue/engine';
import type { DialogueContext, DialogueEvent } from '../dialogue/types';
import { BouquetRenderer, type InteractionMode } from '../engine/renderer';
import {
  BOUQUET_RECIPES,
  CHARM_CATALOG,
  COLOR_CATALOG,
  COLOR_MAP,
  createDefaultBouquetConfig,
  LABEL_FONT_CATALOG,
  LIMITS,
  MUSIC_CATALOG,
  PARTICLE_CATALOG,
  SEAL_CATALOG,
  SPECIES_CATALOG,
  SPECIES_MAP,
  THEME_CATALOG,
  WRAP_CATALOG,
} from '../shared/constants';
import type {
  BouquetConfig,
  BouquetPayload,
  ColorKey,
  FloristTone,
  FlowerSpecies,
  LabelFont,
} from '../shared/types';
import { computeFloriography, parseMusicLink, sanitizeMonogram } from '../shared/validation';
import { fetchGlobalStats, saveBouquetHybrid } from '../storage/apiClient';
import { DialogueBubble } from './dialogueBubble';
import {
  buildColorfulText,
  createLiquidOrb,
  createSvgIcon,
  el,
  ICONS,
  showToast,
} from './dom';
import { openLegalModal } from './legalModal';
import { type FloristMood } from './pixelFlorist';
import { openShareModal } from './shareModal';
import { createZoomControls, type ZoomControlsHandle } from './zoomControls';

const DRAFT_STORAGE_KEY = 'buki_workshop_draft_v1';

type SheetId = 'flowers' | 'decorate' | 'atmosphere' | 'note';
type FlowerSubtab = 'stems' | 'recipes' | 'guide';

export interface WorkshopViewOptions {
  container: HTMLElement;
  initialPayload?: BouquetPayload;
  onPreview: (payload: BouquetPayload) => void;
  onOpenUrl: (url: string) => void;
}

export class WorkshopView {
  private readonly renderer: BouquetRenderer;
  private readonly dialogue: DialogueEngine;
  private readonly bubble: DialogueBubble;
  private readonly audio: ProceduralAudioEngine;
  private readonly zoomControls: ZoomControlsHandle;
  private readonly options: WorkshopViewOptions;

  private config: BouquetConfig;
  private note = '';
  private recipientName = '';
  private senderName = '';

  // Gallery-first progressive disclosure: starts with ZERO open panels!
  private activeSheet: SheetId | null = null;
  private flowerSubtab: FlowerSubtab = 'stems';
  private selectedColor: ColorKey = 'blush';
  private labelFont: LabelFont = 'handwriting';
  private interactionMode: InteractionMode = 'orbit';
  private brushSize = 1.15;
  private swapRaf: number | null = null;
  private audioPreviewPlaying = false;
  private idleTimer: number | null = null;
  private lastAddedSpecies?: FlowerSpecies;
  private newlyAddedStemIndex: number | null = null;
  private repeatSpeciesCount = 0;
  private lastShareAt = 0;
  private lastExportAt = 0;

  private readonly shell: HTMLElement;
  private readonly sheetEl: HTMLElement;
  private readonly sheetTitleEl: HTMLElement;
  private readonly sheetSubtabsHolder: HTMLElement;
  private readonly sheetBodyEl: HTMLElement;
  private readonly islandButtons = new Map<SheetId, HTMLButtonElement>();
  private readonly stemBadgeEl: HTMLElement;
  private readonly drawBarHolder: HTMLElement;
  private readonly ecoText: HTMLElement;
  private readonly boundKeyDown: (ev: KeyboardEvent) => void;

  constructor(options: WorkshopViewOptions) {
    this.options = options;
    const restored = options.initialPayload ?? loadDraft();
    this.config = restored.config;
    this.note = restored.note;
    this.recipientName = restored.recipientName;
    this.senderName = restored.senderName;

    document.documentElement.setAttribute('data-theme', this.config.theme);

    const canvas = el('canvas', { className: 'stage-canvas' });
    options.container.replaceChildren(canvas);

    this.audio = new ProceduralAudioEngine();
    this.dialogue = new DialogueEngine('sokak');
    this.renderer = new BouquetRenderer(canvas, this.config, {
      onStrokeComplete: (stroke) => {
        if (this.config.drawings.length >= LIMITS.MAX_STROKES) {
          showToast(`En fazla ${LIMITS.MAX_STROKES} çizgi ekleyebilirsin.`);
          return;
        }
        this.config = {
          ...this.config,
          drawings: [...this.config.drawings, stroke],
        };
        this.syncEngine();
        this.emitDialogue('DRAWING_ADDED', 'happy');
        if (this.activeSheet === 'decorate') this.renderActiveSheet();
      },
      onMoveCharm: (id, x, y) => {
        this.config = {
          ...this.config,
          charms: this.config.charms.map((c) => (c.id === id ? { ...c, x, y } : c)),
        };
        this.syncEngine(false);
      },
      onMoveLabel: (id, x, y) => {
        this.config = {
          ...this.config,
          labels: this.config.labels.map((l) => (l.id === id ? { ...l, x, y } : l)),
        };
        this.syncEngine(false);
      },
      onTouchSparkle: (nx, ny) => {
        if (this.audioPreviewPlaying) {
          this.audio.playTouchChime(nx, ny);
        }
      },
      onZoomChange: (pct) => {
        this.zoomControls.setPercent(pct);
      },
      onCanvasTapEmpty: () => {
        if (this.activeSheet !== null) {
          this.setActiveSheet(null);
        }
      },
    });
    this.renderer.replayGrowth(0.46);

    this.zoomControls = createZoomControls(this.renderer);

    const initLine = this.dialogue.dispatch('INIT', this.buildDialogueContext()) ?? {
      ruleId: 'init',
      text: 'Hoş geldin! Koparmadan, sıfır atıkla harika bir buket hazırlayalım.',
      personaName: 'Usta Çiçekçi',
      personaBadge: 'Samimi tezgâh',
    };
    this.bubble = new DialogueBubble(
      initLine,
      'sokak',
      () => {
        this.renderer.emitCelebrationBurst();
        showToast(
          this.dialogue.getTone() === 'sokak'
            ? 'Çiçekçi el sallıyor: "Buyur canım, ne saralım?"'
            : 'Atölye çiçekçisi gülümseyerek selam veriyor.',
        );
      },
      this.config.theme,
    );

    // Quiet floating top bar (unboxed multicolor Buki wordmark + calm controls)
    const brandTitle = el('span', { className: 'brand-title' });
    brandTitle.appendChild(buildColorfulText('Buki', 'letters'));

    this.ecoText = el('span', {
      className: 'eco-whisper',
      text: 'Hiç çiçek koparılmadı',
    });

    const toneSwitch = this.buildToneSwitch();
    const previewTopBtn = el(
      'button',
      {
        className: 'btn btn-ghost btn-sm topbar-icon-btn',
        type: 'button',
        title: 'Sürpriz görünümünü önizle',
        ariaLabel: 'Sürpriz görünümünü önizle',
        onClick: () => {
          this.emitDialogue('PREVIEW_OPENED', 'happy');
          this.audio.stop();
          this.options.onPreview(this.getPayload());
        },
      },
      [createSvgIcon(ICONS.eye, 15), el('span', { className: 'topbar-label', text: 'Önizle' })],
    );

    const legalTopBtn = el(
      'button',
      {
        className: 'btn btn-ghost btn-sm topbar-icon-btn',
        type: 'button',
        title: 'Yasal bilgiler ve gizlilik',
        ariaLabel: 'Yasal bilgiler ve gizlilik',
        onClick: () => openLegalModal(() => this.resetToDefaultDraft()),
      },
      [createSvgIcon(ICONS.shield, 15), el('span', { className: 'topbar-label', text: 'Yasal' })],
    );

    const topbar = el('header', { className: 'workshop-topbar' }, [
      el('div', { className: 'brand-lockup' }, [brandTitle, this.ecoText]),
      el('div', { className: 'topbar-right' }, [toneSwitch, previewTopBtn, legalTopBtn]),
    ]);

    // Upper stage corners: Cozy Pixel Florist (left) + Floating Whisper Zoom Pill (right)
    this.drawBarHolder = el('div', { className: 'draw-bar-anchor' });
    const stageMiddle = el('div', { className: 'stage-middle' }, [
      el('div', { className: 'stage-corners' }, [this.bubble.element, this.zoomControls.element]),
      this.drawBarHolder,
    ]);

    // Focused Floating Liquid Glass Popover Sheet (starts closed & inert!)
    this.sheetTitleEl = el('div', { className: 'sheet-title' });
    this.sheetSubtabsHolder = el('div');
    this.sheetBodyEl = el('div', { className: 'sheet-body' });
    this.sheetBodyEl.addEventListener('animationend', (ev) => {
      if (ev.target === this.sheetBodyEl) {
        this.sheetBodyEl.classList.remove('is-swapping');
      }
    });

    const sheetCloseBtn = el(
      'button',
      {
        className: 'sheet-close-btn',
        type: 'button',
        title: 'Paneli kapat',
        ariaLabel: 'Paneli kapat',
        onClick: () => this.setActiveSheet(null),
      },
      [createSvgIcon(ICONS.close, 15)],
    );

    const sheetHeader = el('div', { className: 'sheet-header' }, [
      el('div', { className: 'sheet-title-group' }, [this.sheetTitleEl, this.sheetSubtabsHolder]),
      sheetCloseBtn,
    ]);

    this.sheetEl = el(
      'section',
      {
        className: 'island-sheet',
        ariaLabel: 'Buket düzenleme çekmecesi',
      },
      [sheetHeader, this.sheetBodyEl],
    );
    this.sheetEl.setAttribute('aria-hidden', 'true');
    this.sheetEl.inert = true;

    // Single-Row Floating Liquid Glass Dynamic Island Capsule
    this.stemBadgeEl = el('span', {
      className: 'island-badge',
      text: String(this.config.flowers.length),
    });

    const toolsSpec: Array<{ id: SheetId; label: string; icon: readonly string[]; badge?: HTMLElement }> = [
      { id: 'flowers', label: 'Çiçek', icon: ICONS.flower, badge: this.stemBadgeEl },
      { id: 'decorate', label: 'Süsle', icon: ICONS.pen },
      { id: 'atmosphere', label: 'Atmosfer', icon: ICONS.atmosphere },
      { id: 'note', label: 'Not', icon: ICONS.note },
    ];

    const islandBar = el('nav', {
      className: 'island-bar glass-panel',
      ariaLabel: 'Buket araç çubuğu',
    });

    for (const tool of toolsSpec) {
      const btn = el(
        'button',
        {
          className: 'island-tab',
          type: 'button',
          onClick: () => {
            this.setActiveSheet(this.activeSheet === tool.id ? null : tool.id);
          },
        },
        [createSvgIcon(tool.icon, 16), el('span', { text: tool.label }), tool.badge ?? null],
      );
      btn.setAttribute('aria-expanded', 'false');
      this.islandButtons.set(tool.id, btn);
      islandBar.appendChild(btn);
    }

    const wrapCta = el(
      'button',
      {
        className: 'btn btn-primary island-wrap-cta',
        type: 'button',
        onClick: () => void this.handleShare(),
      },
      [
        createLiquidOrb(undefined, 17),
        el('span', { className: 'cta-label-full', text: 'Buketi sar' }),
        el('span', { className: 'cta-label-short', text: 'Sar' }),
      ],
    );

    islandBar.append(el('span', { className: 'island-divider' }), wrapCta);

    const islandDock = el('div', { className: 'island-dock' }, [this.sheetEl, islandBar]);

    this.shell = el('div', { className: 'workshop-shell' }, [topbar, stageMiddle, islandDock]);
    options.container.appendChild(this.shell);

    this.boundKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && this.activeSheet !== null && !document.querySelector('.modal-backdrop')) {
        this.setActiveSheet(null);
      }
    };
    window.addEventListener('keydown', this.boundKeyDown);

    this.renderDrawFloatingBar();
    this.loadStats();
    this.resetIdleTimer();
  }

  public destroy(): void {
    if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
    if (this.swapRaf !== null) window.cancelAnimationFrame(this.swapRaf);
    window.removeEventListener('keydown', this.boundKeyDown);
    this.audio.destroy();
    this.bubble.destroy();
    this.renderer.destroy();
    this.shell.remove();
  }

  private setActiveSheet(next: SheetId | null): void {
    const prev = this.activeSheet;
    this.activeSheet = next;

    this.islandButtons.forEach((btn, id) => {
      const isActive = id === next;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-expanded', String(isActive));
    });

    if (next !== null && next !== 'decorate' && this.interactionMode === 'draw') {
      this.setMode('orbit');
    }

    const isOpen = next !== null;
    this.sheetEl.classList.toggle('is-open', isOpen);
    this.sheetEl.setAttribute('aria-hidden', String(!isOpen));
    this.sheetEl.inert = !isOpen;

    // On narrow mobile screens, neatly tuck the pixel florist to its cute avatar while editing
    if (window.innerWidth <= 820) {
      this.bubble.setCompact(isOpen);
    } else if (!isOpen) {
      this.bubble.setCompact(false);
    }

    if (isOpen) {
      this.renderActiveSheet();
      if (prev !== null && prev !== next) {
        this.animateSheetSwap();
      }
    }
  }

  private animateSheetSwap(): void {
    if (this.swapRaf !== null) {
      window.cancelAnimationFrame(this.swapRaf);
    }
    this.sheetBodyEl.classList.remove('is-swapping');
    this.swapRaf = window.requestAnimationFrame(() => {
      this.swapRaf = null;
      this.sheetBodyEl.classList.add('is-swapping');
    });
  }

  private getPayload(): BouquetPayload {
    return {
      config: this.config,
      note: this.note,
      recipientName: this.recipientName,
      senderName: this.senderName,
    };
  }

  private syncEngine(save = true): void {
    document.documentElement.setAttribute('data-theme', this.config.theme);
    this.bubble.setTheme(this.config.theme);
    this.stemBadgeEl.textContent = String(this.config.flowers.length);
    this.renderer.setConfig(this.config);
    if (save) {
      saveDraft(this.getPayload());
    }
    this.resetIdleTimer();
  }

  private buildDialogueContext(): DialogueContext {
    const unique = new Set(this.config.flowers.map((f) => f.species)).size;
    return {
      count: this.config.flowers.length,
      maxCount: LIMITS.MAX_FLOWERS,
      lastSpecies: this.lastAddedSpecies,
      repeatSpeciesCount: this.repeatSpeciesCount,
      uniqueSpeciesCount: unique,
      hasNote: this.note.trim().length > 0,
      hasDrawing: this.config.drawings.length > 0,
      hasMusicLink: this.config.musicLink.length > 0,
      theme: this.config.theme,
      wrap: this.config.wrap,
      musicPreset: this.config.musicPreset,
      tone: this.dialogue.getTone(),
    };
  }

  private emitDialogue(event: DialogueEvent, mood: FloristMood = 'idle'): void {
    const res = this.dialogue.dispatch(event, this.buildDialogueContext());
    if (res) {
      this.bubble.say(res, mood);
    } else if (mood === 'happy') {
      this.bubble.celebrate();
    }
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      this.emitDialogue('IDLE_NUDGE', 'thinking');
    }, 26000);
  }

  private async loadStats(): Promise<void> {
    const stats = await fetchGlobalStats();
    if (stats.totalFlowersSaved > 0) {
      this.ecoText.textContent = `${stats.totalFlowersSaved.toLocaleString('tr-TR')} gerçek çiçek kurtuldu`;
    }
  }

  private buildToneSwitch(): HTMLElement {
    const tones: Array<{ id: FloristTone; label: string }> = [
      { id: 'sokak', label: 'Samimi' },
      { id: 'butik', label: 'Butik' },
    ];
    const btns: HTMLButtonElement[] = [];
    const wrap = el('div', { className: 'tone-switch glass-panel' });

    tones.forEach((t) => {
      const btn = el('button', {
        className: `tone-btn ${this.dialogue.getTone() === t.id ? 'is-active' : ''}`,
        type: 'button',
        text: t.label,
        onClick: () => {
          if (this.dialogue.getTone() === t.id) return;
          btns.forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          this.bubble.setTone(t.id);
          const out = this.dialogue.setTone(t.id, this.buildDialogueContext());
          this.bubble.say(out, 'happy');
        },
      });
      btns.push(btn);
      wrap.appendChild(btn);
    });
    return wrap;
  }

  private setMode(mode: InteractionMode): void {
    this.interactionMode = mode;
    this.renderer.setInteractionMode(mode);
    this.renderer.setBrush(this.selectedColor, this.brushSize);
    if (mode === 'draw' && this.activeSheet !== null) {
      this.setActiveSheet(null);
    }
    this.renderDrawFloatingBar();
    if (this.activeSheet === 'decorate') {
      this.renderActiveSheet();
    }
  }

  private resetToDefaultDraft(): void {
    this.config = createDefaultBouquetConfig();
    this.note = '';
    this.recipientName = '';
    this.senderName = '';
    this.lastAddedSpecies = undefined;
    this.repeatSpeciesCount = 0;
    this.ecoText.textContent = 'Hiç çiçek koparılmadı';
    this.syncEngine(false);
    this.renderer.resetView();
    this.renderer.replayGrowth(0.46);
    if (this.activeSheet !== null) {
      this.renderActiveSheet();
    }
  }

  private renderDrawFloatingBar(): void {
    this.drawBarHolder.replaceChildren();
    if (this.interactionMode !== 'draw') return;

    const bar = el('div', { className: 'draw-floating-bar glass-panel' }, [
      el('span', { className: 'tray-label', text: 'Işıklı kalem' }),
      ...COLOR_CATALOG.slice(0, 6).map((c) => {
        const sw = el('button', {
          className: `swatch-btn ${this.selectedColor === c.id ? 'is-active' : ''}`,
          type: 'button',
          title: c.name,
          ariaLabel: `Kalem rengi: ${c.name}`,
          onClick: () => {
            this.selectedColor = c.id;
            this.renderer.setBrush(c.id, this.brushSize);
            this.renderDrawFloatingBar();
          },
        });
        sw.style.background = c.swatch;
        return sw;
      }),
      el('button', {
        className: 'btn btn-ghost btn-sm',
        type: 'button',
        text: 'Geri al',
        onClick: () => {
          if (this.config.drawings.length === 0) return;
          this.config = { ...this.config, drawings: this.config.drawings.slice(0, -1) };
          this.syncEngine();
          if (this.activeSheet === 'decorate') this.renderActiveSheet();
        },
      }),
      el(
        'button',
        {
          className: 'btn btn-primary btn-sm',
          type: 'button',
          onClick: () => this.setMode('orbit'),
        },
        [createLiquidOrb(undefined, 13), 'Bitir'],
      ),
    ]);

    this.drawBarHolder.appendChild(bar);
  }

  private renderActiveSheet(): void {
    this.sheetTitleEl.replaceChildren();
    this.sheetSubtabsHolder.replaceChildren();

    if (this.activeSheet === 'flowers') {
      this.sheetTitleEl.appendChild(buildColorfulText('Çiçek tezgâhı', 'words'));
      const subtabs = el('div', { className: 'sheet-subtabs' }, [
        el('button', {
          className: `sheet-subtab ${this.flowerSubtab === 'stems' ? 'is-active' : ''}`,
          type: 'button',
          text: `Dallar (${this.config.flowers.length}/${LIMITS.MAX_FLOWERS})`,
          onClick: () => {
            if (this.flowerSubtab === 'stems') return;
            this.flowerSubtab = 'stems';
            this.renderActiveSheet();
            this.animateSheetSwap();
          },
        }),
        el('button', {
          className: `sheet-subtab ${this.flowerSubtab === 'recipes' ? 'is-active' : ''}`,
          type: 'button',
          text: `Tarifler (${BOUQUET_RECIPES.length})`,
          onClick: () => {
            if (this.flowerSubtab === 'recipes') return;
            this.flowerSubtab = 'recipes';
            this.renderActiveSheet();
            this.animateSheetSwap();
          },
        }),
        el('button', {
          className: `sheet-subtab ${this.flowerSubtab === 'guide' ? 'is-active' : ''}`,
          type: 'button',
          text: 'Anlam rehberi',
          onClick: () => {
            if (this.flowerSubtab === 'guide') return;
            this.flowerSubtab = 'guide';
            this.renderActiveSheet();
            this.animateSheetSwap();
          },
        }),
      ]);
      this.sheetSubtabsHolder.appendChild(subtabs);

      if (this.flowerSubtab === 'stems') {
        this.renderFlowersStems();
      } else if (this.flowerSubtab === 'recipes') {
        this.renderFlowersRecipes();
      } else {
        this.renderFloriographyGuide();
      }
      return;
    }

    if (this.activeSheet === 'decorate') {
      this.sheetTitleEl.appendChild(buildColorfulText('Çiz ve süsle', 'words'));
      this.renderDecorateSheet();
      return;
    }

    if (this.activeSheet === 'atmosphere') {
      this.sheetTitleEl.appendChild(buildColorfulText('Atmosfer ve müzik', 'words'));
      this.renderAtmosphereSheet();
      return;
    }

    if (this.activeSheet === 'note') {
      this.sheetTitleEl.appendChild(buildColorfulText('Not ve hatıra kartı', 'words'));
      this.renderNoteSheet();
    }
  }

  private renderFlowersStems(): void {
    const floriography = computeFloriography(this.config.flowers);

    const swatchRow = el('div', { className: 'swatch-row' });
    for (const c of COLOR_CATALOG) {
      const btn = el('button', {
        className: `swatch-btn ${this.selectedColor === c.id ? 'is-active' : ''}`,
        type: 'button',
        title: c.name,
        ariaLabel: `Renk: ${c.name}`,
        onClick: () => {
          this.selectedColor = c.id;
          this.renderer.setBrush(c.id, this.brushSize);
          this.renderActiveSheet();
        },
      });
      btn.style.background = c.swatch;
      swatchRow.appendChild(btn);
    }

    const flowerStrip = el('div', { className: 'flower-strip' });
    for (const sp of SPECIES_CATALOG) {
      const dot = el('span', { className: 'flower-pill-dot' });
      dot.style.background = COLOR_MAP[sp.defaultColor].swatch;
      flowerStrip.appendChild(
        el(
          'button',
          {
            className: 'flower-pill',
            type: 'button',
            title: `${sp.name}: ${sp.meaning}`,
            onClick: () => this.addFlower(sp.id),
          },
          [
            dot,
            el('span', { text: sp.name }),
            el('span', { className: 'flower-pill-sub', text: sp.shortTag }),
          ],
        ),
      );
    }

    const stemList = el('div', { className: 'stem-list' });
    this.config.flowers.forEach((stem, idx) => {
      const dot = el('span', { className: 'stem-dot' });
      dot.style.background = COLOR_MAP[stem.color].swatch;

      stemList.appendChild(
        el('div', { className: `stem-chip${idx === this.newlyAddedStemIndex ? ' is-new' : ''}` }, [
          el(
            'button',
            {
              type: 'button',
              title: 'Seçili renge boyamak için tıkla',
              onClick: () => {
                const next = this.config.flowers.map((f, i) =>
                  i === idx ? { ...f, color: this.selectedColor } : f,
                );
                this.config = { ...this.config, flowers: next };
                this.syncEngine();
                this.renderActiveSheet();
              },
            },
            [dot],
          ),
          el('span', { text: SPECIES_MAP[stem.species].name }),
          el('button', {
            className: 'stem-remove',
            type: 'button',
            text: '×',
            ariaLabel: `${SPECIES_MAP[stem.species].name} çıkar`,
            onClick: () => this.removeFlower(idx),
          }),
        ]),
      );
    });
    this.newlyAddedStemIndex = null;

    const shuffleBtn = el(
      'button',
      {
        className: 'btn btn-ghost btn-sm',
        type: 'button',
        onClick: () => {
          this.config = {
            ...this.config,
            seed: Math.floor(Math.random() * 9_000_000) + 1000,
          };
          this.syncEngine();
          this.renderer.replayGrowth(0.75);
          this.emitDialogue('SHUFFLE_SEED', 'happy');
        },
      },
      [createSvgIcon(ICONS.refresh, 13), 'Dizilimi yenile'],
    );

    const florEl = el('div', { className: 'floriography-inline' });
    florEl.appendChild(buildColorfulText(floriography.headline, 'words'));

    this.sheetBodyEl.replaceChildren(
      el('div', { className: 'tray-row' }, [
        el('div', { className: 'inline-row' }, [
          el('span', { className: 'tray-label', text: 'Renk seç' }),
          swatchRow,
        ]),
        florEl,
      ]),
      flowerStrip,
      el('div', { className: 'tray-row' }, [stemList, shuffleBtn]),
    );
  }

  private renderFlowersRecipes(): void {
    const strip = el('div', { className: 'flower-strip' });
    for (const recipe of BOUQUET_RECIPES) {
      strip.appendChild(
        el(
          'button',
          {
            className: 'flower-pill',
            type: 'button',
            onClick: () => {
              this.config = {
                ...this.config,
                ...recipe.config,
                flowers: recipe.config.flowers.map((f) => ({ ...f })),
                seal: { ...recipe.config.seal },
                seed: Math.floor(Math.random() * 9_000_000) + 1000,
              };
              const isDefaultOrRecipeNote =
                !this.note.trim() || BOUQUET_RECIPES.some((r) => r.sampleNote === this.note);
              if (isDefaultOrRecipeNote) {
                this.note = recipe.sampleNote;
              }
              this.syncEngine();
              this.renderer.replayGrowth(0.45);
              this.emitDialogue('RECIPE_APPLIED', 'happy');
              showToast(`"${recipe.name}" buketi hazırlandı.`);
              this.renderActiveSheet();
            },
          },
          [
            el('span', { text: recipe.name }),
            el('span', { className: 'flower-pill-sub', text: recipe.subtitle }),
          ],
        ),
      );
    }

    this.sheetBodyEl.replaceChildren(
      el('span', {
        className: 'tray-note',
        text: 'Tek dokunuşla kurulum, ardından istediğin gibi dal ekleyip değiştirebilirsin.',
      }),
      strip,
    );
  }

  private renderFloriographyGuide(): void {
    const floriography = computeFloriography(this.config.flowers);

    const summaryHeadline = el('div', { className: 'floriography-inline' });
    summaryHeadline.appendChild(buildColorfulText(floriography.headline, 'words'));

    const speciesGrid = el('div', { className: 'guide-grid' });
    for (const sp of SPECIES_CATALOG) {
      const dot = el('span', { className: 'flower-pill-dot' });
      dot.style.background = COLOR_MAP[sp.defaultColor].swatch;
      speciesGrid.appendChild(
        el(
          'button',
          {
            className: 'guide-item',
            type: 'button',
            title: `${sp.name} eklemek için dokun`,
            onClick: () => {
              this.addFlower(sp.id);
              showToast(`${sp.name} eklendi (${sp.shortTag}).`);
            },
          },
          [
            el('div', { className: 'guide-item-head' }, [
              dot,
              el('span', { className: 'guide-item-name', text: sp.name }),
              el('span', { className: 'guide-item-tag', text: sp.meaning }),
            ]),
            el('span', { className: 'guide-item-detail', text: sp.floriographyDetail }),
          ],
        ),
      );
    }

    const colorStrip = el('div', { className: 'guide-colors' });
    for (const c of COLOR_CATALOG) {
      const dot = el('span', { className: 'stem-dot' });
      dot.style.background = c.swatch;
      colorStrip.appendChild(
        el('div', { className: 'guide-color-chip' }, [
          dot,
          el('span', { className: 'guide-color-name', text: c.name }),
          el('span', { className: 'guide-color-meaning', text: c.meaning }),
        ]),
      );
    }

    this.sheetBodyEl.replaceChildren(
      el('div', { className: 'guide-summary' }, [
        el('span', {
          className: 'tray-note',
          text: 'Gönderene özel ipucu (alıcı ekranında gizlidir): Şu anki buketin mesajı',
        }),
        summaryHeadline,
      ]),
      el('span', { className: 'tray-label', text: 'Çiçeklerin dili (eklemek için dokun)' }),
      speciesGrid,
      el('span', { className: 'tray-label', text: 'Renklerin dili' }),
      colorStrip,
    );
  }

  private renderDecorateSheet(): void {
    const modeRow = el('div', { className: 'option-strip' }, [
      el('button', {
        className: `option-pill ${this.interactionMode === 'orbit' ? 'is-active' : ''}`,
        type: 'button',
        text: '3B döndür',
        onClick: () => this.setMode('orbit'),
      }),
      el('button', {
        className: `option-pill ${this.interactionMode === 'draw' ? 'is-active' : ''}`,
        type: 'button',
        text: 'Işıklı çizim',
        onClick: () => this.setMode('draw'),
      }),
      el('button', {
        className: `option-pill ${this.interactionMode === 'arrange' ? 'is-active' : ''}`,
        type: 'button',
        text: 'Süs taşı',
        onClick: () => this.setMode('arrange'),
      }),
      el('button', {
        className: 'btn btn-ghost btn-sm',
        type: 'button',
        text: `Çizimi temizle (${this.config.drawings.length})`,
        disabled: this.config.drawings.length === 0,
        onClick: () => {
          this.config = { ...this.config, drawings: [] };
          this.syncEngine();
          this.renderActiveSheet();
        },
      }),
    ]);

    const swatchRow = el('div', { className: 'swatch-row' });
    for (const c of COLOR_CATALOG) {
      const btn = el('button', {
        className: `swatch-btn ${this.selectedColor === c.id ? 'is-active' : ''}`,
        type: 'button',
        title: c.name,
        ariaLabel: `Renk: ${c.name}`,
        onClick: () => {
          this.selectedColor = c.id;
          this.renderer.setBrush(c.id, this.brushSize);
          this.renderDrawFloatingBar();
          this.renderActiveSheet();
        },
      });
      btn.style.background = c.swatch;
      swatchRow.appendChild(btn);
    }

    const charmStrip = el('div', { className: 'option-strip' });
    for (const ch of CHARM_CATALOG) {
      charmStrip.appendChild(
        el('button', {
          className: 'option-pill',
          type: 'button',
          text: `+ ${ch.name}`,
          onClick: () => {
            if (this.config.charms.length >= LIMITS.MAX_CHARMS) {
              showToast(`En fazla ${LIMITS.MAX_CHARMS} süs ekleyebilirsin.`);
              return;
            }
            const angle = this.config.charms.length * 1.9 + 0.4;
            const x = Math.round(Math.cos(angle) * 0.44 * 100) / 100;
            const y = Math.round((-0.12 + Math.sin(angle) * 0.24) * 100) / 100;
            this.config = {
              ...this.config,
              charms: [
                ...this.config.charms,
                {
                  id: `ch_${Date.now().toString(36).slice(-4)}${this.config.charms.length}`,
                  kind: ch.id,
                  color: this.selectedColor,
                  x,
                  y,
                  scale: 1,
                },
              ],
            };
            this.syncEngine();
            this.emitDialogue('CHARM_ADDED', 'happy');
            this.renderActiveSheet();
          },
        }),
      );
    }

    const labelInput = el('input', {
      className: 'text-input',
      type: 'text',
      placeholder: 'Buket üstü kısa yazı (örn: Senin için)',
      maxLength: LIMITS.MAX_LABEL_LENGTH,
    });

    const addLabel = (): void => {
      const text = labelInput.value.trim().slice(0, LIMITS.MAX_LABEL_LENGTH);
      if (!text) return;
      if (this.config.labels.length >= LIMITS.MAX_LABELS) {
        showToast(`En fazla ${LIMITS.MAX_LABELS} yazı etiketi ekleyebilirsin.`);
        return;
      }
      const offsetY = -0.48 + this.config.labels.length * 0.16;
      this.config = {
        ...this.config,
        labels: [
          ...this.config.labels,
          {
            id: `lb_${Date.now().toString(36).slice(-4)}${this.config.labels.length}`,
            text,
            font: this.labelFont,
            color: this.selectedColor,
            x: 0,
            y: Math.min(0.4, offsetY),
          },
        ],
      };
      labelInput.value = '';
      this.syncEngine();
      this.emitDialogue('LABEL_ADDED', 'happy');
      this.renderActiveSheet();
    };

    const fontStrip = el('div', { className: 'option-strip' });
    for (const f of LABEL_FONT_CATALOG) {
      fontStrip.appendChild(
        el('button', {
          className: `option-pill ${this.labelFont === f.id ? 'is-active' : ''}`,
          type: 'button',
          text: f.name,
          onClick: () => {
            this.labelFont = f.id;
            this.renderActiveSheet();
          },
        }),
      );
    }

    const activeItems = el('div', { className: 'stem-list' });
    this.config.charms.forEach((charm) => {
      const label = CHARM_CATALOG.find((c) => c.id === charm.kind)?.name ?? charm.kind;
      activeItems.appendChild(
        el('div', { className: 'stem-chip' }, [
          el('span', { text: label }),
          el('button', {
            className: 'stem-remove',
            type: 'button',
            text: '×',
            ariaLabel: `${label} süsünü kaldır`,
            onClick: () => {
              this.config = {
                ...this.config,
                charms: this.config.charms.filter((c) => c.id !== charm.id),
              };
              this.syncEngine();
              this.renderActiveSheet();
            },
          }),
        ]),
      );
    });
    this.config.labels.forEach((lbl) => {
      activeItems.appendChild(
        el('div', { className: 'stem-chip' }, [
          el('span', { text: `"${lbl.text}"` }),
          el('button', {
            className: 'stem-remove',
            type: 'button',
            text: '×',
            ariaLabel: `${lbl.text} etiketini kaldır`,
            onClick: () => {
              this.config = {
                ...this.config,
                labels: this.config.labels.filter((l) => l.id !== lbl.id),
              };
              this.syncEngine();
              this.renderActiveSheet();
            },
          }),
        ]),
      );
    });

    this.sheetBodyEl.replaceChildren(
      el('div', { className: 'tray-row' }, [modeRow, swatchRow]),
      el('div', { className: 'tray-row' }, [
        el('span', { className: 'tray-label', text: 'Süsler' }),
        charmStrip,
      ]),
      el('div', { className: 'inline-row' }, [
        labelInput,
        fontStrip,
        el(
          'button',
          {
            className: 'btn btn-primary btn-sm',
            type: 'button',
            onClick: addLabel,
          },
          [createLiquidOrb(undefined, 13), 'Ekle'],
        ),
      ]),
      ...(activeItems.childElementCount > 0 ? [activeItems] : []),
    );
  }

  private renderAtmosphereSheet(): void {
    const themeStrip = el('div', { className: 'option-strip' });
    for (const th of THEME_CATALOG) {
      themeStrip.appendChild(
        el('button', {
          className: `option-pill ${this.config.theme === th.id ? 'is-active' : ''}`,
          type: 'button',
          text: th.name,
          onClick: () => {
            this.config = { ...this.config, theme: th.id };
            this.syncEngine();
            this.emitDialogue('THEME_CHANGED', 'happy');
            this.renderActiveSheet();
          },
        }),
      );
    }

    const wrapStrip = el('div', { className: 'option-strip' });
    for (const wr of WRAP_CATALOG) {
      wrapStrip.appendChild(
        el('button', {
          className: `option-pill ${this.config.wrap === wr.id ? 'is-active' : ''}`,
          type: 'button',
          text: wr.name,
          onClick: () => {
            this.config = { ...this.config, wrap: wr.id };
            this.syncEngine();
            this.emitDialogue('WRAP_CHANGED', 'happy');
            this.renderActiveSheet();
          },
        }),
      );
    }

    const particleStrip = el('div', { className: 'option-strip' });
    for (const pt of PARTICLE_CATALOG) {
      particleStrip.appendChild(
        el('button', {
          className: `option-pill ${this.config.particles === pt.id ? 'is-active' : ''}`,
          type: 'button',
          text: pt.name,
          onClick: () => {
            this.config = { ...this.config, particles: pt.id };
            this.syncEngine();
            this.renderActiveSheet();
          },
        }),
      );
    }

    const ribbonSwatches = el('div', { className: 'swatch-row' });
    for (const c of COLOR_CATALOG) {
      const sw = el('button', {
        className: `swatch-btn ${this.config.ribbonColor === c.id ? 'is-active' : ''}`,
        type: 'button',
        title: c.name,
        ariaLabel: `Kurdele rengi: ${c.name}`,
        onClick: () => {
          this.config = { ...this.config, ribbonColor: c.id };
          this.syncEngine();
          this.renderActiveSheet();
        },
      });
      sw.style.background = c.swatch;
      ribbonSwatches.appendChild(sw);
    }

    const ribbonInput = el('input', {
      className: 'text-input',
      type: 'text',
      value: this.config.ribbonText,
      placeholder: 'Kurdele etiketi (örn: Solmasın diye)',
      maxLength: LIMITS.MAX_RIBBON_TEXT,
      onInput: (ev) => {
        this.config = {
          ...this.config,
          ribbonText: (ev.target as HTMLInputElement).value.slice(0, LIMITS.MAX_RIBBON_TEXT),
        };
        this.syncEngine();
      },
    });

    const musicStrip = el('div', { className: 'option-strip' });
    for (const m of MUSIC_CATALOG) {
      musicStrip.appendChild(
        el('button', {
          className: `option-pill ${this.config.musicPreset === m.id ? 'is-active' : ''}`,
          type: 'button',
          title: m.mood,
          text: m.name,
          onClick: () => {
            this.config = { ...this.config, musicPreset: m.id };
            this.syncEngine();
            this.emitDialogue('MUSIC_CHANGED', 'happy');
            if (this.audioPreviewPlaying) {
              void this.audio.start(m.id);
              if (m.id === 'sessiz') this.audioPreviewPlaying = false;
            }
            this.renderActiveSheet();
          },
        }),
      );
    }

    const previewAudioBtn = el(
      'button',
      {
        className: 'btn btn-ghost btn-sm',
        type: 'button',
        disabled: this.config.musicPreset === 'sessiz',
        onClick: () => {
          if (this.audioPreviewPlaying) {
            this.audio.stop();
            this.audioPreviewPlaying = false;
          } else {
            void this.audio.start(this.config.musicPreset);
            this.audioPreviewPlaying = true;
          }
          this.renderActiveSheet();
        },
      },
      [
        createSvgIcon(this.audioPreviewPlaying ? ICONS.mute : ICONS.music, 13),
        this.audioPreviewPlaying ? 'Durdur' : 'Dinle',
      ],
    );

    const linkStatus = el('span', { className: 'input-hint' });
    const updateLinkFeedback = (val: string): void => {
      const trimmed = val.trim();
      if (!trimmed) {
        linkStatus.className = 'input-hint';
        linkStatus.textContent = 'İstersen YouTube veya Spotify parça linki ekle.';
        return;
      }
      const parsed = parseMusicLink(trimmed);
      if (parsed) {
        linkStatus.className = 'input-hint is-ok';
        linkStatus.textContent =
          parsed.provider === 'youtube' ? 'YouTube parçası bağlandı.' : 'Spotify parçası bağlandı.';
      } else {
        linkStatus.className = 'input-hint is-err';
        linkStatus.textContent = 'Geçerli bir youtube.com, youtu.be veya open.spotify.com/track linki gir.';
      }
    };
    updateLinkFeedback(this.config.musicLink);

    const musicLinkInput = el('input', {
      className: 'text-input',
      type: 'url',
      value: this.config.musicLink,
      placeholder: 'https://www.youtube.com/watch?v=...',
      maxLength: LIMITS.MAX_MUSIC_LINK_LENGTH,
      onInput: (ev) => {
        const val = (ev.target as HTMLInputElement).value;
        this.config = { ...this.config, musicLink: val.trim() };
        updateLinkFeedback(val);
        if (parseMusicLink(val)) {
          this.emitDialogue('MUSIC_LINK_ADDED', 'happy');
        }
        saveDraft(this.getPayload());
      },
    });

    this.sheetBodyEl.replaceChildren(
      el('div', { className: 'tray-row' }, [
        el('span', { className: 'tray-label', text: 'Tema' }),
        themeStrip,
      ]),
      el('div', { className: 'tray-row' }, [
        el('span', { className: 'tray-label', text: 'Sarım' }),
        wrapStrip,
      ]),
      el('div', { className: 'inline-row' }, [
        el('span', { className: 'tray-label', text: 'Kurdele' }),
        ribbonSwatches,
        ribbonInput,
      ]),
      el('div', { className: 'tray-row' }, [
        el('span', { className: 'tray-label', text: 'Parçacık' }),
        particleStrip,
      ]),
      el('div', { className: 'tray-row' }, [
        el('span', { className: 'tray-label', text: 'Melodi' }),
        musicStrip,
        previewAudioBtn,
      ]),
      el('div', { className: 'field-group' }, [musicLinkInput, linkStatus]),
    );
  }

  private renderNoteSheet(): void {
    const noteCount = el('span', { text: `${this.note.length}/${LIMITS.MAX_NOTE_LENGTH}` });

    const recipientInput = el('input', {
      className: 'text-input',
      type: 'text',
      value: this.recipientName,
      placeholder: 'Kime? (örn: Deniz)',
      maxLength: LIMITS.MAX_NAME_LENGTH,
      onInput: (ev) => {
        this.recipientName = (ev.target as HTMLInputElement).value.slice(0, LIMITS.MAX_NAME_LENGTH);
        saveDraft(this.getPayload());
      },
    });

    const senderInput = el('input', {
      className: 'text-input',
      type: 'text',
      value: this.senderName,
      placeholder: 'Kimden? (örn: Enes)',
      maxLength: LIMITS.MAX_NAME_LENGTH,
      onInput: (ev) => {
        this.senderName = (ev.target as HTMLInputElement).value.slice(0, LIMITS.MAX_NAME_LENGTH);
        saveDraft(this.getPayload());
      },
    });

    const noteArea = el('textarea', {
      className: 'text-area',
      value: this.note,
      placeholder: 'Buket açıldığında görünecek içten notunu yaz...',
      maxLength: LIMITS.MAX_NOTE_LENGTH,
      onInput: (ev) => {
        this.note = (ev.target as HTMLTextAreaElement).value.slice(0, LIMITS.MAX_NOTE_LENGTH);
        noteCount.textContent = `${this.note.length}/${LIMITS.MAX_NOTE_LENGTH}`;
        saveDraft(this.getPayload());
        if (this.note.length > 10) this.emitDialogue('NOTE_TYPED');
      },
    });

    const sealStrip = el('div', { className: 'option-strip' });
    for (const s of SEAL_CATALOG) {
      sealStrip.appendChild(
        el('button', {
          className: `option-pill ${this.config.seal.style === s.id ? 'is-active' : ''}`,
          type: 'button',
          text: s.name,
          onClick: () => {
            this.config = {
              ...this.config,
              seal: { ...this.config.seal, style: s.id },
            };
            saveDraft(this.getPayload());
            this.renderActiveSheet();
          },
        }),
      );
    }

    const monogramInput = el('input', {
      className: 'text-input',
      type: 'text',
      value: this.config.seal.monogram,
      placeholder: 'Baş harf (örn: ED)',
      maxLength: LIMITS.MAX_MONOGRAM_LENGTH,
      onInput: (ev) => {
        const inputEl = ev.target as HTMLInputElement;
        const clean = sanitizeMonogram(inputEl.value);
        if (inputEl.value !== clean) {
          inputEl.value = clean;
        }
        this.config = {
          ...this.config,
          seal: { style: 'monogram', monogram: clean },
        };
        saveDraft(this.getPayload());
      },
    });

    this.sheetBodyEl.replaceChildren(
      el('div', { className: 'note-grid' }, [recipientInput, senderInput]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label' }, [
          el('span', { text: 'Buket notu' }),
          noteCount,
        ]),
        noteArea,
      ]),
      el('div', { className: 'tray-row' }, [
        el('div', { className: 'inline-row' }, [
          el('span', { className: 'tray-label', text: 'Mühür' }),
          sealStrip,
          this.config.seal.style === 'monogram' ? monogramInput : null,
        ]),
        el('div', { className: 'inline-row' }, [
          el(
            'button',
            {
              className: 'btn btn-ghost btn-sm',
              type: 'button',
              onClick: () => this.exportImage('story'),
            },
            [createSvgIcon(ICONS.download, 13), '9:16 Story'],
          ),
          el(
            'button',
            {
              className: 'btn btn-ghost btn-sm',
              type: 'button',
              onClick: () => this.exportImage('square'),
            },
            [createSvgIcon(ICONS.download, 13), 'Kare PNG'],
          ),
        ]),
      ]),
    );
  }

  private addFlower(species: FlowerSpecies): void {
    if (this.config.flowers.length >= LIMITS.MAX_FLOWERS) {
      this.emitDialogue('BOUQUET_FULL', 'thinking');
      showToast(`En fazla ${LIMITS.MAX_FLOWERS} dal eklenebilir.`);
      return;
    }

    if (this.lastAddedSpecies === species) {
      this.repeatSpeciesCount += 1;
    } else {
      this.lastAddedSpecies = species;
      this.repeatSpeciesCount = 1;
    }

    const useColor =
      species === 'eucalyptus' && this.selectedColor === 'blush'
        ? 'emerald'
        : species === 'babysbreath' && this.selectedColor === 'crimson'
          ? 'ivory'
          : this.selectedColor;

    this.newlyAddedStemIndex = this.config.flowers.length;
    this.config = {
      ...this.config,
      flowers: [...this.config.flowers, { species, color: useColor }],
    };
    this.syncEngine();
    this.emitDialogue('FLOWER_ADDED', 'happy');
    this.renderActiveSheet();
  }

  private removeFlower(index: number): void {
    if (this.config.flowers.length <= 1) {
      this.emitDialogue('BOUQUET_EMPTY', 'thinking');
      showToast('Bukette en az 1 çiçek kalmalıdır.');
      return;
    }
    const next = this.config.flowers.filter((_, i) => i !== index);
    this.config = { ...this.config, flowers: next };
    this.syncEngine();
    this.emitDialogue('FLOWER_REMOVED', 'idle');
    this.renderActiveSheet();
  }

  private exportImage(format: 'story' | 'square'): void {
    const now = Date.now();
    if (now - this.lastExportAt < 1200) return;
    this.lastExportAt = now;

    const floriography = computeFloriography(this.config.flowers);
    const dataUrl = this.renderer.exportPosterDataUrl({
      format,
      note: this.note,
      recipientName: this.recipientName,
      senderName: this.senderName,
      floriographyHeadline: floriography.headline,
    });
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `buki-${format}.png`;
    a.click();
    showToast(format === 'story' ? '9:16 Story PNG indirildi.' : 'Kare PNG indirildi.');
  }

  private async handleShare(): Promise<void> {
    const now = Date.now();
    if (now - this.lastShareAt < 1200) return;
    this.lastShareAt = now;

    if (this.config.musicLink && !parseMusicLink(this.config.musicLink)) {
      this.setActiveSheet('atmosphere');
      showToast('Geçerli bir YouTube veya Spotify parça linki gir ya da alanı boş bırak.');
      return;
    }

    try {
      const result = await saveBouquetHybrid(this.getPayload());
      this.emitDialogue('SHARE_SUCCESS', 'happy');
      void this.loadStats();
      openShareModal({
        result,
        recipientName: this.recipientName,
        onOpenSurprise: () => this.options.onOpenUrl(result.url),
        onExportImage: (fmt) => this.exportImage(fmt),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Buket paylaşılırken bir hata oluştu.');
    }
  }
}

function loadDraft(): BouquetPayload {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BouquetPayload>;
      if (parsed.config && Array.isArray(parsed.config.flowers) && parsed.config.flowers.length > 0) {
        return {
          config: { ...createDefaultBouquetConfig(), ...parsed.config },
          note: typeof parsed.note === 'string' ? parsed.note : '',
          recipientName: typeof parsed.recipientName === 'string' ? parsed.recipientName : '',
          senderName: typeof parsed.senderName === 'string' ? parsed.senderName : '',
        };
      }
    }
  } catch {
    // ignore corrupt localStorage draft
  }

  return {
    config: createDefaultBouquetConfig(),
    note: '',
    recipientName: '',
    senderName: '',
  };
}

function saveDraft(payload: BouquetPayload): void {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore private browsing quota errors
  }
}
