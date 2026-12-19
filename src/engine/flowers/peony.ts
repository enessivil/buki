import { toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import {
  buildPetalSurface,
  buildStem,
  computeSwayWeight,
  type GeometryBuilder,
} from './helpers';

const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Şakayık (Peony): Opulent ruffled cloud of concentric scalloped point-line petals
 * with a softly glowing golden core.
 */
export function buildPeony(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase } = placement;

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 1.0);

  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.48);
  const baseAngle = rng.range(0, Math.PI * 2);
  const petalCount = 16;

  for (let i = 0; i < petalCount; i++) {
    const t = i / (petalCount - 1);
    const theta = baseAngle + i * GOLDEN_ANGLE;
    const baseR = 0.022 + t * 0.11;
    const maxR = 0.08 + t * 0.17;
    const maxY = 0.175 - t * 0.045;
    const arcHalf = 0.65 - t * 0.16;

    buildPetalSurface(builder, {
      origin: head,
      basis: headBasis,
      scale,
      tieY: tie.y,
      color,
      gStart: gStart + t * 0.12,
      gEnd,
      phase: phase + i * 0.35,
      uSteps: 4,
      vSteps: 4,
      evalLocal(u, v) {
        const angle = theta + u * arcHalf;
        const ruffle = Math.sin(u * Math.PI * 3 + i) * 0.016 * v * v;
        const cup = Math.sin(v * Math.PI * 0.82);
        const r = baseR + v * maxR + ruffle * 0.7;
        const y = cup * maxY + ruffle + (1 - t) * 0.04;
        return vec3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      },
    });
  }

  // Soft luminous golden center sparkle
  for (let c = 0; c < 12; c++) {
    const a = (c / 12) * Math.PI * 2 + phase;
    const r = rng.range(0.01, 0.045);
    const pt = toWorld(vec3(Math.cos(a) * r, 0.12 + rng.range(0, 0.04), Math.sin(a) * r), head, headBasis, scale);
    builder.addPoint(pt, head, {
      size: 1.9,
      alpha: 0.9,
      role: 'core',
      color: 'gold',
      growthStart: gStart + 0.1,
      growthEnd: gEnd,
      sway: computeSwayWeight(pt.y, tie.y),
      phase: phase + c,
    });
  }
}
