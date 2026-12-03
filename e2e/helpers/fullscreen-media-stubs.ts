import type { Page } from "@playwright/test";

/**
 * Makes the interview page believe it is fullscreen and has a camera/mic.
 *
 * Why: headless Firefox cannot enter fullscreen and has no fake-media launch
 * flags, so InterviewUI showed its "Fullscreen Required" overlay and stopped
 * the timers (isFullscreenExitedRef), failing every timer assertion.
 *
 * What the app checks: lib/utils/browserCompat.ts isFullscreen() reads
 * document.fullscreenElement / webkit / moz / ms variants; requestFullscreen()
 * calls element.requestFullscreen(); InterviewUI listens to `fullscreenchange`.
 * getUserMedia gets a canvas video track plus a silent WebAudio track.
 */
export async function installFullscreenAndMediaStubs(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const root = () => document.documentElement;
    for (const name of ["fullscreenElement", "webkitFullscreenElement", "mozFullScreenElement", "msFullscreenElement"]) {
      try { Object.defineProperty(document, name, { configurable: true, get: root }); } catch { /* read-only */ }
    }
    try { Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => true }); } catch { /* ignore */ }

    const fakeRequest = function (this: Element) {
      document.dispatchEvent(new Event("fullscreenchange"));
      return Promise.resolve();
    };
    for (const name of ["requestFullscreen", "webkitRequestFullscreen", "mozRequestFullScreen"]) {
      try { (Element.prototype as unknown as Record<string, unknown>)[name] = fakeRequest; } catch { /* ignore */ }
    }
    try { (document as unknown as Record<string, unknown>).exitFullscreen = () => Promise.resolve(); } catch { /* ignore */ }

    const fakeStream = (constraints?: MediaStreamConstraints): MediaStream => {
      const stream = new MediaStream();
      if (constraints?.video) {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext("2d");
        if (ctx) { ctx.fillStyle = "#444"; ctx.fillRect(0, 0, 640, 480); }
        canvas.captureStream(10).getVideoTracks().forEach((t) => stream.addTrack(t));
      }
      if (constraints?.audio) {
        const w = window as unknown as { AudioContext: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
        const AC = w.AudioContext || w.webkitAudioContext;
        const dest = new AC().createMediaStreamDestination();
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }
      return stream;
    };
    if (!navigator.mediaDevices) {
      try { Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {} }); } catch { /* ignore */ }
    }
    try {
      (navigator.mediaDevices as unknown as Record<string, unknown>).getUserMedia = (c?: MediaStreamConstraints) => Promise.resolve(fakeStream(c));
    } catch { /* ignore */ }
  });
}
