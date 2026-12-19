import { useEffect, useRef, useState } from 'react';
import { createInterview, parseResume } from '../lib/api';
import type {
  CreateInterviewResponse,
  InterviewDifficulty,
  InterviewDuration,
  InterviewType,
  UserRole,
} from '../types/interview';
import InterviewLoader from './InterviewLoader';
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

function getVoicePreviewUrl(langCode: string, voice: string): string {
  return `/voices/${langCode.toLowerCase()}/${voice.toLowerCase()}.wav`;
}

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

interface SetupScreenProps {
  role: UserRole;
  defaultName?: string;
  onCreated: (res: CreateInterviewResponse, candidateName: string) => void;
  onCancel?: () => void;
}

export default function SetupScreen({
  role,
  defaultName = '',
  onCreated,
  onCancel,
}: SetupScreenProps) {
  const isRecruiter = role === 'recruiter';
  const [candidateName, setCandidateName] = useState(isRecruiter ? '' : defaultName);
  const [durationMinutes, setDurationMinutes] = useState<InterviewDuration>(10);
  const [interviewType, setInterviewType] = useState<InterviewType>('general');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('standard');
  const [voiceName, setVoiceName] = useState('Kore');
  const [languageCode, setLanguageCode] = useState('en-IN');
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [jobDescription, setJobDescription] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [uploadingResume, setUploadingResume] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [loading, setLoading] = useState(false);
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

    const audio = new Audio(getVoicePreviewUrl(lang, voice));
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

  function handleSelectVoice(option: (typeof VOICE_OPTIONS)[number]) {
    const wasPlayingSame = playingVoice === option.value;
    setVoiceName(option.value);

    if (wasPlayingSame) {
      stopPreview();
      return;
    }

    playPreview(languageCode, option.value);
  }

  function handleSelectLanguage(nextLang: string) {
    setLanguageCode(nextLang);
    playPreview(nextLang, voiceName);
  }
  async function handleResumeFile(file: File | undefined) {
  if (!file) return;
  setError('');
  setUploadingResume(true);
  try {
    const res = await parseResume(file);
    setResumeText(res.text);
    setUploadedFileName(res.filename);
  } catch (err) {
    setError(err instanceof Error ? err.message : 'Failed to parse resume');
  } finally {
    setUploadingResume(false);
  }
}

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    stopPreview();
    setError('');
    setLoading(true);

    try {
      const res = await createInterview({
        job_description: jobDescription,
        resume_text: resumeText,
        mode: isRecruiter ? 'recruiter' : 'practice',
        candidate_name: candidateName,
        duration_minutes: durationMinutes,
        interview_type: interviewType,
        difficulty,
        voice_name: voiceName,
        language_code: languageCode,
        additional_notes: additionalNotes.trim(),
      });

      onCreated(res, candidateName.trim() || 'Candidate');
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Something went wrong');
      }
    }

    setLoading(false);
  }

  let buttonText = 'Start Interview';
  if (loading) {
    buttonText = 'Generating interview plan...';
  } else if (isRecruiter) {
    buttonText = 'Generate Invite Link';
  }

  return (
    <div>
      {loading && (
        <InterviewLoader
          eyebrow={isRecruiter ? 'Building Interview' : 'Preparing Session'}
          title={
            isRecruiter
              ? 'Tailoring your interview plan...'
              : 'Setting up your live interview...'
          }
          mode="overlay"
        />
      )}

      <div className="page-intro">
        <p className="section-label">
          {isRecruiter ? 'New Candidate Interview' : 'New Practice Session'}
        </p>
        <h1 className="headline-sm">
          {isRecruiter ? 'Create a tailored interview.' : 'Practice a live voice interview.'}{' '}
          <span className="headline-muted-inline">
            {isRecruiter
              ? 'Mach probes the candidate on real resume claims.'
              : 'Questions adapt to your JD, role, and resume.'}
          </span>
        </h1>
      </div>

      <form className="frame" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="name">
            {isRecruiter ? 'Candidate Name' : 'Your Name'}
          </label>
          <input
            id="name"
            type="text"
            required={isRecruiter}
            placeholder="e.g. Aman Jha"
            value={candidateName}
            onChange={(e) => setCandidateName(e.target.value)}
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
            <label htmlFor="language">Interview Language</label>
            <select
              id="language"
              value={languageCode}
              onChange={(e) => handleSelectLanguage(e.target.value)}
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
                  onClick={() => handleSelectVoice(v)}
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
          <label htmlFor="jd">Target Role / Job Description</label>
          <textarea
            id="jd"
            rows={4}
            required
            minLength={20}
            placeholder="Paste the job description..."
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="resume">
            {isRecruiter ? "Candidate's Resume" : 'Your Resume'}
          </label>

          <label
            className={[
              'upload-zone',
              isDragging ? 'dragging' : '',
              uploadedFileName ? 'has-file' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleResumeFile(e.dataTransfer.files?.[0]);
            }}
          >
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              hidden
              disabled={uploadingResume}
              onChange={(e) => {
                void handleResumeFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <span className="upload-zone-title">
              {uploadingResume
                ? 'Extracting resume text...'
                : uploadedFileName
                  ? `Loaded: ${uploadedFileName} · Click or drop to replace`
                  : 'Drop PDF or DOCX resume here, or click to browse'}
            </span>
            <span className="upload-zone-sub">PDF, DOCX, or TXT · Max 5 MB</span>
          </label>

          <div className="upload-or-divider" aria-hidden="true">
            <span>or paste text</span>
          </div>

          <textarea
            id="resume"
            rows={5}
            required
            minLength={20}
            placeholder="Paste resume highlights and projects (or upload a file above to auto-fill)..."
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="notes">
            Additional Notes <span style={{ opacity: 0.6 }}>(Optional)</span>
          </label>
          <textarea
            id="notes"
            rows={2}
            maxLength={1500}
            placeholder={
              isRecruiter
                ? 'e.g. Forgive minor syntax mistakes; focus heavily on debugging instinct and trade-offs...'
                : 'e.g. Focus more on system design trade-offs or behavioral leadership questions...'
            }
            value={additionalNotes}
            onChange={(e) => setAdditionalNotes(e.target.value)}
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button type="submit" className="btn-accent" disabled={loading}>
            <span>{buttonText}</span>
            {!loading && (
              <span className="arrow-nudge" aria-hidden="true">
                →
              </span>
            )}
          </button>

          {onCancel && (
            <button type="button" className="btn-ghost" onClick={onCancel} disabled={loading}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
