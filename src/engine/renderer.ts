import { COLOR_MAP, THEME_MAP } from '../shared/constants';
import type {
  BouquetConfig,
  ColorKey,
  DrawingStroke,
  ThemeId,
} from '../shared/types';
import { ConservatoryBackdrop } from './backdrop';
import { buildBouquetGeometry } from './bouquetLayout';
import { drawFloatingLabels, drawPointLineCharms, drawPointLineStrokes } from './charms';
import {
  clamp,
  createCamera,
  DEFAULT_CAMERA_ZOOM,
  easeOutBack,
  easeOutCubic,
  getBouquetVerticalAnchor,
  lerp,
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
  projectVec3,
  simplifyPolyline,
  smoothstep,
  updateCamera,
  type Camera3D,
  type Vec3,
} from './math3d';
import { BotanicalColorLUT } from './paletteShader';
import { encodeStoryVideo } from './storyVideoEncoder';
import type { BotanicalPoint, BotanicalSegment, BouquetSceneGeometry } from './types';
import { WebGLBouquetRenderer } from './webglBouquet';
import { AtmosphereField } from './wind';

export type InteractionMode = 'orbit' | 'draw' | 'arrange';

export interface RendererCallbacks {
  onStrokeComplete?: (stroke: DrawingStroke) => void;
  onMoveCharm?: (id: string, x: number, y: number) => void;
  onMoveLabel?: (id: string, x: number, y: number) => void;
  onTouchSparkle?: (normX: number, normY: number) => void;
  onZoomChange?: (zoomPercent: number) => void;
  onCanvasTapEmpty?: () => void;
  onTapRibbonTag?: () => void;
}

export interface ExportPosterOptions {
  format: 'story' | 'square';
  note: string;
  recipientName: string;
  senderName: string;
  floriographyHeadline: string;
}

export interface RecordStoryVideoOptions {
  note: string;
  recipientName: string;
  senderName: string;
  floriographyHeadline?: string;
  durationMs?: number;
  onProgress?: (percent: number) => void;
}

export interface RecordedVideoResult {
  blob: Blob;
  extension: 'mp4' | 'webm';
  mimeType: string;
  fps: number;
  framesRendered: number;
  durationSec: number;
}

export class BouquetRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly camera: Camera3D = createCamera();
  private readonly backdrop = new ConservatoryBackdrop();
  private readonly atmosphere = new AtmosphereField();
  private readonly colorLUT: BotanicalColorLUT;
  private readonly callbacks: RendererCallbacks;
  private readonly webgl: WebGLBouquetRenderer | null;
  private readonly isMobile: boolean;

  // Zero-allocation typed buffers for unified O(N) far-to-near depth sorting (Canvas 2D fallback)
  private bufCapacity = 0;
  private projX = new Float32Array(0);
  private projY = new Float32Array(0);
  private projRad = new Float32Array(0);
  private projAlpha = new Float32Array(0);
  private projDepth = new Float32Array(0);
  private pointActive = new Uint8Array(0);
  private quadCapacity = 0;
  private quadCoords = new Float32Array(0); // 8 floats per quad: ax,ay,bx,by,cx,cy,dx,dy
  private quadAlpha = new Float32Array(0);
  private quadDepth = new Float32Array(0);
  private quadActive = new Uint8Array(0);
  private sortCapacity = 0;
  private bucketNext = new Int32Array(0);
  private readonly bucketHead = new Int32Array(128);
  private readonly silkBands = new Map<number, number[]>();

  private config: BouquetConfig;
  private scene: BouquetSceneGeometry;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private rafId = 0;
  private lastTimestamp = 0;
  private lastRenderMs = 0;
  private elapsed = 0;

  private growth = 1;
  private targetGrowth = 1;
  private growthSpeed = 0.34;
  private drawingReveal = 1;
  private reducedMotion = false;
  private autoRotate = true;
  private paused = false;
  private recordingPaused = false;
  private qualityStep = 1; // 1 = full quality, 2 = adaptive half-step if FPS drops
  private lowFpsStreak = 0;
  private highFpsStreak = 0;

  private mode: InteractionMode = 'orbit';
  private brushColor: ColorKey = 'gold';
  private brushSize = 1.15;

  // Pointer & multi-touch pinch interaction state
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private activePointerId: number | null = null;
  private isPinching = false;
  private pinchStartDist = 0;
  private pinchStartZoom = DEFAULT_CAMERA_ZOOM;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerMoved = false;
  private activeStroke: DrawingStroke | null = null;
  private dragTarget: { type: 'charm' | 'label'; id: string } | null = null;
  private ribbonTagHitBox: { x: number; y: number; w: number; h: number } | null = null;
  private lastNotifiedZoomPct = 100;

  private resizeObserver: ResizeObserver;
  private readonly boundVisibility: () => void;
  private readonly boundResize: () => void;

  constructor(canvas: HTMLCanvasElement, initialConfig: BouquetConfig, callbacks: RendererCallbacks = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('HTML5 2D Canvas bağlamı oluşturulamadı.');
    }
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.config = initialConfig;
    this.isMobile =
      (window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
      Math.min(window.screen?.width || 1200, window.screen?.height || 1200) <= 820;
    this.colorLUT = new BotanicalColorLUT(initialConfig.theme);
    this.scene = buildBouquetGeometry(initialConfig);
    this.camera.distance = getIdealCameraDistance(initialConfig.flowers.length);
    this.camera.targetDistance = this.camera.distance;
    this.webgl = WebGLBouquetRenderer.create();
    if (this.webgl) {
      this.webgl.uploadScene(this.scene, initialConfig.theme, this.colorLUT);
    } else {
      this.ensureSortBuffers(this.scene.points.length, this.scene.quads.length);
    }
    this.atmosphere.rebuild(initialConfig.particles, initialConfig.theme);
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.resize();

    this.boundVisibility = () => {
      this.paused = document.hidden;
      if (!this.paused) {
        this.lastTimestamp = performance.now();
      }
    };
    this.boundResize = () => this.resize();
    document.addEventListener('visibilitychange', this.boundVisibility);
    window.addEventListener('resize', this.boundResize);

    this.bindPointerEvents();
    this.start();
  }

  public setConfig(nextConfig: BouquetConfig, replayGrowth = false): void {
    const prev = this.config;
    const geometryChanged =
      prev.seed !== nextConfig.seed ||
      prev.wrap !== nextConfig.wrap ||
      prev.ribbonColor !== nextConfig.ribbonColor ||
      prev.flowers.length !== nextConfig.flowers.length ||
      prev.flowers.some(
        (f, i) =>
          f.species !== nextConfig.flowers[i]?.species || f.color !== nextConfig.flowers[i]?.color,
      );

    const particlesChanged =
      prev.particles !== nextConfig.particles || prev.theme !== nextConfig.theme;

    const themeChanged = prev.theme !== nextConfig.theme;
    this.config = nextConfig;
    this.colorLUT.setTheme(nextConfig.theme);
    if (geometryChanged) {
      this.scene = buildBouquetGeometry(nextConfig);
      this.camera.targetDistance = getIdealCameraDistance(nextConfig.flowers.length);
      if (!this.webgl) {
        this.ensureSortBuffers(this.scene.points.length, this.scene.quads.length);
      }
    }
    if (this.webgl && (geometryChanged || themeChanged)) {
      this.webgl.uploadScene(this.scene, nextConfig.theme, this.colorLUT);
    }
    if (particlesChanged) {
      this.atmosphere.rebuild(nextConfig.particles, nextConfig.theme);
    }
    if (replayGrowth) {
      this.replayGrowth();
    }
  }

  public replayGrowth(speed = 0.34): void {
    this.growthSpeed = speed;
    if (this.reducedMotion) {
      this.growth = 1;
      this.targetGrowth = 1;
      this.drawingReveal = 1;
      return;
    }
    this.growth = 0;
    this.targetGrowth = 1;
    this.drawingReveal = 0;
  }

  public setGrowthImmediate(value: number): void {
    this.growth = clamp(value, 0, 1);
    this.targetGrowth = this.growth;
    this.drawingReveal = this.growth >= 1 ? 1 : 0;
  }

  public setInteractionMode(mode: InteractionMode): void {
    this.mode = mode;
    this.activeStroke = null;
    this.dragTarget = null;
    this.canvas.style.cursor = mode === 'draw' ? 'crosshair' : mode === 'arrange' ? 'move' : 'grab';
  }

  public setBrush(color: ColorKey, size: number): void {
    this.brushColor = color;
    this.brushSize = clamp(size, 0.7, 2.0);
  }

  public getZoomPercent(): number {
    return Math.round(this.camera.targetZoom * 100);
  }

  public zoomIn(): number {
    return this.setTargetZoom(this.camera.targetZoom * 1.2);
  }

  public zoomOut(): number {
    return this.setTargetZoom(this.camera.targetZoom / 1.2);
  }

  public resetView(): number {
    this.camera.targetYaw = 0.14;
    this.camera.targetPitch = -0.09;
    this.autoRotate = true;
    return this.setTargetZoom(DEFAULT_CAMERA_ZOOM);
  }

  private setTargetZoom(nextZoom: number): number {
    const clamped = clamp(nextZoom, MIN_CAMERA_ZOOM, MAX_CAMERA_ZOOM);
    this.camera.targetZoom = clamped;
    const pct = Math.round(clamped * 100);
    if (pct !== this.lastNotifiedZoomPct) {
      this.lastNotifiedZoomPct = pct;
      this.callbacks.onZoomChange?.(pct);
    }
    return pct;
  }

  public emitCelebrationBurst(): void {
    const cx = this.width * 0.5;
    const cy = this.height * getBouquetVerticalAnchor(this.width, this.height);
    this.atmosphere.emitBurst(cx, cy, this.config.ribbonColor, this.config.theme, 26);
    this.atmosphere.emitBurst(cx - 55, cy - 30, 'gold', this.config.theme, 16);
    this.atmosphere.emitBurst(cx + 55, cy - 20, 'ivory', this.config.theme, 16);
  }

  /**
   * Multi-wave poetic "Dilek Tut" wish shower: cascades golden stars, hearts, and a soft breeze
   * sweeping across every bloom on the stage.
   */
  public emitWishShower(): void {
    const cx = this.width * 0.5;
    const cy = this.height * getBouquetVerticalAnchor(this.width, this.height);
    const spread = Math.min(this.width, this.height) * 0.24;
    this.atmosphere.addPointerGust(0.32, -0.16);
    const waves: Array<{ delay: number; dx: number; dy: number; color: ColorKey; count: number }> = [
      { delay: 0, dx: 0, dy: -spread * 0.2, color: 'gold', count: 24 },
      { delay: 180, dx: -spread * 0.65, dy: -spread * 0.45, color: 'blush', count: 18 },
      { delay: 360, dx: spread * 0.65, dy: -spread * 0.35, color: 'ivory', count: 18 },
      { delay: 560, dx: 0, dy: -spread * 0.6, color: this.config.ribbonColor, count: 26 },
    ];
    for (const w of waves) {
      window.setTimeout(() => {
        this.atmosphere.addPointerGust(0.14, -0.06);
        this.atmosphere.emitBurst(cx + w.dx, cy + w.dy, w.color, this.config.theme, w.count);
      }, w.delay);
    }
  }

  /**
   * Records a locked 30 FPS 100% client-side 9:16 vertical animated Story/Reels H.264 MP4 (~5.4s)
   * using WebCodecs VideoEncoder + mp4-muxer (with automatic MediaRecorder fallback).
   * Pauses the live stage loop and isolates its ConservatoryBackdrop cache so GPU/FBOs never thrash.
   */
  public async recordStoryVideo(options: RecordStoryVideoOptions): Promise<RecordedVideoResult> {
    // Strictly 16-pixel macroblock multiples for universal hardware H.264 encoder compatibility
    const outW = this.isMobile ? 544 : 720;
    const outH = this.isMobile ? 960 : 1280;
    const targetFps = 30;
    const scale = outW / 720;
    const durationMs = clamp(options.durationMs ?? 5400, 3500, 8000);

    const offscreen = document.createElement('canvas');
    offscreen.width = outW;
    offscreen.height = outH;
    offscreen.style.position = 'fixed';
    offscreen.style.left = '-9999px';
    offscreen.style.top = '-9999px';
    offscreen.style.width = '1px';
    offscreen.style.height = '1px';
    offscreen.style.opacity = '0';
    offscreen.style.pointerEvents = 'none';
    offscreen.setAttribute('aria-hidden', 'true');
    document.body.appendChild(offscreen);

    const octx = offscreen.getContext('2d', { alpha: false });
    if (!octx) {
      offscreen.remove();
      throw new Error('Tarayıcında tuval video kaydı kullanılamıyor.');
    }

    const theme = THEME_MAP[this.config.theme];
    const videoBackdrop = new ConservatoryBackdrop();
    const videoAtmosphere = new AtmosphereField();
    videoAtmosphere.rebuild(this.config.particles, this.config.theme);
    const startYaw = this.camera.yaw - 0.35;
    let burstFired = false;

    // Pause the main live loop so nothing fights over WebGL framebuffer size during export
    this.recordingPaused = true;

    try {
      const drawFrame = (
        frameIdx: number,
        _totalFrames: number,
        progress: number,
        dtSec: number,
      ): void => {
        const growth = clamp(progress / 0.56, 0, 1);
        const drawReveal = smoothstep(0.4, 0.78, progress);
        const videoTime = frameIdx / targetFps;

        if (!burstFired && progress > 0.56) {
          burstFired = true;
          videoAtmosphere.emitBurst(outW * 0.5, outH * 0.42, this.config.ribbonColor, this.config.theme, 22);
          videoAtmosphere.emitBurst(outW * 0.5, outH * 0.36, 'gold', this.config.theme, 14);
        }

        const videoCam: Camera3D = {
          ...this.camera,
          yaw: startYaw + progress * 0.95,
          pitch: -0.09 + Math.sin(progress * Math.PI) * 0.06,
          distance: getIdealCameraDistance(this.config.flowers.length) + 0.25,
          zoom: 0.92 + Math.sin(progress * Math.PI * 0.5) * 0.08,
          centerY: -0.08,
        };

        this.renderFrameToContext(
          octx,
          outW,
          outH,
          videoCam,
          growth,
          drawReveal,
          videoTime,
          1,
          false,
          videoBackdrop,
        );
        videoAtmosphere.stepAndDraw(octx, outW, outH, dtSec, videoTime, this.config.theme, false);

        const textFade = smoothstep(0.44, 0.7, progress);
        if (textFade > 0.01) {
          octx.save();
          const scrimH = Math.round(420 * scale);
          const scrimGrad = octx.createLinearGradient(0, outH - scrimH, 0, outH);
          scrimGrad.addColorStop(0, 'rgba(0,0,0,0)');
          scrimGrad.addColorStop(
            0.55,
            theme.isLight
              ? `rgba(244, 235, 222, ${(0.84 * textFade).toFixed(3)})`
              : `rgba(10, 14, 28, ${(0.8 * textFade).toFixed(3)})`,
          );
          scrimGrad.addColorStop(
            1,
            theme.isLight
              ? `rgba(239, 228, 212, ${(0.96 * textFade).toFixed(3)})`
              : `rgba(10, 14, 28, ${(0.95 * textFade).toFixed(3)})`,
          );
          octx.fillStyle = scrimGrad;
          octx.fillRect(0, outH - scrimH, outW, scrimH);

          octx.textAlign = 'center';
          octx.fillStyle = theme.inkText;
          octx.globalAlpha = 0.76 * textFade;
          octx.font = `600 ${Math.round(18 * scale)}px "Plus Jakarta Sans", sans-serif`;
          const heading = options.recipientName
            ? `${options.recipientName.toLocaleUpperCase('tr-TR')} İÇİN`
            : 'SANA SOLMAYAN BİR DEMET';
          octx.fillText(heading, outW * 0.5, Math.round(86 * scale));

          octx.globalAlpha = 0.96 * textFade;
          octx.font = `600 ${Math.round(29 * scale)}px "Sour Gummy", "Plus Jakarta Sans", sans-serif`;
          const displayNote =
            options.note || 'Kelimeler yetmediğinde, hiç solmayan çiçekler konuşur.';
          const lines = wrapCanvasText(octx, displayNote, outW - Math.round(110 * scale), 3);
          const noteStart = outH - Math.round(270 * scale);
          const lineStep = Math.round(38 * scale);
          lines.forEach((line, idx) => {
            octx.fillText(line, outW * 0.5, noteStart + idx * lineStep);
          });

          if (options.senderName) {
            octx.globalAlpha = 0.82 * textFade;
            octx.font = `600 ${Math.round(20 * scale)}px "Plus Jakarta Sans", sans-serif`;
            octx.fillText(
              `— ${options.senderName}`,
              outW * 0.5,
              noteStart + lines.length * lineStep + Math.round(20 * scale),
            );
          }

          octx.globalAlpha = 0.56 * textFade;
          octx.font = `600 ${Math.round(14 * scale)}px "Plus Jakarta Sans", sans-serif`;
          octx.fillText(
            `BUKİ  ·  ${this.config.flowers.length} DİJİTAL ÇİÇEK  ·  0 ÇİÇEK KOPARILDI`,
            outW * 0.5,
            outH - Math.round(46 * scale),
          );
          octx.restore();
        }
      };

      const encoded = await encodeStoryVideo({
        canvas: offscreen,
        width: outW,
        height: outH,
        durationMs,
        fps: targetFps,
        bitrate: this.isMobile ? 2_400_000 : 3_400_000,
        drawFrame,
        onProgress: options.onProgress,
      });

      return {
        blob: encoded.blob,
        extension: encoded.extension,
        mimeType: encoded.mimeType,
        fps: encoded.fps,
        framesRendered: encoded.framesRendered,
        durationSec: encoded.durationSec,
      };
    } finally {
      offscreen.remove();
      this.recordingPaused = false;
      this.lastTimestamp = performance.now();
    }
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', this.boundVisibility);
    window.removeEventListener('resize', this.boundResize);
    this.webgl?.destroy();
  }

  /**
   * Renders a crisp high-resolution PNG keepsake card (9:16 Story or 1:1 Square)
   * directly from the procedural engine with note & zero-waste stamp.
   */
  public exportPosterDataUrl(options: ExportPosterOptions): string {
    const outW = 1080;
    const outH = options.format === 'story' ? 1920 : 1080;
    const offscreen = document.createElement('canvas');
    offscreen.width = outW;
    offscreen.height = outH;
    const octx = offscreen.getContext('2d');
    if (!octx) return '';

    const theme = THEME_MAP[this.config.theme];
    const exportCam: Camera3D = {
      ...this.camera,
      yaw: this.camera.yaw,
      pitch: this.camera.pitch,
      distance: getIdealCameraDistance(this.config.flowers.length) + 0.28,
      zoom: options.format === 'story' ? 0.96 : 0.9,
      centerY: options.format === 'story' ? -0.12 : 0.04,
    };

    this.renderFrameToContext(
      octx,
      outW,
      outH,
      exportCam,
      1,
      1,
      this.elapsed,
      1,
      false,
      new ConservatoryBackdrop(),
    );

    // Subtle dark/light editorial scrim at bottom for readable typography
    const scrimH = options.format === 'story' ? 620 : 320;
    const scrimGrad = octx.createLinearGradient(0, outH - scrimH, 0, outH);
    scrimGrad.addColorStop(0, 'rgba(0,0,0,0)');
    scrimGrad.addColorStop(
      0.55,
      theme.isLight ? 'rgba(244, 235, 222, 0.86)' : 'rgba(5, 6, 10, 0.82)',
    );
    scrimGrad.addColorStop(
      1,
      theme.isLight ? 'rgba(239, 228, 212, 0.98)' : 'rgba(5, 6, 10, 0.97)',
    );
    octx.fillStyle = scrimGrad;
    octx.fillRect(0, outH - scrimH, outW, scrimH);

    // Top subtle badge
    octx.save();
    octx.textAlign = 'center';
    octx.fillStyle = theme.inkText;
    octx.globalAlpha = 0.72;
    octx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    const topHeading = options.recipientName
      ? `${options.recipientName.toLocaleUpperCase('tr-TR')} İÇİN`
      : 'SANA BİR DEMET SÜRPRİZ';
    octx.fillText(topHeading, outW * 0.5, options.format === 'story' ? 112 : 64);

    // Note typography at bottom
    const noteYStart = options.format === 'story' ? outH - 420 : outH - 220;
    octx.globalAlpha = 0.96;
    octx.font = '600 40px "Sour Gummy", "Plus Jakarta Sans", sans-serif';
    const displayNote =
      options.note || 'Kelimeler yetmediğinde, hiç solmayan nokta ve çizgiler konuşur.';
    const lines = wrapCanvasText(octx, displayNote, outW - 160, 4);
    lines.forEach((line, idx) => {
      octx.fillText(line, outW * 0.5, noteYStart + idx * 52);
    });

    if (options.senderName) {
      octx.globalAlpha = 0.8;
      octx.font = '600 26px "Plus Jakarta Sans", sans-serif';
      octx.fillText(`— ${options.senderName}`, outW * 0.5, noteYStart + lines.length * 52 + 28);
    }

    // Optional floriography line (only for sender exports) + Zero-waste stamp
    if (options.floriographyHeadline) {
      octx.globalAlpha = 0.62;
      octx.font = '500 21px "Plus Jakarta Sans", sans-serif';
      octx.fillText(options.floriographyHeadline, outW * 0.5, outH - 108);
    }
    octx.globalAlpha = 0.52;
    octx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    octx.fillText(
      `BUKİ  ·  ${this.config.flowers.length} DİJİTAL ÇİÇEK  ·  0 ÇİÇEK KOPARILDI  ·  0 GR AMBALAJ`,
      outW * 0.5,
      outH - 64,
    );
    octx.restore();

    return offscreen.toDataURL('image/png');
  }

  private ensureSortBuffers(pointCount: number, quadCount: number): void {
    if (pointCount > this.bufCapacity) {
      const cap = Math.max(pointCount, 4096);
      this.bufCapacity = cap;
      this.projX = new Float32Array(cap);
      this.projY = new Float32Array(cap);
      this.projRad = new Float32Array(cap);
      this.projAlpha = new Float32Array(cap);
      this.projDepth = new Float32Array(cap);
      this.pointActive = new Uint8Array(cap);
    }
    if (quadCount > this.quadCapacity) {
      const qCap = Math.max(quadCount, 2048);
      this.quadCapacity = qCap;
      this.quadCoords = new Float32Array(qCap * 8);
      this.quadAlpha = new Float32Array(qCap);
      this.quadDepth = new Float32Array(qCap);
      this.quadActive = new Uint8Array(qCap);
    }
    const total = pointCount + quadCount;
    if (total > this.sortCapacity) {
      this.sortCapacity = Math.max(total, 6144);
      this.bucketNext = new Int32Array(this.sortCapacity);
    }
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    // Cap DPR at 1.5 on phones/tablets: razor sharp on AMOLED while cutting pixel fill work ~44%
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  private start(): void {
    this.lastTimestamp = performance.now();
    this.lastRenderMs = this.lastTimestamp;
    const loop = (now: number): void => {
      this.rafId = requestAnimationFrame(loop);
      if (this.paused || this.recordingPaused) return;

      // Calm 60 FPS pacing on 120Hz mobile screens (S23 FE / iPhone Pro) prevents thermal throttling
      if (this.isMobile && now - this.lastRenderMs < 15.6) {
        return;
      }
      this.lastRenderMs = now;

      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = clamp(rawDt, 0.001, 0.06);

      // Adaptive performance guard with automatic quality recovery
      if (rawDt > 0.032) {
        this.lowFpsStreak += 1;
        this.highFpsStreak = 0;
        if (this.lowFpsStreak > 20) this.qualityStep = 2;
      } else {
        this.lowFpsStreak = Math.max(0, this.lowFpsStreak - 1);
        if (this.qualityStep > 1 && rawDt < 0.022) {
          this.highFpsStreak += 1;
          if (this.highFpsStreak > 45) {
            this.qualityStep = 1;
            this.highFpsStreak = 0;
          }
        }
      }

      this.elapsed += dt;

      if (this.growth < this.targetGrowth) {
        this.growth = Math.min(this.targetGrowth, this.growth + dt * this.growthSpeed);
      }
      if (this.growth > 0.62 && this.drawingReveal < 1) {
        this.drawingReveal = Math.min(1, this.drawingReveal + dt * 0.68);
      }

      if (this.autoRotate && this.activePointerId === null && !this.reducedMotion) {
        this.camera.targetYaw += dt * 0.095;
      }
      updateCamera(this.camera, dt);

      this.ctx.save();
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.renderFrameToContext(
        this.ctx,
        this.width,
        this.height,
        this.camera,
        this.growth,
        this.drawingReveal,
        this.elapsed,
        this.qualityStep,
        true,
      );
      this.atmosphere.stepAndDraw(
        this.ctx,
        this.width,
        this.height,
        dt,
        this.elapsed,
        this.config.theme,
        this.reducedMotion,
      );
      this.ctx.restore();
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private renderFrameToContext(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cam: Camera3D,
    growth: number,
    drawingReveal: number,
    time: number,
    qualityStep: number,
    recordHitBox: boolean,
    backdropOverride?: ConservatoryBackdrop,
  ): void {
    const theme = THEME_MAP[this.config.theme];

    // 1. Living parallax-reactive architectural & botanical conservatory backdrop
    (backdropOverride ?? this.backdrop).draw(
      ctx,
      width,
      height,
      this.config.theme,
      cam,
      time,
      this.reducedMotion,
    );

    const sinY = Math.sin(cam.yaw);
    const cosY = Math.cos(cam.yaw);
    const sinP = Math.sin(cam.pitch);
    const cosP = Math.cos(cam.pitch);

    const windGlobal = this.atmosphere.sampleWind(time, 0);
    const windMul = this.reducedMotion ? 0.12 : 1;

    ctx.save();
    ctx.lineCap = 'round';

    // 1.5. Velvety radial bloom halos painted with source-over (never blows out to harsh white!)
    const flowerHeads = this.scene.flowerHeads;
    for (let i = 0; i < flowerHeads.length; i++) {
      const head = flowerHeads[i]!;
      const p = smoothstep(head.growthStart, head.growthEnd, growth);
      if (p <= 0.02) continue;

      const unfold = easeOutBack(p);
      const pos = this.displaceVertex(
        head.x,
        head.y,
        head.z,
        head.anchorX,
        head.anchorY,
        head.anchorZ,
        unfold,
        head.sway * windMul,
        head.phase,
        time,
      );
      const proj = projectVec3(pos, cam, width, height, sinY, cosY, sinP, cosP);
      if (!proj.visible) continue;

      const palette = COLOR_MAP[head.color];
      // Keep cream-paper halos warm pastel instead of muted grey on ivory stems
      const haloColor = theme.isLight
        ? head.color === 'ivory'
          ? '#EBC986'
          : palette.lightHighlight
        : palette.darkPrimary;
      const haloRad = Math.max(16, head.radius * Math.min(width, height) * 0.25 * Math.min(proj.scale, 1.55) * p);
      const breath = this.reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(time * 1.9 + head.phase);

      const grad = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, haloRad);
      grad.addColorStop(0, haloColor);
      grad.addColorStop(0.38, haloColor);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = (theme.isLight ? 0.085 : 0.16) * p * breath;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy, haloRad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Render 3D Bouquet via hardware-accelerated WebGL2 GPU (with seamless Canvas 2D fallback!)
    const minDim = Math.min(width, height);
    const points = this.scene.points;
    let renderedViaWebGL = false;

    if (this.webgl && this.webgl.isAvailable()) {
      // 2a. Signature wispy silver silk filaments projected ONLY from the ~200 silkAnchor vertices
      const silkAnchors = this.webgl.getSilkAnchorIndices();
      if (silkAnchors.length > 1) {
        this.drawSilkFilamentsSubset(
          ctx,
          points,
          silkAnchors,
          cam,
          width,
          height,
          minDim,
          sinY,
          cosY,
          sinP,
          cosP,
          growth,
          windMul,
          time,
          theme.isLight,
        );
      }

      // 2b. Render all quads + stalks/wrap/ribbon + 15k velvet stipple dots on GPU in 4 draw calls
      const gust = this.atmosphere.getPointerGust();
      const glDpr = recordHitBox ? this.dpr : 1;
      renderedViaWebGL = this.webgl.render(
        width,
        height,
        glDpr,
        cam,
        growth,
        time,
        windMul,
        this.reducedMotion,
        gust.x,
        gust.z,
        this.config.theme,
      );
      if (renderedViaWebGL) {
        ctx.globalAlpha = 1;
        ctx.drawImage(this.webgl.canvas, 0, 0, width, height);
      }
    }

    if (!renderedViaWebGL) {
      // Zero-allocation Canvas 2D fallback when WebGL2 is unavailable
      const quads = this.scene.quads;
      this.ensureSortBuffers(points.length, quads.length);
      this.silkBands.clear();

      // Keep stipple grain silky & fine on 360px phones instead of oversized chunky blocks!
      const viewportDotScale = clamp(minDim / 780, 0.56, 1.15);

      let minDepth = Infinity;
      let maxDepth = -Infinity;
      const pointActive = this.pointActive;
      const quadActive = this.quadActive;
      pointActive.fill(0, 0, points.length);
      quadActive.fill(0, 0, quads.length);

      for (let i = 0; i < points.length; i += qualityStep) {
        const pt = points[i]!;
        const p = smoothstep(pt.growthStart, pt.growthEnd, growth);
        if (p <= 0.005) continue;

        const unfold =
          pt.role === 'petal' || pt.role === 'petalHighlight' || pt.role === 'core'
            ? easeOutBack(p)
            : easeOutCubic(p);

        const pos = this.displaceVertex(
          pt.x,
          pt.y,
          pt.z,
          pt.anchorX,
          pt.anchorY,
          pt.anchorZ,
          unfold,
          pt.sway * windMul,
          pt.phase,
          time,
        );
        const proj = projectVec3(pos, cam, width, height, sinY, cosY, sinP, cosP);
        if (!proj.visible) continue;

        const shimmer = this.reducedMotion ? 1 : 0.93 + 0.07 * Math.sin(time * 2.4 + pt.phase);
        const depthFade = clamp(1.3 - proj.depth * 0.08, 0.46, 1);
        const rad = Math.max(
          0.55,
          pt.size * viewportDotScale * Math.min(proj.scale, 1.65) * (0.65 + 0.35 * p),
        );

        this.projX[i] = proj.sx;
        this.projY[i] = proj.sy;
        this.projRad[i] = rad;
        this.projAlpha[i] = clamp(pt.alpha * p * depthFade * shimmer, 0.02, 1);
        this.projDepth[i] = proj.depth;
        pointActive[i] = 1;

        if (proj.depth < minDepth) minDepth = proj.depth;
        if (proj.depth > maxDepth) maxDepth = proj.depth;

        if (pt.silkAnchor && p > 0.35) {
          const band = Math.floor(proj.sy / 3.5);
          let arr = this.silkBands.get(band);
          if (!arr) {
            arr = [];
            this.silkBands.set(band, arr);
          }
          if (arr.length < 12) {
            arr.push(i);
          }
        }
      }

      for (let q = 0; q < quads.length; q++) {
        const qd = quads[q]!;
        const p = smoothstep(qd.growthStart, qd.growthEnd, growth);
        if (p <= 0.01) continue;

        const unfold =
          qd.role === 'petal' || qd.role === 'petalHighlight' || qd.role === 'core'
            ? easeOutBack(p)
            : easeOutCubic(p);

        const pA = projectVec3(
          this.displaceVertex(qd.ax, qd.ay, qd.az, qd.anchorX, qd.anchorY, qd.anchorZ, unfold, qd.sway * windMul, qd.phase, time),
          cam, width, height, sinY, cosY, sinP, cosP,
        );
        const pB = projectVec3(
          this.displaceVertex(qd.bx, qd.by, qd.bz, qd.anchorX, qd.anchorY, qd.anchorZ, unfold, qd.sway * windMul, qd.phase, time),
          cam, width, height, sinY, cosY, sinP, cosP,
        );
        const pC = projectVec3(
          this.displaceVertex(qd.cx, qd.cy, qd.cz, qd.anchorX, qd.anchorY, qd.anchorZ, unfold, qd.sway * windMul, qd.phase, time),
          cam, width, height, sinY, cosY, sinP, cosP,
        );
        const pD = projectVec3(
          this.displaceVertex(qd.dx, qd.dy, qd.dz, qd.anchorX, qd.anchorY, qd.anchorZ, unfold, qd.sway * windMul, qd.phase, time),
          cam, width, height, sinY, cosY, sinP, cosP,
        );
        if (!pA.visible || !pB.visible || !pC.visible || !pD.visible) continue;

        const avgD = (pA.depth + pB.depth + pC.depth + pD.depth) * 0.25 + 0.018;
        const baseOff = q * 8;
        this.quadCoords[baseOff] = pA.sx;
        this.quadCoords[baseOff + 1] = pA.sy;
        this.quadCoords[baseOff + 2] = pB.sx;
        this.quadCoords[baseOff + 3] = pB.sy;
        this.quadCoords[baseOff + 4] = pC.sx;
        this.quadCoords[baseOff + 5] = pC.sy;
        this.quadCoords[baseOff + 6] = pD.sx;
        this.quadCoords[baseOff + 7] = pD.sy;
        this.quadAlpha[q] = clamp(qd.alpha * p, 0.02, 1);
        this.quadDepth[q] = avgD;
        quadActive[q] = 1;

        if (avgD < minDepth) minDepth = avgD;
        if (avgD > maxDepth) maxDepth = avgD;
      }

      if (this.silkBands.size > 0) {
        ctx.save();
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = theme.isLight ? '#7C6850' : '#E6EEFF';
        const maxSpan = minDim * 0.34;
        let linesDrawn = 0;

        for (const bandIndices of this.silkBands.values()) {
          if (bandIndices.length < 2) continue;
          for (let a = 0; a < bandIndices.length - 1; a++) {
            const ia = bandIndices[a]!;
            const xa = this.projX[ia]!;
            const ya = this.projY[ia]!;
            for (let b = a + 1; b < bandIndices.length; b++) {
              const ib = bandIndices[b]!;
              const dx = Math.abs(this.projX[ib]! - xa);
              if (dx < 14 || dx > maxSpan) continue;
              const fade = 1 - dx / maxSpan;
              ctx.globalAlpha =
                (theme.isLight ? 0.14 : 0.21) *
                (0.35 + 0.65 * fade) *
                Math.min(this.projAlpha[ia]!, this.projAlpha[ib]!);
              ctx.beginPath();
              ctx.moveTo(xa, ya);
              ctx.lineTo(this.projX[ib]!, this.projY[ib]!);
              ctx.stroke();
              linesDrawn += 1;
              if (linesDrawn > 380) break;
            }
            if (linesDrawn > 380) break;
          }
          if (linesDrawn > 380) break;
        }
        ctx.restore();
      }

      const segments = this.scene.segments;
      for (let i = 0; i < segments.length; i += qualityStep) {
        const seg = segments[i]!;
        const p = smoothstep(seg.growthStart, seg.growthEnd, growth);
        if (p <= 0.005) continue;

        const unfold =
          seg.role === 'petal' || seg.role === 'petalHighlight' || seg.role === 'core'
            ? easeOutBack(p)
            : easeOutCubic(p);

        const posA = this.displaceVertex(
          seg.ax,
          seg.ay,
          seg.az,
          seg.anchorX,
          seg.anchorY,
          seg.anchorZ,
          unfold,
          seg.swayA * windMul,
          seg.phase,
          time,
        );
        const posB = this.displaceVertex(
          seg.bx,
          seg.by,
          seg.bz,
          seg.anchorX,
          seg.anchorY,
          seg.anchorZ,
          unfold,
          seg.swayB * windMul,
          seg.phase,
          time,
        );

        const projA = projectVec3(posA, cam, width, height, sinY, cosY, sinP, cosP);
        const projB = projectVec3(posB, cam, width, height, sinY, cosY, sinP, cosP);
        if (!projA.visible || !projB.visible) continue;

        const avgDepth = (projA.depth + projB.depth) * 0.5;
        const depthFade = clamp(1.24 - avgDepth * 0.09, 0.32, 1);

        ctx.strokeStyle = this.resolveRoleColor(seg.role, seg.color, this.config.theme);
        ctx.globalAlpha = seg.alpha * p * depthFade * (theme.isLight ? 0.85 : 0.82);
        ctx.lineWidth = Math.max(0.45, seg.width * viewportDotScale * Math.min(projA.scale, 1.55));
        ctx.beginPath();
        ctx.moveTo(projA.sx, projA.sy);
        ctx.lineTo(projB.sx, projB.sy);
        ctx.stroke();
      }

      if (minDepth <= maxDepth) {
        this.bucketHead.fill(-1);
        const depthSpan = Math.max(0.001, maxDepth - minDepth);
        const bucketCount = this.bucketHead.length;
        const pCount = points.length;

        for (let q = 0; q < quads.length; q++) {
          if (!quadActive[q]) continue;
          const norm = (maxDepth - this.quadDepth[q]!) / depthSpan;
          const b = Math.min(bucketCount - 1, Math.max(0, (norm * (bucketCount - 1)) | 0));
          const itemId = pCount + q;
          this.bucketNext[itemId] = this.bucketHead[b]!;
          this.bucketHead[b] = itemId;
        }

        for (let i = 0; i < pCount; i += qualityStep) {
          if (!pointActive[i]) continue;
          const norm = (maxDepth - this.projDepth[i]!) / depthSpan;
          const b = Math.min(bucketCount - 1, Math.max(0, (norm * (bucketCount - 1)) | 0));
          this.bucketNext[i] = this.bucketHead[b]!;
          this.bucketHead[b] = i;
        }

        let lastFill = '';
        for (let b = 0; b < bucketCount; b++) {
          let idx = this.bucketHead[b]!;
          while (idx !== -1) {
            if (idx >= pCount) {
              const q = idx - pCount;
              const qd = quads[q]!;
              const o = q * 8;
              const col = this.colorLUT.resolve(qd.role, qd.color, qd.tone, qd.shade);
              if (col !== lastFill) {
                ctx.fillStyle = col;
                lastFill = col;
              }
              ctx.globalAlpha = this.quadAlpha[q]!;
              ctx.beginPath();
              ctx.moveTo(this.quadCoords[o]!, this.quadCoords[o + 1]!);
              ctx.lineTo(this.quadCoords[o + 2]!, this.quadCoords[o + 3]!);
              ctx.lineTo(this.quadCoords[o + 4]!, this.quadCoords[o + 5]!);
              ctx.lineTo(this.quadCoords[o + 6]!, this.quadCoords[o + 7]!);
              ctx.closePath();
              ctx.fill();
            }
            idx = this.bucketNext[idx]!;
          }

          idx = this.bucketHead[b]!;
          while (idx !== -1) {
            if (idx < pCount) {
              const pt = points[idx]!;
              const sx = this.projX[idx]!;
              const sy = this.projY[idx]!;
              const rad = this.projRad[idx]!;
              const col = this.colorLUT.resolve(pt.role, pt.color, pt.tone ?? 'base', pt.shade ?? 1);
              if (col !== lastFill) {
                ctx.fillStyle = col;
                lastFill = col;
              }
              ctx.globalAlpha = this.projAlpha[idx]!;

              if (rad < 1.35) {
                const d = rad * 2;
                ctx.fillRect(sx - rad, sy - rad, d, d);
              } else {
                ctx.beginPath();
                ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            idx = this.bucketNext[idx]!;
          }
        }
      }
    }
    ctx.restore();

    // 4. Optional hanging ribbon gift card tied directly to the bouquet knot
    const ribbonNote = this.config.ribbonText.trim();
    if (recordHitBox) {
      this.ribbonTagHitBox = null;
    }
    if (ribbonNote && growth > 0.45) {
      const tagReveal = smoothstep(0.45, 0.72, growth);
      const tagProj = projectVec3(
        this.scene.ribbonTagAnchor,
        cam,
        width,
        height,
        sinY,
        cosY,
        sinP,
        cosP,
      );
      if (tagProj.visible) {
        const hitBox = this.drawRibbonTag(
          ctx,
          tagProj.sx,
          tagProj.sy,
          ribbonNote,
          tagReveal,
          Math.min(width, height),
          windGlobal.x * windMul,
        );
        if (recordHitBox) {
          this.ribbonTagHitBox = hitBox;
        }
      }
    }

    // 5. User freehand glowing point-line drawings, 3D charms & floating labels
    drawPointLineStrokes(
      ctx,
      this.config.drawings,
      this.config.theme,
      width,
      height,
      time,
      drawingReveal,
      windGlobal.x,
      this.activeStroke,
      cam.zoom,
    );
    drawPointLineCharms(
      ctx,
      this.config.charms,
      this.config.theme,
      width,
      height,
      time,
      drawingReveal,
      windGlobal.x,
      cam.zoom,
    );
    drawFloatingLabels(
      ctx,
      this.config.labels,
      this.config.theme,
      width,
      height,
      time,
      drawingReveal,
      windGlobal.x,
      cam.zoom,
    );
  }

  private drawSilkFilamentsSubset(
    ctx: CanvasRenderingContext2D,
    points: readonly BotanicalPoint[],
    silkAnchorIndices: readonly number[],
    cam: Camera3D,
    width: number,
    height: number,
    minDim: number,
    sinY: number,
    cosY: number,
    sinP: number,
    cosP: number,
    growth: number,
    windMul: number,
    time: number,
    isLight: boolean,
  ): void {
    const bands = new Map<number, Array<{ x: number; y: number; a: number }>>();
    for (let k = 0; k < silkAnchorIndices.length; k++) {
      const pt = points[silkAnchorIndices[k]!]!;
      const p = smoothstep(pt.growthStart, pt.growthEnd, growth);
      if (p <= 0.35) continue;
      const unfold =
        pt.role === 'petal' || pt.role === 'petalHighlight' || pt.role === 'core'
          ? easeOutBack(p)
          : easeOutCubic(p);
      const pos = this.displaceVertex(
        pt.x,
        pt.y,
        pt.z,
        pt.anchorX,
        pt.anchorY,
        pt.anchorZ,
        unfold,
        pt.sway * windMul,
        pt.phase,
        time,
      );
      const proj = projectVec3(pos, cam, width, height, sinY, cosY, sinP, cosP);
      if (!proj.visible) continue;
      const depthFade = clamp(1.3 - proj.depth * 0.08, 0.46, 1);
      const band = Math.floor(proj.sy / 3.5);
      let arr = bands.get(band);
      if (!arr) {
        arr = [];
        bands.set(band, arr);
      }
      if (arr.length < 6) {
        arr.push({ x: proj.sx, y: proj.sy, a: clamp(pt.alpha * p * depthFade, 0.05, 1) });
      }
    }

    if (bands.size === 0) return;

    ctx.save();
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = isLight ? '#7C6850' : '#DCE8FF';
    ctx.globalAlpha = isLight ? 0.075 : 0.11;
    const maxSpan = minDim * 0.28;
    let linesDrawn = 0;

    // Single batched path connecting only adjacent sorted horizontal neighbors (prevents thick overlap bars)
    ctx.beginPath();
    for (const bandPts of bands.values()) {
      if (bandPts.length < 2) continue;
      bandPts.sort((a, b) => a.x - b.x);
      for (let i = 0; i < bandPts.length - 1; i++) {
        const pa = bandPts[i]!;
        const pb = bandPts[i + 1]!;
        const dx = pb.x - pa.x;
        if (dx < 16 || dx > maxSpan) continue;
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        linesDrawn += 1;
        if (linesDrawn >= 220) break;
      }
      if (linesDrawn >= 220) break;
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawRibbonTag(
    ctx: CanvasRenderingContext2D,
    knotX: number,
    knotY: number,
    text: string,
    alpha: number,
    minDim: number,
    windX: number,
  ): { x: number; y: number; w: number; h: number } {
    const theme = THEME_MAP[this.config.theme];
    const ribbonCol = COLOR_MAP[this.config.ribbonColor];
    const s = clamp(minDim / 760, 0.84, 1.38);

    const fontSize = Math.round(15 * s);
    const lineHeight = 18 * s;
    const maxTextW = 168 * s;

    ctx.save();
    ctx.globalAlpha = alpha * 0.96;
    ctx.font = `600 ${fontSize}px "Caveat", "Sour Gummy", cursive`;
    const lines = wrapCanvasText(ctx, text, maxTextW, 2);
    const maxLineW = lines.reduce((acc, line) => Math.max(acc, ctx.measureText(line).width), 0);

    const padLeft = 21 * s;
    const padRight = 13 * s;
    const w = Math.max(76 * s, maxLineW + padLeft + padRight);
    const h = (lines.length <= 1 ? 30 : 48) * s;

    // Gentle breeze pendulum offset from ribbon bow knot
    const sway = clamp(windX * 0.14, -0.12, 0.12);
    const cardX = knotX + 18 * s + sway * 16 * s;
    const cardY = knotY + 14 * s;
    const angle = -0.075 + sway;
    const strokeCol = theme.isLight ? ribbonCol.lightPrimary : ribbonCol.darkPrimary;

    // 1. Delicate silk cord tying the card eyelet right to the bouquet ribbon knot
    const eyeletLocalX = 9.5 * s;
    const eyeletLocalY = 9.5 * s;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const eyeletX = cardX + eyeletLocalX * cosA - eyeletLocalY * sinA;
    const eyeletY = cardY + eyeletLocalX * sinA + eyeletLocalY * cosA;

    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(1, 1.25 * s);
    ctx.globalAlpha = alpha * 0.82;
    ctx.beginPath();
    ctx.moveTo(knotX, knotY);
    ctx.quadraticCurveTo(
      (knotX + eyeletX) * 0.5 + 4 * s,
      (knotY + eyeletY) * 0.5 + 8 * s,
      eyeletX,
      eyeletY,
    );
    ctx.stroke();

    // 2. Boutique stationery gift tag hanging from the silk cord
    ctx.translate(cardX, cardY);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha * 0.96;

    ctx.shadowColor = theme.isLight ? 'rgba(62, 46, 26, 0.16)' : 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 12 * s;
    ctx.shadowOffsetY = 4 * s;

    ctx.fillStyle = theme.isLight ? 'rgba(255, 250, 240, 0.95)' : 'rgba(14, 18, 30, 0.88)';
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(1, 1.15 * s);
    roundRectPath(ctx, 0, 0, w, h, 8 * s);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Subtle inner hairline frame
    ctx.save();
    ctx.globalAlpha = alpha * (theme.isLight ? 0.24 : 0.28);
    ctx.lineWidth = Math.max(0.7, 0.8 * s);
    roundRectPath(ctx, 3.2 * s, 3.2 * s, w - 6.4 * s, h - 6.4 * s, 5.5 * s);
    ctx.stroke();
    ctx.restore();

    // Punched eyelet ring at top-left corner
    ctx.beginPath();
    ctx.arc(eyeletLocalX, eyeletLocalY, 2.7 * s, 0, Math.PI * 2);
    ctx.fillStyle = theme.isLight ? 'rgba(64, 52, 34, 0.12)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(0.9, 1.05 * s);
    ctx.stroke();

    // Handwritten sender note lines on the hanging card
    ctx.fillStyle = theme.isLight ? '#2c221a' : ribbonCol.darkHighlight;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textCenterY = h * 0.5;
    const startY =
      lines.length <= 1 ? textCenterY + 0.5 * s : textCenterY - lineHeight * 0.48 + 0.5 * s;
    lines.forEach((line, idx) => {
      ctx.fillText(line, padLeft, startY + idx * lineHeight);
    });
    ctx.restore();

    return {
      x: Math.min(knotX, cardX) - 8,
      y: Math.min(knotY, cardY) - 10,
      w: w + 26,
      h: h + 26,
    };
  }

  private hitTestRibbonTag(lx: number, ly: number): boolean {
    const box = this.ribbonTagHitBox;
    if (!box) return false;
    return lx >= box.x && lx <= box.x + box.w && ly >= box.y && ly <= box.y + box.h;
  }

  private displaceVertex(
    x: number,
    y: number,
    z: number,
    ax: number,
    ay: number,
    az: number,
    unfold: number,
    sway: number,
    phase: number,
    time: number,
  ): Vec3 {
    const ux = lerp(ax, x, unfold);
    const uy = lerp(ay, y, unfold);
    const uz = lerp(az, z, unfold);
    if (sway <= 0.0005) return { x: ux, y: uy, z: uz };

    const wind = this.atmosphere.sampleWind(time, phase);
    return {
      x: ux + wind.x * sway,
      y: uy - Math.abs(wind.x) * sway * 0.14,
      z: uz + wind.z * sway,
    };
  }

  private resolveRoleColor(
    role: BotanicalPoint['role'] | BotanicalSegment['role'],
    colorKey: ColorKey,
    themeId: ThemeId,
  ): string {
    const theme = THEME_MAP[themeId];
    if (role === 'stem') return theme.stemPrimary;
    if (role === 'leaf') return theme.stemHighlight;
    if (role === 'wrap') return theme.wrapStroke;

    const palette = COLOR_MAP[colorKey];
    if (role === 'petalHighlight' || role === 'core') {
      return theme.isLight ? palette.lightHighlight : palette.darkHighlight;
    }
    return theme.isLight ? palette.lightPrimary : palette.darkPrimary;
  }

  private screenToNorm(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    const minDim = Math.min(rect.width, rect.height) || 1;
    const anchorY = rect.height * getBouquetVerticalAnchor(rect.width, rect.height);
    const scaleHalf = minDim * 0.5 * Math.max(0.5, this.camera.zoom);
    const nx = (clientX - rect.left - rect.width * 0.5) / scaleHalf;
    const ny = (clientY - rect.top - anchorY) / scaleHalf;
    return [clamp(nx, -1.15, 1.15), clamp(ny, -1.15, 1.15)];
  }

  private hitTestDecoration(nx: number, ny: number): { type: 'charm' | 'label'; id: string } | null {
    for (let i = this.config.labels.length - 1; i >= 0; i--) {
      const l = this.config.labels[i]!;
      if (Math.abs(l.x - nx) < 0.24 && Math.abs(l.y - ny) < 0.11) {
        return { type: 'label', id: l.id };
      }
    }
    for (let i = this.config.charms.length - 1; i >= 0; i--) {
      const c = this.config.charms[i]!;
      if (Math.hypot(c.x - nx, c.y - ny) < 0.14 * c.scale) {
        return { type: 'charm', id: c.id };
      }
    }
    return null;
  }

  private bindPointerEvents(): void {
    const getPinchDistance = (): number => {
      const pts = Array.from(this.activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
    };

    this.canvas.addEventListener('pointerdown', (ev) => {
      this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      try {
        this.canvas.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore synthetic pointer events without capture support
      }

      // Two-finger pinch-to-zoom on touch screens (whenever not drawing)
      if (this.activePointers.size === 2 && this.mode !== 'draw') {
        this.isPinching = true;
        this.activePointerId = null;
        this.dragTarget = null;
        this.activeStroke = null;
        this.pointerMoved = true;
        this.pinchStartDist = Math.max(12, getPinchDistance());
        this.pinchStartZoom = this.camera.targetZoom;
        return;
      }

      if (this.activePointerId !== null || this.isPinching) return;
      this.activePointerId = ev.pointerId;
      this.lastPointerX = ev.clientX;
      this.lastPointerY = ev.clientY;
      this.pointerDownX = ev.clientX;
      this.pointerDownY = ev.clientY;
      this.pointerMoved = false;

      const [nx, ny] = this.screenToNorm(ev.clientX, ev.clientY);

      if (this.mode === 'draw') {
        this.activeStroke = {
          color: this.brushColor,
          size: this.brushSize,
          points: [[nx, ny]],
        };
        return;
      }

      if (this.mode === 'arrange') {
        this.dragTarget = this.hitTestDecoration(nx, ny);
        return;
      }

      // Even in orbit mode, allow dragging existing charms/labels if grabbed directly in workshop
      if (this.callbacks.onMoveCharm || this.callbacks.onMoveLabel) {
        const hit = this.hitTestDecoration(nx, ny);
        if (hit) {
          this.dragTarget = hit;
          return;
        }
      }
      this.canvas.style.cursor = 'grabbing';
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      if (this.activePointers.has(ev.pointerId)) {
        this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      }

      if (this.isPinching && this.activePointers.size >= 2) {
        const dist = getPinchDistance();
        if (dist > 8 && this.pinchStartDist > 8) {
          this.setTargetZoom(this.pinchStartZoom * (dist / this.pinchStartDist));
        }
        return;
      }

      const rect = this.canvas.getBoundingClientRect();
      const dx = ev.clientX - this.lastPointerX;
      const dy = ev.clientY - this.lastPointerY;

      // Passive hover breeze across flowers
      if (this.activePointerId === null) {
        this.atmosphere.addPointerGust(dx * 0.35, dy * 0.25);
        this.lastPointerX = ev.clientX;
        this.lastPointerY = ev.clientY;
        if (this.mode === 'orbit' && this.callbacks.onTapRibbonTag) {
          const lx = ev.clientX - rect.left;
          const ly = ev.clientY - rect.top;
          this.canvas.style.cursor = this.hitTestRibbonTag(lx, ly) ? 'pointer' : 'grab';
        }
        return;
      }

      if (ev.pointerId !== this.activePointerId) return;
      if (Math.hypot(ev.clientX - this.pointerDownX, ev.clientY - this.pointerDownY) > 5) {
        this.pointerMoved = true;
      }

      if (this.mode === 'draw' && this.activeStroke) {
        const [nx, ny] = this.screenToNorm(ev.clientX, ev.clientY);
        const last = this.activeStroke.points[this.activeStroke.points.length - 1];
        if (!last || Math.hypot(nx - last[0], ny - last[1]) > 0.012) {
          this.activeStroke.points.push([nx, ny]);
          this.atmosphere.emitBurst(
            ev.clientX - rect.left,
            ev.clientY - rect.top,
            this.brushColor,
            this.config.theme,
            2,
          );
        }
      } else if (this.dragTarget) {
        const [nx, ny] = this.screenToNorm(ev.clientX, ev.clientY);
        if (this.dragTarget.type === 'charm') {
          this.callbacks.onMoveCharm?.(this.dragTarget.id, clamp(nx, -0.92, 0.92), clamp(ny, -0.92, 0.92));
        } else {
          this.callbacks.onMoveLabel?.(this.dragTarget.id, clamp(nx, -0.88, 0.88), clamp(ny, -0.88, 0.88));
        }
      } else {
        this.autoRotate = false;
        this.camera.targetYaw += dx * 0.0075;
        this.camera.targetPitch = clamp(this.camera.targetPitch + dy * 0.0055, -0.58, 0.48);
        this.atmosphere.addPointerGust(dx * 0.7, dy * 0.4);
      }

      this.lastPointerX = ev.clientX;
      this.lastPointerY = ev.clientY;
    });

    const endPointer = (ev: PointerEvent): void => {
      this.activePointers.delete(ev.pointerId);

      if (this.isPinching) {
        if (this.activePointers.size < 2) {
          this.isPinching = false;
          // Prevent sudden orbit jump when one finger lifts first
          this.activePointerId = null;
        }
        return;
      }

      if (ev.pointerId !== this.activePointerId) return;
      this.activePointerId = null;

      if (this.mode === 'draw' && this.activeStroke) {
        const simplified = simplifyPolyline(this.activeStroke.points, 0.009, 64);
        if (simplified.length >= 2) {
          this.callbacks.onStrokeComplete?.({
            color: this.activeStroke.color,
            size: this.activeStroke.size,
            points: simplified,
          });
        }
        this.activeStroke = null;
      } else if (!this.pointerMoved && !this.dragTarget) {
        // Gentle tap triggers interactive sparkle burst, or edits the ribbon knot card directly!
        const rect = this.canvas.getBoundingClientRect();
        const lx = ev.clientX - rect.left;
        const ly = ev.clientY - rect.top;
        if (this.callbacks.onTapRibbonTag && this.hitTestRibbonTag(lx, ly)) {
          this.callbacks.onTapRibbonTag();
        } else {
          this.atmosphere.emitBurst(lx, ly, this.config.ribbonColor, this.config.theme, 15);
          this.callbacks.onTouchSparkle?.(
            clamp(lx / Math.max(1, rect.width), 0, 1),
            clamp(ly / Math.max(1, rect.height), 0, 1),
          );
          this.callbacks.onCanvasTapEmpty?.();
        }
      }

      this.dragTarget = null;
      this.canvas.style.cursor = this.mode === 'draw' ? 'crosshair' : this.mode === 'arrange' ? 'move' : 'grab';
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);

    this.canvas.addEventListener(
      'wheel',
      (ev) => {
        if (this.mode === 'draw') return;
        ev.preventDefault();
        const factor = Math.exp(-ev.deltaY * 0.0012);
        this.setTargetZoom(this.camera.targetZoom * factor);
      },
      { passive: false },
    );
  }
}

function getIdealCameraDistance(stemCount: number): number {
  const t = clamp((stemCount - 4) / 10, 0, 1);
  return lerp(3.52, 4.32, t);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.replace(/\n+/g, ' ').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}
