import { buildBasisFromUp, toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import {
  buildPetalSurface,
  buildStem,
  computeSwayWeight,
  type GeometryBuilder,
} from './helpers';

/**
 * Orkide (Phalaenopsis Moth Orchid): Graceful arching stem carrying two symmetric
 * sculpted orchid blossoms (3 rear sepals, 2 broad lateral wings, forward labellum lip).
 */
export function buildOrchid(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase } = placement;

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 1, 0.9);
  const gStart = stagger + 0.3;
  const gEnd = Math.min(0.98, gStart + 0.45);

  // Two blossoms along the upper arching stem
  const bloomStops = [
    { t: 0.78, bloomScale: scale * 0.78, roll: phase + 0.5 },
    { t: 1.0, bloomScale: scale * 0.95, roll: phase - 0.35 },
  ];

  for (let b = 0; b < bloomStops.length; b++) {
    const stop = bloomStops[b]!;
    const origin = curve.sample(stop.t);
    const tangent = curve.tangent(stop.t);
    const basis = buildBasisFromUp(tangent, stop.roll);
    const bs = stop.bloomScale;
    const bgStart = gStart + b * 0.07;

    // 3 rear sepals (top + lower-left + lower-right)
    const sepalAngles = [Math.PI * 0.5, -Math.PI * 0.32, Math.PI * 1.32];
    for (let s = 0; s < sepalAngles.length; s++) {
      const ang = sepalAngles[s]!;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      buildPetalSurface(builder, {
        origin,
        basis,
        scale: bs,
        tieY: tie.y,
        color,
        gStart: bgStart,
        gEnd,
        phase: phase + s,
        uSteps: 2,
        vSteps: 4,
        evalLocal(u, v) {
          const reach = v * 0.22;
          const w = Math.sin(v * Math.PI) * 0.056;
          return vec3(ca * reach - sa * u * w, sa * reach + ca * u * w + 0.04, -0.025 - v * 0.04);
        },
      });
    }

    // 2 broad lateral moth-wing petals
    for (const side of [-1, 1]) {
      buildPetalSurface(builder, {
        origin,
        basis,
        scale: bs,
        tieY: tie.y,
        color,
        gStart: bgStart + 0.04,
        gEnd,
        phase: phase + side,
        uSteps: 3,
        vSteps: 5,
        evalLocal(u, v) {
          const reach = v * 0.24;
          const wingW = Math.sin(Math.pow(v, 0.7) * Math.PI) * 0.115;
          const x = side * (0.02 + reach * 0.96);
          const y = 0.05 + u * wingW + Math.sin(v * Math.PI) * 0.03;
          const z = 0.01 + Math.sin(v * Math.PI) * 0.035 - Math.abs(u) * 0.02;
          return vec3(x, y, z);
        },
      });
    }

    // Sculpted forward-projecting labellum lip with gold/accent speckles
    buildPetalSurface(builder, {
      origin,
      basis,
      scale: bs,
      tieY: tie.y,
      color: 'gold',
      gStart: bgStart + 0.09,
      gEnd,
      phase: phase + 2,
      uSteps: 3,
      vSteps: 4,
      evalLocal(u, v) {
        const w = Math.sin(v * Math.PI) * 0.052;
        return vec3(
          u * w,
          0.025 - v * 0.11,
          0.03 + Math.sin(v * Math.PI * 0.85) * 0.095 - u * u * 0.025,
        );
      },
    });

    const column = toWorld(vec3(0, 0.04, 0.055), origin, basis, bs);
    builder.addPoint(column, origin, {
      size: 2.6,
      alpha: 0.96,
      role: 'core',
      color: 'gold',
      growthStart: bgStart + 0.12,
      growthEnd: gEnd,
      sway: computeSwayWeight(column.y, tie.y),
      phase: phase + b,
    });
  }
}
