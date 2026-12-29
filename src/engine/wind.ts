import { COLOR_MAP, THEME_MAP } from '../shared/constants';
import type { ColorKey, ParticleEffect, ThemeId } from '../shared/types';
import { createRng } from './prng';

export interface WindSample {
  x: number;
  z: number;
}

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  hue: string;
}

export interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  isHeart: boolean;
}

export class AtmosphereField {
  private ambient: AmbientParticle[] = [];
  private bursts: BurstParticle[] = [];
  private currentEffect: ParticleEffect = 'fireflies';
  private pointerGustX = 0;
  private pointerGustZ = 0;

  constructor() {
    this.rebuild('fireflies', 'night');
  }

  public rebuild(effect: ParticleEffect, themeId: ThemeId): void {
    this.currentEffect = effect;
    this.ambient = [];
    if (effect === 'none') return;

    const rng = createRng(90210 + effect.length * 131);
    const theme = THEME_MAP[themeId];
    const palette = theme.isLight
      ? ['#C84F7D', '#B77B14', '#6943B5', '#3B6E57']
      : ['#FFD8E7', '#FFF0B8', '#B8EFFF', '#D9C2FF'];

    const count = effect === 'rain' ? 68 : effect === 'petals' ? 36 : 54;
    for (let i = 0; i < count; i++) {
      this.ambient.push({
        x: rng.next(),
        y: rng.next(),
        vx:
          effect === 'rain'
            ? -0.04
            : effect === 'petals'
              ? rng.range(-0.025, 0.03)
              : rng.range(-0.012, 0.012),
        vy:
          effect === 'rain'
            ? rng.range(0.55, 0.85)
            : effect === 'petals'
              ? rng.range(0.035, 0.075)
              : rng.range(-0.018, -0.004),
        size: effect === 'petals' ? rng.range(2.6, 5.2) : rng.range(1.1, 2.6),
        alpha: rng.range(0.25, 0.82),
        phase: rng.range(0, Math.PI * 2),
        hue: palette[i % palette.length]!,
      });
    }
  }

  public addPointerGust(dx: number, dy: number): void {
    this.pointerGustX = Math.max(-0.45, Math.min(0.45, this.pointerGustX + dx * 0.0035));
    this.pointerGustZ = Math.max(-0.35, Math.min(0.35, this.pointerGustZ + dy * 0.0025));
  }

  public emitBurst(x: number, y: number, colorKey: ColorKey, themeId: ThemeId, count = 14): void {
    const theme = THEME_MAP[themeId];
    const entry = COLOR_MAP[colorKey];
    const primary = theme.isLight ? entry.lightPrimary : entry.darkHighlight;
    const secondary = theme.isLight ? entry.lightHighlight : entry.darkPrimary;

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const speed = 28 + Math.random() * 95;
      this.bursts.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 22,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.55,
        size: 1.8 + Math.random() * 2.4,
        color: i % 2 === 0 ? primary : secondary,
        isHeart: i % 5 === 0,
      });
    }

    if (this.bursts.length > 140) {
      this.bursts.splice(0, this.bursts.length - 140);
    }
  }

  public getPointerGust(): WindSample {
    return { x: this.pointerGustX, z: this.pointerGustZ };
  }

  public sampleWind(time: number, phase = 0): WindSample {
    const baseX =
      Math.sin(time * 0.95 + phase * 0.7) * 0.068 +
      Math.sin(time * 2.15 + phase * 1.4) * 0.024;
    const baseZ =
      Math.cos(time * 0.72 + phase * 0.6) * 0.048 +
      Math.sin(time * 1.65 + phase) * 0.018;
    return {
      x: baseX + this.pointerGustX,
      z: baseZ + this.pointerGustZ,
    };
  }

  public stepAndDraw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dt: number,
    time: number,
    themeId: ThemeId,
    reducedMotion: boolean,
  ): void {
    // Decay pointer wind gust smoothly
    const decay = Math.exp(-dt * 2.6);
    this.pointerGustX *= decay;
    this.pointerGustZ *= decay;

    const theme = THEME_MAP[themeId];
    const motionScale = reducedMotion ? 0.15 : 1;

    ctx.save();
    if (!theme.isLight) {
      ctx.globalCompositeOperation = 'lighter';
    }

    for (const p of this.ambient) {
      p.x += (p.vx + Math.sin(time * 0.8 + p.phase) * 0.008) * dt * motionScale;
      p.y += p.vy * dt * motionScale;

      if (p.y < -0.05) p.y = 1.05;
      if (p.y > 1.05) p.y = -0.05;
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;

      const sx = p.x * width;
      const sy = p.y * height;
      const pulse = 0.55 + 0.45 * Math.sin(time * 2.4 + p.phase);

      if (this.currentEffect === 'rain') {
        ctx.strokeStyle = theme.isLight ? 'rgba(84, 102, 128, 0.34)' : 'rgba(176, 218, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 3, sy + 14);
        ctx.stroke();
      } else if (this.currentEffect === 'petals') {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(time * 0.9 + p.phase);
        ctx.fillStyle = p.hue;
        ctx.globalAlpha = p.alpha * 0.65;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (this.currentEffect === 'stardust') {
        ctx.fillStyle = p.hue;
        ctx.globalAlpha = p.alpha * pulse;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * (0.7 + pulse * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Soft bokeh fireflies / luminous pollen (outer glow halo + pinpoint core)
        const r = p.size * (0.85 + pulse * 0.55);
        if (!theme.isLight) {
          ctx.fillStyle = p.hue;
          ctx.globalAlpha = p.alpha * pulse * 0.24;
          ctx.beginPath();
          ctx.arc(sx, sy, r * 3.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = p.hue;
        ctx.globalAlpha = p.alpha * pulse;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Interactive touch sparkle bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }
      const remain = 1 - b.life / b.maxLife;
      b.vx *= Math.exp(-dt * 2.2);
      b.vy = b.vy * Math.exp(-dt * 2.2) + 26 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      ctx.fillStyle = b.color;
      ctx.globalAlpha = remain * 0.92;
      if (b.isHeart) {
        drawTinyHeart(ctx, b.x, b.y, b.size * 1.4 * remain);
      } else {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * remain, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}

function drawTinyHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.7);
  ctx.bezierCurveTo(x - s * 1.3, y - s * 0.2, x - s * 0.7, y - s * 1.2, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.3, y - s * 0.2, x, y + s * 0.7);
  ctx.fill();
}
