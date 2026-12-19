import { buildBasisFromUp, toWorld, vec3 } from '../math3d';
import type { SeededRng } from '../prng';
import type { StemPlacement } from '../types';
import {
  buildStem,
  computeSwayWeight,
  densityForBouquet,
  type GeometryBuilder,
} from './helpers';

/**
 * Okaliptüs (Silver-Dollar Eucalyptus): Arching botanical greenery stem with opposite
 * pairs of silky velvety orbicular silvery-sage leaves and frosted rims.
 */
export function buildEucalyptus(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 0, 1, total);
  const gStart = stagger + 0.24;
  const gEnd = Math.min(0.98, gStart + 0.44);

  const pairs = 7;
  for (let i = 0; i < pairs; i++) {
    const f = i / (pairs - 1);
    const tStem = 0.42 + f * 0.56;
    const origin = curve.sample(tStem);
    const tangent = curve.tangent(tStem);
    const twist = phase + i * 1.15;
    const basis = buildBasisFromUp(tangent, twist);
    const leafR = (0.078 - f * 0.032) * scale;
    const pairG = gStart + f * 0.16;

    for (const side of [-1, 1]) {
      const leafCenter = toWorld(vec3(side * (leafR * 0.96), 0.02 * scale, 0), origin, basis);
      const rimSteps = 8;
      const rimPts = [];
      for (let k = 0; k < rimSteps; k++) {
        const a = (k / rimSteps) * Math.PI * 2;
        const local = vec3(
          side * (leafR * 0.18 + (0.5 + Math.cos(a) * 0.5) * leafR * 1.56),
          Math.sin(a) * leafR * 0.92 + 0.02 * scale,
          Math.sin(a * 2) * leafR * 0.14,
        );
        rimPts.push(toWorld(local, origin, basis));
      }

      // Silky silvery-sage orbicular leaf quads
      for (let k = 0; k < rimSteps; k += 2) {
        const p0 = rimPts[k]!;
        const p1 = rimPts[(k + 1) % rimSteps]!;
        const p2 = rimPts[(k + 2) % rimSteps]!;
        builder.addQuad(leafCenter, p0, p1, p2, origin, {
          alpha: 0.78,
          role: 'petal',
          color,
          tone: 'base',
          shade: 0.72 + (k / rimSteps) * 0.34,
          growthStart: pairG,
          growthEnd: gEnd,
          sway: computeSwayWeight(leafCenter.y, tie.y),
          phase,
        });
      }

      // Delicate frosted stipple rim & velvet dust on eucalyptus leaf
      const rings = Math.max(2, Math.round(3 * dens));
      for (let r = 1; r <= rings; r++) {
        const rf = r / rings;
        const count = Math.max(6, Math.round(rf * 14 * dens));
        const isRim = r === rings;
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2 + r * 0.4 + rng.signed() * 0.15;
          const local = vec3(
            side * (leafR * 0.18 + (0.5 + Math.cos(a) * 0.5 * rf) * leafR * 1.56),
            Math.sin(a) * rf * leafR * 0.92 + 0.02 * scale,
            Math.sin(a * 2) * rf * leafR * 0.14,
          );
          const world = toWorld(local, origin, basis);
          builder.addPoint(world, origin, {
            size: isRim ? 1.15 : 1.1,
            alpha: isRim ? 0.86 : 0.75,
            role: 'petal',
            color,
            tone: isRim ? 'edge' : 'base',
            shade: 0.72 + (Math.sin(a) * 0.22 + 0.22) + (isRim ? 0.2 : 0),
            silkAnchor: isRim && k === 0 && i % 2 === 0,
            growthStart: pairG + rf * 0.04,
            growthEnd: gEnd,
            sway: computeSwayWeight(world.y, tie.y),
            phase: phase + i + k * 0.2,
          });
        }
      }
    }
  }
}
