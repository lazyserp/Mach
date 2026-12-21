import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { User } from '../types/interview';
import '../styles/landing.css';

interface LandingPageProps {
  user: User | null;
}

const WAVE_BARS = [6, 12, 8, 16, 10, 14, 7, 13, 9, 15, 8];

const NAV_ITEMS = [
  { id: 'how', label: 'How it works' },
  { id: 'features', label: 'Features' },
  { id: 'integrity', label: 'Integrity' },
  { id: 'dossier', label: 'Dossier' },
  { id: 'faq', label: 'FAQ' },
];

const FORMAT_ROWS = [
  {
    feature: 'Best for',
    ten: 'High-volume first pass',
    thirty: 'Senior & judgment-heavy roles',
  },
  {
    feature: 'Resume tailoring',
    ten: '2–3 targeted topics',
    thirty: 'Deep project walkthroughs',
  },
  {
    feature: 'Follow-up probing',
    ten: 'Clarifies vague claims',
    thirty: 'Tests trade-offs & ownership',
  },
  {
    feature: 'Scoring & dossier',
    ten: 'Rubric score + key quotes',
    thirty: 'Full rubric + verbatim evidence',
  },
  {
    feature: 'Camera monitoring',
    ten: 'Optional, toggle per role',
    thirty: 'Optional, toggle per role',
  },
];

const FAQ_ITEMS = [
  {
    q: 'How do you handle bias, fairness, and compliance (EEOC, NYC Local Law 144, GDPR)?',
    a: 'Every candidate for a role is evaluated against the same structured rubric you approve, using job-related evidence from their own words. Mach never makes an automated hire or reject decision. Humans always review dossiers. We support consent capture, data deletion requests, and structured audit logs to help your team meet EEOC, NYC Local Law 144, and GDPR obligations.',
  },
  {
    q: 'Does Mach integrate with our ATS (Greenhouse, Lever, Ashby)?',
    a: 'You can start immediately by sharing one Mach link per role from any ATS. Native webhook and API sync for Greenhouse, Lever, and Ashby are rolled out with pilot teams so dossiers and status updates flow directly onto candidate records.',
  },
  {
    q: 'Can candidates opt out of camera monitoring?',
    a: 'Yes. Camera requirements are configurable per role, and teams can enable audio-only interviews whenever camera monitoring is unnecessary or a candidate requests an accommodation. Integrity signals are always contextual notes for your reviewers, never automatic disqualifications.',
  },
  {
    q: 'How are scores calibrated / can we customize rubrics?',
    a: 'Scores are calibrated against your specific role rubric, not a generic benchmark. Before sharing a link, you define the competencies, must-haves, and weights that matter for the role, and every dossier explains each score with verbatim quotes from the transcript.',
  },
  {
    q: 'What happens to candidate video and audio data?',
    a: 'Recordings and transcripts are encrypted in transit and at rest, accessible only to authorized reviewers on your hiring team, and never used to train third-party foundation models. Retention windows are configurable per workspace, and candidates or teams can request deletion at any time.',
  },
];

export default function LandingPage({ user }: LandingPageProps) {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [roles, setRoles] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const [selectedFormat, setSelectedFormat] = useState<'10' | '30'>('30');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeNav, setActiveNav] = useState<string>('how');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [candidateModalOpen, setCandidateModalOpen] = useState(false);

  const dashboardHref = user
    ? user.role === 'recruiter'
      ? '/recruiter/roles'
      : '/candidate'
    : '/login';

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveNav(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.3, 0.6] },
    );

    function handleScrollTop() {
      if (window.scrollY < 180) setActiveNav('');
    }

    sections.forEach((sec) => observer.observe(sec));
    window.addEventListener('scroll', handleScrollTop, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleScrollTop);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setCandidateModalOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleDemoSubmit(e: React.FormEvent) {
    e.preventDefault();
    const subject = encodeURIComponent(`Mach Demo Request: ${company || name}`);
    const body = encodeURIComponent(
      [
        `Name: ${name}`,
        `Company: ${company}`,
        `Work email: ${workEmail}`,
        companySize ? `Company size: ${companySize}` : '',
        roles ? `Roles hiring for: ${roles}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
    window.location.href = `mailto:aman@trymach.dev?subject=${subject}&body=${body}`;
    setSubmitted(true);
  }

  return (
    <div className="lp-root" id="top">
      <a href="#main-content" className="lp-skip-link">
        Skip to content
      </a>

      {/* === STICKY HEADER === */}
      <header className="lp-header">
        <div className="lp-header-inner">
          <Link to="/" className="lp-brand" aria-label="Mach home">
            Mach<span className="lp-brand-dot">.</span>
          </Link>

          <nav className="lp-nav" aria-label="Sections">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={`lp-nav-link ${activeNav === item.id ? 'is-active' : ''}`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="lp-header-actions">
            <Link to={dashboardHref} className="lp-btn-ghost">
              {user ? 'Go to dashboard' : 'Sign in'}
            </Link>
            <a href="#demo" className="lp-btn-primary">
              Book a demo
            </a>
          </div>

          <button
            type="button"
            className="lp-menu-btn"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <div className={`lp-mobile-menu ${mobileMenuOpen ? 'is-open' : ''}`} aria-hidden={!mobileMenuOpen}>
        {NAV_ITEMS.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="lp-mobile-nav-link"
            onClick={() => setMobileMenuOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <button
          type="button"
          className="lp-mobile-nav-link"
          style={{ background: 'transparent', textAlign: 'left', cursor: 'pointer' }}
          onClick={() => {
            setMobileMenuOpen(false);
            setCandidateModalOpen(true);
          }}
        >
          For Candidates
        </button>
        <div className="lp-mobile-menu-actions">
          <Link to={dashboardHref} className="lp-btn-ghost" onClick={() => setMobileMenuOpen(false)}>
            {user ? 'Go to dashboard' : 'Sign in'}
          </Link>
          <a href="#demo" className="lp-btn-primary" onClick={() => setMobileMenuOpen(false)}>
            Book a demo
          </a>
        </div>
      </div>

      <main id="main-content">
        {/* === 1. HERO === */}
        <section className="lp-hero">
          <div className="lp-container">
            <div className="lp-hero-copy">
              <h1 className="lp-h1">The first round, handled</h1>

              <p className="lp-body lp-hero-sub">
                One link per role. Live voice interviews with smart follow-ups and a scored dossier
              </p>

              <div className="lp-hero-cta">
                <a href="#demo" className="lp-btn-primary">
                  Book a demo
                </a>
                <a href="#demo-preview" className="lp-btn-ghost">
                  See how it works
                </a>
              </div>
            </div>

            {/* Simplified, full-width-constrained Live Interview UI Mockup */}
            <div id="demo-preview" className="lp-hero-mockup-wrap">
              <div className="lp-hero-mockup" aria-label="Sample live Mach interview">
                <div className="lp-mockup-bar">
                  <div className="lp-mockup-bar-left">
                    <span className="lp-body-sm" style={{ fontWeight: 500, color: 'var(--lp-text)' }}>
                      Senior Backend Engineer
                    </span>
                  </div>

                  <div className="lp-mockup-bar-right">
                    <div className="lp-wave-inline" aria-hidden="true">
                      {WAVE_BARS.map((h, i) => (
                        <span key={i} className="lp-wave-bar" style={{ height: `${h}px` }} />
                      ))}
                    </div>
                    <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                      12:48 / 30:00
                    </span>
                  </div>
                </div>

                <div className="lp-mockup-stream">
                  <div className="lp-msg lp-msg-mach">
                    <div className="lp-msg-head">
                      <span className="lp-label" style={{ color: 'var(--lp-text-muted)' }}>
                        Mach
                      </span>
                      <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                        12:14
                      </span>
                    </div>
                    <p className="lp-body-sm" style={{ color: 'var(--lp-text)' }}>
                      Your resume mentions cutting checkout latency by 40%. What did you change,
                      specifically?
                    </p>
                  </div>

                  <div className="lp-msg lp-msg-candidate">
                    <div className="lp-msg-head">
                      <span className="lp-label" style={{ color: '#525252' }}>
                        Candidate
                      </span>
                    </div>
                    <p className="lp-body-sm">
                      We mostly improved the caching layer and things got a lot faster.
                    </p>
                  </div>

                  <div className="lp-msg lp-msg-followup">
                    <div className="lp-msg-head">
                      <span className="lp-label lp-tag-inline-ok">Mach follow-up</span>
                    </div>
                    <p className="lp-body-sm" style={{ color: 'var(--lp-text)' }}>
                      Which cache did you change, what trade-offs did it introduce, and how did you
                      measure the before and after?
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === SOCIAL PROOF BAR (hidden until pilot logos/quotes are ready) ===
        <section className="lp-proof-bar" aria-label="Pilot partners and design partner feedback">
          <div className="lp-container lp-proof-inner">
            <div className="lp-proof-logos-wrap">
              <span className="lp-label lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                Currently in pilot with
              </span>
              <div className="lp-proof-logos" aria-label="Partner logo placeholders">
                <span className="lp-logo-slot">[Logo]</span>
                <span className="lp-logo-slot">[Logo]</span>
                <span className="lp-logo-slot">[Logo]</span>
              </div>
            </div>

            <div className="lp-proof-quote">
              <p className="lp-proof-quote-text">
                &ldquo;We cut first-round screening time by 70% in two weeks.&rdquo;
              </p>
              <span className="lp-caption lp-proof-quote-meta">
                Design partner · Head of Engineering (placeholder)
              </span>
            </div>
          </div>
        </section>
        */}

        {/* === 2. HOW IT WORKS === */}
        <section id="how" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <h2 className="lp-h2">From hours of intro calls to 1 link</h2>
            </div>

            <div className="lp-steps-grid">
              <article className="lp-step-card">
                <span className="lp-label lp-mono lp-step-num">01</span>
                <h3 className="lp-h3">Share one link per role</h3>
                <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                  Create the role once and send the same link to every applicant. No scheduling, no
                  calendar back and forth.
                </p>
              </article>

              <article className="lp-step-card">
                <span className="lp-label lp-mono lp-step-num">02</span>
                <h3 className="lp-h3">Mach runs the interview</h3>
                <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                  Each candidate has a live conversation shaped by their own resume, with follow-ups
                  when an answer stays vague.
                </p>
              </article>

              <article className="lp-step-card">
                <span className="lp-label lp-mono lp-step-num">03</span>
                <h3 className="lp-h3">Review the scored dossier</h3>
                <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                  You get a scored PDF with verbatim quotes for every candidate, so your team spends
                  its time on the strongest ones.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* === 3. FEATURE 1: TAILORED INTERVIEWS === */}
        <section id="features" className="lp-section">
          <div className="lp-container">
            <div className="lp-split">
              <div className="lp-split-copy">
                <h2 className="lp-h2">
                  No two interviews are the same, because no two resumes are
                </h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  Mach reads each resume before the call and builds the conversation around what the
                  candidate actually shipped.
                </p>
              </div>

              <div className="lp-panel" aria-label="Resume to interview plan preview">
                <div className="lp-panel-head">
                  <span className="lp-label" style={{ color: 'var(--lp-text-muted)' }}>
                    Resume to interview plan
                  </span>
                </div>

                <div className="lp-plan-item">
                  <span className="lp-body-sm lp-plan-snippet">
                    Led migration from monolith to services
                  </span>
                  <span className="lp-body-sm lp-plan-q">
                    What did you decide to split out first, and why?
                  </span>
                </div>

                <div className="lp-plan-item">
                  <span className="lp-body-sm lp-plan-snippet">Cut checkout latency by 40%</span>
                  <span className="lp-body-sm lp-plan-q">What did you change, specifically?</span>
                </div>

                <div className="lp-plan-item">
                  <span className="lp-body-sm lp-plan-snippet">Mentored 4 junior engineers</span>
                  <span className="lp-body-sm lp-plan-q">
                    Tell me about one who struggled. What did you do?
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === 4. FEATURE 2: FOLLOW-UP QUESTIONS === */}
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-split">
              <div className="lp-panel" aria-label="Follow-up probing example">
                <div className="lp-probe-card lp-probe-white">
                  <div className="lp-probe-top">
                    <span className="lp-label" style={{ color: '#525252' }}>
                      Candidate
                    </span>
                    <span className="lp-caption lp-tag-vague">Vague</span>
                  </div>
                  <p className="lp-body-sm">
                    &ldquo;I was pretty involved in the launch and helped the team ship it on
                    time.&rdquo;
                  </p>
                </div>

                <div className="lp-probe-card lp-probe-dark">
                  <span className="lp-label" style={{ color: 'var(--lp-text)' }}>
                    Mach probes
                  </span>
                  <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                    What was the one piece you personally owned, and what would have slipped
                    without you?
                  </p>
                </div>

                <div className="lp-probe-card lp-probe-white">
                  <div className="lp-probe-top">
                    <span className="lp-label" style={{ color: '#525252' }}>
                      Candidate
                    </span>
                    <span className="lp-caption lp-tag-specific">Specific</span>
                  </div>
                  <p className="lp-body-sm">
                    &ldquo;I owned the payment retries. I rewrote the queue so failed charges were
                    retried within a minute instead of the next day.&rdquo;
                  </p>
                </div>
              </div>

              <div className="lp-split-copy">
                <h2 className="lp-h2">Vague answers get a second question</h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  When an answer stays on the surface, Mach asks again until there is concrete
                  evidence to score.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* === 5. FEATURE 3: TWO FORMATS === */}
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-split">
              <div className="lp-split-copy">
                <h2 className="lp-h2">10 minutes or 30, per role</h2>

                <div className="lp-format-toggle" role="tablist" aria-label="Interview format">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedFormat === '10'}
                    className={`lp-format-tab ${selectedFormat === '10' ? 'is-active' : ''}`}
                    onClick={() => setSelectedFormat('10')}
                  >
                    10 min · Quick screen
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedFormat === '30'}
                    className={`lp-format-tab ${selectedFormat === '30' ? 'is-active' : ''}`}
                    onClick={() => setSelectedFormat('30')}
                  >
                    30 min · In-depth
                  </button>
                </div>
              </div>

              <div className="lp-compare-wrap">
                <table className="lp-compare-table">
                  <thead>
                    <tr>
                      <th scope="col">Comparison</th>
                      <th
                        scope="col"
                        className={selectedFormat === '10' ? 'is-highlighted' : undefined}
                      >
                        10 min screen
                      </th>
                      <th
                        scope="col"
                        className={selectedFormat === '30' ? 'is-highlighted' : undefined}
                      >
                        30 min screen
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {FORMAT_ROWS.map((row) => (
                      <tr key={row.feature}>
                        <th scope="row">{row.feature}</th>
                        <td className={selectedFormat === '10' ? 'is-highlighted' : undefined}>
                          {row.ten}
                        </td>
                        <td className={selectedFormat === '30' ? 'is-highlighted' : undefined}>
                          {row.thirty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* === 6. INTEGRITY & FAIRNESS === */}
        <section id="integrity" className="lp-section">
          <div className="lp-container">
            <div className="lp-split">
              <div className="lp-panel" aria-label="Fairness and integrity event log">
                <div className="lp-panel-head">
                  <span className="lp-label" style={{ color: 'var(--lp-text-muted)' }}>
                    Integrity log
                  </span>
                  <span className="lp-caption lp-status-ok">Consent recorded</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    00:00
                  </span>
                  <span className="lp-body-sm">Candidate consented to camera check</span>
                  <span className="lp-caption lp-status-ok">OK</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    04:32
                  </span>
                  <span className="lp-body-sm">Interview tab in focus</span>
                  <span className="lp-caption lp-status-ok">OK</span>
                </div>

                <div className="lp-log-row lp-log-row-flagged">
                  <span className="lp-caption lp-mono lp-log-flag-text">08:14</span>
                  <span className="lp-body-sm">Switched to another tab (7s)</span>
                  <span className="lp-caption lp-log-flag-text">Note</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    08:21
                  </span>
                  <span className="lp-body-sm">Returned to the interview</span>
                  <span className="lp-caption lp-status-ok">OK</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    17:05
                  </span>
                  <span className="lp-body-sm">One person in frame</span>
                  <span className="lp-caption lp-status-ok">OK</span>
                </div>
              </div>

              <div className="lp-split-copy">
                <h2 className="lp-h2">Know the answers came from the candidate, fairly</h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  Candidates consent before starting, and camera checks are optional per role. Flags
                  are timestamped context for your reviewers, never automatic disqualifications.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* === 7. THE DOSSIER === */}
        <section id="dossier" className="lp-dossier-wrap">
          <div className="lp-container">
            <div className="lp-dossier-sheet">
              <div className="lp-split">
                <div className="lp-split-copy">
                  <h2 className="lp-h2">A scored PDF, in their own words</h2>
                  <p className="lp-body">
                    Every score links back to a verbatim quote and any contextual integrity notes
                    from the call.
                  </p>
                </div>

                <div>
                  <div className="lp-pdf-card" aria-label="Sample PDF candidate dossier">
                    <div className="lp-pdf-head">
                      <div>
                        <p className="lp-label" style={{ color: '#525252' }}>
                          Sample dossier PDF
                        </p>
                        <h3 className="lp-h3" style={{ marginTop: 6, color: '#111111' }}>
                          Priya Raman
                        </h3>
                        <p className="lp-body-sm" style={{ color: '#525252', marginTop: 2 }}>
                          Senior Backend Engineer, 30 min
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="lp-pdf-score lp-mono">86</div>
                        <p className="lp-caption" style={{ color: '#525252' }}>
                          out of 100
                        </p>
                      </div>
                    </div>

                    <div className="lp-pdf-bars">
                      {[
                        { label: 'Technical depth', score: '9/10', pct: 90 },
                        { label: 'Communication', score: '8/10', pct: 80 },
                        { label: 'Ownership', score: '8/10', pct: 80 },
                        { label: 'Role fit', score: '9/10', pct: 90 },
                      ].map((row) => (
                        <div key={row.label} className="lp-pdf-bar-row">
                          <div className="lp-pdf-bar-meta lp-caption">
                            <span>{row.label}</span>
                            <span className="lp-mono">{row.score}</span>
                          </div>
                          <div className="lp-pdf-track" aria-hidden="true">
                            <div className="lp-pdf-fill" style={{ width: `${row.pct}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="lp-pdf-quote">
                      <p className="lp-body-sm" style={{ color: '#111111' }}>
                        &ldquo;I rewrote the queue so failed charges were retried within a minute
                        instead of the next day.&rdquo;
                      </p>
                      <span className="lp-caption lp-mono" style={{ color: '#525252' }}>
                        Verbatim · 08:47
                      </span>
                    </div>

                    <div className="lp-pdf-quote">
                      <p className="lp-body-sm" style={{ color: '#111111' }}>
                        &ldquo;I&rsquo;d rather ship the smaller fix today and measure it than argue
                        about the big one for a month.&rdquo;
                      </p>
                      <span className="lp-caption lp-mono" style={{ color: '#525252' }}>
                        Verbatim · 19:12
                      </span>
                    </div>

                    <p className="lp-caption lp-pdf-foot">
                      Integrity note: 1 tab switch at 08:14 (7s)
                    </p>
                  </div>

                  <p className="lp-caption lp-rubric-note">
                    Scores calibrated against your role rubric, not a generic benchmark
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === 8. FAQ === */}
        <section id="faq" className="lp-section">
          <div className="lp-container lp-faq-grid">
            <div className="lp-split-copy">
              <h2 className="lp-h2">FAQ</h2>
            </div>

            <div className="lp-faq-list">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className={`lp-faq-item ${isOpen ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="lp-faq-trigger"
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${idx}`}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                    >
                      <span>{item.q}</span>
                      <span className="lp-faq-icon" aria-hidden="true">
                        +
                      </span>
                    </button>
                    {isOpen && (
                      <div id={`faq-panel-${idx}`} className="lp-faq-answer">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* === 9. BOOK A DEMO === */}
        <section id="demo" className="lp-section">
          <div className="lp-container">
            <div className="lp-split" style={{ alignItems: 'start' }}>
              <div className="lp-split-copy">
                <h2 className="lp-h2">Stop running the same intro call</h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  We&rsquo;ll walk through a live interview and dossier for one of your own roles.
                </p>
              </div>

              <form className="lp-form-card" onSubmit={handleDemoSubmit}>
                <div className="lp-form-row">
                  <div className="lp-field">
                    <label htmlFor="demo-name" className="lp-caption" style={{ color: 'var(--lp-text-soft)' }}>
                      Name
                    </label>
                    <input
                      id="demo-name"
                      className="lp-input"
                      type="text"
                      required
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                  <div className="lp-field">
                    <label htmlFor="demo-company" className="lp-caption" style={{ color: 'var(--lp-text-soft)' }}>
                      Company
                    </label>
                    <input
                      id="demo-company"
                      className="lp-input"
                      type="text"
                      required
                      placeholder="Company name"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                    />
                  </div>
                </div>

                <div className="lp-field">
                  <label htmlFor="demo-email" className="lp-caption" style={{ color: 'var(--lp-text-soft)' }}>
                    Work email
                  </label>
                  <input
                    id="demo-email"
                    className="lp-input"
                    type="email"
                    required
                    placeholder="you@company.com"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                  />
                </div>

                <div className="lp-field">
                  <label htmlFor="demo-size" className="lp-caption" style={{ color: 'var(--lp-text-soft)' }}>
                    Company size (optional)
                  </label>
                  <select
                    id="demo-size"
                    className={`lp-select ${companySize === '' ? 'is-placeholder' : ''}`}
                    value={companySize}
                    onChange={(e) => setCompanySize(e.target.value)}
                  >
                    <option value="">Number of employees</option>
                    <option value="1-10">1 to 10</option>
                    <option value="11-50">11 to 50</option>
                    <option value="51-200">51 to 200</option>
                    <option value="200+">200+</option>
                  </select>
                </div>

                <div className="lp-field">
                  <label htmlFor="demo-roles" className="lp-caption" style={{ color: 'var(--lp-text-soft)' }}>
                    Which roles are you hiring for? (optional)
                  </label>
                  <textarea
                    id="demo-roles"
                    className="lp-textarea"
                    placeholder="e.g. Backend Engineer, Product Manager"
                    value={roles}
                    onChange={(e) => setRoles(e.target.value)}
                  />
                </div>

                <button type="submit" className="lp-btn-primary" style={{ width: '100%' }}>
                  Book a demo
                </button>

                <p className="lp-caption lp-form-note">
                  We&rsquo;ll never share your data. 15-minute walkthrough, no commitment
                </p>

                {submitted && (
                  <p className="lp-caption" style={{ color: 'var(--lp-accent-soft)', textAlign: 'center' }}>
                    Your email draft is ready to send to aman@trymach.dev.
                  </p>
                )}
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* === 10. FOOTER === */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div className="lp-footer-brand-col">
              <Link to="/" className="lp-brand">
                Mach<span className="lp-brand-dot">.</span>
              </Link>
              <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                Live AI voice interviews for structured, evidence-backed first-round screening.
              </p>
            </div>

            <div className="lp-footer-col">
              <span className="lp-label lp-footer-heading">Product</span>
              <a href="#how" className="lp-footer-link">
                How it works
              </a>
              <a href="#integrity" className="lp-footer-link">
                Fairness &amp; Integrity
              </a>
              <a href="#faq" className="lp-footer-link">
                FAQ
              </a>
              <button
                type="button"
                className="lp-footer-link"
                onClick={() => setCandidateModalOpen(true)}
              >
                For Candidates
              </button>
            </div>

            <div className="lp-footer-col">
              <span className="lp-label lp-footer-heading">Trust &amp; Legal</span>
              <a href="mailto:aman@trymach.dev?subject=Mach%20Security%20Overview" className="lp-footer-link">
                Security
              </a>
              <a href="mailto:aman@trymach.dev?subject=Mach%20Privacy%20Policy" className="lp-footer-link">
                Privacy Policy
              </a>
              <a href="mailto:aman@trymach.dev?subject=Mach%20DPA%20Request" className="lp-footer-link">
                DPA
              </a>
              <a href="mailto:aman@trymach.dev?subject=Mach%20Terms%20of%20Service" className="lp-footer-link">
                Terms
              </a>
            </div>

            <div className="lp-footer-col">
              <span className="lp-label lp-footer-heading">Connect</span>
              <a href="mailto:aman@trymach.dev" className="lp-footer-link">
                Contact
              </a>
              <a
                href="https://www.linkedin.com"
                target="_blank"
                rel="noopener noreferrer"
                className="lp-footer-link"
              >
                LinkedIn
              </a>
              <a
                href="https://x.com"
                target="_blank"
                rel="noopener noreferrer"
                className="lp-footer-link"
              >
                X (Twitter)
              </a>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <p className="lp-footer-retention">
              Data handling: Candidate audio, video (when enabled), and transcripts are encrypted in
              transit and at rest, accessible only to the hiring team that invited you, and never
              used to train foundation models. Request deletion anytime at aman@trymach.dev.
            </p>
            <span className="lp-caption" style={{ color: 'var(--lp-text-muted)' }}>
              © {new Date().getFullYear()} Mach
            </span>
          </div>
        </div>
      </footer>

      {/* === Candidate Explainer Modal === */}
      {candidateModalOpen && (
        <div
          className="lp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="candidate-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCandidateModalOpen(false);
          }}
        >
          <div className="lp-modal-card">
            <div className="lp-modal-head">
              <div>
                <p className="lp-label lp-status-ok">For candidates</p>
                <h2 id="candidate-modal-title" className="lp-h3" style={{ marginTop: 6 }}>
                  What to expect in a Mach interview
                </h2>
              </div>
              <button
                type="button"
                className="lp-modal-close"
                aria-label="Close dialog"
                onClick={() => setCandidateModalOpen(false)}
              >
                ×
              </button>
            </div>

            <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
              If a company sent you a Mach link, you&rsquo;ll have a live voice conversation about
              your actual experience. It usually takes 10 or 30 minutes, with no trick questions or
              typing tests.
            </p>

            <ul className="lp-bullets lp-body-sm">
              <li>
                <span className="lp-bullet-dash">/</span>
                <span>
                  <strong style={{ color: 'var(--lp-text)' }}>Clear consent:</strong> If camera or
                  tab checks are enabled for the role, you&rsquo;ll see them before you start.
                </span>
              </li>
              <li>
                <span className="lp-bullet-dash">/</span>
                <span>
                  <strong style={{ color: 'var(--lp-text)' }}>Humans decide:</strong> Flags are
                  only context notes. Mach never automatically rejects any candidate.
                </span>
              </li>
              <li>
                <span className="lp-bullet-dash">/</span>
                <span>
                  <strong style={{ color: 'var(--lp-text)' }}>Your data:</strong> Only the hiring
                  team sees your transcript and summary. Email aman@trymach.dev to request deletion.
                </span>
              </li>
            </ul>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
              <Link
                to="/login"
                className="lp-btn-ghost"
                onClick={() => setCandidateModalOpen(false)}
              >
                Candidate sign in
              </Link>
              <button
                type="button"
                className="lp-btn-primary"
                onClick={() => setCandidateModalOpen(false)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
