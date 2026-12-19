import { useState } from 'react';
import { createInterview } from '../lib/api';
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
  { value: 'Kore', label: 'Kore — Calm & crisp' },
  { value: 'Puck', label: 'Puck — Warm & conversational' },
  { value: 'Fenrir', label: 'Fenrir — Deep & steady' },
  { value: 'Aoede', label: 'Aoede — Bright & articulate' },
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
  const [jobDescription, setJobDescription] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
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
          eyebrow={isRecruiter ? 'Building Screen' : 'Preparing Session'}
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
          {isRecruiter ? 'New Candidate Screen' : 'New Practice Session'}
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
            <label htmlFor="voice">Interviewer Voice</label>
            <select
              id="voice"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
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
          <textarea
            id="resume"
            rows={5}
            required
            minLength={20}
            placeholder="Paste resume highlights and projects..."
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
