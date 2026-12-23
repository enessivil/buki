import { describe, expect, it } from 'vitest';
import { buildBouquetGeometry } from '../src/engine/bouquetLayout';
import {
  createCamera,
  DEFAULT_CAMERA_ZOOM,
  getBouquetVerticalAnchor,
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
  projectVec3,
  simplifyPolyline,
  vec3,
} from '../src/engine/math3d';
import { createRng } from '../src/engine/prng';
import { createDefaultBouquetConfig, SPECIES_CATALOG, WRAP_CATALOG } from '../src/shared/constants';

describe('3D botanical engine math & geometry', () => {
  it('produces identical deterministic sequences for the same PRNG seed', () => {
    const a = createRng(2026);
    const b = createRng(2026);
    for (let i = 0; i < 20; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  it('projects 3D points cleanly into screen space without NaN', () => {
    const cam = createCamera();
    const p = projectVec3(
      vec3(0, 0.2, 0),
      cam,
      1000,
      800,
      Math.sin(cam.yaw),
      Math.cos(cam.yaw),
      Math.sin(cam.pitch),
      Math.cos(cam.pitch),
    );
    expect(p.visible).toBe(true);
    expect(Number.isFinite(p.sx)).toBe(true);
    expect(Number.isFinite(p.sy)).toBe(true);
    expect(p.scale).toBeGreaterThan(0);
    expect(cam.zoom).toBe(DEFAULT_CAMERA_ZOOM);
    expect(MIN_CAMERA_ZOOM).toBeLessThan(DEFAULT_CAMERA_ZOOM);
    expect(MAX_CAMERA_ZOOM).toBeGreaterThan(DEFAULT_CAMERA_ZOOM);
    expect(getBouquetVerticalAnchor(360, 740)).toBeGreaterThan(0.4);
    expect(getBouquetVerticalAnchor(1440, 900)).toBeGreaterThan(0.4);
  });

  it('simplifies noisy freehand strokes cleanly via RDP', () => {
    const dense: Array<[number, number]> = [];
    for (let i = 0; i <= 50; i++) {
      dense.push([i / 50, (i / 50) * 0.5]);
    }
    const simplified = simplifyPolyline(dense, 0.01, 64);
    expect(simplified.length).toBe(2);
    expect(simplified[0]).toEqual([0, 0]);
    expect(simplified[1]).toEqual([1, 0.5]);
  });

  it('builds valid finite geometry across all 10 botanical species and all 4 wrap styles', () => {
    const allFlowers = SPECIES_CATALOG.map((sp) => ({
      species: sp.id,
      color: sp.defaultColor,
    }));

    for (const wrap of WRAP_CATALOG) {
      const config = {
        ...createDefaultBouquetConfig(555),
        flowers: allFlowers,
        wrap: wrap.id,
      };
      const scene = buildBouquetGeometry(config);
      expect(scene.points.length).toBeGreaterThan(4000);
      expect(scene.segments.length).toBeGreaterThan(150);
      expect(scene.quads.length).toBeGreaterThan(200);
      expect(scene.flowerHeads.length).toBe(allFlowers.length);
      for (const head of scene.flowerHeads) {
        expect(Number.isFinite(head.x)).toBe(true);
        expect(Number.isFinite(head.y)).toBe(true);
        expect(head.radius).toBeGreaterThan(0);
      }
      for (const pt of scene.points) {
        expect(Number.isFinite(pt.x)).toBe(true);
        expect(Number.isFinite(pt.y)).toBe(true);
        expect(Number.isFinite(pt.z)).toBe(true);
        if (pt.shade !== undefined) {
          expect(Number.isFinite(pt.shade)).toBe(true);
        }
      }
      for (const seg of scene.segments) {
        expect(Number.isFinite(seg.ax)).toBe(true);
        expect(Number.isFinite(seg.bx)).toBe(true);
      }
    }
  });

  it('progressively expands bouquet spread and preserves airy spacing as stems increase', () => {
    const small = buildBouquetGeometry({
      ...createDefaultBouquetConfig(777),
      flowers: [
        { species: 'rose', color: 'crimson' },
        { species: 'tulip', color: 'blush' },
        { species: 'lily', color: 'ivory' },
      ],
    });
    const large = buildBouquetGeometry({
      ...createDefaultBouquetConfig(777),
      flowers: [
        { species: 'rose', color: 'crimson' },
        { species: 'tulip', color: 'blush' },
        { species: 'lily', color: 'ivory' },
        { species: 'peony', color: 'blush' },
        { species: 'sunflower', color: 'gold' },
        { species: 'orchid', color: 'violet' },
        { species: 'daisy', color: 'ivory' },
        { species: 'rose', color: 'sunset' },
        { species: 'tulip', color: 'gold' },
        { species: 'babysbreath', color: 'ivory' },
        { species: 'eucalyptus', color: 'emerald' },
      ],
    });

    const maxRadius = (heads: typeof small.flowerHeads): number =>
      heads.reduce((acc, h) => Math.max(acc, Math.hypot(h.x, h.z)), 0);

    expect(maxRadius(large.flowerHeads)).toBeGreaterThan(maxRadius(small.flowerHeads) + 0.25);

    // Every pair of hero blooms in the 11-stem fluffy bouquet keeps healthy breathing distance
    const heroHeads = large.flowerHeads.slice(0, 9);
    let minPairDist = Infinity;
    for (let i = 0; i < heroHeads.length; i++) {
      for (let j = i + 1; j < heroHeads.length; j++) {
        const a = heroHeads[i]!;
        const b = heroHeads[j]!;
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        minPairDist = Math.min(minPairDist, d);
      }
    }
    expect(minPairDist).toBeGreaterThan(0.32);
  });
});
