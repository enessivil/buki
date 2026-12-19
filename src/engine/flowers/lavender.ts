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
 * Lavanta (Provence Velvet Lavender): Graceful spike with lush multi-grain stippled
 * blossom whorls transitioning from deep shaded violet calyxes to frosted lilac tips.
 */
export function buildLavender(
  builder: GeometryBuilder,
  placement: StemPlacement,
  rng: SeededRng,
): void {
  const { base, tie, head, color, scale, stagger, phase, total } = placement;
  const dens = densityForBouquet(total);

  const curve = buildStem(builder, base, tie, head, color, stagger, phase, rng, 2, 0.74, total);
  const gStart = stagger + 0.28;
  const gEnd = Math.min(0.98, gStart + 0.44);

  const tiers = 11;
  for (let tier = 0; tier < tiers; tier++) {
    const f = tier / (tiers - 1);
    const tStem = 0.56 + f * 0.44;
    const center = curve.sample(tStem);
    const tangent = curve.tangent(tStem);
    const basis = buildBasisFromUp(tangent, phase + tier * 0.9);
    const florets = tier === tiers - 1 ? 5 : 8;
    const ringR = (0.076 - f * 0.038) * scale;
    const tierG = gStart + f * 0.16;

    for (let j = 0; j < florets; j++) {
      const a = (j / florets) * Math.PI * 2 + tier * 0.55;
      const reach = ringR * rng.range(0.82, 1.24);
      const lift = (0.036 + rng.range(-0.008, 0.018)) * scale;

      // Dense stippled floret bud cluster (4-6 grains per floret for real velvety fullness)
      const grains = Math.max(4, Math.round(6 * dens));
      for (let g = 0; g < grains; g++) {
        const gf = g / (grains - 1);
        const jr = rng.signed() * 0.012 * scale;
        const jz = rng.signed() * 0.012 * scale;
        const pt = toWorld(
          vec3(
            Math.cos(a) * reach * (0.28 + gf * 0.78) + jr,
            lift * (0.2 + gf * 0.9) + rng.signed() * 0.01 * scale,
            Math.sin(a) * reach * (0.28 + gf * 0.78) + jz,
          ),
          center,
          basis,
        );

        const isTip = gf > 0.78;
        const isCalyx = gf < 0.22;
        builder.addPoint(pt, center, {
          size: isTip ? 1.85 - f * 0.35 : 1.35 * rng.range(0.85, 1.15),
          alpha: isTip ? 0.95 : 0.86,
          role: isCalyx ? 'leaf' : isTip ? 'petalHighlight' : 'petal',
          color,
          tone: isCalyx ? 'bud' : isTip && j % 2 === 0 ? 'edge' : 'base',
          shade: isCalyx ? 0.65 : 0.62 + gf * 0.62,
          silkAnchor: isTip && j === 0 && tier % 2 === 0,
          growthStart: tierG + gf * 0.04,
          growthEnd: gEnd,
          sway: computeSwayWeight(pt.y, tie.y),
          phase: phase + tier * 0.5 + j * 0.3 + gf,
        });
      }
    }
  }
}
