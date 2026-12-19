import { useEffect, useRef, useState } from 'react';
import { createRole } from '../lib/api';
import type {
  InterviewDifficulty,
  InterviewDuration,
  InterviewType,
  RoleSummary,
} from '../types/interview';
import SegmentedControl from './SegmentedControl';

const DURATION_OPTIONS = [
  { value: '10' as const, label: '10 mins' },
  { value: '30' as const, label: '30 mins' },
];

const TYPE_OPTIONS = [
  { value: 'general' as const, label: 'Any Role' },
  { value: 'technical' as const, label: 'Technical' },
];

const DIFFICULTY_OPTIONS = [
  { value: 'foundational' as const, label: 'Foundational' },
  { value: 'standard' as const, label: 'Standard' },
  { value: 'bar_raiser' as const, label: 'Bar-Raiser' },
];

const VOICE_OPTIONS = [
  { value: 'Kore', name: 'Kore', tone: 'Calm & crisp' },
  { value: 'Puck', name: 'Puck', tone: 'Warm & natural' },
  { value: 'Fenrir', name: 'Fenrir', tone: 'Deep & steady' },
  { value: 'Aoede', name: 'Aoede', tone: 'Bright & clear' },
];

const LANGUAGE_OPTIONS = [
  { value: 'en-IN', label: 'English (India)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { value: 'es-ES', label: 'Spanish (Español)' },
  { value: 'fr-FR', label: 'French (Français)' },
  { value: 'de-DE', label: 'German (Deutsch)' },
  { value: 'ja-JP', label: 'Japanese (日本語)' },
];

interface CreateRoleScreenProps {
  onCreated: (role: RoleSummary, applyPath: string) => void;
  onCancel?: () => void;
}

export default function CreateRoleScreen({ onCreated, onCancel }: CreateRoleScreenProps) {
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<InterviewDuration>(10);
  const [interviewType, setInterviewType] = useState<InterviewType>('general');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('standard');
  const [languageCode, setLanguageCode] = useState('en-IN');
  const [voiceName, setVoiceName] = useState('Kore');
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [jobDescription, setJobDescription] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  function stopPreview() {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPlayingVoice(null);
  }

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  function playPreview(lang: string, voice: string) {
    stopPreview();
    const audio = new Audio(`/voices/${lang.toLowerCase()}/${voice.toLowerCase()}.wav`);
    previewAudioRef.current = audio;
    setPlayingVoice(voice);
    const clearIfCurrent = () => {
      if (previewAudioRef.current === audio) {
        previewAudioRef.current = null;
        setPlayingVoice(null);
      }
    };
    audio.addEventListener('ended', clearIfCurrent);
    audio.addEventListener('error', clearIfCurrent);
    void audio.play().catch(clearIfCurrent);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    stopPreview();
    setError('');
    setSaving(true);
    try {
      const res = await createRole({
        title: title.trim(),
        job_description: jobDescription.trim(),
        duration_minutes: durationMinutes,
        interview_type: interviewType,
        difficulty,
        voice_name: voiceName,
        language_code: languageCode,
        additional_notes: additionalNotes.trim(),
      });
      onCreated(res.role, res.apply_path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create role');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="page-intro">
        <p className="section-label">Reusable Hiring Role</p>
        <h1 className="headline-sm">
          Create a role once.{' '}
          <span className="headline-muted-inline">
            Share one link with every applicant—Mach tailors each screen to their resume.
          </span>
        </h1>
      </div>

      <form className="frame" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="role-title">Role Title</label>
          <input
            id="role-title"
            type="text"
            required
            minLength={2}
            maxLength={50}
            placeholder="e.g. Backend Engineer"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="setup-row">
          <div className="field">
            <label>Interview Duration</label>
            <SegmentedControl
              options={DURATION_OPTIONS}
              value={String(durationMinutes) as '10' | '30'}
              onChange={(next) => setDurationMinutes(Number(next) as InterviewDuration)}
              variant="light"
              fullWidth
              ariaLabel="Interview duration"
            />
          </div>

          <div className="field">
            <label>Interview Mode</label>
            <SegmentedControl
              options={TYPE_OPTIONS}
              value={interviewType}
              onChange={setInterviewType}
              variant="light"
              fullWidth
              ariaLabel="Interview mode"
            />
          </div>
        </div>

        <div className="setup-row">
          <div className="field">
            <label>Difficulty</label>
            <SegmentedControl
              options={DIFFICULTY_OPTIONS}
              value={difficulty}
              onChange={setDifficulty}
              variant="light"
              fullWidth
              ariaLabel="Interview difficulty"
            />
          </div>

          <div className="field">
            <label htmlFor="role-lang">Interview Language</label>
            <select
              id="role-lang"
              value={languageCode}
              onChange={(e) => {
                setLanguageCode(e.target.value);
                playPreview(e.target.value, voiceName);
              }}
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>
            Interviewer Voice <span style={{ opacity: 0.6 }}>· Click to preview</span>
          </label>
          <div className="voice-grid" role="radiogroup" aria-label="Interviewer voice">
            {VOICE_OPTIONS.map((v) => {
              const isSelected = voiceName === v.value;
              const isPlaying = playingVoice === v.value;
              return (
                <button
                  key={v.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={[
                    'voice-card',
                    isSelected ? 'selected' : '',
                    isPlaying ? 'playing' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => {
                    const wasPlayingSame = playingVoice === v.value;
                    setVoiceName(v.value);
                    if (wasPlayingSame) {
                      stopPreview();
                    } else {
                      playPreview(languageCode, v.value);
                    }
                  }}
                >
                  <span className="voice-card-text">
                    <strong>{v.name}</strong>
                    <small>{v.tone}</small>
                  </span>
                  <span className="voice-card-icon" aria-hidden="true">
                    {isPlaying ? (
                      <span className="voice-eq">
                        <span />
                        <span />
                        <span />
                      </span>
                    ) : (
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                        <path d="M3 2.2v7.6a.6.6 0 0 0 .92.51l6.1-3.8a.6.6 0 0 0 0-1.02l-6.1-3.8A.6.6 0 0 0 3 2.2Z" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <label htmlFor="role-jd">Job Description</label>
          <textarea
            id="role-jd"
            rows={5}
            required
            minLength={20}
            placeholder="Paste the job description, key responsibilities, and must-have skills..."
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="role-notes">
            Additional Notes <span style={{ opacity: 0.6 }}>(Optional)</span>
          </label>
          <textarea
            id="role-notes"
            rows={2}
            maxLength={1500}
            placeholder="e.g. Forgive minor syntax mistakes; focus heavily on debugging instinct and trade-offs..."
            value={additionalNotes}
            onChange={(e) => setAdditionalNotes(e.target.value)}
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button type="submit" className="btn-accent" disabled={saving}>
            <span>{saving ? 'Creating role...' : 'Create Role & Get Link'}</span>
            {!saving && (
              <span className="arrow-nudge" aria-hidden="true">
                →
              </span>
            )}
          </button>

          {onCancel && (
            <button type="button" className="btn-ghost" onClick={onCancel} disabled={saving}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
