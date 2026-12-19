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

const DRAFT_STORAGE_KEY = 'buki_workshop_draft_v1';

type StudioTab = 'flowers' | 'recipes' | 'decorate' | 'atmosphere' | 'note';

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
  private readonly options: WorkshopViewOptions;

  private config: BouquetConfig;
  private note = '';
  private recipientName = '';
  private senderName = '';

  private activeTab: StudioTab = 'flowers';
  private selectedColor: ColorKey = 'blush';
  private labelFont: LabelFont = 'handwriting';
  private interactionMode: InteractionMode = 'orbit';
  private brushSize = 1.15;
  private drawerCollapsed = false;
  private audioPreviewPlaying = false;
  private idleTimer: number | null = null;
  private lastAddedSpecies?: FlowerSpecies;
  private repeatSpeciesCount = 0;
  private lastShareAt = 0;
  private lastExportAt = 0;

  private readonly shell: HTMLElement;
  private readonly tabBody: HTMLElement;
  private readonly tabButtons = new Map<StudioTab, HTMLButtonElement>();
  private readonly drawBarHolder: HTMLElement;
  private readonly statsText: HTMLElement;
  private readonly panel: HTMLElement;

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
        if (this.activeTab === 'decorate') this.renderActiveTab();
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
    });
    this.renderer.replayGrowth(0.48);

    const initLine = this.dialogue.dispatch('INIT', this.buildDialogueContext()) ?? {
      ruleId: 'init',
      text: 'Hoş geldin! Koparmadan, sıfır atıkla harika bir buket hazırlayalım.',
      personaName: 'Usta Çiçekçi',
      personaBadge: 'Samimi Tezgâh',
    };
    this.bubble = new DialogueBubble(initLine, 'sokak', () => {
      this.renderer.emitCelebrationBurst();
      showToast(
        this.dialogue.getTone() === 'sokak'
          ? 'Çiçekçi el sallıyor: "Buyur canım, ne saralım?"'
          : 'Atölye çiçekçisi gülümseyerek selam veriyor.',
      );
    });

    // Top bar: multicolor playful brand + live eco stats + florist tone switcher
    this.statsText = el('span', { text: '0 çiçek koparıldı · 0 gr ambalaj' });
    const statsPill = el('div', { className: 'pill-badge' }, [
      el('span', { className: 'eco-dot' }),
      this.statsText,
    ]);

    const brandTitle = el('div', { className: 'brand-title' });
    brandTitle.appendChild(buildColorfulText('Buki', 'letters'));

    const toneSwitch = this.buildToneSwitch();
    const topbar = el('header', { className: 'workshop-topbar' }, [
      el('div', { className: 'brand-mark glass-panel' }, [
        createSvgIcon(ICONS.flower, 20),
        el('div', {}, [brandTitle, el('div', { className: 'brand-sub', text: '3B Dijital Çiçekçi' })]),
      ]),
      el('div', { className: 'topbar-right' }, [
        statsPill,
        toneSwitch,
        el(
          'button',
          {
            className: 'btn btn-sm',
            type: 'button',
            ariaLabel: 'Yasal bilgiler ve gizlilik',
            onClick: () => openLegalModal(),
          },
          [createSvgIcon(ICONS.shield, 13), 'Yasal'],
        ),
      ]),
    ]);

    this.drawBarHolder = el('div');
    const stageHud = el('div', { className: 'stage-hud' }, [
      this.drawBarHolder,
      this.bubble.element,
      el('div', { className: 'stage-footer-row' }, [
        el('div', {
          className: 'stage-hint',
          text: 'Buketi 3B döndürmek için sürükle · Yakınlaştırmak için kaydır · Piksel çiçekçiye tıkla',
        }),
      ]),
    ]);

    // Right / bottom studio panel
    const tabsSpec: Array<{ id: StudioTab; label: string }> = [
      { id: 'flowers', label: 'Çiçekler' },
      { id: 'recipes', label: 'Tarifler' },
      { id: 'decorate', label: 'Çiz & Süsle' },
      { id: 'atmosphere', label: 'Atmosfer' },
      { id: 'note', label: 'Not & Sar' },
    ];

    const tabsRow = el('nav', { className: 'studio-tabs', ariaLabel: 'Buket araçları' });
    for (const tab of tabsSpec) {
      const btn = el('button', {
        className: `studio-tab ${tab.id === this.activeTab ? 'is-active' : ''}`,
        type: 'button',
        text: tab.label,
        onClick: () => this.switchTab(tab.id),
      });
      this.tabButtons.set(tab.id, btn);
      tabsRow.appendChild(btn);
    }

    this.tabBody = el('div', { className: 'studio-body' });

    const collapseBtn = el('button', {
      className: 'btn btn-sm',
      type: 'button',
      text: 'Küçült',
      onClick: () => {
        this.drawerCollapsed = !this.drawerCollapsed;
        this.panel.classList.toggle('is-collapsed', this.drawerCollapsed);
        collapseBtn.textContent = this.drawerCollapsed ? 'Tezgâhı Aç' : 'Küçült';
      },
    });
    const drawerHandle = el('div', { className: 'studio-drawer-handle' }, [
      el('span', { text: 'Çiçekçi Tezgâhı' }),
      collapseBtn,
    ]);

    const footer = el('footer', { className: 'studio-footer' }, [
      el(
        'button',
        {
          className: 'btn',
          type: 'button',
          onClick: () => {
            this.emitDialogue('PREVIEW_OPENED', 'happy');
            this.audio.stop();
            this.options.onPreview(this.getPayload());
          },
        },
        [createSvgIcon(ICONS.eye, 15), 'Önizle'],
      ),
      el(
        'button',
        {
          className: 'btn btn-primary',
          type: 'button',
          onClick: () => void this.handleShare(),
        },
        [createLiquidOrb(ICONS.sparkle, 14), 'Buketi Sar & Paylaş'],
      ),
    ]);

    this.panel = el('section', { className: 'studio-panel glass-panel' }, [
      drawerHandle,
      tabsRow,
      this.tabBody,
      footer,
    ]);

    this.shell = el('div', { className: 'workshop-shell' }, [topbar, stageHud, this.panel]);
    options.container.appendChild(this.shell);

    this.renderActiveTab();
    this.renderDrawFloatingBar();
    this.loadStats();
    this.resetIdleTimer();
  }

  public destroy(): void {
    if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
    this.audio.destroy();
    this.bubble.destroy();
    this.renderer.destroy();
    this.shell.remove();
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
      this.statsText.textContent = `${stats.totalFlowersSaved.toLocaleString('tr-TR')} gerçek çiçek kurtuldu · 0 atık`;
    }
  }

  private buildToneSwitch(): HTMLElement {
    const tones: Array<{ id: FloristTone; label: string }> = [
      { id: 'sokak', label: 'Samimi Tezgâh' },
      { id: 'butik', label: 'Kibar Butik' },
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

  private switchTab(tab: StudioTab): void {
    this.activeTab = tab;
    this.tabButtons.forEach((btn, id) => {
      btn.classList.toggle('is-active', id === tab);
    });
    if (tab !== 'decorate' && this.interactionMode === 'draw') {
      this.setMode('orbit');
    }
    this.renderActiveTab();
  }

  private setMode(mode: InteractionMode): void {
    this.interactionMode = mode;
    this.renderer.setInteractionMode(mode);
    this.renderer.setBrush(this.selectedColor, this.brushSize);
    this.renderDrawFloatingBar();
    if (this.activeTab === 'decorate') {
      this.renderActiveTab();
    }
  }

  private renderDrawFloatingBar(): void {
    this.drawBarHolder.replaceChildren();
    if (this.interactionMode !== 'draw') return;

    const bar = el('div', { className: 'draw-floating-bar glass-panel' }, [
      el('span', { className: 'dialogue-tag', text: 'Işıklı Kalem Açık' }),
      ...COLOR_CATALOG.slice(0, 6).map((c) => {
        const sw = el('button', {
          className: `swatch-btn ${this.selectedColor === c.id ? 'is-active' : ''}`,
          type: 'button',
          title: c.name,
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
        className: 'btn btn-sm',
        type: 'button',
        text: 'Geri Al',
        onClick: () => {
          if (this.config.drawings.length === 0) return;
          this.config = { ...this.config, drawings: this.config.drawings.slice(0, -1) };
          this.syncEngine();
          if (this.activeTab === 'decorate') this.renderActiveTab();
        },
      }),
      el(
        'button',
        {
          className: 'btn btn-sm btn-primary',
          type: 'button',
          onClick: () => this.setMode('orbit'),
        },
        [createLiquidOrb(ICONS.pen, 11), 'Bitir'],
      ),
    ]);

    this.drawBarHolder.appendChild(bar);
  }

  private renderActiveTab(): void {
    if (this.activeTab === 'flowers') {
      this.renderFlowersTab();
    } else if (this.activeTab === 'recipes') {
      this.renderRecipesTab();
    } else if (this.activeTab === 'decorate') {
      this.renderDecorateTab();
    } else if (this.activeTab === 'atmosphere') {
      this.renderAtmosphereTab();
    } else {
      this.renderNoteTab();
    }
  }

  private renderFlowersTab(): void {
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
          this.renderFlowersTab();
        },
      });
      btn.style.background = c.swatch;
      swatchRow.appendChild(btn);
    }

    const heroGrid = el('div', { className: 'species-grid' });
    const fillerGrid = el('div', { className: 'species-grid' });

    for (const sp of SPECIES_CATALOG) {
      const card = el(
        'button',
        {
          className: 'species-card',
          type: 'button',
          onClick: () => this.addFlower(sp.id),
        },
        [
          el('div', { className: 'species-card-top' }, [
            el('span', { text: sp.name }),
            el('span', { className: 'species-plus', text: '+1' }),
          ]),
          el('span', { className: 'species-meaning', text: sp.shortTag }),
        ],
      );
      if (sp.role === 'filler') fillerGrid.appendChild(card);
      else heroGrid.appendChild(card);
    }

    const stemList = el('div', { className: 'stem-list' });
    this.config.flowers.forEach((stem, idx) => {
      const dot = el('span', { className: 'stem-dot' });
      dot.style.background = COLOR_MAP[stem.color].swatch;

      const chip = el('div', { className: 'stem-chip' }, [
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
              this.renderFlowersTab();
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
      ]);
      stemList.appendChild(chip);
    });

    const shuffleBtn = el(
      'button',
      {
        className: 'btn btn-sm',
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
      [createSvgIcon(ICONS.refresh, 13), 'Dizilimi Yenile'],
    );

    const florTitle = el('div', { className: 'floriography-title' });
    florTitle.appendChild(buildColorfulText(floriography.headline, 'words'));

    this.tabBody.replaceChildren(
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: `Dal Rengi (${COLOR_MAP[this.selectedColor].name})` }),
          el('span', { text: 'Yeni veya mevcut dala uygula' }),
        ]),
        swatchRow,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Ana Çiçekler (8 Tür)' }),
          el('span', { text: `${this.config.flowers.length}/${LIMITS.MAX_FLOWERS} dal` }),
        ]),
        heroGrid,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Dolgu & Yeşillik (2 Tür)' }),
        ]),
        fillerGrid,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Buketteki Dallar' }),
          shuffleBtn,
        ]),
        stemList,
      ]),
      el('div', { className: 'floriography-box' }, [
        el('div', { className: 'floriography-label', text: 'Çiçeklerin Dili' }),
        florTitle,
      ]),
    );
  }

  private renderRecipesTab(): void {
    const list = el('div', { className: 'recipe-list' });
    for (const recipe of BOUQUET_RECIPES) {
      const card = el(
        'button',
        {
          className: 'recipe-card',
          type: 'button',
          onClick: () => {
            this.config = {
              ...this.config,
              ...recipe.config,
              flowers: recipe.config.flowers.map((f) => ({ ...f })),
              seal: { ...recipe.config.seal },
              seed: Math.floor(Math.random() * 9_000_000) + 1000,
            };
            if (!this.note.trim()) {
              this.note = recipe.sampleNote;
            }
            this.syncEngine();
            this.renderer.replayGrowth(0.45);
            this.emitDialogue('RECIPE_APPLIED', 'happy');
            showToast(`"${recipe.name}" tarifi tezgâha alındı!`);
          },
        },
        [
          el('div', {}, [
            el('div', { className: 'recipe-name', text: recipe.name }),
            el('div', { className: 'recipe-sub', text: recipe.subtitle }),
          ]),
          el('span', { className: 'species-plus', text: 'Uygula →' }),
        ],
      );
      list.appendChild(card);
    }

    this.tabBody.replaceChildren(
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Hazır Çiçekçi Tarifleri' }),
          el('span', { text: 'Tek tıkla başla' }),
        ]),
        list,
      ]),
      el('p', {
        className: 'input-hint',
        text: 'Bir tarif seçtikten sonra çiçek ekleyip çıkarabilir, renkleri ve notu dilediğin gibi değiştirebilirsin.',
      }),
    );
  }

  private renderDecorateTab(): void {
    const modeRow = el('div', { className: 'option-grid-3' }, [
      el('button', {
        className: `option-pill ${this.interactionMode === 'orbit' ? 'is-active' : ''}`,
        type: 'button',
        text: '3B Döndür',
        onClick: () => this.setMode('orbit'),
      }),
      el('button', {
        className: `option-pill ${this.interactionMode === 'draw' ? 'is-active' : ''}`,
        type: 'button',
        text: 'Işıklı Çizim',
        onClick: () => this.setMode('draw'),
      }),
      el('button', {
        className: `option-pill ${this.interactionMode === 'arrange' ? 'is-active' : ''}`,
        type: 'button',
        text: 'Süs Taşı',
        onClick: () => this.setMode('arrange'),
      }),
    ]);

    const swatchRow = el('div', { className: 'swatch-row' });
    for (const c of COLOR_CATALOG) {
      const btn = el('button', {
        className: `swatch-btn ${this.selectedColor === c.id ? 'is-active' : ''}`,
        type: 'button',
        title: c.name,
        onClick: () => {
          this.selectedColor = c.id;
          this.renderer.setBrush(c.id, this.brushSize);
          this.renderDrawFloatingBar();
          this.renderDecorateTab();
        },
      });
      btn.style.background = c.swatch;
      swatchRow.appendChild(btn);
    }

    const drawingControls = el('div', { className: 'inline-row' }, [
      el('button', {
        className: `btn btn-sm ${this.brushSize <= 0.95 ? 'btn-primary' : ''}`,
        type: 'button',
        text: 'İnce',
        onClick: () => {
          this.brushSize = 0.85;
          this.renderer.setBrush(this.selectedColor, this.brushSize);
          this.renderDecorateTab();
        },
      }),
      el('button', {
        className: `btn btn-sm ${this.brushSize > 0.95 && this.brushSize < 1.45 ? 'btn-primary' : ''}`,
        type: 'button',
        text: 'Orta',
        onClick: () => {
          this.brushSize = 1.2;
          this.renderer.setBrush(this.selectedColor, this.brushSize);
          this.renderDecorateTab();
        },
      }),
      el('button', {
        className: `btn btn-sm ${this.brushSize >= 1.45 ? 'btn-primary' : ''}`,
        type: 'button',
        text: 'Parlak',
        onClick: () => {
          this.brushSize = 1.65;
          this.renderer.setBrush(this.selectedColor, this.brushSize);
          this.renderDecorateTab();
        },
      }),
      el('button', {
        className: 'btn btn-sm',
        type: 'button',
        text: `Temizle (${this.config.drawings.length})`,
        disabled: this.config.drawings.length === 0,
        onClick: () => {
          this.config = { ...this.config, drawings: [] };
          this.syncEngine();
          this.renderDecorateTab();
        },
      }),
    ]);

    const charmGrid = el('div', { className: 'option-grid-3' });
    for (const ch of CHARM_CATALOG) {
      charmGrid.appendChild(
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
            const y = Math.round((-0.25 + Math.sin(angle) * 0.34) * 100) / 100;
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
            this.renderDecorateTab();
          },
        }),
      );
    }

    const activeCharmsRow = el('div', { className: 'stem-list' });
    this.config.charms.forEach((charm) => {
      const label = CHARM_CATALOG.find((c) => c.id === charm.kind)?.name ?? charm.kind;
      activeCharmsRow.appendChild(
        el('div', { className: 'stem-chip' }, [
          el('span', { text: label }),
          el('button', {
            className: 'stem-remove',
            type: 'button',
            text: '×',
            onClick: () => {
              this.config = {
                ...this.config,
                charms: this.config.charms.filter((c) => c.id !== charm.id),
              };
              this.syncEngine();
              this.renderDecorateTab();
            },
          }),
        ]),
      );
    });

    const labelInput = el('input', {
      className: 'text-input',
      type: 'text',
      placeholder: 'Örn: Senin için, 19.12.2026...',
      maxLength: LIMITS.MAX_LABEL_LENGTH,
    });

    const addLabel = (): void => {
      const text = labelInput.value.trim().slice(0, LIMITS.MAX_LABEL_LENGTH);
      if (!text) return;
      if (this.config.labels.length >= LIMITS.MAX_LABELS) {
        showToast(`En fazla ${LIMITS.MAX_LABELS} yazı etiketi ekleyebilirsin.`);
        return;
      }
      const offsetY = -0.52 + this.config.labels.length * 0.18;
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
            y: Math.min(0.65, offsetY),
          },
        ],
      };
      labelInput.value = '';
      this.syncEngine();
      this.emitDialogue('LABEL_ADDED', 'happy');
      this.renderDecorateTab();
    };

    const fontRow = el('div', { className: 'option-grid-3' });
    for (const f of LABEL_FONT_CATALOG) {
      fontRow.appendChild(
        el('button', {
          className: `option-pill ${this.labelFont === f.id ? 'is-active' : ''}`,
          type: 'button',
          text: f.name,
          onClick: () => {
            this.labelFont = f.id;
            this.renderDecorateTab();
          },
        }),
      );
    }

    const activeLabelsRow = el('div', { className: 'stem-list' });
    this.config.labels.forEach((lbl) => {
      activeLabelsRow.appendChild(
        el('div', { className: 'stem-chip' }, [
          el('span', { text: `"${lbl.text}"` }),
          el('button', {
            className: 'stem-remove',
            type: 'button',
            text: '×',
            onClick: () => {
              this.config = {
                ...this.config,
                labels: this.config.labels.filter((l) => l.id !== lbl.id),
              };
              this.syncEngine();
              this.renderDecorateTab();
            },
          }),
        ]),
      );
    });

    this.tabBody.replaceChildren(
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Tuval Modu' }),
          el('span', { text: 'Çizim için "Işıklı Çizim" seç' }),
        ]),
        modeRow,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [el('span', { text: 'Çizim & Süs Rengi' })]),
        swatchRow,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Işıklı Fırça Kalınlığı' }),
        ]),
        drawingControls,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: '3B Nokta-Çizgi Süsler (Sürüklenebilir)' }),
          el('span', { text: `${this.config.charms.length}/${LIMITS.MAX_CHARMS}` }),
        ]),
        charmGrid,
        activeCharmsRow.childElementCount > 0 ? activeCharmsRow : null,
      ]),
      el('div', { className: 'field-group' }, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Buket Üstü Yazı Etiketi' }),
          el('span', { text: `${this.config.labels.length}/${LIMITS.MAX_LABELS}` }),
        ]),
        fontRow,
        el('div', { className: 'inline-row' }, [
          labelInput,
          el(
            'button',
            {
              className: 'btn btn-primary btn-sm',
              type: 'button',
              onClick: addLabel,
            },
            [createLiquidOrb(ICONS.sparkle, 11), 'Ekle'],
          ),
        ]),
        activeLabelsRow.childElementCount > 0 ? activeLabelsRow : null,
      ]),
    );
  }

  private renderAtmosphereTab(): void {
    const themeGrid = el('div', { className: 'option-grid' });
    for (const th of THEME_CATALOG) {
      themeGrid.appendChild(
        el('button', {
          className: `option-pill ${this.config.theme === th.id ? 'is-active' : ''}`,
          type: 'button',
          text: th.name,
          onClick: () => {
            this.config = { ...this.config, theme: th.id };
            this.syncEngine();
            this.emitDialogue('THEME_CHANGED', 'happy');
            this.renderAtmosphereTab();
          },
        }),
      );
    }

    const wrapGrid = el('div', { className: 'option-grid' });
    for (const wr of WRAP_CATALOG) {
      wrapGrid.appendChild(
        el('button', {
          className: `option-pill ${this.config.wrap === wr.id ? 'is-active' : ''}`,
          type: 'button',
          text: wr.name,
          onClick: () => {
            this.config = { ...this.config, wrap: wr.id };
            this.syncEngine();
            this.emitDialogue('WRAP_CHANGED', 'happy');
            this.renderAtmosphereTab();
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
        onClick: () => {
          this.config = { ...this.config, ribbonColor: c.id };
          this.syncEngine();
          this.renderAtmosphereTab();
        },
      });
      sw.style.background = c.swatch;
      ribbonSwatches.appendChild(sw);
    }

    const ribbonInput = el('input', {
      className: 'text-input',
      type: 'text',
      value: this.config.ribbonText,
      placeholder: 'Örn: Solmasın diye',
      maxLength: LIMITS.MAX_RIBBON_TEXT,
      onInput: (ev) => {
        this.config = {
          ...this.config,
          ribbonText: (ev.target as HTMLInputElement).value.slice(0, LIMITS.MAX_RIBBON_TEXT),
        };
        this.syncEngine();
      },
    });

    const particleGrid = el('div', { className: 'option-grid-3' });
    for (const pt of PARTICLE_CATALOG) {
      particleGrid.appendChild(
        el('button', {
          className: `option-pill ${this.config.particles === pt.id ? 'is-active' : ''}`,
          type: 'button',
          text: pt.name,
          onClick: () => {
            this.config = { ...this.config, particles: pt.id };
            this.syncEngine();
            this.renderAtmosphereTab();
          },
        }),
      );
    }

    const musicGrid = el('div', { className: 'option-grid' });
    for (const m of MUSIC_CATALOG) {
      musicGrid.appendChild(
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
            this.renderAtmosphereTab();
          },
        }),
      );
    }

    const previewAudioBtn = el(
      'button',
      {
        className: 'btn btn-sm',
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
          this.renderAtmosphereTab();
        },
      },
      [
        createSvgIcon(this.audioPreviewPlaying ? ICONS.mute : ICONS.music, 13),
        this.audioPreviewPlaying ? 'Durdur' : 'Melodiyi Dinle',
      ],
    );

    const linkStatus = el('span', { className: 'input-hint' });
    const updateLinkFeedback = (val: string): void => {
      const trimmed = val.trim();
      if (!trimmed) {
        linkStatus.className = 'input-hint';
        linkStatus.textContent = 'Opsiyonel: YouTube, YouTube Music veya Spotify parça linki yapıştır.';
        return;
      }
      const parsed = parseMusicLink(trimmed);
      if (parsed) {
        linkStatus.className = 'input-hint is-ok';
        linkStatus.textContent =
          parsed.provider === 'youtube'
            ? '✓ YouTube parçası bağlandı (alıcı onaylarsa gömülü oynatıcı açılır).'
            : '✓ Spotify parçası bağlandı.';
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

    this.tabBody.replaceChildren(
      el('div', {}, [
        el('div', { className: 'section-heading' }, [el('span', { text: 'Görsel Tema' })]),
        themeGrid,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [el('span', { text: 'Buket Sarımı' })]),
        wrapGrid,
      ]),
      el('div', { className: 'field-group' }, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Kurdele Rengi & Etiketi' }),
        ]),
        ribbonSwatches,
        ribbonInput,
      ]),
      el('div', {}, [
        el('div', { className: 'section-heading' }, [el('span', { text: 'Parçacık Atmosferi' })]),
        particleGrid,
      ]),
      el('div', { className: 'field-group' }, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Dahili Prosedürel Müzik' }),
          previewAudioBtn,
        ]),
        musicGrid,
      ]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', text: 'YouTube / Spotify Şarkı Linki' }),
        musicLinkInput,
        linkStatus,
      ]),
    );
  }

  private renderNoteTab(): void {
    const noteCount = el('span', { text: `${this.note.length}/${LIMITS.MAX_NOTE_LENGTH}` });

    const recipientInput = el('input', {
      className: 'text-input',
      type: 'text',
      value: this.recipientName,
      placeholder: 'Örn: Deniz (opsiyonel)',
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
      placeholder: 'Örn: Enes (opsiyonel)',
      maxLength: LIMITS.MAX_NAME_LENGTH,
      onInput: (ev) => {
        this.senderName = (ev.target as HTMLInputElement).value.slice(0, LIMITS.MAX_NAME_LENGTH);
        saveDraft(this.getPayload());
      },
    });

    const noteArea = el('textarea', {
      className: 'text-area',
      value: this.note,
      placeholder: 'Alıcının buketi açtığında okuyacağı içten notunu buraya yaz...',
      maxLength: LIMITS.MAX_NOTE_LENGTH,
      onInput: (ev) => {
        this.note = (ev.target as HTMLTextAreaElement).value.slice(0, LIMITS.MAX_NOTE_LENGTH);
        noteCount.textContent = `${this.note.length}/${LIMITS.MAX_NOTE_LENGTH}`;
        saveDraft(this.getPayload());
        if (this.note.length > 10) this.emitDialogue('NOTE_TYPED');
      },
    });

    const sealGrid = el('div', { className: 'option-grid-3' });
    for (const s of SEAL_CATALOG) {
      sealGrid.appendChild(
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
            this.renderNoteTab();
          },
        }),
      );
    }

    const monogramInput = el('input', {
      className: 'text-input',
      type: 'text',
      value: this.config.seal.monogram,
      placeholder: 'Baş harfler (örn: ED)',
      maxLength: LIMITS.MAX_MONOGRAM_LENGTH,
      onInput: (ev) => {
        const clean = sanitizeMonogram((ev.target as HTMLInputElement).value);
        this.config = {
          ...this.config,
          seal: { style: 'monogram', monogram: clean },
        };
        saveDraft(this.getPayload());
      },
    });

    this.tabBody.replaceChildren(
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', text: 'Kime Hazırlanıyor?' }),
        recipientInput,
      ]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', text: 'Gönderen Adı' }),
        senderInput,
      ]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label' }, [
          el('span', { text: 'Buket Notu' }),
          noteCount,
        ]),
        noteArea,
      ]),
      el('div', { className: 'field-group' }, [
        el('div', { className: 'section-heading' }, [
          el('span', { text: 'Açılış Zarfı Balmumu Mührü' }),
        ]),
        sealGrid,
        this.config.seal.style === 'monogram' ? monogramInput : null,
      ]),
      el('div', { className: 'field-group' }, [
        el('div', { className: 'section-heading' }, [el('span', { text: 'Hatıra Kartı İndir' })]),
        el('div', { className: 'inline-row' }, [
          el(
            'button',
            {
              className: 'btn btn-sm',
              type: 'button',
              onClick: () => this.exportImage('story'),
            },
            [createSvgIcon(ICONS.download, 14), '9:16 Story PNG'],
          ),
          el(
            'button',
            {
              className: 'btn btn-sm',
              type: 'button',
              onClick: () => this.exportImage('square'),
            },
            [createSvgIcon(ICONS.download, 14), '1:1 Kare PNG'],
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

    this.config = {
      ...this.config,
      flowers: [...this.config.flowers, { species, color: useColor }],
    };
    this.syncEngine();
    this.emitDialogue('FLOWER_ADDED', 'happy');
    this.renderFlowersTab();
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
    this.renderFlowersTab();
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
    showToast(format === 'story' ? '9:16 Story PNG indirildi!' : '1:1 Kare PNG indirildi!');
  }

  private async handleShare(): Promise<void> {
    const now = Date.now();
    if (now - this.lastShareAt < 1200) return;
    this.lastShareAt = now;

    if (this.config.musicLink && !parseMusicLink(this.config.musicLink)) {
      this.switchTab('atmosphere');
      showToast('Lütfen geçerli bir YouTube veya Spotify parça linki gir veya alanı boş bırak.');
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
