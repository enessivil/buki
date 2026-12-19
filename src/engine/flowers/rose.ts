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
 * Gül (Velvet Garden Rose): 16 golden-angle spiral cupped petals with deep shadowed
 * velvet heart, luminous outward-curling lips, soft frosted rims, and emerald calyx sepals.
 */
export function buildRose(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 0.98, total);

  const gStart = stagger + 0.3;
  const gEnd = Math.min(0.98, gStart + 0.46);
  const petalCount = 16;
  const baseAngle = rng.range(0, Math.PI * 2);

  for (let i = 0; i < petalCount; i++) {
    const t = i / (petalCount - 1); // 0 inner tight velvet bud -> 1 wide outer curling petal
    const theta = baseAngle + i * GOLDEN_ANGLE;
    const baseRadius = 0.018 + t * 0.095;
    const petalHeight = 0.125 + t * 0.115;
    const flare = 0.018 + Math.pow(t, 1.38) * 0.135;
    const lipCurl = 0.012 + t * 0.058;
    const arcHalf = 0.56 + (1 - t) * 0.34;

    buildPetalSurface(builder, {
      origin: head,
      basis: headBasis,
      scale,
      tieY: tie.y,
      color,
      gStart: gStart + t * 0.1,
      gEnd,
      phase: phase + i * 0.45,
      uSteps: 4,
      vSteps: 5,
      density: dens * (0.72 + t * 0.24),
      throatStrength: t < 0.22 ? 0.2 : 0.04,
      edgeFrost: 0.48 + t * 0.26,
      freckles: 0,
      fuzz: 0.4 + t * 0.24,
      veinDepth: 0.52,
      evalLocal(u, v) {
        // Rounded heart-shaped rose petal silhouette (tapers organically at top corners)
        const roundEnvelope = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.94);
        const angle = theta + u * arcHalf * (0.42 + 0.58 * roundEnvelope);
        const curlOut = Math.pow(v, 2.5) * lipCurl * (1 - 0.38 * u * u);
        const r = baseRadius + Math.pow(v, 0.92) * flare + curlOut;
        const dip = Math.pow(v, 3.0) * t * 0.056 * (1 - 0.25 * u * u);
        const cornerRound = -u * u * 0.022 * v * v;
        const ruffle = Math.sin(u * Math.PI * 2.2 + i) * 0.007 * v * v;
        const y = v * petalHeight - dip + cornerRound + ruffle + (1 - t) * 0.052;
        return vec3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      },
    });
  }

  // Stippled pointed calyx sepals cradling the underside of the rose bloom
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + baseAngle;
    const steps = 6;
    for (let k = 1; k <= steps; k++) {
      const f = k / steps;
      const r = 0.03 + f * 0.135;
      const y = 0.01 - f * f * 0.058;
      const spread = (1 - f) * 0.022;
      for (const side of [-1, 0, 1]) {
        const pt = toWorld(
          vec3(
            Math.cos(a) * r - Math.sin(a) * side * spread,
            y,
            Math.sin(a) * r + Math.cos(a) * side * spread,
          ),
          head,
          headBasis,
          scale,
        );
        builder.addPoint(pt, head, {
          size: 1.35 - f * 0.3,
          alpha: 0.86,
          role: 'leaf',
          color,
          tone: 'bud',
          shade: 0.72 + (1 - f) * 0.3,
          growthStart: gStart + f * 0.05,
          growthEnd: gStart + 0.24,
          sway: computeSwayWeight(pt.y, tie.y),
          phase,
        });
      }
    }
  }
}
