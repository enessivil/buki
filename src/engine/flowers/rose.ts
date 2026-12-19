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
 * Gül (Rose): Golden-angle phyllotaxis spiral petals with outward-curling upper lips
 * and pointed emerald calyx sepals underneath.
 */
export function buildRose(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase } = placement;

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 0.95);

  const gStart = stagger + 0.3;
  const gEnd = Math.min(0.98, gStart + 0.46);
  const petalCount = 14;
  const baseAngle = rng.range(0, Math.PI * 2);

  for (let i = 0; i < petalCount; i++) {
    const t = i / (petalCount - 1); // 0 inner tight bud -> 1 wide outer petal
    const theta = baseAngle + i * GOLDEN_ANGLE;
    const baseRadius = 0.025 + t * 0.12;
    const petalHeight = 0.12 + t * 0.135;
    const flare = 0.02 + Math.pow(t, 1.35) * 0.15;
    const lipCurl = 0.01 + t * 0.055;
    const arcHalf = 0.56 + (1 - t) * 0.42;

    buildPetalSurface(builder, {
      origin: head,
      basis: headBasis,
      scale,
      tieY: tie.y,
      color,
      gStart: gStart + t * 0.1,
      gEnd,
      phase: phase + i * 0.45,
      uSteps: 3,
      vSteps: 4,
      evalLocal(u, v) {
        const angle = theta + u * arcHalf * (0.55 + 0.45 * Math.sin(v * Math.PI * 0.85));
        const curlOut = Math.pow(v, 2.6) * lipCurl * (1 - 0.35 * u * u);
        const r = baseRadius + v * flare + curlOut;
        const dip = Math.pow(v, 3.2) * t * 0.045 * (1 - 0.3 * u * u);
        const y = v * petalHeight - dip + (1 - t) * 0.055;
        return vec3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      },
    });
  }

  // Pointed calyx sepals underneath the rose bloom
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + baseAngle;
    const p0 = toWorld(vec3(Math.cos(a) * 0.03, 0.01, Math.sin(a) * 0.03), head, headBasis, scale);
    const p1 = toWorld(vec3(Math.cos(a) * 0.14, -0.045, Math.sin(a) * 0.14), head, headBasis, scale);
    builder.addSegment(p0, p1, head, {
      width: 0.85,
      alpha: 0.65,
      role: 'leaf',
      color,
      growthStart: gStart,
      growthEnd: gStart + 0.2,
      swayA: computeSwayWeight(p0.y, tie.y),
      swayB: computeSwayWeight(p1.y, tie.y),
      phase,
    });
    builder.addPoint(p1, head, {
      size: 1.3,
      alpha: 0.72,
      role: 'leaf',
      color,
      growthStart: gStart + 0.04,
      growthEnd: gStart + 0.22,
      sway: computeSwayWeight(p1.y, tie.y),
      phase,
    });
  }
}
