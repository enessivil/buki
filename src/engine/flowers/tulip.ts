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

/**
 * Lale (Painterly Botanical Tulip): 6 plump velvety obovoid cupped petals
 * with warm sunlit throat, smooth shaded veins, frosted rims, and dark-anthered inner stamens.
 */
export function buildTulip(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 1.18, total);

  const gStart = stagger + 0.3;
  const gEnd = Math.min(0.98, gStart + 0.42);

  for (let whorl = 0; whorl < 2; whorl++) {
    const count = 3;
    const baseAngle = whorl * (Math.PI / 3) + rng.range(-0.15, 0.15);
    const radiusMul = whorl === 0 ? 0.88 : 1.08;
    const heightMul = whorl === 0 ? 0.95 : 1.02;

    for (let i = 0; i < count; i++) {
      const theta = baseAngle + (i * Math.PI * 2) / count;

      buildPetalSurface(builder, {
        origin: head,
        basis: headBasis,
        scale,
        tieY: tie.y,
        color,
        gStart: gStart + whorl * 0.05,
        gEnd,
        phase: phase + i * 0.7 + whorl,
        uSteps: 5,
        vSteps: 7,
        density: dens * 1.05,
        throatStrength: 0.72,
        edgeFrost: 0.78,
        freckles: 0,
        fuzz: 0.65,
        veinDepth: 0.62,
        evalLocal(u, v) {
          // Sculptural chalice silhouette: full belly, gently cupped lip
          const cupRadius =
            (0.032 + Math.sin(v * Math.PI * 0.88) * 0.16 - Math.pow(v, 3) * 0.024) * radiusMul;
          const height = v * 0.36 * heightMul;
          const halfArc = (0.62 * Math.sin(Math.pow(v, 0.62) * Math.PI * 0.96) + 0.06) * radiusMul;
          const angle = theta + u * halfArc;
          const radialBow = Math.cos(u * Math.PI * 0.5) * 0.028 * Math.sin(v * Math.PI);
          const r = cupRadius + radialBow;
          return vec3(Math.cos(angle) * r, height, Math.sin(angle) * r);
        },
      });
    }
  }

  // Velvety inner stamens with golden-terracotta pollen tips inside tulip chalice
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2 + phase;
    for (let k = 1; k <= 5; k++) {
      const f = k / 5;
      const pt = toWorld(
        vec3(Math.cos(a) * (0.012 + f * 0.032), 0.03 + f * 0.17, Math.sin(a) * (0.012 + f * 0.032)),
        head,
        headBasis,
        scale,
      );
      builder.addPoint(pt, head, {
        size: k === 5 ? 2.4 : 1.25,
        alpha: 0.94,
        role: 'core',
        color: k === 5 ? 'sunset' : 'gold',
        tone: k === 5 ? 'anther' : 'throat',
        shade: 1.08,
        growthStart: gStart + 0.14,
        growthEnd: gEnd,
        sway: computeSwayWeight(pt.y, tie.y),
        phase: phase + s,
      });
    }
  }
}
