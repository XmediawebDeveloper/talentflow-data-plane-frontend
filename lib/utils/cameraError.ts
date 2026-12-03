export interface CameraErrorInfo {
  title: string;
  hint: string;
}

/** Candidate-friendly wording for a getUserMedia failure, by `err.name`. */
export function describeCameraError(err: unknown): CameraErrorInfo {
  const name = (err as { name?: string } | null)?.name;
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return { title: 'Camera access denied', hint: "Allow camera access in your browser's address bar, then retry." };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return { title: 'No camera found', hint: 'Connect a camera, then retry.' };
    case 'NotReadableError':
    case 'TrackStartError':
      return { title: 'Camera is in use by another app', hint: 'Close any other app or tab using the camera, then retry.' };
    case 'OverconstrainedError':
      return { title: 'Selected camera is unavailable', hint: 'Choose another camera, then retry.' };
    default:
      return { title: 'Could not start the camera', hint: 'Check that it is connected and not covered, then retry.' };
  }
}

/** Opens the camera for `deviceId`; if that device is gone (OverconstrainedError) falls back to any camera. */
export async function getCameraStream(constraint: MediaTrackConstraints | boolean): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: constraint });
  } catch (err) {
    if ((err as { name?: string } | null)?.name === 'OverconstrainedError' && constraint !== true) {
      return navigator.mediaDevices.getUserMedia({ video: true });
    }
    throw err;
  }
}
