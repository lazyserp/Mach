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
  const [machText, setMachText] = useState('Connecting to Mach...');
  const [userText, setUserText] = useState('');
  const [error, setError] = useState('');

  // Refs hold objects that stay alive across re-renders (WebSocket, mic, audio player)
  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicRecorder | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const finishedRef = useRef(false);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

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

    // Log a lightweight signal if the candidate switches browser tabs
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

      // Text message = JSON status / transcript / control event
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
        // Candidate started speaking over Mach — stop Mach's queued audio immediately
        player.flush();
        return;
      }

      if (msg.type === 'transcript_delta') {
        // Live word-by-word captions while Mach or the candidate is speaking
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

    // Cleanup when leaving the interview screen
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

  // Pick a simple status line shown under the gold orb
  let statusLabel = 'Connecting...';
  if (status === 'scoring') statusLabel = 'Scoring your interview...';
  else if (status === 'error') statusLabel = 'Connection issue';
  else if (machSpeaking) statusLabel = 'Mach is speaking...';
  else if (muted) statusLabel = 'Microphone muted';
  else if (status === 'live') statusLabel = 'Listening to you...';

  return (
    <div className="room">
      {/* Top Bar */}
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

          <button
            type="button"
            className="btn-end"
            disabled={status === 'scoring'}
            onClick={handleEndCall}
          >
            {status === 'scoring' ? 'Scoring...' : 'End Interview'}
          </button>
        </div>
      </header>

      {/* Center Stage: Animated Orb + Question + Live Transcript */}
      <main className="stage">
        <div className={machSpeaking ? 'orb speaking' : 'orb'}>
          <div className="wave-bar" />
          <div className="wave-bar" />
          <div className="wave-bar" />
          <div className="wave-bar" />
          <div className="wave-bar" />
        </div>

        <div className="orb-status">{statusLabel}</div>

        <h1 className="mach-question">{machText}</h1>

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

      {/* Bottom Mic Controls */}
      <footer className="controls">
        <button
          type="button"
          className={muted ? 'icon-btn off' : 'icon-btn'}
          onClick={handleToggleMute}
          disabled={status !== 'live'}
          title={muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {muted ? '🔇' : '🎙️'}
        </button>
      </footer>
    </div>
  );
}
