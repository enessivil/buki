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
 * Papatya (Daisy): Golden-ratio Fibonacci disc florets + slender radial ligule petals.
 */
export function buildDaisy(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase } = placement;

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 1, 0.85);

  const gStart = stagger + 0.3;
  const gEnd = Math.min(0.98, gStart + 0.42);

  // Fibonacci golden-angle dome disc center
  const discCount = 58;
  for (let i = 0; i < discCount; i++) {
    const frac = i / discCount;
    const r = Math.sqrt(frac) * 0.088;
    const a = i * GOLDEN_ANGLE + phase;
    const domeY = (1 - frac) * 0.042 + 0.015;
    const pt = toWorld(vec3(Math.cos(a) * r, domeY, Math.sin(a) * r), head, headBasis, scale);
    builder.addPoint(pt, head, {
      size: 1.55 + (1 - frac) * 0.6,
      alpha: 0.88,
      role: 'core',
      color: 'gold',
      growthStart: gStart,
      growthEnd: gStart + 0.24,
      sway: computeSwayWeight(pt.y, tie.y),
      phase: phase + i * 0.18,
    });
  }

  // Slender radiating petals with gentle tip droop
  const petalCount = 16;
  const baseAngle = rng.range(0, Math.PI * 2);
  for (let i = 0; i < petalCount; i++) {
    const theta = baseAngle + (i / petalCount) * Math.PI * 2 + rng.signed() * 0.04;
    const len = 0.22 * rng.range(0.92, 1.08);
    const tiltY = rng.range(-0.02, 0.03);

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
      evalLocal(u, v) {
        const r = 0.075 + v * len;
        const widthProfile = Math.sin(Math.pow(v, 0.72) * Math.PI) * 0.028;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const perpX = -sinT;
        const perpZ = cosT;
        const droop = -v * v * 0.045 + Math.sin(v * Math.PI) * 0.022 + tiltY * v;
        return vec3(
          cosT * r + perpX * u * widthProfile,
          0.025 + droop,
          sinT * r + perpZ * u * widthProfile,
        );
      },
    });
  }
}
