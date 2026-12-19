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
 * Zambak (Lily) — homage to cloneyou/ulip-point-lines:
 * Dramatic 6-tepal recurved star geometry with arched luminous anther filaments.
 */
export function buildLily(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, headBasis, color, scale, stagger, phase } = placement;

  buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 1.05);

  const gStart = stagger + 0.3;
  const gEnd = Math.min(0.98, gStart + 0.45);
  const baseAngle = rng.range(0, Math.PI * 2);

  // 2 alternating star whorls (3 inner + 3 outer tepals)
  for (let whorl = 0; whorl < 2; whorl++) {
    const count = 3;
    const offset = whorl * (Math.PI / 3);
    const lenMul = whorl === 0 ? 1.02 : 0.95;

    for (let i = 0; i < count; i++) {
      const theta = baseAngle + offset + (i * Math.PI * 2) / count;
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
        gStart: gStart + whorl * 0.05,
        gEnd,
        phase: phase + i * 0.8 + whorl,
        uSteps: 4,
        vSteps: 7,
        evalLocal(u, v) {
          // Trumpet flare then graceful outward recurve at the tip
          const r = (0.02 + Math.pow(v, 0.88) * 0.34) * lenMul;
          const archY = Math.sin(v * Math.PI * 0.74) * 0.25 - Math.pow(v, 3.1) * 0.14;
          const width = Math.sin(Math.pow(v, 0.65) * Math.PI) * 0.088;
          // Characteristic concave lily midrib ridge
          const ridge = (1 - u * u) * 0.018 * Math.sin(v * Math.PI);
          return vec3(
            cosT * r + perpX * u * width,
            archY + ridge,
            sinT * r + perpZ * u * width,
          );
        },
      });
    }
  }

  // 6 dramatic arching stamen filaments with bright pollen anthers
  for (let s = 0; s < 6; s++) {
    const a = baseAngle + (s / 6) * Math.PI * 2 + 0.28;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    let prev = toWorld(vec3(0, 0.02, 0), head, headBasis, scale);

    for (let k = 1; k <= 5; k++) {
      const v = k / 5;
      const r = v * 0.145;
      const y = 0.02 + Math.sin(v * Math.PI * 0.65) * 0.24 + v * 0.04;
      const cur = toWorld(vec3(cosA * r, y, sinA * r), head, headBasis, scale);
      builder.addSegment(prev, cur, head, {
        width: 0.72,
        alpha: 0.74,
        role: 'core',
        color: 'gold',
        growthStart: gStart + 0.12,
        growthEnd: gEnd,
        swayA: computeSwayWeight(prev.y, tie.y),
        swayB: computeSwayWeight(cur.y, tie.y),
        phase: phase + s * 0.3,
      });
      prev = cur;
    }

    builder.addPoint(prev, head, {
      size: 2.8,
      alpha: 0.98,
      role: 'core',
      color: 'gold',
      growthStart: gStart + 0.18,
      growthEnd: gEnd,
      sway: computeSwayWeight(prev.y, tie.y),
      phase: phase + s * 0.9,
    });
  }
}
