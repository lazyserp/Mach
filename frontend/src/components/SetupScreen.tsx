import { useState, type SubmitEvent } from 'react';
import { createInterview } from '../lib/api';
import type { CreateInterviewResponse } from '../types/interview';

interface SetupScreenProps {
  onCreated: (res: CreateInterviewResponse, candidateName: string) => void;
}

export default function SetupScreen({ onCreated }: SetupScreenProps) {
  const [candidateName, setCandidateName] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await createInterview({
        job_description: jobDescription,
        resume_text: resumeText,
        mode: 'practice',
        candidate_name: candidateName,
      });
      onCreated(res, candidateName.trim() || 'Candidate');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-shell">
      <div className="container">
        <div style={{ marginBottom: 24 }}>
          <div className="brand" style={{ fontSize: '1.5rem', marginBottom: 6 }}>
            Mach<span className="brand-dot">.</span>
          </div>
          <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.92rem' }}>
            Practice a live AI voice &amp; video technical interview tailored to your resume.
          </p>
        </div>

        <form className="card" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="name">Your Name</label>
            <input
              id="name"
              type="text"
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
              placeholder="Paste the job description you're practicing for..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="resume">Your Resume</label>
            <textarea
              id="resume"
              rows={5}
              required
              minLength={20}
              placeholder="Paste your resume highlights and projects..."
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
            />
          </div>

          {error && (
            <p style={{ color: 'var(--coral)', fontSize: '0.88rem', marginTop: 0 }}>{error}</p>
          )}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Preparing your interview...' : 'Start practice interview'}
          </button>
        </form>
      </div>
    </div>
  );
}
