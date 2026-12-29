import { COLOR_MAP, THEME_MAP } from '../shared/constants';
import type { ColorKey, ThemeId } from '../shared/types';
import { clamp } from './math3d';
import type { GeometryRole, PointTone } from './types';

type RGB = [number, number, number];
export type RGB01 = [number, number, number];

const SHADE_BINS = 12;
const SHADE_MIN = 0.36;
const SHADE_MAX = 1.36;

interface ColorBins {
  css: string[];
  rgb: RGB01[];
}

function parseHex(hex: string): RGB {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function shadeRgbTuple(base: RGB, shade: number, isLightTheme: boolean): RGB {
  let r: number;
  let g: number;
  let b: number;

  if (shade < 1) {
    // Shift shadows slightly deeper & richer (avoid dull linear greying)
    const darkFactor = Math.pow(clamp(shade, 0.25, 1), isLightTheme ? 0.95 : 1.18);
    r = base[0] * darkFactor;
    g = base[1] * darkFactor * 0.94;
    b = base[2] * Math.min(1, darkFactor * 1.04);
  } else {
    const lift = clamp((shade - 1) * 1.35, 0, 0.72);
    const hi: RGB = isLightTheme ? [255, 248, 236] : [255, 246, 250];
    r = base[0] + (hi[0] - base[0]) * lift;
    g = base[1] + (hi[1] - base[1]) * lift;
    b = base[2] + (hi[2] - base[2]) * lift;
  }

  return [
    Math.round(clamp(r, 0, 255)),
    Math.round(clamp(g, 0, 255)),
    Math.round(clamp(b, 0, 255)),
  ];
}

/**
 * Precomputed zero-allocation botanical color shader table for a given theme.
 * Maps (role, colorKey, tone, shade) -> shaded CSS rgb string or normalized RGB01 in O(1).
 */
export class BotanicalColorLUT {
  private themeId: ThemeId;
  private readonly cache = new Map<string, ColorBins>();

  constructor(themeId: ThemeId) {
    this.themeId = themeId;
  }

  public setTheme(themeId: ThemeId): void {
    if (this.themeId === themeId) return;
    this.themeId = themeId;
    this.cache.clear();
  }

  public resolve(
    role: GeometryRole,
    colorKey: ColorKey,
    tone: PointTone = 'base',
    shade = 1,
  ): string {
    const { bins, idx } = this.lookup(role, colorKey, tone, shade);
    return bins.css[idx]!;
  }

  public resolveRgb(
    role: GeometryRole,
    colorKey: ColorKey,
    tone: PointTone = 'base',
    shade = 1,
  ): RGB01 {
    const { bins, idx } = this.lookup(role, colorKey, tone, shade);
    return bins.rgb[idx]!;
  }

  private lookup(
    role: GeometryRole,
    colorKey: ColorKey,
    tone: PointTone,
    shade: number,
  ): { bins: ColorBins; idx: number } {
    const key = `${role}|${colorKey}|${tone}`;
    let bins = this.cache.get(key);
    if (!bins) {
      bins = this.buildBins(role, colorKey, tone);
      this.cache.set(key, bins);
    }
    const norm = (clamp(shade, SHADE_MIN, SHADE_MAX) - SHADE_MIN) / (SHADE_MAX - SHADE_MIN);
    const idx = Math.min(SHADE_BINS - 1, Math.max(0, Math.round(norm * (SHADE_BINS - 1))));
    return { bins, idx };
  }

  private buildBins(role: GeometryRole, colorKey: ColorKey, tone: PointTone): ColorBins {
    const theme = THEME_MAP[this.themeId];
    const isLight = theme.isLight;
    const palette = COLOR_MAP[colorKey];
    const petalPrimary = parseHex(isLight ? palette.lightPrimary : palette.darkPrimary);
    const petalHighlight = parseHex(isLight ? palette.lightHighlight : palette.darkHighlight);

    let baseRgb: RGB;

    if (tone === 'throat') {
      // Luminous sunlit chartreuse-gold lily/tulip/rose throat
      const chartreuse: RGB = isLight ? [168, 152, 34] : [214, 228, 78];
      baseRgb = mixRgb(chartreuse, petalHighlight, 0.16);
    } else if (tone === 'freckle') {
      // Rich dark wine/crimson botanical speckles (Stargazer lily / orchid)
      baseRgb = isLight ? [82, 14, 30] : [76, 10, 28];
    } else if (tone === 'anther') {
      // Warm burnt-terracotta saffron pollen capsules
      baseRgb = isLight ? [178, 74, 18] : [228, 114, 46];
    } else if (tone === 'bud') {
      // Natural sunlit olive-lime closed flower bud
      baseRgb = isLight ? [102, 134, 46] : [164, 198, 76];
    } else if (tone === 'edge') {
      // Frosted velvety ruffled rim
      baseRgb = isLight
        ? mixRgb(petalPrimary, [255, 250, 242], 0.35)
        : mixRgb(petalHighlight, [255, 252, 255], 0.62);
    } else if (tone === 'fuzz') {
      // Whisper-soft translucent edge cilia hairs
      baseRgb = isLight
        ? mixRgb(petalPrimary, [160, 140, 125], 0.45)
        : mixRgb(petalHighlight, [255, 255, 255], 0.72);
    } else if (role === 'stem') {
      // Rich natural botanical olive-moss stalk (more organic than neon mint)
      baseRgb = isLight ? [68, 106, 54] : [102, 156, 78];
    } else if (role === 'leaf') {
      baseRgb = isLight ? [78, 122, 62] : [126, 180, 92];
    } else if (role === 'wrap') {
      baseRgb = isLight ? [112, 92, 66] : [218, 228, 248];
    } else if (role === 'core') {
      baseRgb = petalHighlight;
    } else if (role === 'petalHighlight') {
      baseRgb = petalHighlight;
    } else {
      // Rich saturated velvet petal body (slightly deeper than pastel highlight so 3D shading pops)
      baseRgb = isLight
        ? petalPrimary
        : mixRgb(petalPrimary, [Math.round(petalPrimary[0] * 0.85), Math.round(petalPrimary[1] * 0.68), Math.round(petalPrimary[2] * 0.76)], 0.25);
    }

    const css: string[] = new Array<string>(SHADE_BINS);
    const rgb: RGB01[] = new Array<RGB01>(SHADE_BINS);
    for (let i = 0; i < SHADE_BINS; i++) {
      const sh = SHADE_MIN + (i / (SHADE_BINS - 1)) * (SHADE_MAX - SHADE_MIN);
      const [r, g, b] = shadeRgbTuple(baseRgb, sh, isLight);
      css[i] = `rgb(${r},${g},${b})`;
      rgb[i] = [r / 255, g / 255, b / 255];
    }
    return { css, rgb };
  }
}
