import { useState } from 'react';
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
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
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
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Something went wrong');
      }
    }

    setLoading(false);
  }

  return (
    <div className="container">
      <div className="page-intro">
        <div className="brand brand-lg">
          Mach<span className="brand-dot">.</span>
        </div>
        <p className="subtitle">
          Practice a live AI voice technical interview tailored to your resume.
        </p>
      </div>

      <form className="card" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="name">Candidate Name</label>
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
            placeholder="Paste the job description..."
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="resume">Resume</label>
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

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Preparing interview...' : 'Start interview'}
        </button>
      </form>
    </div>
  );
}
