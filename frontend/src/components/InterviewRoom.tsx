import { useEffect, useRef, useState } from 'react';
import { getInterviewWsUrl } from '../lib/api';
import { MicRecorder, PcmAudioPlayer } from '../lib/audio';
import type { ProgressState, Scorecard, TranscriptTurn } from '../types/interview';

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

// Heights & timing offsets for our 28-bar hairline acoustic equalizer
const BAR_PEAKS = [
  14, 24, 34, 20, 42, 28, 48, 30, 18, 38, 46, 26, 40, 50,
  44, 32, 48, 26, 36, 42, 22, 34, 44, 28, 36, 20, 26, 14,
];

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
  const [roleTitle, setRoleTitle] = useState('Technical Interview');
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [machSpeaking, setMachSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [machText, setMachText] = useState('Connecting to Mach...');
  const [userText, setUserText] = useState('');
  const [error, setError] = useState('');

  // Refs hold live objects (WebSocket, mic, audio player) across re-renders
  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicRecorder | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const finishedRef = useRef(false);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  // Simple 1-second session timer while the interview is live
  useEffect(() => {
    if (status !== 'live') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Press "M" to mute/unmute quickly while live
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (status !== 'live') return;
      if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey) {
        setMuted((prev) => {
          const next = !prev;
          micRef.current?.setMuted(next);
          return next;
        });
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status]);

  // Main WebSocket + Audio lifecycle
  useEffect(() => {
    let cancelled = false;
    finishedRef.current = false;
    transcriptRef.current = [];

    const player = new PcmAudioPlayer(setMachSpeaking);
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
        player.playChunk(event.data);
        return;
      }

      const msg = JSON.parse(event.data);

      if (msg.type === 'session_ready') {
        setRoleTitle(msg.role_title || 'Technical Interview');
        setProgress(msg.progress || null);
        setStatus('live');
        setMachText('Listening for Mach to begin...');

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

      if (msg.type === 'progress') {
        setProgress(msg.progress);
        return;
      }

      if (msg.type === 'interrupted') {
        player.flush();
        return;
      }

      if (msg.type === 'transcript_delta') {
        if (msg.speaker === 'mach') {
          setMachText(msg.text);
        } else {
          setUserText(msg.text);
        }
        return;
      }

      if (msg.type === 'transcript') {
        const turn: TranscriptTurn = { speaker: msg.speaker, text: msg.text };
        transcriptRef.current = [...transcriptRef.current, turn];

        if (msg.speaker === 'mach') {
          setMachText(msg.text);
        } else {
          setUserText(msg.text);
        }
        return;
      }

      if (msg.type === 'interview_ended') {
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
      document.removeEventListener('visibilitychange', handleTabSwitch);
      void mic.stop();
      void player.close();
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [interviewId]);

  function handleToggleMute() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    micRef.current?.setMuted(nextMuted);
  }

  function handleEndCall() {
    setStatus('scoring');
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
  } else if (muted) {
    barsClass = 'acoustic-bars muted';
    statusLabel = 'Mic Muted';
  } else if (status === 'live') {
    barsClass = 'acoustic-bars listening';
    statusLabel = 'Listening';
  }

  return (
    <div className="room">
      {/* Top 52px Hairline Telemetry Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            Mach<span className="brand-dot">.</span>
          </div>
          <div className="topbar-divider" />
          <span className="topbar-role">{roleTitle}</span>
        </div>

        <div className="topbar-right">
          {progress && (
            <span className="pill">
              <span className="live-dot" />
              Q{progress.current_index}/{progress.total_questions} · {progress.section}
            </span>
          )}

          <span className="pill">{formatTimer(elapsedSec)}</span>

          <button
            type="button"
            className="btn-end"
            disabled={status === 'scoring'}
            onClick={handleEndCall}
          >
            {status === 'scoring' ? 'Scoring...' : 'End Session'}
          </button>
        </div>
      </header>

      {/* Center Acoustic Stage */}
      <main className="stage">
        <div className={barsClass} aria-hidden="true">
          {BAR_PEAKS.map((peak, idx) => (
            <div
              key={idx}
              className="acoustic-bar"
              style={
                {
                  '--bar-peak': `${peak}px`,
                  animationDelay: `${(idx % 7) * 0.11}s`,
                } as React.CSSProperties
              }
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
              {status === 'live' && !machSpeaking && !muted && <span className="cursor" />}
            </p>
          </div>
        )}
      </main>

      {/* Bottom Matte Transport Dock */}
      <footer className="transport-dock-wrap">
        <div className="transport-dock">
          <button
            type="button"
            className={muted ? 'dock-btn off' : 'dock-btn'}
            onClick={handleToggleMute}
            disabled={status !== 'live'}
          >
            <span>{muted ? 'Unmute Mic' : 'Mute Mic'}</span>
            <span className="keycap">M</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
