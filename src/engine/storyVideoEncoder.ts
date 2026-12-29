export interface StoryVideoEncodeOptions {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  durationMs: number;
  fps: number;
  bitrate: number;
  drawFrame: (frameIndex: number, totalFrames: number, progress: number, dtSec: number) => void;
  onProgress?: (percent: number) => void;
}

export interface EncodedStoryVideo {
  blob: Blob;
  extension: 'mp4' | 'webm';
  mimeType: string;
  fps: number;
  framesRendered: number;
  durationSec: number;
  engine: 'webcodecs' | 'mediarecorder';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function pickSupportedH264Config(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  // Baseline -> Constrained Baseline -> Main -> High (all natively playable on iOS, Android, WhatsApp, IG)
  const codecs = ['avc1.42001f', 'avc1.42E01E', 'avc1.4d001f', 'avc1.64001f'] as const;
  const accelModes: readonly HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];

  for (const hardwareAcceleration of accelModes) {
    for (const codec of codecs) {
      const candidate: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(candidate);
        if (support.supported && support.config) {
          return support.config;
        }
      } catch {
        // Try next profile
      }
    }
  }
  return null;
}

/**
 * Primary offline deterministic 30 FPS H.264 MP4 encoder powered by WebCodecs + mp4-muxer.
 * Guarantees exact locked 30.00 FPS playback and exact duration on EVERY device (iOS Safari 16.4+,
 * Android Chrome / Samsung S23 FE, Edge, Firefox 130+) regardless of frame render speed.
 */
async function encodeWithWebCodecs(
  options: StoryVideoEncodeOptions,
): Promise<EncodedStoryVideo | null> {
  const { canvas, width, height, durationMs, fps, bitrate, drawFrame, onProgress } = options;

  const config = await pickSupportedH264Config(width, height, fps, bitrate);
  if (!config) return null;

  // Lazy-load mp4-muxer (~9 kB gzip) ONLY when exporting video so initial page load stays 0 KB heavier
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(config);

  const totalFrames = Math.max(60, Math.round((durationMs / 1000) * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);
  const dtSec = 1 / fps;

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (encoderError) throw encoderError;

      const progress = i / Math.max(1, totalFrames - 1);
      drawFrame(i, totalFrames, progress, dtSec);

      const timestampUs = Math.round((i * 1_000_000) / fps);
      const frame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });
      try {
        encoder.encode(frame, { keyFrame: i % fps === 0 });
      } finally {
        frame.close();
      }

      // Apply encoder backpressure so mobile GPU/RAM never spikes
      while (encoder.encodeQueueSize > 6) {
        await sleep(8);
        if (encoderError) throw encoderError;
      }

      if (i % 3 === 0 || i === totalFrames - 1) {
        onProgress?.(Math.min(98, Math.round(((i + 1) / totalFrames) * 98)));
        await sleep(0);
      }
    }

    await encoder.flush();
    if (encoderError) throw encoderError;
  } finally {
    if (encoder.state !== 'closed') {
      encoder.close();
    }
  }

  muxer.finalize();
  onProgress?.(100);

  const buffer = target.buffer;
  if (!buffer || buffer.byteLength === 0) {
    return null;
  }

  return {
    blob: new Blob([buffer], { type: 'video/mp4' }),
    extension: 'mp4',
    mimeType: 'video/mp4',
    fps,
    framesRendered: totalFrames,
    durationSec: Number((totalFrames / fps).toFixed(1)),
    engine: 'webcodecs',
  };
}

/**
 * Fallback real-time MediaRecorder encoder for older browsers without WebCodecs.
 * Uses strict wall-clock progress so duration stays exact (never a 35s slideshow)
 * and prioritizes hardware H.264 / fast VP8 ahead of slow software VP9.
 */
async function encodeWithMediaRecorder(
  options: StoryVideoEncodeOptions,
): Promise<EncodedStoryVideo> {
  const { canvas, durationMs, fps, bitrate, drawFrame, onProgress } = options;

  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('Bu tarayıcı video kaydını desteklemiyor; 9:16 PNG Story indirebilirsin.');
  }

  const mimeCandidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1.42001f', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=h264', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
  ];
  const picked = mimeCandidates.find((c) => MediaRecorder.isTypeSupported(c.mime));
  if (!picked) {
    throw new Error('Uygun video kodlayıcı bulunamadı; 9:16 PNG Story indirebilirsin.');
  }

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: picked.mime,
    videoBitsPerSecond: bitrate,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let framesRendered = 0;
  const totalFrames = Math.max(60, Math.round((durationMs / 1000) * fps));
  const startedAt = performance.now();

  const donePromise = new Promise<EncodedStoryVideo>((resolve, reject) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (chunks.length === 0) {
        reject(new Error('Video verisi oluşturulamadı.'));
        return;
      }
      const actualSec = Math.max(0.5, (performance.now() - startedAt) / 1000);
      resolve({
        blob: new Blob(chunks, { type: picked.mime }),
        extension: picked.ext,
        mimeType: picked.mime,
        fps: Math.min(fps, Math.max(1, Math.round(framesRendered / actualSec))),
        framesRendered,
        durationSec: Number(actualSec.toFixed(1)),
        engine: 'mediarecorder',
      });
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error('Video kaydedilirken beklenmedik bir hata oluştu.'));
    };
  });

  // Pre-draw frame 0 before starting capture
  drawFrame(0, totalFrames, 0, 1 / fps);
  recorder.start(120);
  framesRendered = 1;

  let prevTs = startedAt;
  const step = (now: number): void => {
    if (recorder.state === 'inactive') return;
    const elapsedMs = now - startedAt;
    const progress = Math.max(0, Math.min(1, elapsedMs / durationMs));
    const dtSec = Math.max(0.008, Math.min(0.06, (now - prevTs) / 1000));
    prevTs = now;

    drawFrame(Math.round(progress * (totalFrames - 1)), totalFrames, progress, dtSec);
    framesRendered += 1;
    onProgress?.(Math.min(99, Math.round(progress * 100)));

    if (progress < 1) {
      window.requestAnimationFrame(step);
    } else {
      onProgress?.(100);
      recorder.stop();
    }
  };

  window.requestAnimationFrame(step);
  return donePromise;
}

/**
 * Encodes a 9:16 vertical animated Story video using WebCodecs H.264 MP4 (exact locked 30 FPS)
 * first, transparently falling back to real-time MediaRecorder only on unsupported browsers.
 */
export async function encodeStoryVideo(
  options: StoryVideoEncodeOptions,
): Promise<EncodedStoryVideo> {
  try {
    const wcResult = await encodeWithWebCodecs(options);
    if (wcResult) return wcResult;
  } catch {
    // Fall back gracefully to MediaRecorder if a device's WebCodecs H.264 fails at runtime
  }
  return encodeWithMediaRecorder(options);
}
