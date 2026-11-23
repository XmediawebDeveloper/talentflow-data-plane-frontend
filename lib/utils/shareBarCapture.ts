/**
 * Fresh-frame capture for the hide-share-bar gate (AI interview + assessment).
 *
 * 2026-11-23: a tester closed a floating widget, pressed Continue and was still
 * blocked twice for that widget. Both blocked attempts uploaded the SAME frame,
 * byte for byte, still showing the widget and the un-blanked page: the old
 * capture read frames through a <video> parked 99,999px off-screen, which the
 * browser stopped updating, and after ~5.6s of waiting for the white page it
 * sent whatever old frame it had.
 *
 * This module:
 *  1. reads frames straight from the screen-share track - ImageCapture.grabFrame()
 *     on a fresh clone of the track - and falls back to a tiny <video> kept
 *     INSIDE the viewport (nearly transparent) so the browser keeps it decoding;
 *  2. takes a reference frame BEFORE the page blanks itself, and reports a
 *     capture as fresh only if the frame later turned white (the blanking landed)
 *     or at least changed from that reference. A frame identical to the
 *     reference after we hid the card and whitened the page is stale.
 * The caller decides what to do with a stale frame (see CaptureMeta).
 */

/** What the page tells the backend about the frame it sends (logged there). */
export interface CaptureMeta {
  fresh: boolean;        // frame reflects the page's own blanking (white, or changed)
  blank: boolean;        // frame shows the blanked white page
  forced?: boolean;      // stale, but sent anyway after repeated stale captures
  source: 'image-capture' | 'video';
  tries: number;         // grabs after blanking
  diff: number;          // mean grey-level change vs the pre-blank reference (0-255)
  stale_streak?: number; // consecutive stale captures before this one
}

export interface FrameSource {
  readonly kind: CaptureMeta['source'];
  /** Latest frame drawn onto a new canvas of the given size, or null. */
  grab(width: number, height: number): Promise<HTMLCanvasElement | null>;
  /** Native size of the shared screen. */
  size(): { width: number; height: number };
  close(): void;
}

type ImageCaptureLike = { grabFrame(): Promise<ImageBitmap> };

function drawToCanvas(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  try { ctx.imageSmoothingQuality = 'high'; } catch { /* not all browsers */ }
  draw(ctx, width, height);
  return canvas;
}

async function imageCaptureSource(track: MediaStreamTrack): Promise<FrameSource | null> {
  const Ctor = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => ImageCaptureLike }).ImageCapture;
  if (!Ctor) return null;
  let clone: MediaStreamTrack | null = null;
  try {
    // A clone is a NEW sink on the capture: it is handed new frames from now
    // on, independent of whatever the page's other consumers (recorder, old
    // <video>s) have buffered. Stopping it never stops the candidate's share.
    clone = track.clone();
    const capture = new Ctor(clone);
    const probe = await Promise.race([
      capture.grabFrame(),
      new Promise<null>((r) => window.setTimeout(() => r(null), 2000)),
    ]);
    if (!probe) { clone.stop(); return null; }
    let width = probe.width, height = probe.height;
    probe.close?.();
    const owned = clone;
    return {
      kind: 'image-capture',
      size: () => ({ width, height }),
      async grab(w, h) {
        const bmp = await Promise.race([
          capture.grabFrame(),
          new Promise<null>((r) => window.setTimeout(() => r(null), 1500)),
        ]);
        if (!bmp) return null;
        width = bmp.width; height = bmp.height;
        const canvas = drawToCanvas((ctx, cw, ch) => ctx.drawImage(bmp, 0, 0, cw, ch), w, h);
        bmp.close?.();
        return canvas;
      },
      close() { try { owned.stop(); } catch { /* ignore */ } },
    };
  } catch {
    try { clone?.stop(); } catch { /* ignore */ }
    return null;
  }
}

async function videoSource(stream: MediaStream): Promise<FrameSource> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  // INSIDE the viewport and nearly transparent: a <video> far off-screen can
  // have its decoding throttled, so drawImage kept painting an old frame.
  Object.assign(video.style, {
    position: 'fixed', right: '0px', bottom: '0px', width: '2px', height: '2px',
    opacity: '0.01', pointerEvents: 'none', zIndex: '2147483647',
  });
  document.body.appendChild(video);
  video.srcObject = stream;
  await Promise.race([
    video.play().catch(() => { /* ignore */ }),
    new Promise<void>((r) => window.setTimeout(r, 1500)),
  ]);
  await new Promise<void>((resolve) => {
    if (video.videoWidth && video.readyState >= 2) return resolve();
    const on = () => { video.removeEventListener('loadeddata', on); resolve(); };
    video.addEventListener('loadeddata', on);
    window.setTimeout(resolve, 1500);
  });
  const rvfc = (video as unknown as { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
  return {
    kind: 'video',
    size: () => ({ width: video.videoWidth || 1280, height: video.videoHeight || 720 }),
    async grab(w, h) {
      // Wait for a NEWLY decoded frame (bounded) before reading it.
      if (typeof rvfc === 'function') {
        await new Promise<void>((resolve) => {
          rvfc.call(video, () => resolve());
          window.setTimeout(resolve, 400);
        });
      } else {
        await new Promise<void>((r) => window.setTimeout(r, 300));
      }
      return drawToCanvas((ctx, cw, ch) => ctx.drawImage(video, 0, 0, cw, ch), w, h);
    },
    close() {
      try { video.pause(); } catch { /* ignore */ }
      video.srcObject = null;
      try { video.remove(); } catch { /* ignore */ }
    },
  };
}

/** Best available frame source for the share track. Always close() it. */
export async function openFrameSource(stream: MediaStream, track: MediaStreamTrack): Promise<FrameSource> {
  return (await imageCaptureSource(track)) || videoSource(stream);
}

/** Output size: every display normalised into the 1920-2048px-wide band. */
export function targetSize(width: number, height: number): { width: number; height: number } {
  const vw = width || 1280, vh = height || 720;
  const targetW = Math.min(2048, Math.max(vw, 1920));
  const scale = targetW / vw;
  return { width: Math.max(1, Math.round(vw * scale)), height: Math.max(1, Math.round(vh * scale)) };
}

/**
 * Is the top of the frame the blanked-white page? Band 2-18 % of the height:
 * it must also cover the browser's own "To exit full screen, press Esc" banner
 * (~6-13 %), and a WIDE DARK ROW (that banner) fails it even when the mean
 * brightness stays high on very wide monitors. A collapsed share pill is too
 * small to matter.
 */
export function looksBlank(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  const sy = Math.round(canvas.height * 0.02), sh = Math.max(1, Math.round(canvas.height * 0.16));
  const sx = Math.round(canvas.width * 0.05), sw = Math.round(canvas.width * 0.9);
  let data: Uint8ClampedArray;
  try { data = ctx.getImageData(sx, sy, sw, sh).data; } catch { return true; }
  let sum = 0;
  let widestDarkRow = 0;
  for (let y = 0; y < sh; y += 1) {
    let darkInRow = 0;
    const row = y * sw * 4;
    for (let x = 0; x < sw; x += 1) {
      const i = row + x * 4;
      const luma = (data[i] + data[i + 1] + data[i + 2]) / 3;
      sum += luma;
      if (luma < 170) darkInRow += 1;
    }
    if (darkInRow > widestDarkRow) widestDarkRow = darkInRow;
  }
  const pixels = sw * sh;
  if (pixels <= 0) return true;
  return sum / pixels > 235 && widestDarkRow / sw < 0.12;
}

const SIG_W = 64, SIG_H = 36;

/** Tiny greyscale thumbnail used to tell "changed" from "same old frame". */
export function frameSignature(canvas: HTMLCanvasElement): Uint8ClampedArray | null {
  const small = drawToCanvas((ctx) => ctx.drawImage(canvas, 0, 0, SIG_W, SIG_H), SIG_W, SIG_H);
  const ctx = small?.getContext('2d');
  if (!ctx) return null;
  try {
    const rgba = ctx.getImageData(0, 0, SIG_W, SIG_H).data;
    const grey = new Uint8ClampedArray(SIG_W * SIG_H);
    for (let i = 0; i < grey.length; i += 1) grey[i] = (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 3;
    return grey;
  } catch { return null; }
}

/** Mean absolute grey-level difference (0-255) between two signatures. */
export function signatureDiff(a: Uint8ClampedArray | null, b: Uint8ClampedArray | null): number {
  if (!a || !b || a.length !== b.length) return 255; // unknown -> treat as changed
  let total = 0;
  for (let i = 0; i < a.length; i += 1) total += Math.abs(a[i] - b[i]);
  return total / a.length;
}

/**
 * Blanking the page (card hidden + white background) changes a large part of
 * the screen - typically a mean difference of 50+. A moved mouse pointer or a
 * blinking caret stays well under 1. Anything at or below this is "the same
 * old frame".
 */
export const STALE_DIFF_THRESHOLD = 3;

export interface FreshFrame { canvas: HTMLCanvasElement | null; meta: CaptureMeta }

/**
 * After the page has blanked itself, grab frames until one shows the white
 * page - every ~400ms for up to `budgetMs` (which also outlasts the browser's
 * ~4s full-screen banner). Returns the last frame plus how fresh it is. When no
 * new frame arrives at all, the reference frame comes back marked stale, so
 * the backend can still log what happened.
 */
export async function grabFreshFrame(
  source: FrameSource,
  referenceCanvas: HTMLCanvasElement | null,
  width: number,
  height: number,
  budgetMs = 6000,
): Promise<FreshFrame> {
  const reference = referenceCanvas ? frameSignature(referenceCanvas) : null;
  const deadline = Date.now() + budgetMs;
  let canvas: HTMLCanvasElement | null = null;
  let tries = 0;
  while (true) {
    tries += 1;
    canvas = (await source.grab(width, height)) || canvas;
    if ((canvas && looksBlank(canvas)) || Date.now() + 400 > deadline) break;
    await new Promise<void>((r) => window.setTimeout(r, 400));
  }
  if (!canvas) {
    return {
      canvas: referenceCanvas,
      meta: { fresh: false, blank: false, source: source.kind, tries, diff: 0 },
    };
  }
  const blank = looksBlank(canvas);
  const diff = Math.round(signatureDiff(reference, frameSignature(canvas)) * 10) / 10;
  return {
    canvas,
    meta: { fresh: blank || diff > STALE_DIFF_THRESHOLD, blank, source: source.kind, tries, diff },
  };
}
