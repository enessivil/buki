import { toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import {
  buildPetalSurface,
  buildStem,
  computeSwayWeight,
  type GeometryBuilder,
} from './helpers';

/**
 * Lale (Tulip): 6 cupped obovoid petals in 2 alternating whorls + glowing stamens.
 */
export function buildTulip(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase } = placement;

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 1.15);

  const gStart = stagger + 0.32;
  const gEnd = Math.min(0.98, gStart + 0.42);

  for (let whorl = 0; whorl < 2; whorl++) {
    const count = 3;
    const baseAngle = whorl * (Math.PI / 3) + rng.range(-0.15, 0.15);
    const radiusMul = whorl === 0 ? 0.86 : 1.05;
    const heightMul = whorl === 0 ? 0.94 : 1.0;

    for (let i = 0; i < count; i++) {
      const theta = baseAngle + (i * Math.PI * 2) / count;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      buildPetalSurface(builder, {
        origin: head,
        basis: headBasis,
        scale,
        tieY: tie.y,
        color,
        gStart: gStart + whorl * 0.05,
        gEnd,
        phase: phase + i * 0.7 + whorl,
        uSteps: 4,
        vSteps: 6,
        evalLocal(u, v) {
          // Goblet silhouette: swells out in the middle, gently curves inward at the lip
          const cupRadius =
            (0.03 + Math.sin(v * Math.PI * 0.88) * 0.145 - Math.pow(v, 3) * 0.025) * radiusMul;
          const height = v * 0.34 * heightMul;
          const halfArc = (0.58 * Math.sin(Math.pow(v, 0.65) * Math.PI * 0.96) + 0.06) * radiusMul;
          const angle = theta + u * halfArc;
          const radialBow = Math.cos(u * Math.PI * 0.5) * 0.025 * Math.sin(v * Math.PI);
          const r = cupRadius + radialBow;
          return vec3(Math.cos(angle) * r, height, Math.sin(angle) * r);
        },
      });

      // Subtle inner sepal base point
      const basePt = toWorld(vec3(cosT * 0.03, 0.02, sinT * 0.03), head, headBasis, scale);
      builder.addPoint(basePt, head, {
        size: 1.2,
        alpha: 0.7,
        role: 'core',
        color: 'gold',
        growthStart: gStart,
        growthEnd: gEnd,
        sway: computeSwayWeight(basePt.y, tie.y),
        phase,
      });
    }
  }

  // Luminous stamen cluster inside tulip cup
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2 + phase;
    const tipLocal = vec3(Math.cos(a) * 0.038, 0.19, Math.sin(a) * 0.038);
    const rootLocal = vec3(Math.cos(a) * 0.012, 0.02, Math.sin(a) * 0.012);
    const tipW = toWorld(tipLocal, head, headBasis, scale);
    const rootW = toWorld(rootLocal, head, headBasis, scale);
    builder.addSegment(rootW, tipW, head, {
      width: 0.7,
      alpha: 0.62,
      role: 'core',
      color: 'gold',
      growthStart: gStart + 0.12,
      growthEnd: gEnd,
      swayA: computeSwayWeight(rootW.y, tie.y),
      swayB: computeSwayWeight(tipW.y, tie.y),
      phase,
    });
    builder.addPoint(tipW, head, {
      size: 2.2,
      alpha: 0.95,
      role: 'core',
      color: 'gold',
      growthStart: gStart + 0.16,
      growthEnd: gEnd,
      sway: computeSwayWeight(tipW.y, tie.y),
      phase: phase + s,
    });
  }
}
