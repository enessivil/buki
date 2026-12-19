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
 * Şakayık (Cloud Peony): Opulent ruffled cloud of 18 concentric scalloped velvety
 * pointillist petals cradling a warm golden pollen heart.
 */
export function buildPeony(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 1.02, total);

  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.48);
  const baseAngle = rng.range(0, Math.PI * 2);
  const petalCount = 18;

  for (let i = 0; i < petalCount; i++) {
    const t = i / (petalCount - 1);
    const theta = baseAngle + i * GOLDEN_ANGLE;
    const baseR = 0.02 + t * 0.115;
    const maxR = 0.085 + t * 0.18;
    const maxY = 0.185 - t * 0.048;
    const arcHalf = 0.68 - t * 0.15;

    buildPetalSurface(builder, {
      origin: head,
      basis: headBasis,
      scale,
      tieY: tie.y,
      color,
      gStart: gStart + t * 0.12,
      gEnd,
      phase: phase + i * 0.35,
      uSteps: 3,
      vSteps: 4,
      density: dens * (0.76 + t * 0.22),
      throatStrength: t < 0.35 ? 0.55 : 0.12,
      edgeFrost: 0.82,
      freckles: 0,
      fuzz: 0.72,
      veinDepth: 0.45,
      evalLocal(u, v) {
        const angle = theta + u * arcHalf;
        const ruffle = Math.sin(u * Math.PI * 3.5 + i) * 0.02 * v * v;
        const cup = Math.sin(v * Math.PI * 0.84);
        const r = baseR + v * maxR + ruffle * 0.75;
        const y = cup * maxY + ruffle + (1 - t) * 0.045;
        return vec3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      },
    });
  }

  // Lush stippled golden stamen heart tucked in the center
  for (let c = 0; c < 34; c++) {
    const frac = c / 34;
    const a = c * GOLDEN_ANGLE + phase;
    const r = Math.sqrt(frac) * 0.056;
    const pt = toWorld(
      vec3(Math.cos(a) * r, 0.115 + (1 - frac) * 0.045 + rng.range(0, 0.015), Math.sin(a) * r),
      head,
      headBasis,
      scale,
    );
    builder.addPoint(pt, head, {
      size: 1.7 + (1 - frac) * 0.55,
      alpha: 0.94,
      role: 'core',
      color: 'gold',
      tone: c % 3 === 0 ? 'anther' : 'throat',
      shade: 1.05 + (1 - frac) * 0.2,
      growthStart: gStart + 0.1,
      growthEnd: gEnd,
      sway: computeSwayWeight(pt.y, tie.y),
      phase: phase + c,
    });
  }
}
