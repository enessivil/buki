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
 * Papatya (Velvet Field Daisy): Dense shaded golden Fibonacci pollen cushion framed
 * by 18 slender velvety radiating ligule petals with soft creamy throats.
 */
export function buildDaisy(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 1, 0.88, total);

  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.42);

  // Shaded golden Fibonacci dome disc center
  const discCount = Math.round(135 * dens);
  for (let i = 0; i < discCount; i++) {
    const frac = i / discCount;
    const r = Math.sqrt(frac) * 0.092;
    const a = i * GOLDEN_ANGLE + phase;
    const domeY = Math.cos(frac * Math.PI * 0.5) * 0.048 + 0.015;
    const pt = toWorld(vec3(Math.cos(a) * r, domeY, Math.sin(a) * r), head, headBasis, scale);
    builder.addPoint(pt, head, {
      size: 1.55 + (1 - frac) * 0.5,
      alpha: 0.94,
      role: 'core',
      color: 'gold',
      tone: frac > 0.72 ? 'anther' : 'throat',
      shade: 0.82 + (1 - frac) * 0.42,
      growthStart: gStart,
      growthEnd: gStart + 0.24,
      sway: computeSwayWeight(pt.y, tie.y),
      phase: phase + i * 0.14,
    });
  }

  // Slender velvety radiating petals with natural tip droop
  const petalCount = 17;
  const baseAngle = rng.range(0, Math.PI * 2);
  for (let i = 0; i < petalCount; i++) {
    const theta = baseAngle + (i / petalCount) * Math.PI * 2 + rng.signed() * 0.04;
    const len = 0.23 * rng.range(0.92, 1.08);
    const tiltY = rng.range(-0.02, 0.03);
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
      gStart: gStart + 0.06,
      gEnd,
      phase: phase + i * 0.35,
      uSteps: 2,
      vSteps: 4,
      density: dens * 0.82,
      throatStrength: 0.42,
      edgeFrost: 0.85,
      freckles: 0,
      fuzz: 0.5,
      veinDepth: 0.38,
      evalLocal(u, v) {
        const r = 0.078 + v * len;
        const widthProfile = Math.sin(Math.pow(v, 0.72) * Math.PI) * 0.032;
        const droop = -v * v * 0.048 + Math.sin(v * Math.PI) * 0.024 + tiltY * v;
        return vec3(
          cosT * r + perpX * u * widthProfile,
          0.026 + droop,
          sinT * r + perpZ * u * widthProfile,
        );
      },
    });
  }
}
