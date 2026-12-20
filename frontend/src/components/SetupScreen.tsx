import { useEffect, useRef, useState } from 'react';
import { createInterview, getCandidatePiq, parseResume, saveCandidatePiq } from '../lib/api';
import type {
  CandidatePiq,
  CreateInterviewResponse,
  InterviewDifficulty,
  InterviewDuration,
  InterviewType,
  UserRole,
} from '../types/interview';
import InterviewLoader from './InterviewLoader';
import PiqForm, { buildSsbJobDescription, DEFAULT_PIQ, formatPiqAsText } from './PiqForm';

const DURATION_OPTIONS: Array<{ value: InterviewDuration; label: string }> = [
  { value: 10, label: '10 mins' },
  { value: 30, label: '30 mins' },
];

const TYPE_OPTIONS: Array<{ value: InterviewType; label: string }> = [
  { value: 'general', label: 'Any Role' },
  { value: 'technical', label: 'Technical' },
  { value: 'ssb', label: 'SSB' },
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

function getVoicePreviewUrl(langCode: string, voice: string): string {
  return `/voices/${langCode.toLowerCase()}/${voice.toLowerCase()}.wav`;
}

interface SetupScreenProps {
  role: UserRole;
  defaultName?: string;
  initialNotes?: string;
  onCreated: (res: CreateInterviewResponse, candidateName: string) => void;
  onCancel?: () => void;
}

export default function SetupScreen({
  role,
  defaultName = '',
  initialNotes = '',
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
  const [additionalNotes, setAdditionalNotes] = useState(initialNotes);
  const [piq, setPiq] = useState<CandidatePiq>(DEFAULT_PIQ);
  const [savingPiq, setSavingPiq] = useState(false);
  const [piqSavedNotice, setPiqSavedNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isSsb = interviewType === 'ssb';

  // Auto-load candidate's saved PIQ from their profile once
  useEffect(() => {
    if (isRecruiter) return;
    let active = true;
    void getCandidatePiq()
      .then((saved) => {
        if (active && saved && Object.keys(saved).length > 0) {
          setPiq((prev) => ({ ...prev, ...saved }));
        }
      })
      .catch(() => {
        // Ignore if no PIQ saved yet
      });
    return () => {
      active = false;
    };
  }, [isRecruiter]);

  async function handleSavePiq() {
    if (isRecruiter || savingPiq) return;
    setSavingPiq(true);
    setPiqSavedNotice('');
    try {
      await saveCandidatePiq(piq);
      setPiqSavedNotice('Saved ✓');
      window.setTimeout(() => setPiqSavedNotice(''), 3000);
    } catch {
      setPiqSavedNotice('Save failed');
    } finally {
      setSavingPiq(false);
    }
  }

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

  function handleTogglePreview(e: React.MouseEvent, voice: string) {
    e.stopPropagation();
    setVoiceName(voice);
    if (playingVoice === voice) {
      stopPreview();
      return;
    }
    playPreview(languageCode, voice);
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
      let finalJd = jobDescription;
      let finalResume = resumeText;

      if (isSsb) {
        if (!isRecruiter) {
          // Persist PIQ silently so candidate never has to re-enter it
          void saveCandidatePiq(piq).catch(() => {});
        }
        finalJd = buildSsbJobDescription(piq);
        finalResume = formatPiqAsText(piq, candidateName.trim() || defaultName || 'Candidate');
      }

      const res = await createInterview({
        job_description: finalJd,
        resume_text: finalResume,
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

  let buttonText = 'Start interview';
  if (loading) {
    buttonText = 'Preparing interview...';
  } else if (isRecruiter) {
    buttonText = 'Generate invite link';
  }

  return (
    <div className="role-create-wrap">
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

      <div className="role-create-head">
        <h1 className="headline-sm">{isRecruiter ? 'New interview' : 'New practice'}</h1>
        <p className="subtitle" style={{ marginTop: 6 }}>
          {isRecruiter
            ? 'Paste a job description and resume to create a tailored interview invite link.'
            : 'Paste a job description and your resume. Mach tailors a live voice interview to you.'}
        </p>
      </div>

      <form className="role-create-grid" onSubmit={handleSubmit}>
        {/* Left Structured Form Card */}
        <div className="role-form-card">
          {/* Section 1: Details */}
          <div className="role-form-section">
            <h2 className="role-section-title">
              {isRecruiter ? 'Candidate details' : 'Your details'}
            </h2>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="setup-name" className="field-label-clean">
                {isRecruiter ? 'Candidate name' : 'Your name'}
              </label>
              <input
                id="setup-name"
                type="text"
                required={isRecruiter}
                placeholder="e.g. Aman Jha"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
              />
            </div>
          </div>

          {/* Section 2: Interview settings */}
          <div className="role-form-section">
            <h2 className="role-section-title">Interview settings</h2>

            <div className="setup-row">
              <div className="field">
                <label className="field-label-clean">Interview duration</label>
                <div
                  className="option-tile-row cols-2"
                  role="radiogroup"
                  aria-label="Interview duration"
                >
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
                <div
                  className="option-tile-row cols-3"
                  role="radiogroup"
                  aria-label="Interview mode"
                >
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
                <label htmlFor="setup-lang" className="field-label-clean">
                  Interview language
                </label>
                <select
                  id="setup-lang"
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

          {/* Section 3: Job context & resume OR SSB PIQ Form */}
          <div className="role-form-section">
            {isSsb ? (
              <PiqForm
                value={piq}
                onChange={setPiq}
                onSave={!isRecruiter ? () => void handleSavePiq() : undefined}
                saving={savingPiq}
                savedNotice={piqSavedNotice}
              />
            ) : (
              <>
                <h2 className="role-section-title">Job context &amp; resume</h2>

                <div className="field">
                  <label htmlFor="setup-jd" className="field-label-clean">
                    Job description
                  </label>
                  <textarea
                    id="setup-jd"
                    rows={4}
                    required
                    minLength={20}
                    placeholder="Paste the job description, key responsibilities, and must-have skills..."
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="setup-resume" className="field-label-clean">
                    {isRecruiter ? "Candidate's resume" : 'Your resume'}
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
                    id="setup-resume"
                    rows={5}
                    required
                    minLength={20}
                    placeholder="Paste resume highlights and projects (or upload a file above to auto-fill)..."
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="field" style={{ marginTop: isSsb ? 16 : 0, marginBottom: 0 }}>
              <label htmlFor="setup-notes" className="field-label-clean">
                Additional notes <span className="field-optional">Optional</span>
              </label>
              <textarea
                id="setup-notes"
                rows={2}
                maxLength={1500}
                placeholder={
                  isSsb
                    ? 'e.g. Drill harder on current affairs, previous Conference Out, or railway stress dilemmas...'
                    : isRecruiter
                      ? 'e.g. Forgive minor syntax mistakes; focus heavily on debugging instinct...'
                      : 'e.g. Focus more on backend projects or behavioral questions...'
                }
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
            <button
              type="submit"
              className="btn-primary role-submit-btn"
              disabled={loading || uploadingResume}
            >
              <span>{buttonText}</span>
            </button>

            {onCancel && (
              <button
                type="button"
                className="btn-ghost role-cancel-btn"
                onClick={onCancel}
                disabled={loading}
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
