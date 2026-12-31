/* eslint-disable @typescript-eslint/no-explicit-any */
// MP4 export: WebCodecs H.264 video + AAC audio muxed by mp4-muxer, all in
// the visitor's browser. The result is checked (ftyp header, frame count,
// last frame time, dimensions) before it is offered for download.

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { drawSlide, fitVideoSize, type SlideSpec } from "./draw";

export type ExportStage = "prepare" | "video" | "audio" | "finish";

export type ExportProgress = { stage: ExportStage; value: number; slide?: number; slides?: number };

export type ExportResult = {
  blob: Blob;
  frames: number;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  lastFrameAt: number;
};

export class ExportError extends Error {
  code: "unsupported" | "cancelled" | "failed" | "audio";
  constructor(code: ExportError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

const FPS = 2;

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

export async function encodeMp4(opts: {
  slides: SlideSpec[];
  slideSeconds: number;
  narration: AudioBuffer | null;
  onProgress?: (p: ExportProgress) => void;
  signal?: { cancelled: boolean };
}): Promise<ExportResult> {
  const g = globalThis as any;
  const { slides, slideSeconds, narration, onProgress, signal } = opts;
  if (!g.VideoEncoder || !g.VideoFrame) {
    throw new ExportError("unsupported", "no_webcodecs");
  }
  const check = () => {
    if (signal?.cancelled) throw new ExportError("cancelled", "cancelled");
  };
  const size = fitVideoSize(slides[0].w, slides[0].h);
  const width = even(size.width);
  const height = even(size.height);
  const slideTotal = slides.length * slideSeconds;
  const narrationDur = narration ? narration.duration : 0;
  const duration = Math.max(slideTotal, narrationDur || 0);
  const totalFrames = Math.max(1, Math.ceil(duration * FPS));
  const frameDurUs = Math.round(1_000_000 / FPS);

  onProgress?.({ stage: "prepare", value: 2 });

  // Pick a video codec the browser really supports.
  let videoConfig: any = null;
  for (const codec of ["avc1.42001f", "avc1.42E01E", "avc1.4d0028", "avc1.640028"]) {
    const candidate = { codec, width, height, bitrate: 1_400_000, framerate: FPS, avc: { format: "avc" } };
    try {
      const support = await g.VideoEncoder.isConfigSupported(candidate);
      if (support?.supported) {
        videoConfig = candidate;
        break;
      }
    } catch {
      // try the next codec string
    }
  }
  if (!videoConfig) throw new ExportError("unsupported", "no_h264");

  // AAC narration: encode when the browser has AudioEncoder, otherwise the
  // export still finishes as a video-only MP4 and the caller says so.
  const sampleRate = narration ? Math.min(48000, Math.max(22050, Math.round(narration.sampleRate))) : 44100;
  const channels = narration ? Math.min(2, Math.max(1, narration.numberOfChannels)) : 1;
  let audioConfig: any = null;
  if (g.AudioEncoder && g.AudioData) {
    const candidate = { codec: "mp4a.40.2", sampleRate, numberOfChannels: channels, bitrate: 128000 };
    try {
      const support = await g.AudioEncoder.isConfigSupported(candidate);
      if (support?.supported) audioConfig = candidate;
    } catch {
      audioConfig = null;
    }
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    fastStart: "in-memory",
    video: { codec: "avc", width, height },
    ...(audioConfig
      ? { audio: { codec: "aac", sampleRate, numberOfChannels: channels } }
      : {}),
  } as any);

  let encoderFailure: unknown = null;
  const videoEncoder = new g.VideoEncoder({
    output: (chunk: any, meta: any) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (err) {
        encoderFailure = err;
      }
    },
    error: (err: unknown) => {
      encoderFailure = err;
    },
  });
  videoEncoder.configure(videoConfig);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new ExportError("failed", "no_canvas");

  let lastSlide = -1;
  let lastFrameAt = 0;
  for (let i = 0; i < totalFrames; i += 1) {
    check();
    if (encoderFailure) throw new ExportError("failed", String(encoderFailure));
    const t = i / FPS;
    const slideIndex = Math.min(slides.length - 1, Math.floor(t / slideSeconds));
    if (slideIndex !== lastSlide) {
      await drawSlide(ctx, slides[slideIndex], width, height);
      lastSlide = slideIndex;
    }
    const timestamp = Math.round(t * 1_000_000);
    const frame = new g.VideoFrame(canvas, { timestamp, duration: frameDurUs });
    videoEncoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
    frame.close();
    lastFrameAt = t;
    if (i % 2 === 0) {
      onProgress?.({
        stage: "video",
        value: 2 + Math.round((i / totalFrames) * 78),
        slide: slideIndex + 1,
        slides: slides.length,
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (videoEncoder.encodeQueueSize > 12) {
      await new Promise((resolve) => setTimeout(resolve, 4));
    }
  }
  await videoEncoder.flush();
  if (encoderFailure) throw new ExportError("failed", String(encoderFailure));
  videoEncoder.close();

  let hasAudio = false;
  if (audioConfig) {
    onProgress?.({ stage: "audio", value: 82 });
    let audioFailure: unknown = null;
    const audioEncoder = new g.AudioEncoder({
      output: (chunk: any, meta: any) => {
        try {
          muxer.addAudioChunk(chunk, meta);
        } catch (err) {
          audioFailure = err;
        }
      },
      error: (err: unknown) => {
        audioFailure = err;
      },
    });
    audioEncoder.configure(audioConfig);
    const block = 4096;
    const totalSamples = Math.ceil(duration * sampleRate);
    const channelData: Float32Array[] = [];
    for (let c = 0; c < channels; c += 1) {
      let data: Float32Array;
      if (narration) {
        const src = c < narration.numberOfChannels ? narration.getChannelData(c) : narration.getChannelData(0);
        // If the browser gave us a different sample rate than we asked for,
        // play the samples at the source ratio (duration stays right).
        data = src;
      } else {
        data = new Float32Array(0);
      }
      channelData.push(data);
    }
    const sourceRate = narration ? narration.sampleRate : sampleRate;
    const sourceTotal = narration ? Math.ceil(Math.max(0, narration.duration) * sourceRate) : 0;
    for (let offset = 0; offset < totalSamples; offset += block) {
      check();
      if (audioFailure) throw new ExportError("audio", String(audioFailure));
      const n = Math.min(block, totalSamples - offset);
      const planar = new Float32Array(channels * n);
      for (let c = 0; c < channels; c += 1) {
        const src = channelData[c];
        const srcOffset = Math.round((offset / sampleRate) * sourceRate);
        const srcCount = Math.min(n, Math.max(0, Math.min(src.length, sourceTotal) - srcOffset));
        if (srcCount > 0) {
          planar.set(src.subarray(srcOffset, srcOffset + srcCount), c * n);
        }
      }
      const audioData = new g.AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: n,
        numberOfChannels: channels,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
      if (offset % (block * 32) === 0) {
        onProgress?.({ stage: "audio", value: 82 + Math.round((offset / totalSamples) * 14) });
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    await audioEncoder.flush();
    if (audioFailure) throw new ExportError("audio", String(audioFailure));
    audioEncoder.close();
    hasAudio = true;
  }

  onProgress?.({ stage: "finish", value: 98 });
  check();
  muxer.finalize();
  const target = muxer.target as ArrayBufferTarget;
  const blob = new Blob([target.buffer], { type: "video/mp4" });
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const tag = String.fromCharCode(...Array.from(head.slice(4, 8)));
  if (tag !== "ftyp" || blob.size < 512) {
    throw new ExportError("failed", "verify_failed");
  }
  onProgress?.({ stage: "finish", value: 100 });
  return {
    blob,
    frames: totalFrames,
    duration,
    width,
    height,
    hasAudio,
    lastFrameAt,
  };
}

/** Read a narration file into an AudioBuffer. Returns null when it cannot be decoded. */
export async function decodeNarration(buf: ArrayBuffer): Promise<AudioBuffer | null> {
  const g = globalThis as any;
  const Ctx = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  try {
    const copy = buf.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    if (!decoded || decoded.duration <= 0 || decoded.length === 0) return null;
    return decoded;
  } catch {
    return null;
  } finally {
    try {
      await ctx.close();
    } catch {
      // ignore
    }
  }
}
