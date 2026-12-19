import { useEffect, useRef, useState } from 'react';
import { getInterview, getInterviewWsUrl } from '../lib/api';
import { MicRecorder, PcmAudioPlayer } from '../lib/audio';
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

export default function InterviewRoom({
  interviewId,
  candidateName,
  onEnded,
}: InterviewRoomProps) {
  const [status, setStatus] = useState<'connecting' | 'live' | 'scoring' | 'error'>('connecting');
  const [revealStage, setRevealStage] = useState<'loading' | 'expanding' | 'fading' | 'done'>(
    'loading',
  );
  const [roleTitle, setRoleTitle] = useState('Technical Interview');
  const [machSpeaking, setMachSpeaking] = useState(false);
  const [machThinking, setMachThinking] = useState(false);
  const [durationSec, setDurationSec] = useState(10 * 60);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [machText, setMachText] = useState('Connecting to Mach...');
  const [userText, setUserText] = useState('');
  const [error, setError] = useState('');

  // Refs hold live objects (WebSocket, mic, audio player, bar DOM nodes) across re-renders
  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicRecorder | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const finishedRef = useRef(false);
  const scoringRef = useRef(false);
  const clearUserOnNextMachRef = useRef(false);
  const machSpeakingRef = useRef(false);
  const machThinkingRef = useRef(false);
  const onEndedRef = useRef(onEnded);

  onEndedRef.current = onEnded;
  machSpeakingRef.current = machSpeaking;
  machThinkingRef.current = machThinking;
  scoringRef.current = status === 'scoring';

  // Simple 1-second session timer while the interview is live
  useEffect(() => {
    if (status !== 'live') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Real-time 60fps audio-reactive 28-bar equalizer (zero React re-renders per frame)
  useEffect(() => {
    if (status !== 'live') return;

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

      // Smooth attack / gentle release so bars feel liquid, never jittery
      const rate = targetLevel > smoothedLevel ? 0.32 : 0.16;
      smoothedLevel += (targetLevel - smoothedLevel) * rate;

      for (let i = 0; i < BAR_COUNT; i++) {
        const bar = barRefs.current[i];
        if (!bar) continue;

        let heightPx = 4;
        if (isThinking && !isMach) {
          // Calm traveling wave while Mach prepares its response
          const wave = 0.5 + 0.5 * Math.sin(t * 4.2 - i * 0.38);
          heightPx = 6 + wave * 12 * BAR_WEIGHTS[i];
        } else {
          // Real speech amplitude modulated by a subtle organic harmonic wave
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
  }, [status]);

  // Resilient fallback while scoring: if the WebSocket drops or misses `interview_ended`,
  // poll the interview record every 2.5s so the UI never gets stuck on "Scoring your interview...".
  useEffect(() => {
    if (status !== 'scoring') return;
    let active = true;

    async function checkCompleted() {
      if (!active || finishedRef.current) return;
      try {
        const detail = await getInterview(interviewId);
        if (!active || finishedRef.current) return;
        if (detail.status === 'completed') {
          finishedRef.current = true;
          void micRef.current?.stop();
          void playerRef.current?.close();
          onEndedRef.current({
            closingNote: null,
            scorecard: detail.scorecard ?? null,
            transcript: detail.transcript ?? transcriptRef.current,
          });
        }
      } catch {
        // Ignore transient poll errors; next tick will retry
      }
    }

    const initialTimer = window.setTimeout(() => {
      void checkCompleted();
    }, 2500);
    const intervalId = window.setInterval(() => {
      void checkCompleted();
    }, 2500);

    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [status, interviewId]);

  // Main WebSocket + Audio lifecycle
  useEffect(() => {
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

    function handleTabSwitch() {
      if (document.hidden && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'integrity_event',
            event: 'tab_hidden',
            detail: 'Candidate switched browser tab',
          }),
        );
      }
    }
    document.addEventListener('visibilitychange', handleTabSwitch);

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

        // Trigger the expanding center-circle ease-in-out reveal into the live Mach room
        setRevealStage('expanding');
        window.setTimeout(() => {
          if (!cancelled) setRevealStage('fading');
        }, 680);
        window.setTimeout(() => {
          if (!cancelled) setRevealStage('done');
        }, 940);

        try {
          await mic.start((pcmChunk) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(pcmChunk);
            }
          });
        } catch {
          setError('Microphone permission is required to speak with Mach.');
          setStatus('error');
        }
        return;
      }

      if (msg.type === 'progress' || msg.type === 'scoring_heartbeat') {
        return;
      }

      if (msg.type === 'scoring_started') {
        setStatus('scoring');
        setMachThinking(false);
        setMachText('Wrapping up and scoring your interview...');
        void mic.stop();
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
          // Candidate finished speaking -> show calm Thinking state until Mach begins replying
          clearUserOnNextMachRef.current = true;
          setMachThinking(true);
        }
        return;
      }

      if (msg.type === 'interview_ended') {
        if (finishedRef.current) return;
        finishedRef.current = true;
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
      if (!cancelled && !finishedRef.current && !scoringRef.current) {
        setError('Lost connection to the interview server.');
        setStatus('error');
      }
    };

    ws.onclose = () => {
      if (!cancelled && !finishedRef.current && !scoringRef.current) {
        setError('Interview connection closed unexpectedly.');
        setStatus('error');
      }
    };

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleTabSwitch);
      void mic.stop();
      void player.close();
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [interviewId]);

  function handleEndCall() {
    setStatus('scoring');
    setMachThinking(false);
    setMachText('Wrapping up and scoring your interview...');
    void micRef.current?.stop();

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'end_call' }));
    }
  }

  // Decide the acoustic bar state & status text
  let barsClass = 'acoustic-bars';
  let statusLabel = 'Connecting';

  if (status === 'scoring') {
    statusLabel = 'Scoring Interview';
  } else if (status === 'error') {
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
          <span className={isLowTime ? 'room-timer low' : 'room-timer'}>
            {formatTimer(remainingSec)}
          </span>

          <button
            type="button"
            className="btn-end"
            disabled={status === 'scoring'}
            onClick={handleEndCall}
          >
            <span>{status === 'scoring' ? 'Scoring...' : 'End Session'}</span>
          </button>
        </div>
      </header>

      {/* Full-viewport dimmed loader + expanding center-circle iris transition */}
      {revealStage !== 'done' && status !== 'error' && (
        <InterviewLoader
          eyebrow="Connecting"
          title="Connecting to Mach..."
          mode="overlay"
          expanding={revealStage === 'expanding' || revealStage === 'fading'}
          fadingOut={revealStage === 'fading'}
        />
      )}

      {/* Center Acoustic Stage */}
      <main className="stage">
        {status === 'scoring' ? (
          <InterviewLoader
            eyebrow="Wrapping Up"
            title="Scoring your interview..."
            mode="inline-dark"
          />
        ) : (
          <>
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
                  {status === 'live' && !machSpeaking && !machThinking && (
                    <span className="cursor" />
                  )}
                </p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
