import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export type ProctorFaceStatus =
  | 'initializing'
  | 'ok'
  | 'no_face'
  | 'multiple_faces'
  | 'looking_away'
  | 'camera_covered'
  | 'camera_off';

export interface ProctorTelemetryEvent {
  event: string;
  detail: string;
  severity: 'low' | 'medium' | 'high';
  category: 'another_person' | 'candidate_behavior' | 'answer_authenticity' | 'environment';
  elapsed_sec: number;
}

export interface ProctorSnapshotPayload {
  image_data_url: string;
  reason: string;
  elapsed_sec: number;
  flagged: boolean;
}

export interface ProctorCallbacks {
  onEvent: (ev: ProctorTelemetryEvent) => void;
  onSnapshot: (snap: ProctorSnapshotPayload) => void;
  onFaceStatusChange: (status: ProctorFaceStatus) => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
}

const MEDIAPIPE_WASM_ROOT = '/mediapipe-wasm';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Shared singleton loader so we only download WASM + model once per browser session
let sharedLandmarkerPromise: Promise<FaceLandmarker | null> | null = null;

async function getFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (!sharedLandmarkerPromise) {
    sharedLandmarkerPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
        try {
          return await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: FACE_LANDMARKER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numFaces: 3,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
          });
        } catch {
          // Fall back to CPU delegate if WebGL GPU delegate is unavailable
          return await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: FACE_LANDMARKER_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numFaces: 3,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
          });
        }
      } catch {
        // Offline or CDN blocked — keep camera + snapshots + browser proctoring working
        return null;
      }
    })();
  }
  return sharedLandmarkerPromise;
}

export async function requestCameraStream(deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera API is not available in this browser context (HTTPS required).');
  }

  const attempts: MediaStreamConstraints[] = deviceId
    ? [
        {
          video: { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        },
        {
          video: { deviceId: { exact: deviceId } },
          audio: false,
        },
        {
          video: { deviceId: { ideal: deviceId } },
          audio: false,
        },
        { video: true, audio: false },
      ]
    : [
        {
          video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: false,
        },
        { video: true, audio: false },
      ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      const name = err instanceof DOMException ? err.name : '';
      // If user explicitly denied permission, don't retry further
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw err;
      }
      // Small backoff on Windows hardware lock before next fallback attempt
      if (name === 'NotReadableError' || name === 'AbortError') {
        await new Promise((r) => window.setTimeout(r, 180));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Could not access camera');
}

export function describeCameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission is blocked in Chrome. Click the camera/tune icon in the address bar → Allow Camera, then click Enable Camera.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Your camera is currently in use by another app (such as OBS, Zoom, or another tab). Close it and click Enable Camera.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was detected on this device. Connect a webcam and click Enable Camera.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not start camera. Check browser permissions and click Enable Camera.';
}

export async function listVideoInputDevices(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'videoinput');
}

export async function requestBrowserFullscreen(): Promise<boolean> {
  const el = document.documentElement;
  if (!el.requestFullscreen) return false;
  if (document.fullscreenElement) return true;
  try {
    await el.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}

export async function exitBrowserFullscreen(): Promise<void> {
  if (document.fullscreenElement && document.exitFullscreen) {
    try {
      await document.exitFullscreen();
    } catch {
      // Ignore exit errors
    }
  }
}

/**
 * Client-side AI & Browser Proctoring Engine for Mach AI.
 * Runs MediaPipe FaceLandmarker at ~2 Hz (lightweight, zero audio lag) +
 * browser integrity listeners + periodic/event-driven JPEG snapshots.
 */
export class ProctorEngine {
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private callbacks: ProctorCallbacks;
  private startedAtMs = Date.now();
  private running = false;

  private detectTimerId: number | null = null;
  private periodicSnapTimerId: number | null = null;
  private initialSnapTimerId: number | null = null;
  private landmarker: FaceLandmarker | null = null;

  private snapCanvas: HTMLCanvasElement;
  private lumaCanvas: HTMLCanvasElement;

  // Sustained streak counters (in ticks of 500ms) to avoid false positives on blinks/glances
  private noFaceTicks = 0;
  private multiFaceTicks = 0;
  private gazeAwayTicks = 0;
  private darkFrameTicks = 0;
  private lastFaceStatus: ProctorFaceStatus = 'initializing';

  // Per-event cooldown timestamps (ms) so we never spam events
  private lastEventAt = new Map<string, number>();
  private lastVisibilityHiddenAt = 0;
  private hadFullscreen = false;

  // Bound browser listeners for clean removal
  private onVisibilityChange: () => void;
  private onWindowBlur: () => void;
  private onFullscreenChange: () => void;
  private onClipboard: (e: Event) => void;
  private onContextMenu: (e: MouseEvent) => void;
  private onResize: () => void;

  constructor(callbacks: ProctorCallbacks) {
    this.callbacks = callbacks;

    this.snapCanvas = document.createElement('canvas');
    this.snapCanvas.width = 320;
    this.snapCanvas.height = 180;

    this.lumaCanvas = document.createElement('canvas');
    this.lumaCanvas.width = 64;
    this.lumaCanvas.height = 36;

    this.onVisibilityChange = () => {
      if (!this.running) return;
      if (document.hidden) {
        this.lastVisibilityHiddenAt = Date.now();
        this.emitEvent(
          'tab_hidden',
          'Candidate switched away from the interview tab',
          'high',
          'environment',
          6000,
          true,
        );
      }
    };

    this.onWindowBlur = () => {
      if (!this.running) return;
      // Avoid double-logging if visibilitychange just fired
      if (Date.now() - this.lastVisibilityHiddenAt < 1200) return;
      this.emitEvent(
        'window_blur',
        'Interview browser window lost focus',
        'medium',
        'environment',
        12000,
        false,
      );
    };

    this.onFullscreenChange = () => {
      if (!this.running) return;
      const isFs = Boolean(document.fullscreenElement);
      this.callbacks.onFullscreenChange?.(isFs);
      if (isFs) {
        this.hadFullscreen = true;
      } else if (this.hadFullscreen) {
        this.emitEvent(
          'fullscreen_exit',
          'Candidate exited fullscreen interview mode',
          'medium',
          'environment',
          10000,
          true,
        );
      }
    };

    this.onClipboard = (e: Event) => {
      if (!this.running) return;
      this.emitEvent(
        'clipboard_activity',
        `Candidate triggered ${e.type} during the interview`,
        'medium',
        'answer_authenticity',
        10000,
        false,
      );
    };

    this.onContextMenu = (e: MouseEvent) => {
      if (!this.running) return;
      e.preventDefault();
    };

    this.onResize = () => {
      if (!this.running) return;
      // Desktop DevTools docked heuristic
      const widthGap = Math.abs(window.outerWidth - window.innerWidth);
      const heightGap = Math.abs(window.outerHeight - window.innerHeight);
      if (window.outerWidth > 800 && (widthGap > 220 || heightGap > 240)) {
        this.emitEvent(
          'devtools_or_resize',
          'Browser DevTools or abnormal viewport resize detected',
          'medium',
          'answer_authenticity',
          25000,
          true,
        );
      }
    };
  }

  private elapsedSec(): number {
    return Math.max(0, Math.floor((Date.now() - this.startedAtMs) / 1000));
  }

  private setFaceStatus(next: ProctorFaceStatus) {
    if (this.lastFaceStatus !== next) {
      this.lastFaceStatus = next;
      this.callbacks.onFaceStatusChange(next);
    }
  }

  private emitEvent(
    event: string,
    detail: string,
    severity: ProctorTelemetryEvent['severity'],
    category: ProctorTelemetryEvent['category'],
    cooldownMs: number,
    captureFlaggedSnapshot: boolean,
  ) {
    const now = Date.now();
    const prev = this.lastEventAt.get(event) ?? 0;
    if (now - prev < cooldownMs) return;
    this.lastEventAt.set(event, now);

    const elapsed = this.elapsedSec();
    this.callbacks.onEvent({
      event,
      detail,
      severity,
      category,
      elapsed_sec: elapsed,
    });

    if (captureFlaggedSnapshot) {
      this.captureSnapshot(detail, true);
    }
  }

  public captureSnapshot(reason: string, flagged: boolean): void {
    if (!this.videoEl || this.videoEl.readyState < 2 || this.videoEl.videoWidth === 0) return;
    const ctx = this.snapCanvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(this.videoEl, 0, 0, this.snapCanvas.width, this.snapCanvas.height);
    const dataUrl = this.snapCanvas.toDataURL('image/jpeg', 0.55);
    if (!dataUrl.startsWith('data:image/jpeg;base64,')) return;

    this.callbacks.onSnapshot({
      image_data_url: dataUrl,
      reason,
      elapsed_sec: this.elapsedSec(),
      flagged,
    });
  }

  private isFrameDark(): boolean {
    if (!this.videoEl || this.videoEl.readyState < 2) return false;
    const ctx = this.lumaCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;

    ctx.drawImage(this.videoEl, 0, 0, this.lumaCanvas.width, this.lumaCanvas.height);
    const { data } = ctx.getImageData(0, 0, this.lumaCanvas.width, this.lumaCanvas.height);
    let totalLuma = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      totalLuma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const meanLuma = totalLuma / pixels;
    return meanLuma < 14;
  }

  private runDetectionTick() {
    if (!this.running || !this.videoEl) return;
    if (this.videoEl.readyState < 2 || this.videoEl.videoWidth === 0) return;

    // 1. Dark / covered camera check
    if (this.isFrameDark()) {
      this.darkFrameTicks += 1;
      if (this.darkFrameTicks >= 6) {
        this.setFaceStatus('camera_covered');
        this.emitEvent(
          'camera_covered',
          'Camera feed appeared covered or completely dark',
          'high',
          'candidate_behavior',
          25000,
          true,
        );
      }
      return;
    }
    this.darkFrameTicks = 0;

    // 2. MediaPipe FaceLandmarker check (if loaded)
    if (!this.landmarker) {
      this.setFaceStatus('ok');
      return;
    }

    let result;
    try {
      result = this.landmarker.detectForVideo(this.videoEl, performance.now());
    } catch {
      return;
    }

    const faceCount = result.faceLandmarks?.length ?? 0;

    if (faceCount === 0) {
      this.noFaceTicks += 1;
      this.multiFaceTicks = 0;
      this.gazeAwayTicks = 0;
      if (this.noFaceTicks >= 7) {
        // ~3.5 seconds with no face
        this.setFaceStatus('no_face');
        this.emitEvent(
          'face_absent',
          'Candidate face was not visible on camera',
          'medium',
          'candidate_behavior',
          22000,
          true,
        );
      }
      return;
    }

    this.noFaceTicks = 0;

    if (faceCount >= 2) {
      this.multiFaceTicks += 1;
      this.gazeAwayTicks = 0;
      if (this.multiFaceTicks >= 3) {
        // ~1.5 seconds with 2+ faces
        this.setFaceStatus('multiple_faces');
        this.emitEvent(
          'multiple_faces',
          `${faceCount} faces detected in camera frame`,
          'high',
          'another_person',
          20000,
          true,
        );
      }
      return;
    }

    this.multiFaceTicks = 0;

    // 3. Single face: check sustained gaze / head pose off-screen
    let lookingAway = false;

    // Check facial transformation matrix yaw/pitch
    const matrix = result.facialTransformationMatrixes?.[0]?.data;
    if (matrix && matrix.length >= 16) {
      // Column-major 4x4 rotation matrix -> forward vector components
      const yawSin = Math.abs(matrix[8] ?? 0);
      const pitchSin = Math.abs(matrix[9] ?? 0);
      if (yawSin > 0.42 || pitchSin > 0.38) {
        lookingAway = true;
      }
    }

    // Check eye-gaze blendshapes for side/down reading without turning head
    const categories = result.faceBlendshapes?.[0]?.categories;
    if (!lookingAway && categories && categories.length > 0) {
      let lookLeft = 0;
      let lookRight = 0;
      let lookDown = 0;
      for (const cat of categories) {
        if (cat.categoryName === 'eyeLookOutLeft' || cat.categoryName === 'eyeLookInRight') {
          lookLeft = Math.max(lookLeft, cat.score);
        } else if (cat.categoryName === 'eyeLookOutRight' || cat.categoryName === 'eyeLookInLeft') {
          lookRight = Math.max(lookRight, cat.score);
        } else if (cat.categoryName === 'eyeLookDownLeft' || cat.categoryName === 'eyeLookDownRight') {
          lookDown = Math.max(lookDown, cat.score);
        }
      }
      if (lookLeft > 0.65 || lookRight > 0.65 || lookDown > 0.72) {
        lookingAway = true;
      }
    }

    if (lookingAway) {
      this.gazeAwayTicks += 1;
      if (this.gazeAwayTicks >= 8) {
        // ~4.0 seconds sustained gaze away
        this.setFaceStatus('looking_away');
        this.emitEvent(
          'gaze_away',
          'Sustained gaze away from interview screen (possible off-screen reading)',
          'medium',
          'candidate_behavior',
          25000,
          true,
        );
      }
    } else {
      this.gazeAwayTicks = 0;
      this.setFaceStatus('ok');
    }
  }

  public async start(stream: MediaStream | null, videoEl: HTMLVideoElement | null): Promise<void> {
    this.running = true;
    this.startedAtMs = Date.now();
    this.stream = stream;
    this.videoEl = videoEl;
    this.hadFullscreen = Boolean(document.fullscreenElement);

    // Attach browser telemetry listeners
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('copy', this.onClipboard);
    document.addEventListener('paste', this.onClipboard);
    document.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('resize', this.onResize);

    // Check extended multi-monitor setup once (Chrome/Edge supported API)
    const extScreen = window.screen as Screen & { isExtended?: boolean };
    if (extScreen.isExtended === true) {
      this.emitEvent(
        'multi_monitor',
        'Extended multi-monitor display configuration detected',
        'low',
        'environment',
        600000,
        false,
      );
    }

    if (!stream || !videoEl) {
      this.setFaceStatus('camera_off');
      this.emitEvent(
        'camera_denied',
        'Candidate camera feed was not active during the interview',
        'high',
        'candidate_behavior',
        600000,
        false,
      );
      return;
    }

    videoEl.srcObject = stream;
    try {
      await videoEl.play();
    } catch {
      // Autoplay handled by muted+playsInline
    }

    // Load MediaPipe lazily in the background so audio starts with zero delay
    this.landmarker = await getFaceLandmarker();
    if (!this.running) return;

    this.setFaceStatus('ok');

    // Capture a baseline verification snapshot ~6 seconds in, then every 45 seconds
    this.initialSnapTimerId = window.setTimeout(() => {
      if (this.running) this.captureSnapshot('Baseline verification frame', false);
    }, 6000);

    this.periodicSnapTimerId = window.setInterval(() => {
      if (this.running) this.captureSnapshot('Periodic verification frame', false);
    }, 45000);

    // Run face + gaze + luma detection every 500ms (~2 Hz)
    this.detectTimerId = window.setInterval(() => {
      this.runDetectionTick();
    }, 500);
  }

  public stop(): void {
    this.running = false;

    if (this.detectTimerId !== null) {
      window.clearInterval(this.detectTimerId);
      this.detectTimerId = null;
    }
    if (this.periodicSnapTimerId !== null) {
      window.clearInterval(this.periodicSnapTimerId);
      this.periodicSnapTimerId = null;
    }
    if (this.initialSnapTimerId !== null) {
      window.clearTimeout(this.initialSnapTimerId);
      this.initialSnapTimerId = null;
    }

    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('copy', this.onClipboard);
    document.removeEventListener('paste', this.onClipboard);
    document.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.onResize);

    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
  }
}
