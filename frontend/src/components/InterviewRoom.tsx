import { useEffect, useRef, useState } from 'react';
import { getInterviewWsUrl } from '../lib/api';
import { MicRecorder, PcmAudioPlayer } from '../lib/audio';
import {
  describeCameraError,
  exitBrowserFullscreen,
  listVideoInputDevices,
  ProctorEngine,
  requestBrowserFullscreen,
  requestCameraStream,
  type ProctorFaceStatus,
} from '../lib/proctor';
import type { Scorecard, TranscriptTurn } from '../types/interview';
import InterviewLoader from './InterviewLoader';

export interface InterviewResult {
  closingNote: string | null;
  scorecard: Scorecard | null;
  transcript: TranscriptTurn[];
}

interface InterviewRoomProps {
  interviewId: string;
  candidateName: string;
  onEnded: (result: InterviewResult) => void;
}

const BAR_COUNT = 28;
// Precomputed bell-curve weights so center bars respond tallest and edges taper organically
const BAR_WEIGHTS = Array.from({ length: BAR_COUNT }, (_, idx) => {
  const norm = idx / (BAR_COUNT - 1);
  return 0.28 + 0.72 * Math.sin(norm * Math.PI);
});

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getFaceBadge(faceStatus: ProctorFaceStatus): { label: string; tone: 'ok' | 'warn' | 'alert' } {
  switch (faceStatus) {
    case 'ok':
      return { label: 'Proctored', tone: 'ok' };
    case 'initializing':
      return { label: 'Calibrating', tone: 'ok' };
    case 'looking_away':
      return { label: 'Look at Screen', tone: 'warn' };
    case 'no_face':
      return { label: 'Face Not Visible', tone: 'alert' };
    case 'multiple_faces':
      return { label: 'Multiple Faces', tone: 'alert' };
    case 'camera_covered':
      return { label: 'Camera Covered', tone: 'alert' };
    case 'camera_off':
      return { label: 'Camera Off', tone: 'alert' };
  }
}

export default function InterviewRoom({
  interviewId,
  candidateName,
  onEnded,
}: InterviewRoomProps) {
  const [phase, setPhase] = useState<'precheck' | 'interview'>('precheck');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraRequesting, setCameraRequesting] = useState(true);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');

  const [status, setStatus] = useState<'connecting' | 'live' | 'error'>('connecting');
  const [roleTitle, setRoleTitle] = useState('Technical Interview');
  const [machSpeaking, setMachSpeaking] = useState(false);
  const [machThinking, setMachThinking] = useState(false);
  const [durationSec, setDurationSec] = useState(10 * 60);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [machText, setMachText] = useState('Connecting to Mach...');
  const [userText, setUserText] = useState('');
  const [error, setError] = useState('');

  // Live proctoring UI state
  const [faceStatus, setFaceStatus] = useState<ProctorFaceStatus>('initializing');
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [proctorNotice, setProctorNotice] = useState('');

  // Refs hold live objects (WebSocket, mic, audio player, camera stream, proctor engine)
  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicRecorder | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const proctorRef = useRef<ProctorEngine | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const finishedRef = useRef(false);
  const clearUserOnNextMachRef = useRef(false);
  const machSpeakingRef = useRef(false);
  const machThinkingRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const cameraRequestIdRef = useRef(0);
  const onEndedRef = useRef(onEnded);

  onEndedRef.current = onEnded;
  machSpeakingRef.current = machSpeaking;
  machThinkingRef.current = machThinking;

  function showTransientNotice(message: string) {
    setProctorNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setProctorNotice('');
    }, 4500);
  }

  async function initPrecheckCamera(deviceId?: string) {
    const reqId = ++cameraRequestIdRef.current;
    setCameraRequesting(true);
    setCameraError('');
    try {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
        setCameraStream(null);
        // Give Windows camera drivers a brief moment to release the device handle
        await new Promise((r) => window.setTimeout(r, 150));
      }
      if (reqId !== cameraRequestIdRef.current) return;

      const stream = await requestCameraStream(deviceId || undefined);
      if (reqId !== cameraRequestIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      cameraStreamRef.current = stream;
      setCameraStream(stream);

      const activeTrack = stream.getVideoTracks()[0];
      const activeId = activeTrack?.getSettings()?.deviceId || deviceId || '';
      const devices = await listVideoInputDevices();
      if (reqId !== cameraRequestIdRef.current) return;

      setVideoDevices(devices);
      if (activeId) {
        setSelectedDeviceId(activeId);
      } else if (devices.length > 0) {
        setSelectedDeviceId(devices[0].deviceId);
      }
      setCameraReady(true);

      // Pre-acquire microphone permission on the precheck screen so Chrome never
      // pops a permission prompt (and exits fullscreen) after entering the live room.
      if (!micStreamRef.current) {
        try {
          micStreamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          // Will retry with a clear error message if user clicks Start without mic permission
        }
      }
    } catch (err) {
      if (reqId !== cameraRequestIdRef.current) return;
      setCameraReady(false);
      setCameraStream(null);
      setCameraError(describeCameraError(err));
      // Still enumerate devices so user can see if any cameras are detected
      void listVideoInputDevices().then((devices) => {
        if (reqId === cameraRequestIdRef.current) setVideoDevices(devices);
      });
    } finally {
      if (reqId === cameraRequestIdRef.current) {
        setCameraRequesting(false);
      }
    }
  }

  // Bind active MediaStream to the preview <video> element reliably across renders
  useEffect(() => {
    if (phase !== 'precheck') return;
    const videoEl = previewVideoRef.current;
    if (!videoEl) return;

    if (cameraStream) {
      videoEl.srcObject = cameraStream;
      void videoEl.play().catch(() => {});
    } else {
      videoEl.srcObject = null;
    }
  }, [cameraStream, phase]);

  // Acquire webcam during pre-check (serialized via cameraRequestIdRef so StrictMode never collides)
  useEffect(() => {
    if (phase !== 'precheck') return;
    let active = true;

    void initPrecheckCamera();

    function handleDeviceChange() {
      void listVideoInputDevices().then((devices) => {
        if (active) setVideoDevices(devices);
      });
    }

    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      active = false;
      cameraRequestIdRef.current += 1;
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Ensure camera tracks & timers are always released if component unmounts
  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      proctorRef.current?.stop();
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      void exitBrowserFullscreen();
    };
  }, []);

  async function handleBeginInterview() {
    if (!cameraReady || !cameraStreamRef.current) return;
    setCameraError('');
    if (!micStreamRef.current) {
      try {
        micStreamRef.current = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch {
        setCameraError('Microphone permission is required to speak with Mach.');
        return;
      }
    }
    const enteredFs = await requestBrowserFullscreen();
    setIsFullscreen(enteredFs);
    setPhase('interview');
  }

  // Simple 1-second session timer while the interview is live
  useEffect(() => {
    if (phase !== 'interview' || status !== 'live') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, status]);

  // Real-time 60fps audio-reactive 28-bar equalizer (zero React re-renders per frame)
  useEffect(() => {
    if (phase !== 'interview' || status !== 'live') return;

    let rafId = 0;
    let smoothedLevel = 0;

    const animate = (now: number) => {
      const t = now * 0.001;
      const isMach = machSpeakingRef.current;
      const isThinking = machThinkingRef.current;

      let targetLevel = 0;
      if (isMach) {
        targetLevel = playerRef.current?.getLevel() ?? 0;
      } else if (!isThinking) {
        targetLevel = micRef.current?.getLevel() ?? 0;
      }

      const rate = targetLevel > smoothedLevel ? 0.32 : 0.16;
      smoothedLevel += (targetLevel - smoothedLevel) * rate;

      for (let i = 0; i < BAR_COUNT; i++) {
        const bar = barRefs.current[i];
        if (!bar) continue;

        let heightPx = 4;
        if (isThinking && !isMach) {
          const wave = 0.5 + 0.5 * Math.sin(t * 4.2 - i * 0.38);
          heightPx = 6 + wave * 12 * BAR_WEIGHTS[i];
        } else {
          const ripple = 0.72 + 0.28 * Math.sin(t * 7.5 + i * 0.55);
          const idleBreath = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 0.3);
          const dynamic = smoothedLevel * 44 * BAR_WEIGHTS[i] * ripple;
          const resting = (5 + idleBreath * 4) * (0.6 + 0.4 * BAR_WEIGHTS[i]);
          heightPx = Math.max(4, Math.min(54, resting + dynamic));
        }

        bar.style.height = `${heightPx.toFixed(1)}px`;
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, status]);

  // Main WebSocket + Audio + Proctoring Engine lifecycle (runs once candidate completes pre-check)
  useEffect(() => {
    if (phase !== 'interview') return;

    let cancelled = false;
    finishedRef.current = false;
    clearUserOnNextMachRef.current = false;
    transcriptRef.current = [];

    const player = new PcmAudioPlayer((speaking) => {
      setMachSpeaking(speaking);
      if (speaking) {
        setMachThinking(false);
      }
    });
    const mic = new MicRecorder();
    playerRef.current = player;
    micRef.current = mic;

    const ws = new WebSocket(getInterviewWsUrl(interviewId));
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    const proctor = new ProctorEngine({
      onEvent: (ev) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'integrity_event', ...ev }));
        }
        if (ev.event === 'multiple_faces') {
          showTransientNotice('Multiple faces detected — please ensure you are alone on camera.');
        } else if (ev.event === 'face_absent') {
          showTransientNotice('Please stay centered in your camera frame.');
        } else if (ev.event === 'camera_covered') {
          showTransientNotice('Your camera appears covered or dark.');
        } else if (ev.event === 'tab_hidden') {
          showTransientNotice('Tab switch recorded for recruiter review.');
        }
      },
      onSnapshot: (snap) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'proctor_snapshot', ...snap }));
        }
      },
      onFaceStatusChange: (nextStatus) => {
        if (!cancelled) setFaceStatus(nextStatus);
      },
      onFullscreenChange: (fs) => {
        if (!cancelled) setIsFullscreen(fs);
      },
    });
    proctorRef.current = proctor;

    ws.onmessage = async (event) => {
      if (cancelled) return;

      // Binary message = 24kHz audio chunk from Mach
      if (event.data instanceof ArrayBuffer) {
        setMachThinking(false);
        player.playChunk(event.data);
        return;
      }

      const msg = JSON.parse(event.data);

      if (msg.type === 'session_ready') {
        setRoleTitle(msg.role_title || 'Technical Interview');
        if (typeof msg.duration_minutes === 'number' && msg.duration_minutes > 0) {
          setDurationSec(msg.duration_minutes * 60);
        }
        setStatus('live');
        setMachThinking(true);
        setMachText('Listening for Mach to begin...');

        // Start MediaPipe + Browser Proctoring engine on the live PiP video element
        void proctor.start(cameraStreamRef.current, liveVideoRef.current);

        try {
          const preacquiredMic = micStreamRef.current;
          micStreamRef.current = null;
          await mic.start((pcmChunk) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(pcmChunk);
            }
          }, preacquiredMic);
        } catch {
          setError('Microphone permission is required to speak with Mach.');
          setStatus('error');
        }
        return;
      }

      if (msg.type === 'progress') {
        return;
      }

      if (msg.type === 'interrupted') {
        player.flush();
        setMachThinking(false);
        return;
      }

      if (msg.type === 'transcript_delta') {
        if (msg.speaker === 'mach') {
          setMachThinking(false);
          if (clearUserOnNextMachRef.current) {
            setUserText('');
            clearUserOnNextMachRef.current = false;
          }
          setMachText(msg.text);
        } else {
          setMachThinking(false);
          clearUserOnNextMachRef.current = false;
          setUserText(msg.text);
        }
        return;
      }

      if (msg.type === 'transcript') {
        const turn: TranscriptTurn = { speaker: msg.speaker, text: msg.text };
        transcriptRef.current = [...transcriptRef.current, turn];

        if (msg.speaker === 'mach') {
          setMachThinking(false);
          setMachText(msg.text);
        } else {
          setUserText(msg.text);
          clearUserOnNextMachRef.current = true;
          setMachThinking(true);
        }
        return;
      }

      if (msg.type === 'interview_ended') {
        if (finishedRef.current) return;
        finishedRef.current = true;
        proctor.stop();
        cameraStreamRef.current = null;
        await exitBrowserFullscreen();
        await mic.stop();
        await player.close();

        onEndedRef.current({
          closingNote: msg.closing_note ?? null,
          scorecard: msg.scorecard ?? null,
          transcript: transcriptRef.current,
        });
      }
    };

    ws.onerror = () => {
      if (!cancelled && !finishedRef.current) {
        setError('Lost connection to the interview server.');
        setStatus('error');
      }
    };

    ws.onclose = () => {
      if (!cancelled && !finishedRef.current) {
        setError('Interview connection closed unexpectedly.');
        setStatus('error');
      }
    };

    return () => {
      cancelled = true;
      proctor.stop();
      cameraStreamRef.current = null;
      void exitBrowserFullscreen();
      void mic.stop();
      void player.close();
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [interviewId, phase]);

  function handleEndCall() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    proctorRef.current?.stop();
    cameraStreamRef.current = null;
    void exitBrowserFullscreen();
    void micRef.current?.stop();
    void playerRef.current?.close();

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'end_call' }));
    }

    onEndedRef.current({
      closingNote: null,
      scorecard: null,
      transcript: transcriptRef.current,
    });
  }

  // === Pre-Interview Camera & Proctoring Verification Screen ===
  if (phase === 'precheck') {
    return (
      <div className="room">
        <div className="room-bg-image" aria-hidden="true" />

        <header className="topbar topbar-dark">
          <div className="topbar-left">
            <div className="brand brand-light">
              Mach<span className="brand-dot">.</span>
            </div>
            <div className="topbar-divider" />
            <span className="topbar-role">Device &amp; Proctoring Check</span>
          </div>
        </header>

        <main className="precheck-stage">
          <div className="precheck-card enter-up">
            <div className="precheck-grid">
              {/* Live Candidate Camera Preview + Device Selector */}
              <div className="precheck-media-col">
                <div className="precheck-video-wrap">
                  <video
                    ref={previewVideoRef}
                    className="precheck-video"
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={(e) => {
                      void e.currentTarget.play().catch(() => {});
                    }}
                  />
                  <div className={`precheck-cam-badge ${cameraReady ? 'ok' : 'warn'}`}>
                    <span className="cam-dot" />
                    <span>
                      {cameraRequesting
                        ? 'Starting camera...'
                        : cameraReady
                          ? 'Camera active'
                          : 'Camera required'}
                    </span>
                  </div>
                </div>

                {videoDevices.length > 0 && (
                  <div className="precheck-camera-row">
                    <label htmlFor="mach-camera-select" className="precheck-camera-label">
                      Camera
                    </label>
                    <select
                      id="mach-camera-select"
                      className="precheck-camera-select"
                      value={selectedDeviceId}
                      disabled={cameraRequesting}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedDeviceId(nextId);
                        void initPrecheckCamera(nextId);
                      }}
                    >
                      {videoDevices.map((dev, idx) => (
                        <option key={dev.deviceId || idx} value={dev.deviceId}>
                          {dev.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="precheck-refresh-btn"
                      title="Refresh camera list"
                      disabled={cameraRequesting}
                      onClick={() => void initPrecheckCamera()}
                    >
                      ↻
                    </button>
                  </div>
                )}
              </div>

              {/* Verification Checklist & Start CTA */}
              <div className="precheck-info">
                <p className="precheck-eyebrow">Proctored Session</p>
                <h1 className="precheck-title">
                  Ready when you are{candidateName ? `, ${candidateName.split(/\s+/)[0]}` : ''}.
                </h1>
                <p className="precheck-sub">
                  Center your face in the frame before joining. Your camera stays on during the
                  interview so the hiring team can verify session integrity.
                </p>

                <ul className="precheck-rules">
                  <li>
                    <span className={cameraReady ? 'check-dot ok' : 'check-dot'} />
                    <span>Stay visible on camera in a well-lit, quiet room</span>
                  </li>
                  <li>
                    <span className="check-dot ok" />
                    <span>Fullscreen mode keeps the session distraction-free</span>
                  </li>
                  <li>
                    <span className="check-dot ok" />
                    <span>Tab switches, multiple faces, and snapshots are shared for human review</span>
                  </li>
                </ul>

                {cameraError && <p className="precheck-error">{cameraError}</p>}

                <div className="precheck-actions">
                  {cameraReady ? (
                    <button
                      type="button"
                      className="btn-primary precheck-start-btn"
                      onClick={() => void handleBeginInterview()}
                    >
                      <span>Enter Fullscreen &amp; Start</span>
                      <span className="arrow-nudge" aria-hidden="true">
                        →
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary precheck-start-btn"
                      disabled={cameraRequesting}
                      onClick={() => void initPrecheckCamera()}
                    >
                      <span>{cameraRequesting ? 'Requesting Camera...' : 'Enable Camera'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Decide the acoustic bar state & status text
  let barsClass = 'acoustic-bars';
  let statusLabel = 'Connecting';

  if (status === 'error') {
    statusLabel = 'Connection Issue';
  } else if (machSpeaking) {
    barsClass = 'acoustic-bars mach';
    statusLabel = 'Mach Speaking';
  } else if (machThinking) {
    barsClass = 'acoustic-bars thinking';
    statusLabel = 'Mach Thinking';
  } else if (status === 'live') {
    barsClass = 'acoustic-bars listening';
    statusLabel = 'Listening';
  }

  const remainingSec = Math.max(0, durationSec - elapsedSec);
  const isLowTime = status === 'live' && remainingSec <= 60;
  const faceBadge = getFaceBadge(faceStatus);

  return (
    <div className="room">
      {/* Calm softly blurred dark violet-gold arc interview background */}
      <div className="room-bg-image" aria-hidden="true" />

      {/* Top 60px Studio Telemetry Bar */}
      <header className="topbar topbar-dark">
        <div className="topbar-left">
          <div className="brand brand-light">
            Mach<span className="brand-dot">.</span>
          </div>
          <div className="topbar-divider" />
          <span className="topbar-role">{roleTitle}</span>
        </div>

        <div className="topbar-right">
          {status === 'live' && (
            <span className={`proctor-pill ${faceBadge.tone}`}>
              <span className="cam-dot" />
              <span>{faceBadge.label}</span>
            </span>
          )}

          <span className={isLowTime ? 'room-timer low' : 'room-timer'}>
            {formatTimer(remainingSec)}
          </span>

          <button type="button" className="btn-end" onClick={handleEndCall}>
            <span>End Session</span>
          </button>
        </div>
      </header>

      {/* Non-intrusive Fullscreen / Proctor Warning Banner */}
      {status === 'live' && (!isFullscreen || proctorNotice) && (
        <div className="proctor-banner" role="status">
          <span>{proctorNotice || 'Fullscreen mode was exited.'}</span>
          {!isFullscreen && (
            <button
              type="button"
              className="proctor-banner-btn"
              onClick={() => void requestBrowserFullscreen()}
            >
              Return to Fullscreen
            </button>
          )}
        </div>
      )}

      {/* Clean connecting overlay (no expanding circle transition) */}
      {status === 'connecting' && (
        <InterviewLoader
          eyebrow="Connecting"
          title="Connecting to Mach..."
          mode="overlay"
        />
      )}

      {/* Center Acoustic Stage */}
      <main className="stage">
        <div className={barsClass} aria-hidden="true">
          {BAR_WEIGHTS.map((_, idx) => (
            <div
              key={idx}
              ref={(el) => {
                barRefs.current[idx] = el;
              }}
              className="acoustic-bar"
            />
          ))}
        </div>

        <div className="orb-status">{statusLabel}</div>

        <h1 className="mach-question">{machText}</h1>

        <div className="caption-divider" />

        {error ? (
          <p className="error-text">{error}</p>
        ) : (
          <div>
            <div className="you-label">{candidateName || 'You'}</div>
            <p className="you-transcript">
              {userText || 'Speak naturally when Mach finishes asking a question.'}
              {status === 'live' && !machSpeaking && !machThinking && <span className="cursor" />}
            </p>
          </div>
        )}
      </main>

      {/* Floating Candidate Camera PiP (Bottom-Right) */}
      <div className={`camera-pip ${faceBadge.tone}`} aria-label="Candidate camera preview">
        <video ref={liveVideoRef} className="camera-pip-video" autoPlay playsInline muted />
        <div className="camera-pip-footer">
          <span className={`cam-dot ${faceBadge.tone}`} />
          <span className="camera-pip-label">{faceBadge.label}</span>
        </div>
      </div>
    </div>
  );
}
