import { THEME_MAP } from '../shared/constants';
import type { ThemeId } from '../shared/types';
import { getBouquetVerticalAnchor, type Camera3D } from './math3d';
import { createRng } from './prng';

interface StarPoint {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  depth: number;
  glint: boolean;
}

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  speedX: number;
  speedY: number;
  depth: number;
  color: string;
}

interface FrondBranch {
  side: -1 | 1;
  baseX: number;
  baseY: number;
  length: number;
  angle: number;
  curve: number;
  leafPairs: number;
  leafScale: number;
  alpha: number;
  phase: number;
}

interface PaperSpeck {
  x: number;
  y: number;
  r: number;
  alpha: number;
  warm: boolean;
}

/**
 * Procedural parallax-reactive architectural & botanical stage backdrop.
 * Zero external assets; creates a rich, cohesive world for each theme
 * (Moonlit Conservatory, Sunlit Botanical Herbarium, Northern Aurora Observatory,
 * and Candlelit Velvet Salon) while keeping the 3D bouquet as the luminous hero.
 */
export class ConservatoryBackdrop {
  private readonly stars: StarPoint[] = [];
  private readonly bokeh: BokehOrb[] = [];
  private readonly fronds: FrondBranch[] = [];
  private readonly paperSpecks: PaperSpeck[] = [];

  // Pre-rendered static conservatory backdrop cache (1 drawImage blit/frame instead of 150+ paths)
  private cacheCanvas: HTMLCanvasElement | null = null;
  private cacheTheme: ThemeId | null = null;
  private cacheWidth = 0;
  private cacheHeight = 0;
  private cacheMargin = 0;
  private readonly bokehSprites = new Map<string, HTMLCanvasElement>();

  constructor() {
    const rng = createRng(48271);

    // Multi-depth starfield for night & aurora conservatory skies
    for (let i = 0; i < 92; i++) {
      this.stars.push({
        x: rng.next(),
        y: rng.range(0.02, 0.72),
        r: rng.range(0.55, 1.85),
        alpha: rng.range(0.18, 0.78),
        phase: rng.range(0, Math.PI * 2),
        depth: rng.range(0.35, 1.0),
        glint: i < 10,
      });
    }

    // Soft photographic bokeh orbs for velvet candlelit salon & twilight depth
    const bokehColors = [
      '255, 206, 174',
      '247, 152, 184',
      '255, 228, 166',
      '218, 156, 224',
      '255, 176, 156',
    ];
    for (let i = 0; i < 26; i++) {
      // Cluster softly around peripheral left/right/top so center stays clean for bouquet
      const side = i % 2 === 0 ? rng.range(0.02, 0.34) : rng.range(0.66, 0.98);
      const x = i < 20 ? side : rng.range(0.18, 0.82);
      const y = i < 20 ? rng.range(0.08, 0.88) : rng.range(0.06, 0.32);
      this.bokeh.push({
        x,
        y,
        r: rng.range(18, 74),
        alpha: rng.range(0.045, 0.13),
        phase: rng.range(0, Math.PI * 2),
        speedX: rng.range(-0.004, 0.004),
        speedY: rng.range(-0.006, -0.0015),
        depth: rng.range(0.4, 1.2),
        color: bokehColors[i % bokehColors.length]!,
      });
    }

    // Peripheral botanical frond silhouettes framing far left & right corners
    const frondSpecs: Array<Omit<FrondBranch, 'phase'>> = [
      // Bottom-left conservatory ferns
      { side: -1, baseX: -0.02, baseY: 1.04, length: 0.38, angle: -1.05, curve: 0.32, leafPairs: 9, leafScale: 1.0, alpha: 0.24 },
      { side: -1, baseX: 0.06, baseY: 1.06, length: 0.3, angle: -1.32, curve: 0.24, leafPairs: 8, leafScale: 0.84, alpha: 0.18 },
      { side: -1, baseX: -0.03, baseY: 0.84, length: 0.26, angle: -0.58, curve: 0.28, leafPairs: 7, leafScale: 0.78, alpha: 0.15 },
      // Bottom-right conservatory ferns
      { side: 1, baseX: 1.02, baseY: 1.04, length: 0.4, angle: -Math.PI + 1.02, curve: -0.32, leafPairs: 9, leafScale: 1.04, alpha: 0.24 },
      { side: 1, baseX: 0.93, baseY: 1.06, length: 0.31, angle: -Math.PI + 1.3, curve: -0.22, leafPairs: 8, leafScale: 0.84, alpha: 0.18 },
      { side: 1, baseX: 1.03, baseY: 0.82, length: 0.25, angle: -Math.PI + 0.56, curve: -0.26, leafPairs: 7, leafScale: 0.76, alpha: 0.15 },
      // Delicate upper corner hanging vine silhouettes (subtle)
      { side: -1, baseX: 0.08, baseY: -0.04, length: 0.22, angle: 1.18, curve: 0.24, leafPairs: 6, leafScale: 0.65, alpha: 0.12 },
      { side: 1, baseX: 0.92, baseY: -0.04, length: 0.24, angle: Math.PI - 1.18, curve: -0.24, leafPairs: 6, leafScale: 0.68, alpha: 0.12 },
    ];
    frondSpecs.forEach((spec, idx) => {
      this.fronds.push({ ...spec, phase: idx * 1.17 + 0.4 });
    });

    // Organic fine cotton-rag paper speckles for warm stationery theme
    for (let i = 0; i < 110; i++) {
      this.paperSpecks.push({
        x: rng.next(),
        y: rng.next(),
        r: rng.range(0.5, 1.45),
        alpha: rng.range(0.05, 0.14),
        warm: i % 3 !== 0,
      });
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    themeId: ThemeId,
    cam: Camera3D,
    time: number,
    reducedMotion: boolean,
  ): void {
    const minDim = Math.min(width, height);
    const anchorY = height * getBouquetVerticalAnchor(width, height);
    const motion = reducedMotion ? 0 : 1;

    // Gentle spatial parallax tied to bouquet 3D rotation
    const parallaxX = Math.sin(cam.yaw) * Math.min(28, width * 0.025);
    const parallaxY = cam.pitch * Math.min(20, height * 0.022);

    // 1. Blit pre-rendered static conservatory world in 1 single GPU texture copy (with live parallax!)
    this.ensureStaticCache(width, height, themeId);
    if (this.cacheCanvas) {
      const m = this.cacheMargin;
      const shiftX = Math.max(-m + 2, Math.min(m - 2, -parallaxX * 0.58));
      const shiftY = Math.max(-m + 2, Math.min(m - 2, -parallaxY * 0.45));
      ctx.drawImage(
        this.cacheCanvas,
        -m + shiftX,
        -m + shiftY,
        width + m * 2,
        height + m * 2,
      );
    }

    // 2. Ultra-lightweight live animated accents only (stars, aurora ribbons, or bokeh sprites)
    if (themeId === 'night') {
      this.drawStarfield(ctx, width, height, parallaxX, parallaxY, time, motion, '#E8F0FF', 0.85);
    } else if (themeId === 'aurora') {
      this.drawAuroraRibbons(ctx, width, height, parallaxY, time, motion);
      this.drawStarfield(ctx, width, height, parallaxX, parallaxY, time, motion, '#D8F4FF', 0.95);
    } else if (themeId === 'velvet') {
      this.drawVelvetBokeh(ctx, width, height, minDim, parallaxX, parallaxY, time, motion);
    } else {
      // Subtle paper plate hairline frame stays crisp at exact viewport edges
      const inset = width < 640 ? 7 : 12;
      ctx.save();
      ctx.strokeStyle = 'rgba(104, 82, 52, 0.13)';
      ctx.lineWidth = 1;
      ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
      ctx.restore();
    }

    // Suppress unused variable warning for anchorY (used inside static cache bake)
    void anchorY;
  }

  private ensureStaticCache(width: number, height: number, themeId: ThemeId): void {
    const rw = Math.max(1, Math.round(width));
    const rh = Math.max(1, Math.round(height));
    if (
      this.cacheCanvas &&
      this.cacheTheme === themeId &&
      this.cacheWidth === rw &&
      this.cacheHeight === rh
    ) {
      return;
    }

    const margin = Math.min(36, Math.round(Math.max(rw, rh) * 0.035));
    const canvas = this.cacheCanvas ?? document.createElement('canvas');
    // Static background only contains soft gradients & silhouettes — 1x logical resolution is
    // razor clean and uses 4x less GPU memory than 2x retina!
    canvas.width = rw + margin * 2;
    canvas.height = rh + margin * 2;
    const cctx = canvas.getContext('2d', { alpha: false });
    if (!cctx) return;

    this.cacheCanvas = canvas;
    this.cacheTheme = themeId;
    this.cacheWidth = rw;
    this.cacheHeight = rh;
    this.cacheMargin = margin;

    const theme = THEME_MAP[themeId];
    const minDim = Math.min(rw, rh);
    const anchorY = rh * getBouquetVerticalAnchor(rw, rh);

    cctx.save();
    // Fill oversized bleed area first so parallax edges never show gaps
    const bgGrad = cctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(0.58, theme.bgBottom);
    bgGrad.addColorStop(1, theme.isLight ? '#EAD5A4' : darkenBottom(themeId));
    cctx.fillStyle = bgGrad;
    cctx.fillRect(0, 0, canvas.width, canvas.height);

    cctx.translate(margin, margin);

    if (themeId === 'night') {
      this.drawNightConservatory(cctx, rw, rh, minDim, anchorY, 0, 0, 0, 0);
    } else if (themeId === 'paper') {
      this.drawPaperHerbarium(cctx, rw, rh, minDim, anchorY, 0, 0, 0, 0);
    } else if (themeId === 'aurora') {
      this.drawAuroraObservatory(cctx, rw, rh, minDim, anchorY, 0, 0, 0, 0);
    } else {
      this.drawVelvetSalon(cctx, rw, rh, anchorY, 0, 0, 0, 0);
    }

    // Central botanical glow aura framing the bouquet
    const aura = cctx.createRadialGradient(
      rw * 0.5,
      anchorY - minDim * 0.03,
      14,
      rw * 0.5,
      anchorY,
      minDim * 0.66,
    );
    aura.addColorStop(0, theme.ambientGlow);
    aura.addColorStop(0.55, theme.isLight ? 'rgba(255, 248, 226, 0.14)' : 'rgba(130, 155, 220, 0.05)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    cctx.fillStyle = aura;
    cctx.fillRect(-margin, -margin, canvas.width, canvas.height);

    // Grounded elliptical stage reflection / light pool beneath bouquet stems
    this.drawStageLightPool(cctx, rw, rh, minDim, anchorY, themeId);

    // Soft peripheral cinematic vignette
    const vig = cctx.createRadialGradient(
      rw * 0.5,
      rh * 0.48,
      Math.max(rw, rh) * 0.28,
      rw * 0.5,
      rh * 0.5,
      Math.max(rw, rh) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, theme.isLight ? 'rgba(134, 102, 56, 0.16)' : 'rgba(4, 6, 14, 0.46)');
    cctx.fillStyle = vig;
    cctx.fillRect(-margin, -margin, canvas.width, canvas.height);
    cctx.restore();
  }

  private getBokehSprite(rgbCsv: string): HTMLCanvasElement {
    const existing = this.bokehSprites.get(rgbCsv);
    if (existing) return existing;
    const size = 96;
    const half = size * 0.5;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const bctx = c.getContext('2d');
    if (bctx) {
      const g = bctx.createRadialGradient(half, half, half * 0.12, half, half, half);
      g.addColorStop(0, `rgba(${rgbCsv}, 0.58)`);
      g.addColorStop(0.68, `rgba(${rgbCsv}, 0.36)`);
      g.addColorStop(0.88, `rgba(${rgbCsv}, 0.52)`);
      g.addColorStop(1, `rgba(${rgbCsv}, 0)`);
      bctx.fillStyle = g;
      bctx.beginPath();
      bctx.arc(half, half, half, 0, Math.PI * 2);
      bctx.fill();
    }
    this.bokehSprites.set(rgbCsv, c);
    return c;
  }

  private drawNightConservatory(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minDim: number,
    anchorY: number,
    px: number,
    py: number,
    time: number,
    motion: number,
  ): void {
    // Soft twilight indigo & rose-mist nebula wash behind the glasshouse
    const mistA = ctx.createRadialGradient(
      width * 0.78 - px * 0.6,
      height * 0.18 - py * 0.5,
      10,
      width * 0.78 - px * 0.6,
      height * 0.18 - py * 0.5,
      Math.max(width, height) * 0.55,
    );
    mistA.addColorStop(0, 'rgba(146, 182, 255, 0.16)');
    mistA.addColorStop(0.5, 'rgba(98, 126, 204, 0.06)');
    mistA.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = mistA;
    ctx.fillRect(0, 0, width, height);

    const mistB = ctx.createRadialGradient(
      width * 0.18 + px * 0.4,
      height * 0.78,
      10,
      width * 0.18 + px * 0.4,
      height * 0.78,
      Math.max(width, height) * 0.48,
    );
    mistB.addColorStop(0, 'rgba(232, 142, 168, 0.11)');
    mistB.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = mistB;
    ctx.fillRect(0, 0, width, height);

    // Twinkling night sky stars are painted dynamically on top of the cached plate

    // Subtle luminous crescent moon nestled cleanly in upper-right conservatory bay
    const moonX = width * (width < 600 ? 0.68 : 0.77) - px * 0.7;
    const moonY = height * (width < 600 ? 0.24 : 0.2) - py * 0.6;
    const moonR = Math.max(16, minDim * 0.032);
    const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.15, moonX, moonY, moonR * 4.4);
    moonGlow.addColorStop(0, 'rgba(255, 244, 214, 0.22)');
    moonGlow.addColorStop(0.4, 'rgba(176, 206, 255, 0.09)');
    moonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 4.4, 0, Math.PI * 2);
    ctx.fill();

    // Pure exact-intersection geometric crescent (zero dark cutout disc!)
    const moonShift = moonR * 0.44;
    const innerR = moonR * 0.86;
    const ix = (moonR * moonR - innerR * innerR + moonShift * moonShift) / (2 * moonShift);
    const iy = Math.sqrt(Math.max(0, moonR * moonR - ix * ix));
    const outerA = Math.atan2(iy, ix);
    const innerA = Math.atan2(iy, ix - moonShift);

    ctx.save();
    ctx.translate(moonX, moonY);
    ctx.rotate(-0.34);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#FFF5DC';
    ctx.beginPath();
    ctx.arc(0, 0, moonR, outerA, Math.PI * 2 - outerA, false);
    ctx.arc(moonShift, 0, innerR, Math.PI * 2 - innerA, innerA, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Victorian Glass Conservatory Arches & Leaded Mullions (parallax depth!)
    this.drawConservatoryArches(ctx, width, height, px, py, 'rgba(198, 220, 255, 0.11)', 'rgba(198, 220, 255, 0.045)');

    // Soft diagonal volumetric moonlight shafts slanting through the glasshouse
    this.drawLightShafts(ctx, width, height, px, 'rgba(205, 224, 255, 0.055)', time, motion);

    // Subtle botanical halo ring directly behind the bouquet crown
    ctx.save();
    ctx.strokeStyle = 'rgba(235, 242, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(width * 0.5 - px * 0.2, anchorY - minDim * 0.03, minDim * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Dreamy silhouetted conservatory ferns along the far bottom-left & bottom-right corners
    this.drawBotanicalSilhouettes(ctx, width, height, px, time, motion, '#0A1224', '#162844');
  }

  private drawPaperHerbarium(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minDim: number,
    anchorY: number,
    px: number,
    py: number,
    time: number,
    motion: number,
  ): void {
    // Warm watercolor parchment washes in opposite corners
    const washA = ctx.createRadialGradient(
      width * 0.16 + px * 0.3,
      height * 0.22,
      10,
      width * 0.16 + px * 0.3,
      height * 0.22,
      Math.max(width, height) * 0.5,
    );
    washA.addColorStop(0, 'rgba(244, 198, 134, 0.22)');
    washA.addColorStop(1, 'rgba(251, 241, 215, 0)');
    ctx.fillStyle = washA;
    ctx.fillRect(0, 0, width, height);

    const washB = ctx.createRadialGradient(
      width * 0.84 - px * 0.3,
      height * 0.78,
      10,
      width * 0.84 - px * 0.3,
      height * 0.78,
      Math.max(width, height) * 0.48,
    );
    washB.addColorStop(0, 'rgba(236, 174, 152, 0.18)');
    washB.addColorStop(1, 'rgba(251, 241, 215, 0)');
    ctx.fillStyle = washB;
    ctx.fillRect(0, 0, width, height);

    // Sunlit window-pane light shafts slanting warmly across the cream stationery
    this.drawLightShafts(ctx, width, height, px, 'rgba(255, 252, 238, 0.34)', time, motion);

    // Subtle botanical herbarium arches & concentric botanical illustration ring
    this.drawConservatoryArches(ctx, width, height, px * 0.5, py * 0.5, 'rgba(116, 92, 58, 0.08)', 'rgba(116, 92, 58, 0.035)');

    ctx.save();
    ctx.strokeStyle = 'rgba(112, 88, 54, 0.13)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(width * 0.5 - px * 0.15, anchorY - minDim * 0.03, minDim * 0.37, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = 'rgba(112, 88, 54, 0.1)';
    ctx.beginPath();
    ctx.arc(width * 0.5 - px * 0.15, anchorY - minDim * 0.03, minDim * 0.405, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Fine handcrafted cotton-paper fiber specks
    ctx.save();
    for (const sp of this.paperSpecks) {
      ctx.fillStyle = sp.warm ? '#A68352' : '#7D684A';
      ctx.globalAlpha = sp.alpha;
      ctx.fillRect(sp.x * width, sp.y * height, sp.r, sp.r);
    }
    ctx.restore();

    // Pressed botanical fern silhouettes tucked gently in outer corners
    this.drawBotanicalSilhouettes(ctx, width, height, px * 0.6, time, motion, 'rgba(84, 114, 72, 0.45)', 'rgba(154, 112, 76, 0.35)');
  }

  private drawAuroraRibbons(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    py: number,
    time: number,
    motion: number,
  ): void {
    // Flowing silky Northern Lights aurora curtains rippling across upper sky
    const ribbons = [
      { yBase: 0.24, amp: 0.06, freq: 2.3, speed: 0.38, h: 0.32, col: '84, 240, 198', alpha: 0.14 },
      { yBase: 0.31, amp: 0.05, freq: 3.1, speed: -0.28, h: 0.28, col: '108, 208, 255', alpha: 0.12 },
      { yBase: 0.18, amp: 0.045, freq: 1.9, speed: 0.22, h: 0.24, col: '178, 138, 255', alpha: 0.1 },
    ];

    const t = time * motion;
    ctx.save();
    for (let rIdx = 0; rIdx < ribbons.length; rIdx++) {
      const rb = ribbons[rIdx]!;
      const steps = 16;
      const topPts: Array<[number, number]> = [];
      const botPts: Array<[number, number]> = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * width;
        const wave =
          Math.sin(u * Math.PI * rb.freq + t * rb.speed + rIdx * 1.4) * height * rb.amp +
          Math.cos(u * Math.PI * (rb.freq * 1.6) - t * rb.speed * 0.7) * height * (rb.amp * 0.45);
        const yCenter = height * rb.yBase + wave - py * (0.4 + rIdx * 0.2);
        const halfH = height * rb.h * (0.42 + 0.32 * Math.sin(u * Math.PI));
        topPts.push([x, yCenter - halfH]);
        botPts.push([x, yCenter + halfH]);
      }

      const grad = ctx.createLinearGradient(0, height * (rb.yBase - 0.16), 0, height * (rb.yBase + 0.22));
      grad.addColorStop(0, `rgba(${rb.col}, 0)`);
      grad.addColorStop(0.45, `rgba(${rb.col}, ${rb.alpha})`);
      grad.addColorStop(0.75, `rgba(${rb.col}, ${rb.alpha * 0.55})`);
      grad.addColorStop(1, `rgba(${rb.col}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topPts[0]![0], topPts[0]![1]);
      for (let i = 1; i <= steps; i++) {
        ctx.lineTo(topPts[i]![0], topPts[i]![1]);
      }
      for (let i = steps; i >= 0; i--) {
        ctx.lineTo(botPts[i]![0], botPts[i]![1]);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawAuroraObservatory(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minDim: number,
    anchorY: number,
    px: number,
    py: number,
    time: number,
    motion: number,
  ): void {
    // Celestial astrolabe observatory rings framing the bouquet (stars + aurora curtains draw live)
    ctx.save();
    const cx = width * 0.5 - px * 0.25;
    const cy = anchorY - minDim * 0.02 - py * 0.2;
    ctx.strokeStyle = 'rgba(156, 224, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.37, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(156, 224, 255, 0.07)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, minDim * 0.48, minDim * 0.22, -0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    this.drawBotanicalSilhouettes(ctx, width, height, px, time, motion, '#08182C', '#123152');
  }

  private drawVelvetBokeh(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minDim: number,
    px: number,
    py: number,
    time: number,
    motion: number,
  ): void {
    // Dreamy multi-depth candlelit rose-gold & amber bokeh orbs via pre-rendered sprites (0 per-frame gradients!)
    const t = time * motion;
    ctx.save();
    for (const orb of this.bokeh) {
      const ox = ((orb.x + t * orb.speedX) % 1 + 1) % 1;
      const oy = ((orb.y + t * orb.speedY) % 1 + 1) % 1;
      const sx = ox * width - px * orb.depth;
      const sy = oy * height - py * orb.depth;
      const pulse = 0.8 + 0.2 * Math.sin(t * 1.4 + orb.phase);
      const rad = orb.r * (minDim / 820 + 0.28);
      const sprite = this.getBokehSprite(orb.color);
      ctx.globalAlpha = orb.alpha * pulse;
      ctx.drawImage(sprite, sx - rad, sy - rad, rad * 2, rad * 2);
    }
    ctx.restore();
  }

  private drawVelvetSalon(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    anchorY: number,
    px: number,
    py: number,
    time: number,
    motion: number,
  ): void {
    // Warm theatrical overhead spotlight halo
    const spot = ctx.createRadialGradient(
      width * 0.5,
      height * 0.14,
      10,
      width * 0.5,
      anchorY,
      Math.max(width, height) * 0.62,
    );
    spot.addColorStop(0, 'rgba(255, 198, 178, 0.18)');
    spot.addColorStop(0.5, 'rgba(224, 114, 154, 0.08)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);

    // Subtle arched velvet gallery alcove behind bouquet
    this.drawConservatoryArches(ctx, width, height, px * 0.7, py * 0.7, 'rgba(255, 206, 222, 0.11)', 'rgba(255, 206, 222, 0.04)');

    this.drawBotanicalSilhouettes(ctx, width, height, px, time, motion, '#1B0A16', '#331426');
  }

  private drawConservatoryArches(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    px: number,
    py: number,
    primaryStroke: string,
    secondaryStroke: string,
  ): void {
    ctx.save();
    const bays = width < 680 ? 3 : 5;
    const bayW = (width * 1.08) / bays;
    const startX = -width * 0.04 - px * 0.45;
    const springY = height * 0.34 - py * 0.35;
    const baseY = height * 1.04;

    ctx.lineWidth = 1;

    for (let i = 0; i < bays; i++) {
      const leftX = startX + i * bayW;
      const midX = leftX + bayW * 0.5;
      const rightX = leftX + bayW;
      const archR = bayW * 0.48;

      // Vertical wrought-iron conservatory mullion columns
      ctx.strokeStyle = primaryStroke;
      ctx.beginPath();
      ctx.moveTo(leftX, springY);
      ctx.lineTo(leftX, baseY);
      ctx.stroke();

      // Graceful arched window crown
      ctx.beginPath();
      ctx.arc(midX, springY, archR, Math.PI, 0, false);
      ctx.stroke();

      // Inner delicate concentric filigree arch
      ctx.strokeStyle = secondaryStroke;
      ctx.beginPath();
      ctx.arc(midX, springY, archR * 0.84, Math.PI, 0, false);
      ctx.stroke();

      // Subtle center vertical pane divider & horizontal transom bars
      ctx.beginPath();
      ctx.moveTo(midX, springY - archR);
      ctx.lineTo(midX, baseY);
      ctx.stroke();

      for (const hFrac of [0.34, 0.58, 0.8]) {
        const ty = height * hFrac - py * 0.3;
        ctx.beginPath();
        ctx.moveTo(leftX, ty);
        ctx.lineTo(rightX, ty);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawLightShafts(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    px: number,
    color: string,
    time: number,
    motion: number,
  ): void {
    ctx.save();
    const sway = Math.sin(time * 0.35 * motion) * 14;
    const shafts = [
      { xTop: 0.72, wTop: 0.14, xBot: 0.28, wBot: 0.24 },
      { xTop: 0.88, wTop: 0.11, xBot: 0.5, wBot: 0.19 },
      { xTop: 0.54, wTop: 0.09, xBot: 0.12, wBot: 0.16 },
    ];

    for (const sh of shafts) {
      const x0 = width * sh.xTop - px * 0.6 + sway;
      const x1 = x0 + width * sh.wTop;
      const bx0 = width * sh.xBot - px * 0.2 + sway * 0.4;
      const bx1 = bx0 + width * sh.wBot;

      const grad = ctx.createLinearGradient(x0, 0, bx0, height * 0.92);
      grad.addColorStop(0, color);
      grad.addColorStop(0.55, color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x0, -10);
      ctx.lineTo(x1, -10);
      ctx.lineTo(bx1, height * 0.94);
      ctx.lineTo(bx0, height * 0.94);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStarfield(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    px: number,
    py: number,
    time: number,
    motion: number,
    color: string,
    intensity: number,
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;

    for (const s of this.stars) {
      const sx = s.x * width - px * s.depth;
      const sy = s.y * height - py * s.depth;
      const twinkle = 0.55 + 0.45 * Math.sin(time * (1.4 + s.depth) * motion + s.phase);
      const a = s.alpha * twinkle * intensity;

      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();

      // Delicate 4-point diamond glint on brightest stars
      if (s.glint) {
        const len = s.r * (3.6 + twinkle * 2.2);
        ctx.globalAlpha = a * 0.45;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(sx - len, sy);
        ctx.lineTo(sx + len, sy);
        ctx.moveTo(sx, sy - len);
        ctx.lineTo(sx, sy + len);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawBotanicalSilhouettes(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    px: number,
    time: number,
    motion: number,
    fillDark: string,
    fillSoft: string,
  ): void {
    const minDim = Math.min(width, height);
    ctx.save();

    for (let i = 0; i < this.fronds.length; i++) {
      const f = this.fronds[i]!;
      const sway = Math.sin(time * 0.75 * motion + f.phase) * 0.045;
      const ox = f.baseX * width - px * 0.85;
      const oy = f.baseY * height;
      const len = f.length * minDim * (width > height ? 1.12 : 0.86);

      ctx.save();
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = i % 2 === 0 ? fillDark : fillSoft;
      ctx.strokeStyle = i % 2 === 0 ? fillDark : fillSoft;
      ctx.lineWidth = Math.max(1.2, minDim * 0.0025);

      const angle0 = f.angle + sway;
      const curve = f.curve + sway * 0.5;

      // Sample arched fern spine and paint delicate paired leaf blades
      let prevX = ox;
      let prevY = oy;
      for (let step = 1; step <= f.leafPairs; step++) {
        const t = step / f.leafPairs;
        const a = angle0 + curve * t;
        const dist = (len / f.leafPairs) * (1.08 - t * 0.18);
        const nx = prevX + Math.cos(a) * dist;
        const ny = prevY + Math.sin(a) * dist;

        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        const leafLen = minDim * 0.056 * f.leafScale * Math.sin(Math.pow(t, 0.72) * Math.PI * 0.94);
        const leafW = leafLen * 0.34;
        if (leafLen > 4) {
          for (const side of [-1, 1]) {
            const la = a + side * 0.82;
            ctx.save();
            ctx.translate(nx, ny);
            ctx.rotate(la);
            ctx.beginPath();
            ctx.ellipse(leafLen * 0.55, 0, leafLen * 0.58, leafW, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        prevX = nx;
        prevY = ny;
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawStageLightPool(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minDim: number,
    anchorY: number,
    themeId: ThemeId,
  ): void {
    const theme = THEME_MAP[themeId];
    const poolY = Math.min(height - 96, anchorY + minDim * 0.37);
    const rx = minDim * 0.28;
    const ry = minDim * 0.055;

    ctx.save();
    ctx.translate(width * 0.5, poolY);
    ctx.scale(1, ry / Math.max(1, rx));

    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    if (theme.isLight) {
      grad.addColorStop(0, 'rgba(128, 96, 54, 0.14)');
      grad.addColorStop(0.55, 'rgba(128, 96, 54, 0.05)');
      grad.addColorStop(1, 'rgba(128, 96, 54, 0)');
    } else if (themeId === 'aurora') {
      grad.addColorStop(0, 'rgba(124, 224, 255, 0.18)');
      grad.addColorStop(0.55, 'rgba(124, 224, 255, 0.06)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (themeId === 'velvet') {
      grad.addColorStop(0, 'rgba(255, 174, 198, 0.18)');
      grad.addColorStop(0.55, 'rgba(255, 174, 198, 0.06)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      grad.addColorStop(0, 'rgba(196, 214, 255, 0.16)');
      grad.addColorStop(0.55, 'rgba(196, 214, 255, 0.05)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function darkenBottom(themeId: ThemeId): string {
  if (themeId === 'aurora') return '#0C1E35';
  if (themeId === 'velvet') return '#220F1C';
  return '#12182C';
}
