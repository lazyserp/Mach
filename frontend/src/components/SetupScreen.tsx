import { useState } from 'react';
import { createInterview } from '../lib/api';
import type { CreateInterviewResponse, UserRole } from '../types/interview';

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
      <div className="page-intro">
        <p className="section-label">
          {isRecruiter ? 'New Candidate Screen' : 'New Practice Session'}
        </p>
        <h1 className="headline">
          {isRecruiter ? 'Create a tailored interview.' : 'Practice a live technical screen.'}{' '}
          <span className="headline-muted">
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

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="submit" className="btn-primary" disabled={loading}>
            <span>{buttonText}</span>
            {!loading && <span className="keycap">↵</span>}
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
