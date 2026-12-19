import { useEffect, useRef, useState } from 'react';
import { createRole } from '../lib/api';
import type {
  InterviewDifficulty,
  InterviewDuration,
  InterviewType,
  RoleSummary,
} from '../types/interview';

const DURATION_OPTIONS: Array<{ value: InterviewDuration; label: string }> = [
  { value: 10, label: '10 mins' },
  { value: 30, label: '30 mins' },
];

const TYPE_OPTIONS: Array<{ value: InterviewType; label: string }> = [
  { value: 'general', label: 'Any Role' },
  { value: 'technical', label: 'Technical' },
];

const DIFFICULTY_OPTIONS: Array<{ value: InterviewDifficulty; label: string }> = [
  { value: 'foundational', label: 'Foundational' },
  { value: 'standard', label: 'Standard' },
  { value: 'bar_raiser', label: 'Bar-Raiser' },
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

  function handleTogglePreview(e: React.MouseEvent, voice: string) {
    e.stopPropagation();
    setVoiceName(voice);
    if (playingVoice === voice) {
      stopPreview();
    } else {
      playPreview(languageCode, voice);
    }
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
    <div className="role-create-wrap">
      <div className="role-create-head">
        <h1 className="headline-sm">New role</h1>
        <p className="subtitle" style={{ marginTop: 6 }}>
          Create a role once and share one link with every applicant. Mach tailors each interview
          to their resume.
        </p>
      </div>

      <form className="role-create-grid" onSubmit={handleSubmit}>
        {/* Left Structured Form Card */}
        <div className="role-form-card">
          {/* Section 1: Role details */}
          <div className="role-form-section">
            <h2 className="role-section-title">Role details</h2>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="role-title" className="field-label-clean">
                Role title
              </label>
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
          </div>

          {/* Section 2: Interview settings */}
          <div className="role-form-section">
            <h2 className="role-section-title">Interview settings</h2>

            <div className="setup-row">
              <div className="field">
                <label className="field-label-clean">Interview duration</label>
                <div className="option-tile-row cols-2" role="radiogroup" aria-label="Interview duration">
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={durationMinutes === opt.value}
                      className={
                        durationMinutes === opt.value ? 'option-tile active' : 'option-tile'
                      }
                      onClick={() => setDurationMinutes(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label className="field-label-clean">Interview mode</label>
                <div className="option-tile-row cols-2" role="radiogroup" aria-label="Interview mode">
                  {TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={interviewType === opt.value}
                      className={
                        interviewType === opt.value ? 'option-tile active' : 'option-tile'
                      }
                      onClick={() => setInterviewType(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="setup-row" style={{ marginTop: 4 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label-clean">Difficulty</label>
                <div className="option-tile-row cols-3" role="radiogroup" aria-label="Difficulty">
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={difficulty === opt.value}
                      className={difficulty === opt.value ? 'option-tile active' : 'option-tile'}
                      onClick={() => setDifficulty(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="role-lang" className="field-label-clean">
                  Interview language
                </label>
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
          </div>

          {/* Section 3: Job context */}
          <div className="role-form-section">
            <h2 className="role-section-title">Job context</h2>

            <div className="field">
              <label htmlFor="role-jd" className="field-label-clean">
                Job description
              </label>
              <textarea
                id="role-jd"
                rows={4}
                required
                minLength={20}
                placeholder="Paste the job description, key responsibilities, and must-have skills..."
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
              />
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="role-notes" className="field-label-clean">
                Additional notes <span className="field-optional">Optional</span>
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

            {error && (
              <p className="error-text" style={{ marginTop: 14, marginBottom: 0 }}>
                {error}
              </p>
            )}
          </div>

          {/* Card Footer Actions */}
          <div className="role-form-footer">
            <button type="submit" className="btn-primary role-submit-btn" disabled={saving}>
              <span>{saving ? 'Creating role...' : 'Create role & get link'}</span>
            </button>

            {onCancel && (
              <button
                type="button"
                className="btn-ghost role-cancel-btn"
                onClick={onCancel}
                disabled={saving}
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Right Sticky Voice Sidebar Card */}
        <aside className="role-voice-card">
          <h2 className="role-section-title" style={{ marginBottom: 4 }}>
            Interviewer voice
          </h2>
          <p className="subtitle" style={{ fontSize: '0.84rem', marginBottom: 16 }}>
            Preview a voice before choosing it.
          </p>

          <div className="voice-stack" role="radiogroup" aria-label="Interviewer voice">
            {VOICE_OPTIONS.map((v) => {
              const isSelected = voiceName === v.value;
              const isPlaying = playingVoice === v.value;
              return (
                <div
                  key={v.value}
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={0}
                  className={isSelected ? 'voice-row selected' : 'voice-row'}
                  onClick={() => setVoiceName(v.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setVoiceName(v.value);
                    }
                  }}
                >
                  <div className="voice-row-left">
                    <span className="voice-radio-ring" aria-hidden="true" />
                    <span className="voice-card-text">
                      <strong>{v.name}</strong>
                      <small>{v.tone}</small>
                    </span>
                  </div>

                  <button
                    type="button"
                    className={isPlaying ? 'voice-preview-btn playing' : 'voice-preview-btn'}
                    onClick={(e) => handleTogglePreview(e, v.value)}
                  >
                    {isPlaying ? 'Stop' : 'Preview'}
                  </button>
                </div>
              );
            })}
          </div>
        </aside>
      </form>
    </div>
  );
}
