import { COLOR_MAP, THEME_MAP } from '../shared/constants';
import type { ColorKey, ThemeId } from '../shared/types';
import { clamp, getBouquetVerticalAnchor, type Camera3D } from './math3d';
import type { BotanicalColorLUT, RGB01 } from './paletteShader';
import type { BotanicalSegment, BouquetSceneGeometry } from './types';

function parseHex01(hex: string): RGB01 {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function resolveSegmentRgb(
  role: BotanicalSegment['role'],
  colorKey: ColorKey,
  themeId: ThemeId,
): RGB01 {
  const theme = THEME_MAP[themeId];
  if (role === 'stem') return parseHex01(theme.stemPrimary);
  if (role === 'leaf') return parseHex01(theme.stemHighlight);
  if (role === 'wrap') return parseHex01(theme.wrapStroke);
  const palette = COLOR_MAP[colorKey];
  if (role === 'petalHighlight' || role === 'core') {
    return parseHex01(theme.isLight ? palette.lightHighlight : palette.darkHighlight);
  }
  return parseHex01(theme.isLight ? palette.lightPrimary : palette.darkPrimary);
}

// Shared GLSL botanical unfold, breeze sway & exact projectVec3 camera projection
const SHARED_GLSL_HELPERS = `
float easeOutCubic(float t) {
  float c = clamp(t, 0.0, 1.0);
  float m = 1.0 - c;
  return 1.0 - m * m * m;
}

float easeOutBack(float t) {
  float c = clamp(t, 0.0, 1.0);
  float c1 = 1.45;
  float c3 = c1 + 1.0;
  float m = c - 1.0;
  return 1.0 + c3 * m * m * m + c1 * m * m;
}

vec3 displaceVertex(
  vec3 pos,
  vec3 anchor,
  float unfold,
  float sway,
  float phase,
  float uTime,
  float uWindMul,
  vec2 uGust
) {
  vec3 u = mix(anchor, pos, unfold);
  float s = sway * uWindMul;
  if (s <= 0.0005) return u;
  float wx = sin(uTime * 0.95 + phase * 0.7) * 0.068 + sin(uTime * 2.15 + phase * 1.4) * 0.024 + uGust.x;
  float wz = cos(uTime * 0.72 + phase * 0.6) * 0.048 + sin(uTime * 1.65 + phase) * 0.018 + uGust.y;
  return vec3(u.x + wx * s, u.y - abs(wx) * s * 0.14, u.z + wz * s);
}

vec4 projectToClip(
  vec3 p,
  float uSinY,
  float uCosY,
  float uSinP,
  float uCosP,
  float uCamDistOverZoom,
  float uCenterY,
  float uFocal,
  vec2 uViewport,
  float uAnchorY,
  float depthBias,
  out float outCamZ
) {
  float py = p.y - uCenterY;
  float rx = p.x * uCosY - p.z * uSinY;
  float rz1 = p.x * uSinY + p.z * uCosY;
  float ry = py * uCosP - rz1 * uSinP;
  float rz = py * uSinP + rz1 * uCosP;
  float camZ = uCamDistOverZoom + rz;
  outCamZ = camZ;

  float nearP = 0.25;
  float farP = 20.0;
  float zBiased = max(nearP + 0.01, camZ + depthBias);
  float clipX = (2.0 * uFocal / uViewport.x) * rx;
  float clipY = (1.0 - 2.0 * uAnchorY) * camZ + (2.0 * uFocal / uViewport.y) * ry;
  float clipZ = ((farP + nearP) * zBiased - 2.0 * farP * nearP) / (farP - nearP);
  return vec4(clipX, clipY, clipZ, camZ);
}
`;

const QUAD_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aAnchor;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 aAnim; // growthStart, growthEnd, sway, phase
layout(location = 4) in float aIsPetal;

uniform float uGrowth;
uniform float uTime;
uniform float uWindMul;
uniform vec2 uGust;
uniform float uSinY;
uniform float uCosY;
uniform float uSinP;
uniform float uCosP;
uniform float uCamDistOverZoom;
uniform float uCenterY;
uniform float uFocal;
uniform vec2 uViewport;
uniform float uAnchorY;

out vec4 vColor;

${SHARED_GLSL_HELPERS}

void main() {
  float p = smoothstep(aAnim.x, aAnim.y, uGrowth);
  if (p <= 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vColor = vec4(0.0);
    return;
  }
  float unfold = aIsPetal > 0.5 ? easeOutBack(p) : easeOutCubic(p);
  vec3 wp = displaceVertex(aPos, aAnchor, unfold, aAnim.z, aAnim.w, uTime, uWindMul, uGust);
  float camZ;
  // Tiny far bias (+0.016) so petal surface freckles & stipple dots always stay crisply on top
  gl_Position = projectToClip(
    wp, uSinY, uCosY, uSinP, uCosP,
    uCamDistOverZoom, uCenterY, uFocal, uViewport, uAnchorY,
    0.016, camZ
  );
  if (camZ <= 0.25) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vColor = vec4(0.0);
    return;
  }
  float alpha = clamp(min(1.0, aColor.a * 1.14) * p, 0.02, 1.0);
  vColor = vec4(aColor.rgb, alpha);
}
`;

const QUAD_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  if (vColor.a <= 0.005) discard;
  fragColor = vec4(vColor.rgb * vColor.a, vColor.a);
}
`;

const SEG_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosA;
layout(location = 1) in vec3 aPosB;
layout(location = 2) in vec3 aAnchor;
layout(location = 3) in vec4 aColor;
layout(location = 4) in vec4 aAnim; // growthStart, growthEnd, swayA, swayB
layout(location = 5) in vec4 aMeta; // phase, width, endFactor(0 or 1), side(-1 or +1)
layout(location = 6) in float aIsPetal;

uniform float uGrowth;
uniform float uTime;
uniform float uWindMul;
uniform vec2 uGust;
uniform float uSinY;
uniform float uCosY;
uniform float uSinP;
uniform float uCosP;
uniform float uCamDistOverZoom;
uniform float uCenterY;
uniform float uFocal;
uniform vec2 uViewport;
uniform float uAnchorY;
uniform float uDotScale;
uniform float uThemeAlpha;

out vec4 vColor;
out float vSide;

${SHARED_GLSL_HELPERS}

void main() {
  float p = smoothstep(aAnim.x, aAnim.y, uGrowth);
  if (p <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vColor = vec4(0.0);
    vSide = 0.0;
    return;
  }
  float unfold = aIsPetal > 0.5 ? easeOutBack(p) : easeOutCubic(p);
  vec3 wpA = displaceVertex(aPosA, aAnchor, unfold, aAnim.z, aMeta.x, uTime, uWindMul, uGust);
  vec3 wpB = displaceVertex(aPosB, aAnchor, unfold, aAnim.w, aMeta.x, uTime, uWindMul, uGust);

  float camZA;
  float camZB;
  vec4 clipA = projectToClip(
    wpA, uSinY, uCosY, uSinP, uCosP,
    uCamDistOverZoom, uCenterY, uFocal, uViewport, uAnchorY,
    0.006, camZA
  );
  vec4 clipB = projectToClip(
    wpB, uSinY, uCosY, uSinP, uCosP,
    uCamDistOverZoom, uCenterY, uFocal, uViewport, uAnchorY,
    0.006, camZB
  );
  if (camZA <= 0.25 || camZB <= 0.25) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vColor = vec4(0.0);
    vSide = 0.0;
    return;
  }

  vec2 ndcA = clipA.xy / clipA.w;
  vec2 ndcB = clipB.xy / clipB.w;
  vec2 screenDir = (ndcB - ndcA) * uViewport * 0.5;
  float len = length(screenDir);
  vec2 normalPx = len > 0.001 ? vec2(-screenDir.y, screenDir.x) / len : vec2(0.0, 1.0);

  float minDim = min(uViewport.x, uViewport.y);
  float projScale = (uFocal / camZA) / (minDim * 0.27);
  float lineW = max(0.55, aMeta.y * uDotScale * min(projScale, 1.55));
  vec2 offsetNdc = (normalPx * (lineW * 0.54) * aMeta.w) / (uViewport * 0.5);

  vec4 curClip = aMeta.z > 0.5 ? clipB : clipA;
  gl_Position = vec4(curClip.xy + offsetNdc * curClip.w, curClip.z, curClip.w);

  float avgDepth = (camZA + camZB) * 0.5;
  float depthFade = clamp(1.24 - avgDepth * 0.09, 0.32, 1.0);
  float alpha = clamp(aColor.a * p * depthFade * uThemeAlpha, 0.01, 1.0);
  vColor = vec4(aColor.rgb, alpha);
  vSide = aMeta.w;
}
`;

const SEG_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
in float vSide;
out vec4 fragColor;
void main() {
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vSide));
  float a = vColor.a * edge;
  if (a <= 0.004) discard;
  fragColor = vec4(vColor.rgb * a, a);
}
`;

const POINT_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aAnchor;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 aAnim; // growthStart, growthEnd, sway, phase
layout(location = 4) in vec2 aMeta; // size, isPetal

uniform float uGrowth;
uniform float uTime;
uniform float uWindMul;
uniform float uReducedMotion;
uniform vec2 uGust;
uniform float uSinY;
uniform float uCosY;
uniform float uSinP;
uniform float uCosP;
uniform float uCamDistOverZoom;
uniform float uCenterY;
uniform float uFocal;
uniform vec2 uViewport;
uniform float uAnchorY;
uniform float uDotScale;
uniform float uDpr;

out vec4 vColor;

${SHARED_GLSL_HELPERS}

void main() {
  float p = smoothstep(aAnim.x, aAnim.y, uGrowth);
  if (p <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec4(0.0);
    return;
  }
  float unfold = aMeta.y > 0.5 ? easeOutBack(p) : easeOutCubic(p);
  vec3 wp = displaceVertex(aPos, aAnchor, unfold, aAnim.z, aAnim.w, uTime, uWindMul, uGust);
  float camZ;
  gl_Position = projectToClip(
    wp, uSinY, uCosY, uSinP, uCosP,
    uCamDistOverZoom, uCenterY, uFocal, uViewport, uAnchorY,
    -0.012, camZ
  );
  if (camZ <= 0.25) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec4(0.0);
    return;
  }

  float minDim = min(uViewport.x, uViewport.y);
  float projScale = (uFocal / camZ) / (minDim * 0.27);
  float rad = max(0.55, aMeta.x * uDotScale * min(projScale, 1.65) * (0.65 + 0.35 * p));
  gl_PointSize = clamp(rad * 2.0 * uDpr, 1.25, 28.0);

  float shimmer = uReducedMotion > 0.5 ? 1.0 : (0.93 + 0.07 * sin(uTime * 2.4 + aAnim.w));
  float depthFade = clamp(1.3 - camZ * 0.08, 0.46, 1.0);
  float alpha = clamp(aColor.a * p * depthFade * shimmer, 0.02, 1.0);
  vColor = vec4(aColor.rgb, alpha);
}
`;

const POINT_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d);
  if (r2 > 0.25) discard;
  float edge = 1.0 - smoothstep(0.14, 0.25, r2);
  float a = vColor.a * edge;
  if (a <= 0.004) discard;
  fragColor = vec4(vColor.rgb * a, a);
}
`;

interface QuadUniforms {
  uGrowth: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uWindMul: WebGLUniformLocation | null;
  uGust: WebGLUniformLocation | null;
  uSinY: WebGLUniformLocation | null;
  uCosY: WebGLUniformLocation | null;
  uSinP: WebGLUniformLocation | null;
  uCosP: WebGLUniformLocation | null;
  uCamDistOverZoom: WebGLUniformLocation | null;
  uCenterY: WebGLUniformLocation | null;
  uFocal: WebGLUniformLocation | null;
  uViewport: WebGLUniformLocation | null;
  uAnchorY: WebGLUniformLocation | null;
}

interface SegUniforms extends QuadUniforms {
  uDotScale: WebGLUniformLocation | null;
  uThemeAlpha: WebGLUniformLocation | null;
}

interface PointUniforms extends QuadUniforms {
  uReducedMotion: WebGLUniformLocation | null;
  uDotScale: WebGLUniformLocation | null;
  uDpr: WebGLUniformLocation | null;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function queryBaseUniforms(gl: WebGL2RenderingContext, p: WebGLProgram): QuadUniforms {
  return {
    uGrowth: gl.getUniformLocation(p, 'uGrowth'),
    uTime: gl.getUniformLocation(p, 'uTime'),
    uWindMul: gl.getUniformLocation(p, 'uWindMul'),
    uGust: gl.getUniformLocation(p, 'uGust'),
    uSinY: gl.getUniformLocation(p, 'uSinY'),
    uCosY: gl.getUniformLocation(p, 'uCosY'),
    uSinP: gl.getUniformLocation(p, 'uSinP'),
    uCosP: gl.getUniformLocation(p, 'uCosP'),
    uCamDistOverZoom: gl.getUniformLocation(p, 'uCamDistOverZoom'),
    uCenterY: gl.getUniformLocation(p, 'uCenterY'),
    uFocal: gl.getUniformLocation(p, 'uFocal'),
    uViewport: gl.getUniformLocation(p, 'uViewport'),
    uAnchorY: gl.getUniformLocation(p, 'uAnchorY'),
  };
}

/**
 * Hardware-accelerated WebGL2 GPU renderer for the 3D botanical bouquet
 * (velvet petal quads + stalks/wrap/ribbon + 15k pointillist stipple dots).
 * Uploads static geometry ONCE per bouquet/theme change and runs all 3D math,
 * wind sway, bloom unfold, and Z-buffer depth occlusion on the GPU in < 0.5 ms.
 */
export class WebGLBouquetRenderer {
  public readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly quadProg: WebGLProgram;
  private readonly segProg: WebGLProgram;
  private readonly pointProg: WebGLProgram;

  private readonly quadU: QuadUniforms;
  private readonly segU: SegUniforms;
  private readonly pointU: PointUniforms;

  private readonly quadVao: WebGLVertexArrayObject;
  private readonly quadVbo: WebGLBuffer;
  private readonly segVao: WebGLVertexArrayObject;
  private readonly segVbo: WebGLBuffer;
  private readonly pointVao: WebGLVertexArrayObject;
  private readonly pointVbo: WebGLBuffer;

  private quadVertexCount = 0;
  private opaqueSegVertexCount = 0;
  private translucentSegVertexCount = 0;
  private pointVertexCount = 0;
  private silkAnchorIndices: number[] = [];

  private contextLost = false;
  private lastSceneRef: BouquetSceneGeometry | null = null;
  private lastThemeId: ThemeId | null = null;
  private lastColorLUT: BotanicalColorLUT | null = null;

  public static create(): WebGLBouquetRenderer | null {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        depth: true,
        stencil: false,
        powerPreference: 'default',
        preserveDrawingBuffer: false,
      });
      if (!gl) return null;
      return new WebGLBouquetRenderer(canvas, gl);
    } catch {
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;

    const quadProg = linkProgram(gl, QUAD_VS, QUAD_FS);
    const segProg = linkProgram(gl, SEG_VS, SEG_FS);
    const pointProg = linkProgram(gl, POINT_VS, POINT_FS);
    if (!quadProg || !segProg || !pointProg) {
      if (quadProg) gl.deleteProgram(quadProg);
      if (segProg) gl.deleteProgram(segProg);
      if (pointProg) gl.deleteProgram(pointProg);
      throw new Error('WebGL2 shader compile/link failed');
    }

    this.quadProg = quadProg;
    this.segProg = segProg;
    this.pointProg = pointProg;

    this.quadU = queryBaseUniforms(gl, quadProg);
    this.segU = {
      ...queryBaseUniforms(gl, segProg),
      uDotScale: gl.getUniformLocation(segProg, 'uDotScale'),
      uThemeAlpha: gl.getUniformLocation(segProg, 'uThemeAlpha'),
    };
    this.pointU = {
      ...queryBaseUniforms(gl, pointProg),
      uReducedMotion: gl.getUniformLocation(pointProg, 'uReducedMotion'),
      uDotScale: gl.getUniformLocation(pointProg, 'uDotScale'),
      uDpr: gl.getUniformLocation(pointProg, 'uDpr'),
    };

    const quadVao = gl.createVertexArray();
    const quadVbo = gl.createBuffer();
    const segVao = gl.createVertexArray();
    const segVbo = gl.createBuffer();
    const pointVao = gl.createVertexArray();
    const pointVbo = gl.createBuffer();
    if (!quadVao || !quadVbo || !segVao || !segVbo || !pointVao || !pointVbo) {
      throw new Error('WebGL2 buffer allocation failed');
    }

    this.quadVao = quadVao;
    this.quadVbo = quadVbo;
    this.segVao = segVao;
    this.segVbo = segVbo;
    this.pointVao = pointVao;
    this.pointVbo = pointVbo;

    this.setupQuadVao();
    this.setupSegVao();
    this.setupPointVao();

    canvas.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      this.contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      if (this.lastSceneRef && this.lastThemeId && this.lastColorLUT) {
        this.uploadScene(this.lastSceneRef, this.lastThemeId, this.lastColorLUT);
      }
    });
  }

  public isAvailable(): boolean {
    return !this.contextLost && !this.gl.isContextLost();
  }

  public getSilkAnchorIndices(): readonly number[] {
    return this.silkAnchorIndices;
  }

  private setupQuadVao(): void {
    const gl = this.gl;
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    const stride = 15 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 40);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 56);
    gl.bindVertexArray(null);
  }

  private setupSegVao(): void {
    const gl = this.gl;
    gl.bindVertexArray(this.segVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.segVbo);
    const stride = 22 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 36);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 52);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, 68);
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 1, gl.FLOAT, false, stride, 84);
    gl.bindVertexArray(null);
  }

  private setupPointVao(): void {
    const gl = this.gl;
    gl.bindVertexArray(this.pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointVbo);
    const stride = 16 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 40);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride, 56);
    gl.bindVertexArray(null);
  }

  public uploadScene(
    scene: BouquetSceneGeometry,
    themeId: ThemeId,
    colorLUT: BotanicalColorLUT,
  ): void {
    this.lastSceneRef = scene;
    this.lastThemeId = themeId;
    this.lastColorLUT = colorLUT;
    if (!this.isAvailable()) return;

    const gl = this.gl;

    // 1. Pack velvet petal quads (6 vertices per quad = 2 triangles)
    const quads = scene.quads;
    const quadFloats = new Float32Array(quads.length * 6 * 15);
    let qOff = 0;
    for (let q = 0; q < quads.length; q++) {
      const qd = quads[q]!;
      const [r, g, b] = colorLUT.resolveRgb(qd.role, qd.color, qd.tone, qd.shade);
      const isPetal =
        qd.role === 'petal' || qd.role === 'petalHighlight' || qd.role === 'core' ? 1 : 0;

      const verts: ReadonlyArray<readonly [number, number, number]> = [
        [qd.ax, qd.ay, qd.az],
        [qd.bx, qd.by, qd.bz],
        [qd.cx, qd.cy, qd.cz],
        [qd.ax, qd.ay, qd.az],
        [qd.cx, qd.cy, qd.cz],
        [qd.dx, qd.dy, qd.dz],
      ];

      for (let v = 0; v < 6; v++) {
        const pt = verts[v]!;
        quadFloats[qOff++] = pt[0];
        quadFloats[qOff++] = pt[1];
        quadFloats[qOff++] = pt[2];
        quadFloats[qOff++] = qd.anchorX;
        quadFloats[qOff++] = qd.anchorY;
        quadFloats[qOff++] = qd.anchorZ;
        quadFloats[qOff++] = r;
        quadFloats[qOff++] = g;
        quadFloats[qOff++] = b;
        quadFloats[qOff++] = qd.alpha;
        quadFloats[qOff++] = qd.growthStart;
        quadFloats[qOff++] = qd.growthEnd;
        quadFloats[qOff++] = qd.sway;
        quadFloats[qOff++] = qd.phase;
        quadFloats[qOff++] = isPetal;
      }
    }
    this.quadVertexCount = quads.length * 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadFloats, gl.STATIC_DRAW);

    // 2. Pack structural segments sorted into opaque (stems/leaves/ribbon) then translucent (wrap)
    const opaqueSegs: BotanicalSegment[] = [];
    const translucentSegs: BotanicalSegment[] = [];
    for (let i = 0; i < scene.segments.length; i++) {
      const seg = scene.segments[i]!;
      if (seg.role === 'wrap' || seg.alpha < 0.55) {
        translucentSegs.push(seg);
      } else {
        opaqueSegs.push(seg);
      }
    }

    const allSegs = [...opaqueSegs, ...translucentSegs];
    const segFloats = new Float32Array(allSegs.length * 6 * 22);
    let sOff = 0;
    const corners: ReadonlyArray<readonly [number, number]> = [
      [0, -1],
      [1, -1],
      [1, 1],
      [0, -1],
      [1, 1],
      [0, 1],
    ];

    for (let i = 0; i < allSegs.length; i++) {
      const seg = allSegs[i]!;
      const [r, g, b] = resolveSegmentRgb(seg.role, seg.color, themeId);
      const isPetal =
        seg.role === 'petal' || seg.role === 'petalHighlight' || seg.role === 'core' ? 1 : 0;

      for (let v = 0; v < 6; v++) {
        const [endFactor, side] = corners[v]!;
        segFloats[sOff++] = seg.ax;
        segFloats[sOff++] = seg.ay;
        segFloats[sOff++] = seg.az;
        segFloats[sOff++] = seg.bx;
        segFloats[sOff++] = seg.by;
        segFloats[sOff++] = seg.bz;
        segFloats[sOff++] = seg.anchorX;
        segFloats[sOff++] = seg.anchorY;
        segFloats[sOff++] = seg.anchorZ;
        segFloats[sOff++] = r;
        segFloats[sOff++] = g;
        segFloats[sOff++] = b;
        segFloats[sOff++] = seg.alpha;
        segFloats[sOff++] = seg.growthStart;
        segFloats[sOff++] = seg.growthEnd;
        segFloats[sOff++] = seg.swayA;
        segFloats[sOff++] = seg.swayB;
        segFloats[sOff++] = seg.phase;
        segFloats[sOff++] = seg.width;
        segFloats[sOff++] = endFactor;
        segFloats[sOff++] = side;
        segFloats[sOff++] = isPetal;
      }
    }
    this.opaqueSegVertexCount = opaqueSegs.length * 6;
    this.translucentSegVertexCount = translucentSegs.length * 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.segVbo);
    gl.bufferData(gl.ARRAY_BUFFER, segFloats, gl.STATIC_DRAW);

    // 3. Pack pointillist velvet stipple dots + collect lightweight silkAnchor indices
    const points = scene.points;
    const pointFloats = new Float32Array(points.length * 16);
    const silkAnchors: number[] = [];
    let pOff = 0;

    for (let i = 0; i < points.length; i++) {
      const pt = points[i]!;
      if (pt.silkAnchor) {
        silkAnchors.push(i);
      }
      const [r, g, b] = colorLUT.resolveRgb(pt.role, pt.color, pt.tone ?? 'base', pt.shade ?? 1);
      const isPetal =
        pt.role === 'petal' || pt.role === 'petalHighlight' || pt.role === 'core' ? 1 : 0;

      pointFloats[pOff++] = pt.x;
      pointFloats[pOff++] = pt.y;
      pointFloats[pOff++] = pt.z;
      pointFloats[pOff++] = pt.anchorX;
      pointFloats[pOff++] = pt.anchorY;
      pointFloats[pOff++] = pt.anchorZ;
      pointFloats[pOff++] = r;
      pointFloats[pOff++] = g;
      pointFloats[pOff++] = b;
      pointFloats[pOff++] = pt.alpha;
      pointFloats[pOff++] = pt.growthStart;
      pointFloats[pOff++] = pt.growthEnd;
      pointFloats[pOff++] = pt.sway;
      pointFloats[pOff++] = pt.phase;
      pointFloats[pOff++] = pt.size;
      pointFloats[pOff++] = isPetal;
    }
    this.pointVertexCount = points.length;
    this.silkAnchorIndices = silkAnchors;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointVbo);
    gl.bufferData(gl.ARRAY_BUFFER, pointFloats, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  public render(
    width: number,
    height: number,
    dpr: number,
    cam: Camera3D,
    growth: number,
    time: number,
    windMul: number,
    reducedMotion: boolean,
    gustX: number,
    gustZ: number,
    themeId: ThemeId,
  ): boolean {
    if (!this.isAvailable()) return false;
    const gl = this.gl;

    const pixelW = Math.max(1, Math.round(width * dpr));
    const pixelH = Math.max(1, Math.round(height * dpr));
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }

    gl.viewport(0, 0, pixelW, pixelH);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const minDim = Math.min(width, height);
    const focal = minDim * cam.fov;
    const anchorY = getBouquetVerticalAnchor(width, height);
    const dotScale = clamp(minDim / 780, 0.56, 1.15);
    const sinY = Math.sin(cam.yaw);
    const cosY = Math.cos(cam.yaw);
    const sinP = Math.sin(cam.pitch);
    const cosP = Math.cos(cam.pitch);
    const camDistOverZoom = cam.distance / cam.zoom;
    const themeAlpha = THEME_MAP[themeId].isLight ? 0.85 : 0.82;

    const setSharedUniforms = (u: QuadUniforms): void => {
      gl.uniform1f(u.uGrowth, growth);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uWindMul, windMul);
      gl.uniform2f(u.uGust, gustX, gustZ);
      gl.uniform1f(u.uSinY, sinY);
      gl.uniform1f(u.uCosY, cosY);
      gl.uniform1f(u.uSinP, sinP);
      gl.uniform1f(u.uCosP, cosP);
      gl.uniform1f(u.uCamDistOverZoom, camDistOverZoom);
      gl.uniform1f(u.uCenterY, cam.centerY);
      gl.uniform1f(u.uFocal, focal);
      gl.uniform2f(u.uViewport, width, height);
      gl.uniform1f(u.uAnchorY, anchorY);
    };

    // Pass 1: Velvet petal & leaf quads (write Z-buffer for exact per-pixel 3D occlusion)
    if (this.quadVertexCount > 0) {
      gl.useProgram(this.quadProg);
      setSharedUniforms(this.quadU);
      gl.depthMask(true);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, this.quadVertexCount);
    }

    // Pass 2: Structural stalks, leaves & silk ribbon bow (opaque depth write), then translucent wrap
    if (this.opaqueSegVertexCount > 0 || this.translucentSegVertexCount > 0) {
      gl.useProgram(this.segProg);
      setSharedUniforms(this.segU);
      gl.uniform1f(this.segU.uDotScale, dotScale);
      gl.uniform1f(this.segU.uThemeAlpha, themeAlpha);
      gl.bindVertexArray(this.segVao);

      if (this.opaqueSegVertexCount > 0) {
        gl.depthMask(true);
        gl.drawArrays(gl.TRIANGLES, 0, this.opaqueSegVertexCount);
      }
      if (this.translucentSegVertexCount > 0) {
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, this.opaqueSegVertexCount, this.translucentSegVertexCount);
      }
    }

    // Pass 3: Pointillist velvet stipple dots & freckles (depth-tested against petals, no depth write)
    if (this.pointVertexCount > 0) {
      gl.useProgram(this.pointProg);
      setSharedUniforms(this.pointU);
      gl.uniform1f(this.pointU.uReducedMotion, reducedMotion ? 1 : 0);
      gl.uniform1f(this.pointU.uDotScale, dotScale);
      gl.uniform1f(this.pointU.uDpr, dpr);
      gl.depthMask(false);
      gl.bindVertexArray(this.pointVao);
      gl.drawArrays(gl.POINTS, 0, this.pointVertexCount);
    }

    gl.bindVertexArray(null);
    gl.depthMask(true);
    return true;
  }

  public destroy(): void {
    const gl = this.gl;
    gl.deleteVertexArray(this.quadVao);
    gl.deleteBuffer(this.quadVbo);
    gl.deleteVertexArray(this.segVao);
    gl.deleteBuffer(this.segVbo);
    gl.deleteVertexArray(this.pointVao);
    gl.deleteBuffer(this.pointVbo);
    gl.deleteProgram(this.quadProg);
    gl.deleteProgram(this.segProg);
    gl.deleteProgram(this.pointProg);
  }
}
