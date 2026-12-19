import { toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import {
  buildPetalSurface,
  buildStem,
  computeSwayWeight,
  densityForBouquet,
  type GeometryBuilder,
} from './helpers';

const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Ayçiçeği (Sunlit Velvet Sunflower): Ultra-dense 240-point shaded Fibonacci seed dome
 * (deep roasted cocoa center -> warm terracotta -> bright pollen rim) framed by two
 * staggered layers of velvety pointed golden ray petals.
 */
export function buildSunflower(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 1.18, total);

  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.44);

  // Dense multi-zone Fibonacci seed cushion
  const seedCount = Math.round(240 * dens);
  for (let i = 0; i < seedCount; i++) {
    const frac = i / seedCount;
    const r = Math.sqrt(frac) * 0.155;
    const a = i * GOLDEN_ANGLE + phase;
    const domeY = Math.cos(frac * Math.PI * 0.5) * 0.056 + 0.014;
    const pt = toWorld(vec3(Math.cos(a) * r, domeY, Math.sin(a) * r), head, headBasis, scale);

    const isOuterPollen = frac > 0.78;
    const isDarkCore = frac < 0.42;
    builder.addPoint(pt, head, {
      size: 1.45 + (1 - frac) * 0.55 + (isOuterPollen ? 0.25 : 0),
      alpha: 0.94,
      role: 'core',
      color: isOuterPollen ? 'gold' : 'sunset',
      tone: isDarkCore ? 'freckle' : isOuterPollen ? 'throat' : 'anther',
      shade: isDarkCore ? 0.58 + frac * 0.4 : 0.85 + frac * 0.35,
      growthStart: gStart,
      growthEnd: gStart + 0.24,
      sway: computeSwayWeight(pt.y, tie.y),
      phase: phase + i * 0.08,
    });
  }

  // Double staggered ring of velvety pointed ray petals
  const baseAngle = rng.range(0, Math.PI * 2);
  for (let layer = 0; layer < 2; layer++) {
    const count = 15;
    const offset = layer * (Math.PI / count);
    const len = layer === 0 ? 0.19 : 0.22;
    const yLift = layer === 0 ? 0.028 : 0.008;

    for (let i = 0; i < count; i++) {
      const theta = baseAngle + offset + (i / count) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const perpX = -sinT;
      const perpZ = cosT;

      buildPetalSurface(builder, {
        origin: head,
        basis: headBasis,
        scale,
        tieY: tie.y,
        color,
        gStart: gStart + 0.06 + layer * 0.04,
        gEnd,
        phase: phase + i * 0.3 + layer,
        uSteps: 2,
        vSteps: 4,
        density: dens * 0.78,
        throatStrength: 0.35,
        edgeFrost: 0.42,
        freckles: 0,
        fuzz: 0.38,
        veinDepth: 0.6,
        evalLocal(u, v) {
          const r = 0.14 + v * len;
          const width = Math.sin(Math.pow(v, 0.78) * Math.PI) * 0.042;
          const wave = Math.sin(v * Math.PI) * 0.026 - v * v * 0.032;
          return vec3(
            cosT * r + perpX * u * width,
            yLift + wave,
            sinT * r + perpZ * u * width,
          );
        },
      });
    }
  }
}
