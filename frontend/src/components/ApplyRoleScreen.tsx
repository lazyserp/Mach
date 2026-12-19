import { useEffect, useState } from 'react';
import { getPublicRole, parsePublicRoleResume, startRoleApplication } from '../lib/api';
import type { PublicRoleInfo } from '../types/interview';
import InterviewLoader from './InterviewLoader';
import InterviewRoom from './InterviewRoom';

interface ApplyRoleScreenProps {
  roleToken: string;
}

export default function ApplyRoleScreen({ roleToken }: ApplyRoleScreenProps) {
  const [role, setRole] = useState<PublicRoleInfo | null>(null);
  const [loadingRole, setLoadingRole] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [starting, setStarting] = useState(false);
  const [formError, setFormError] = useState('');

  const [stage, setStage] = useState<'form' | 'live' | 'done'>('form');
  const [interviewId, setInterviewId] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const info = await getPublicRole(roleToken);
        if (active) setRole(info);
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'Role link not found');
      }
      if (active) setLoadingRole(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [roleToken]);

  async function handleResumeFile(file: File | undefined) {
    if (!file) return;
    setFormError('');
    setUploading(true);
    try {
      const res = await parsePublicRoleResume(roleToken, file);
      setResumeText(res.text);
      setUploadedFileName(res.filename);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to parse resume');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setStarting(true);
    try {
      const res = await startRoleApplication(roleToken, {
        candidate_name: candidateName.trim(),
        candidate_email: candidateEmail.trim(),
        resume_text: resumeText,
      });
      setInterviewId(res.interview_id);
      setStage('live');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not start interview');
    } finally {
      setStarting(false);
    }
  }

  if (loadingRole) {
    return <div className="page-shell center-screen">Loading interview role...</div>;
  }

  if (loadError || !role) {
    return (
      <div className="page-shell center-screen">
        <div className="frame" style={{ maxWidth: 440, textAlign: 'center' }}>
          <p className="section-label">Invalid Link</p>
          <p className="subtitle">{loadError || 'This role link could not be found.'}</p>
        </div>
      </div>
    );
  }

  if (stage === 'live' && interviewId) {
    return (
      <InterviewRoom
        interviewId={interviewId}
        candidateName={candidateName || 'Candidate'}
        onEnded={() => setStage('done')}
      />
    );
  }

  if (stage === 'done') {
    return (
      <div className="page-shell center-screen">
        <div className="frame enter-up" style={{ maxWidth: 460 }}>
          <div className="brand brand-lg">
            Mach<span className="brand-dot">.</span>
          </div>
          <p className="section-label">Application Submitted</p>
          <h1 className="headline-sm">
            Interview submitted.{' '}
            <span className="headline-muted-inline">Thank you for your time.</span>
          </h1>
          <p className="subtitle" style={{ marginTop: 12 }}>
            Your voice interview for <strong>{role.title}</strong>
            {role.company_name ? ` at ${role.company_name}` : ''} has been sent to the hiring team.
            You can safely close this tab.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      {starting && (
        <InterviewLoader
          eyebrow="Preparing Interview"
          title="Tailoring questions to your resume..."
          mode="overlay"
        />
      )}

      <div className="container" style={{ maxWidth: 640 }}>
        <div className="page-intro enter-up">
          <div className="brand brand-lg">
            Mach<span className="brand-dot">.</span>
          </div>
          <p className="section-label">
            {role.company_name ? `${role.company_name} · ` : ''}
            {role.duration_minutes}-Minute Voice Interview
          </p>
          <h1 className="headline-sm">
            {role.title}.{' '}
            <span className="headline-muted-inline">Upload your resume to begin.</span>
          </h1>
        </div>

        <form className="frame enter-up" onSubmit={handleSubmit}>
          <div className="setup-row">
            <div className="field">
              <label htmlFor="apply-name">Full Name</label>
              <input
                id="apply-name"
                type="text"
                required
                placeholder="e.g. Aman Jha"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="apply-email">Email</label>
              <input
                id="apply-email"
                type="email"
                required
                placeholder="you@email.com"
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="apply-resume">Your Resume</label>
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
                disabled={uploading}
                onChange={(e) => {
                  void handleResumeFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <span className="upload-zone-title">
                {uploading
                  ? 'Extracting resume text...'
                  : uploadedFileName
                    ? `Loaded: ${uploadedFileName} · Click or drop to replace`
                    : 'Drop your PDF or DOCX resume here, or click to browse'}
              </span>
              <span className="upload-zone-sub">PDF, DOCX, or TXT · Max 5 MB</span>
            </label>

            <div className="upload-or-divider" aria-hidden="true">
              <span>or paste text</span>
            </div>

            <textarea
              id="apply-resume"
              rows={5}
              required
              minLength={20}
              placeholder="Paste your resume highlights and projects (or upload above to auto-fill)..."
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
            />
          </div>

          <p className="report-caveat" style={{ marginTop: 4 }}>
            You will speak with Mach, an AI voice interviewer ({role.duration_minutes} mins). Your
            transcript and responses are shared with the hiring team for human review.
          </p>

          {formError && <p className="error-text">{formError}</p>}

          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
            <button type="submit" className="btn-primary" disabled={starting || uploading}>
              <span>{starting ? 'Preparing interview...' : 'Enter Interview Room'}</span>
              {!starting && (
                <span className="arrow-nudge" aria-hidden="true">
                  →
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
