import type { FloristTone, ThemeId } from '../shared/types';

export type FloristMood = 'idle' | 'talking' | 'happy' | 'thinking';

interface ThemeBackdrop {
  bgTop: string;
  bgBottom: string;
  starA: string;
  starB: string;
  starDim: string;
  isLight: boolean;
}

const THEME_BACKDROPS: Readonly<Record<ThemeId, ThemeBackdrop>> = {
  night: {
    bgTop: '#242D49',
    bgBottom: '#192138',
    starA: '#FFE8A3',
    starB: '#FF9EC1',
    starDim: '#8FA2CE',
    isLight: false,
  },
  paper: {
    bgTop: '#F7E7C2',
    bgBottom: '#ECD7A5',
    starA: '#E87E52',
    starB: '#6BA7D6',
    starDim: '#C9AD75',
    isLight: true,
  },
  aurora: {
    bgTop: '#163150',
    bgBottom: '#0F243C',
    starA: '#8BE5FF',
    starB: '#C7FFF0',
    starDim: '#5B88B2',
    isLight: false,
  },
  velvet: {
    bgTop: '#381B2E',
    bgBottom: '#26111F',
    starA: '#FFD0E0',
    starB: '#FFE499',
    starDim: '#9A6384',
    isLight: false,
  },
};

interface PixelParticle {
  x: number;
  y: number;
  vy: number;
  life: number;
  kind: 'heart' | 'sparkle';
}

interface TonePalette {
  bgTop: string;
  bgBottom: string;
  hatMain: string;
  hatShade: string;
  hatAccent: string;
  hair: string;
  skin: string;
  skinShade: string;
  cheek: string;
  eye: string;
  mouth: string;
  shirt: string;
  apron: string;
  apronShade: string;
  stall: string;
  stallTop: string;
  glasses?: string;
}

const PALETTES: Readonly<Record<FloristTone, TonePalette>> = {
  sokak: {
    bgTop: '#1E2538',
    bgBottom: '#131724',
    hatMain: '#E86A58',
    hatShade: '#B64638',
    hatAccent: '#FFE082',
    hair: '#3A2622',
    skin: '#F3C5A2',
    skinShade: '#D79E79',
    cheek: '#F28B82',
    eye: '#1E1A24',
    mouth: '#A63A43',
    shirt: '#FFF6E8',
    apron: '#E8A53A',
    apronShade: '#BF7F22',
    stall: '#7C4F32',
    stallTop: '#A46D46',
  },
  butik: {
    bgTop: '#19292B',
    bgBottom: '#111B1D',
    hatMain: '#5C8D76',
    hatShade: '#3E6755',
    hatAccent: '#F3D27A',
    hair: '#2E2326',
    skin: '#F6CFB4',
    skinShade: '#D8A98B',
    cheek: '#F09CA8',
    eye: '#1D1D26',
    mouth: '#9B4251',
    shirt: '#F8F4EC',
    apron: '#3D6B59',
    apronShade: '#2A4E40',
    stall: '#6A5B4D',
    stallTop: '#8F7B68',
    glasses: '#F3D27A',
  },
};

// 24x24 base portrait pixel map (characters map to semantic palette tokens)
// Legend:
// . = transparent
// H = hatMain, h = hatShade, A = hatAccent (hair flower / pin)
// K = hair
// S = skin, s = skinShade, C = cheek
// W = shirt, P = apron, p = apronShade
// T = stallTop, t = stall
const BASE_SPRITE: readonly string[] = [
  '........................',
  '........HHHHHHHH........',
  '......HHHHHHHHHHHH......',
  '.....HHHAAHHHHHHHHh.....',
  '.....HHhAAhHHHHHHhh.....',
  '....KKhhhhhhhhhhhhKK....',
  '....KKKSSSSSSSSSSKKK....',
  '....KKSSSSSSSSSSSSKK....',
  '....KKSSSSSSSSSSSSKK....',
  '....KKSSSSSSSSSSSSKK....',
  '....KKSCSsSSSSsSCSKK....',
  '.....KSSSSSSSSSSSSK.....',
  '......KsSSSSSSSSsK......',
  '........ssSSSSss........',
  '......WWWWPPPPWWWW......',
  '.....WWWWPPPPPPWWWW.....',
  '....WWWWPPpPPpPPWWWW....',
  '....SSWWPPPPPPPPWWSS....',
  '....SSWWPPPPPPPPWWSS....',
  'TTTTTTTTTTTTTTTTTTTTTTTT',
  'tttttttttttttttttttttttt',
  'tttttttttttttttttttttttt',
  'tttttttttttttttttttttttt',
  'tttttttttttttttttttttttt',
];

export const PIXEL_GRID_SIZE = 24;

export function getBaseSpriteDimensions(): { width: number; height: number } {
  return { width: BASE_SPRITE[0]?.length ?? 0, height: BASE_SPRITE.length };
}

/**
 * 100% original procedural 24x24 animated pixel-art florist sprite.
 * Syncs mouth animation to dialogue typing, blinks naturally, waves hand,
 * and emits pixel hearts/sparkles on joyful bouquet actions.
 */
export class PixelFloristCanvas {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private tone: FloristTone;
  private theme: ThemeId;
  private mood: FloristMood = 'idle';
  private moodResetTimer: number | null = null;
  private rafId = 0;
  private elapsed = 0;
  private lastTs = 0;
  private particles: PixelParticle[] = [];
  private readonly reducedMotion: boolean;

  constructor(initialTone: FloristTone = 'sokak', onPoke?: () => void, initialTheme: ThemeId = 'night') {
    this.tone = initialTone;
    this.theme = initialTheme;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.canvas = document.createElement('canvas');
    this.canvas.width = PIXEL_GRID_SIZE;
    this.canvas.height = PIXEL_GRID_SIZE;
    this.canvas.className = 'pixel-florist-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Hareketli piksel çiçekçi karakteri');

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('PixelFloristCanvas 2D bağlamı oluşturulamadı.');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;

    if (onPoke) {
      this.canvas.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.triggerHappy();
        onPoke();
      });
    }

    this.drawFrame();
    if (!this.reducedMotion) {
      this.lastTs = performance.now();
      const tick = (now: number): void => {
        this.rafId = requestAnimationFrame(tick);
        if (document.hidden) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
        this.lastTs = now;
        this.elapsed += dt;
        this.stepParticles(dt);
        this.drawFrame();
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  public setTone(tone: FloristTone): void {
    this.tone = tone;
    this.triggerHappy();
    this.drawFrame();
  }

  public setTheme(theme: ThemeId): void {
    this.theme = theme;
    this.drawFrame();
  }

  public setMood(mood: FloristMood, durationMs?: number): void {
    this.mood = mood;
    if (this.moodResetTimer !== null) {
      window.clearTimeout(this.moodResetTimer);
      this.moodResetTimer = null;
    }
    if (mood === 'happy') {
      this.spawnJoyParticles();
    }
    if (durationMs && durationMs > 0) {
      this.moodResetTimer = window.setTimeout(() => {
        this.mood = 'idle';
        this.moodResetTimer = null;
        this.drawFrame();
      }, durationMs);
    }
    this.drawFrame();
  }

  public triggerHappy(): void {
    this.setMood('happy', 1900);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    if (this.moodResetTimer !== null) window.clearTimeout(this.moodResetTimer);
  }

  private spawnJoyParticles(): void {
    this.particles.push(
      { x: 4, y: 12, vy: -5.5, life: 1.2, kind: 'heart' },
      { x: 19, y: 11, vy: -6.2, life: 1.1, kind: 'sparkle' },
      { x: 17, y: 7, vy: -4.8, life: 1.0, kind: 'heart' },
    );
    if (this.particles.length > 9) {
      this.particles.splice(0, this.particles.length - 9);
    }
  }

  private stepParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    const pal = PALETTES[this.tone];
    const backdrop = THEME_BACKDROPS[this.theme];

    // Theme-harmonized conservatory sky inside pixel portrait frame
    ctx.fillStyle = backdrop.bgTop;
    ctx.fillRect(0, 0, PIXEL_GRID_SIZE, 14);
    ctx.fillStyle = backdrop.bgBottom;
    ctx.fillRect(0, 14, PIXEL_GRID_SIZE, 10);

    // Subtle twinkling stars (dark themes) or sunlit petals (paper theme)
    const twinkle = Math.floor(this.elapsed * 2) % 2 === 0;
    this.px(2, 2, twinkle ? backdrop.starA : backdrop.starDim);
    this.px(21, 3, !twinkle ? backdrop.starB : backdrop.starDim);
    this.px(20, 9, twinkle ? backdrop.starA : backdrop.starDim);
    if (backdrop.isLight) {
      this.px(3, 8, !twinkle ? '#F3A69E' : '#E7CA8E');
    }

    // Vertical bounce offset (idle breathing / joyful hop)
    const bounce =
      this.mood === 'happy'
        ? Math.floor(this.elapsed * 8) % 2 === 0
          ? -1
          : 0
        : Math.floor(this.elapsed * 1.6) % 2 === 0
          ? 0
          : 1;

    // Draw base pixel florist character + wooden stall counter
    for (let y = 0; y < PIXEL_GRID_SIZE; y++) {
      const row = BASE_SPRITE[y]!;
      const isStall = y >= 19;
      const drawY = isStall ? y : y + bounce;
      if (drawY < 0 || drawY >= PIXEL_GRID_SIZE) continue;

      for (let x = 0; x < PIXEL_GRID_SIZE; x++) {
        const ch = row[x]!;
        if (ch === '.') continue;
        const col = this.resolveToken(ch, pal);
        if (col) this.px(x, drawY, col);
      }
    }

    // Animated waving hand when talking or celebrating
    if (this.mood === 'talking' || this.mood === 'happy') {
      const waveUp = Math.floor(this.elapsed * 7) % 2 === 0;
      const handY = (waveUp ? 14 : 15) + bounce;
      this.px(3, handY, pal.skin);
      this.px(3, handY + 1, pal.skin);
      this.px(2, handY, pal.skin);
      // Tiny tulip held in waving hand!
      this.px(2, handY - 1, '#58C496');
      this.px(2, handY - 2, '#FF7AA8');
      this.px(1, handY - 2, '#FF9EC1');
      this.px(3, handY - 2, '#FF9EC1');
    }

    // Eyes (blinking in idle, happy ^ ^ arcs in happy, glasses in butik mode)
    const eyeY = 9 + bounce;
    const isBlinking = !this.reducedMotion && this.mood === 'idle' && this.elapsed % 3.4 > 3.24;

    if (this.mood === 'happy') {
      // Joyful ^ ^ curved eyes
      this.px(8, eyeY, pal.eye);
      this.px(9, eyeY - 1, pal.eye);
      this.px(10, eyeY, pal.eye);
      this.px(13, eyeY, pal.eye);
      this.px(14, eyeY - 1, pal.eye);
      this.px(15, eyeY, pal.eye);
    } else if (isBlinking) {
      this.px(8, eyeY, pal.eye);
      this.px(9, eyeY, pal.eye);
      this.px(14, eyeY, pal.eye);
      this.px(15, eyeY, pal.eye);
    } else {
      this.px(8, eyeY, pal.eye);
      this.px(9, eyeY, pal.eye);
      this.px(8, eyeY - 1, '#FFFFFF'); // crisp pixel eye highlight
      this.px(14, eyeY, pal.eye);
      this.px(15, eyeY, pal.eye);
      this.px(14, eyeY - 1, '#FFFFFF');
    }

    // Boutique round golden glasses
    if (pal.glasses) {
      this.px(7, eyeY, pal.glasses);
      this.px(10, eyeY, pal.glasses);
      this.px(11, eyeY, pal.glasses);
      this.px(12, eyeY, pal.glasses);
      this.px(13, eyeY, pal.glasses);
      this.px(16, eyeY, pal.glasses);
    }

    // Animated Mouth synced to mood/talking
    const mouthY = 12 + bounce;
    if (this.mood === 'talking') {
      const talkFrame = Math.floor(this.elapsed * 9) % 3;
      if (talkFrame === 0) {
        this.px(11, mouthY, pal.mouth);
        this.px(12, mouthY, pal.mouth);
      } else if (talkFrame === 1) {
        this.px(10, mouthY, pal.mouth);
        this.px(11, mouthY, pal.mouth);
        this.px(12, mouthY, pal.mouth);
        this.px(13, mouthY, pal.mouth);
        this.px(11, mouthY + 1, '#FFCAD4');
        this.px(12, mouthY + 1, '#FFCAD4');
      } else {
        this.px(11, mouthY, pal.mouth);
        this.px(12, mouthY, pal.mouth);
        this.px(11, mouthY - 1, pal.skinShade);
      }
    } else if (this.mood === 'happy') {
      this.px(10, mouthY - 1, pal.mouth);
      this.px(11, mouthY, pal.mouth);
      this.px(12, mouthY, pal.mouth);
      this.px(13, mouthY - 1, pal.mouth);
    } else if (this.mood === 'thinking') {
      this.px(11, mouthY, pal.mouth);
      this.px(12, mouthY, pal.mouth);
      // Floating pixel '?' accent
      this.px(20, 4, '#FFE082');
      this.px(21, 5, '#FFE082');
      this.px(20, 6, '#FFE082');
      this.px(20, 8, '#FFE082');
    } else {
      // Gentle warm smile
      this.px(10, mouthY, pal.mouth);
      this.px(11, mouthY, pal.mouth);
      this.px(12, mouthY, pal.mouth);
      this.px(13, mouthY, pal.mouth);
    }

    // Tiny swaying flowers arranged along the wooden florist stall counter!
    const sway = Math.floor(this.elapsed * 2.1) % 2 === 0 ? 0 : 1;
    // Left flower (pink tulip)
    this.px(2, 18, '#58C496');
    this.px(2 + sway, 17, '#FF7AA8');
    this.px(1 + sway, 17, '#FFC4DB');
    // Right flower cluster (gold daisy + lavender)
    this.px(20, 18, '#58C496');
    this.px(20 - sway, 17, '#FFCC57');
    this.px(21 - sway, 16, '#FFF2B8');
    this.px(22, 18, '#58C496');
    this.px(22, 17, '#B58CFF');
    this.px(22, 16, '#E2D0FF');

    // Floating pixel hearts & sparkles
    for (const p of this.particles) {
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (p.kind === 'heart') {
        this.px(px - 1, py, '#FF6F9C');
        this.px(px + 1, py, '#FF6F9C');
        this.px(px, py + 1, '#FF6F9C');
      } else {
        this.px(px, py, '#FFE484');
        this.px(px, py - 1, '#FFF8D6');
      }
    }
  }

  private resolveToken(ch: string, pal: TonePalette): string | null {
    switch (ch) {
      case 'H':
        return pal.hatMain;
      case 'h':
        return pal.hatShade;
      case 'A':
        return pal.hatAccent;
      case 'K':
        return pal.hair;
      case 'S':
        return pal.skin;
      case 's':
        return pal.skinShade;
      case 'C':
        return pal.cheek;
      case 'W':
        return pal.shirt;
      case 'P':
        return pal.apron;
      case 'p':
        return pal.apronShade;
      case 'T':
        return pal.stallTop;
      case 't':
        return pal.stall;
      default:
        return null;
    }
  }

  private px(x: number, y: number, color: string): void {
    if (x < 0 || y < 0 || x >= PIXEL_GRID_SIZE || y >= PIXEL_GRID_SIZE) return;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, 1, 1);
  }
}
