import { useState } from 'react';
import { createInterview } from '../lib/api';
import type { CreateInterviewResponse, InterviewDuration, UserRole } from '../types/interview';
import InterviewLoader from './InterviewLoader';
import SegmentedControl from './SegmentedControl';

const DURATION_OPTIONS = [
  { value: '10' as const, label: '10 mins' },
  { value: '30' as const, label: '30 mins' },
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
  const [jobDescription, setJobDescription] = useState('');
  const [resumeText, setResumeText] = useState('');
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
          {isRecruiter ? 'Create a tailored interview.' : 'Practice a live technical screen.'}{' '}
          <span className="headline-muted-inline">
            {isRecruiter
              ? 'Mach probes the candidate on real resume claims.'
              : 'Questions adapt to your JD and resume.'}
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

        <div className="field">
          <label>Interview Duration</label>
          <SegmentedControl
            options={DURATION_OPTIONS}
            value={String(durationMinutes) as '10' | '30'}
            onChange={(next) => setDurationMinutes(Number(next) as InterviewDuration)}
            variant="light"
            ariaLabel="Interview duration"
          />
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
