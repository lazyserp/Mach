import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { User } from '../types/interview';
import '../styles/landing.css';

interface LandingPageProps {
  user: User | null;
}

const WAVE_BARS = [10, 20, 14, 28, 18, 32, 22, 12, 26, 16, 30, 20, 14, 24, 12];

export default function LandingPage({ user }: LandingPageProps) {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [roles, setRoles] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const dashboardHref = user
    ? user.role === 'recruiter'
      ? '/recruiter/roles'
      : '/candidate'
    : '/login';

  function handleDemoSubmit(e: React.FormEvent) {
    e.preventDefault();
    const subject = encodeURIComponent(`Mach Demo Request — ${company || name}`);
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
            <a href="#how" className="lp-nav-link">
              How it works
            </a>
            <a href="#features" className="lp-nav-link">
              Features
            </a>
            <a href="#integrity" className="lp-nav-link">
              Integrity
            </a>
            <a href="#dossier" className="lp-nav-link">
              Dossier
            </a>
          </nav>

          <div className="lp-header-actions">
            <Link to={dashboardHref} className="lp-btn-ghost">
              {user ? 'Go to dashboard' : 'Sign in'}
            </Link>
            <a href="#demo" className="lp-btn-primary">
              Book a demo
            </a>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* === 1. HERO === */}
        <section className="lp-hero">
          <div className="lp-container">
            <div className="lp-hero-copy">
              <h1 className="lp-h1">The first round, handled.</h1>

              <p className="lp-body lp-hero-sub">
                Share one link per role. Mach holds a natural voice interview with every candidate,
                tailored to their resume, and sends your team a scored dossier so you only meet the
                best ones.
              </p>

              <div className="lp-hero-cta">
                <a href="#demo" className="lp-btn-primary">
                  Request pilot
                </a>
                <a href="#how" className="lp-btn-ghost">
                  See how it works
                </a>
              </div>
            </div>

            {/* Live Interview UI Mockup */}
            <div className="lp-hero-mockup" aria-label="Sample live Mach voice interview">
              <div className="lp-mockup-bar">
                <span className="lp-body-sm" style={{ fontWeight: 500 }}>
                  Live interview | Senior Backend Engineer
                </span>
                <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                  12:48 / 30:00
                </span>
              </div>

              <div className="lp-mockup-grid">
                <div className="lp-mockup-transcript">
                  <div className="lp-msg lp-msg-mach">
                    <span className="lp-label lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                      MACH
                    </span>
                    <p className="lp-body-sm">
                      Your resume mentions cutting checkout latency by 40%. What did you change,
                      specifically?
                    </p>
                  </div>

                  <div className="lp-msg lp-msg-candidate">
                    <span className="lp-label lp-mono" style={{ color: '#666666' }}>
                      CANDIDATE
                    </span>
                    <p className="lp-body-sm">
                      We mostly improved the caching layer and things got a lot faster.
                    </p>
                  </div>

                  <div className="lp-msg lp-msg-followup">
                    <span className="lp-label lp-mono" style={{ color: '#ffffff' }}>
                      FOLLOW UP
                    </span>
                    <p className="lp-body-sm">
                      Which cache, and how did you measure the before and after?
                    </p>
                  </div>
                </div>

                <div className="lp-mockup-side">
                  <div className="lp-wave-box">
                    <span className="lp-label lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                      MACH IS LISTENING
                    </span>
                    <div className="lp-wave-bars" aria-hidden="true">
                      {WAVE_BARS.map((h, i) => (
                        <span key={i} className="lp-wave-bar" style={{ height: `${h}px` }} />
                      ))}
                    </div>
                  </div>

                  <div className="lp-status-stack">
                    <div className="lp-status-row lp-body-sm">
                      <span>Camera on</span>
                      <span className="lp-caption lp-mono lp-status-ok">OK</span>
                    </div>
                    <div className="lp-status-row lp-body-sm">
                      <span>One person in frame</span>
                      <span className="lp-caption lp-mono lp-status-ok">OK</span>
                    </div>
                    <div className="lp-status-row lp-body-sm">
                      <span>Interview tab in focus</span>
                      <span className="lp-caption lp-mono lp-status-ok">OK</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === 2. HOW IT WORKS === */}
        <section id="how" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-label lp-eyebrow">How it works</p>
              <h2 className="lp-h2">From hours of intro calls to one link.</h2>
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
                  Each candidate has a live voice conversation shaped by their own resume, with
                  follow ups when an answer stays vague.
                </p>
              </article>

              <article className="lp-step-card">
                <span className="lp-label lp-mono lp-step-num">03</span>
                <h3 className="lp-h3">Read the dossier, meet the best</h3>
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
                <p className="lp-label lp-eyebrow">Tailored interviews</p>
                <h2 className="lp-h2">
                  No two interviews are the same, because no two resumes are.
                </h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  Mach reads each candidate&rsquo;s resume before the call and builds the conversation
                  around what they have actually done.
                </p>
                <ul className="lp-bullets lp-body-sm">
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>Questions drawn from the candidate&rsquo;s own experience</span>
                  </li>
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>A natural, spoken conversation rather than a form</span>
                  </li>
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>One link covers every applicant for the role</span>
                  </li>
                </ul>
              </div>

              <div className="lp-panel" aria-label="Resume to interview plan preview">
                <div className="lp-panel-head">
                  <span className="lp-label lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    RESUME → INTERVIEW PLAN
                  </span>
                  <span className="lp-caption lp-chip">Per candidate</span>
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
                  <span className="lp-body-sm lp-plan-q">
                    What did you change, specifically?
                  </span>
                </div>

                <div className="lp-plan-item">
                  <span className="lp-body-sm lp-plan-snippet">Mentored four junior engineers</span>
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
                    <span className="lp-label lp-mono" style={{ color: '#666666' }}>
                      CANDIDATE
                    </span>
                    <span className="lp-caption lp-tag-vague">Vague</span>
                  </div>
                  <p className="lp-body-sm">
                    &ldquo;I was pretty involved in the launch and helped the team ship it on
                    time.&rdquo;
                  </p>
                </div>

                <div className="lp-probe-card lp-probe-dark">
                  <span className="lp-label lp-mono" style={{ color: '#ffffff' }}>
                    MACH PROBES
                  </span>
                  <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                    What was the one piece you personally owned, and what would have slipped without
                    you?
                  </p>
                </div>

                <div className="lp-probe-card lp-probe-white">
                  <div className="lp-probe-top">
                    <span className="lp-label lp-mono" style={{ color: '#666666' }}>
                      CANDIDATE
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
                <p className="lp-label lp-eyebrow">Follow up questions</p>
                <h2 className="lp-h2">Vague answers get a second question.</h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  When a candidate stays on the surface, Mach asks again, the way a good interviewer
                  would, until there is something concrete to judge.
                </p>
                <ul className="lp-bullets lp-body-sm">
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>Notices answers that avoid specifics</span>
                  </li>
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>Probes for what the candidate personally did</span>
                  </li>
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>Keeps the conversation relaxed and human</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* === 5. FEATURE 3: TWO FORMATS === */}
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-split">
              <div className="lp-split-copy">
                <p className="lp-label lp-eyebrow">Two formats</p>
                <h2 className="lp-h2">Ten minutes or thirty. You choose per role.</h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  Pick the length that fits the role, and every candidate gets the same amount of
                  time and attention.
                </p>
                <ul className="lp-bullets lp-body-sm">
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>10 minute interviews for a quick first pass</span>
                  </li>
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>30 minute interviews when the role needs depth</span>
                  </li>
                </ul>
              </div>

              <div className="lp-formats-grid">
                <article className="lp-format-card">
                  <span className="lp-format-num lp-mono">10 MIN</span>
                  <h3 className="lp-h3">Quick screen</h3>
                  <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                    A fast pass on the essentials for high volume roles.
                  </p>
                </article>

                <article className="lp-format-card lp-format-card-hi">
                  <span className="lp-format-num lp-mono">30 MIN</span>
                  <h3 className="lp-h3">In depth screen</h3>
                  <p className="lp-body-sm" style={{ color: 'var(--lp-text-soft)' }}>
                    Room to go deeper into experience and judgment.
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* === 6. LIVE INTEGRITY MONITORING === */}
        <section id="integrity" className="lp-section">
          <div className="lp-container">
            <div className="lp-split">
              <div className="lp-panel" aria-label="Live integrity monitoring log">
                <div className="lp-panel-head">
                  <span className="lp-label lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    INTEGRITY LOG
                  </span>
                  <span className="lp-caption lp-mono lp-status-ok">Monitoring live</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    00:00
                  </span>
                  <span className="lp-body-sm">Camera check passed</span>
                  <span className="lp-caption lp-mono lp-status-ok">OK</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    04:32
                  </span>
                  <span className="lp-body-sm">Interview tab in focus</span>
                  <span className="lp-caption lp-mono lp-status-ok">OK</span>
                </div>

                <div className="lp-log-row lp-log-row-flagged">
                  <span className="lp-caption lp-mono lp-log-flag-text">08:14</span>
                  <span className="lp-body-sm">Switched to another tab</span>
                  <span className="lp-caption lp-mono lp-log-flag-text">Flagged</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    08:21
                  </span>
                  <span className="lp-body-sm">Returned to the interview</span>
                  <span className="lp-caption lp-mono lp-status-ok">OK</span>
                </div>

                <div className="lp-log-row">
                  <span className="lp-caption lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                    17:05
                  </span>
                  <span className="lp-body-sm">One person in frame</span>
                  <span className="lp-caption lp-mono lp-status-ok">OK</span>
                </div>
              </div>

              <div className="lp-split-copy">
                <p className="lp-label lp-eyebrow">Live integrity monitoring</p>
                <h2 className="lp-h2">Know the answers came from the candidate.</h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  Mach watches camera and tab activity while the interview is happening, and records
                  anything unusual alongside the conversation.
                </p>
                <ul className="lp-bullets lp-body-sm">
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>Camera monitoring throughout the interview</span>
                  </li>
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>Tab switches noted the moment they happen</span>
                  </li>
                  <li>
                    <span className="lp-bullet-dash">/</span>
                    <span>Everything flagged shows up in the dossier</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* === 7. THE DOSSIER (Solid Inverted #F5F5F5 Paper Surface) === */}
        <section id="dossier" className="lp-dossier-wrap">
          <div className="lp-container">
            <div className="lp-dossier-sheet">
              <div className="lp-split">
                <div className="lp-split-copy">
                  <p className="lp-label lp-eyebrow">The dossier</p>
                  <h2 className="lp-h2">A scored PDF for every candidate, in their own words.</h2>
                  <p className="lp-body">
                    After each interview, Mach delivers a dossier your whole team can read in
                    minutes and trust, because every score is backed by what the candidate actually
                    said.
                  </p>
                  <ul className="lp-bullets lp-body-sm">
                    <li>
                      <span className="lp-bullet-dash">/</span>
                      <span>Scores you can compare across candidates</span>
                    </li>
                    <li>
                      <span className="lp-bullet-dash">/</span>
                      <span>Verbatim quotes behind each judgment</span>
                    </li>
                    <li>
                      <span className="lp-bullet-dash">/</span>
                      <span>Integrity notes from the live monitoring</span>
                    </li>
                  </ul>
                </div>

                <div className="lp-pdf-card" aria-label="Sample PDF candidate dossier">
                  <div className="lp-pdf-head">
                    <div>
                      <p className="lp-label lp-mono" style={{ color: '#666666' }}>
                        SAMPLE DOSSIER | PDF
                      </p>
                      <h3 className="lp-h3" style={{ marginTop: 6 }}>
                        Priya Raman
                      </h3>
                      <p className="lp-body-sm" style={{ color: '#666666', marginTop: 2 }}>
                        Senior Backend Engineer, 30 min
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="lp-pdf-score lp-mono">86</div>
                      <p className="lp-caption lp-mono" style={{ color: '#666666' }}>
                        OUT OF 100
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
                    <span className="lp-caption lp-mono" style={{ color: '#666666' }}>
                      Verbatim, 08:47
                    </span>
                  </div>

                  <div className="lp-pdf-quote">
                    <p className="lp-body-sm" style={{ color: '#111111' }}>
                      &ldquo;I&rsquo;d rather ship the smaller fix today and measure it than argue
                      about the big one for a month.&rdquo;
                    </p>
                    <span className="lp-caption lp-mono" style={{ color: '#666666' }}>
                      Verbatim, 19:12
                    </span>
                  </div>

                  <p className="lp-caption lp-mono lp-pdf-foot">
                    INTEGRITY: 1 TAB SWITCH AT 08:14
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === 8. BOOK A DEMO === */}
        <section id="demo" className="lp-section">
          <div className="lp-container">
            <div className="lp-split" style={{ alignItems: 'start' }}>
              <div className="lp-split-copy">
                <p className="lp-label lp-eyebrow">Book a demo</p>
                <h2 className="lp-h2">Stop running the same intro call.</h2>
                <p className="lp-body" style={{ color: 'var(--lp-text-soft)' }}>
                  Tell us a little about your hiring and we&rsquo;ll show you a Mach interview and
                  the dossier it produces for one of your own roles.
                </p>
              </div>

              <form className="lp-form-card" onSubmit={handleDemoSubmit}>
                <div className="lp-form-row">
                  <div className="lp-field">
                    <label htmlFor="demo-name" className="lp-caption">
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
                    <label htmlFor="demo-company" className="lp-caption">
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
                  <label htmlFor="demo-email" className="lp-caption">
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
                  <label htmlFor="demo-size" className="lp-caption">
                    Company size (optional)
                  </label>
                  <select
                    id="demo-size"
                    className="lp-select"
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
                  <label htmlFor="demo-roles" className="lp-caption">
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

                {submitted && (
                  <p className="lp-caption" style={{ color: 'var(--lp-text-soft)' }}>
                    Your email draft is ready to send to aman@trymach.dev.
                  </p>
                )}
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* === 9. FOOTER === */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <Link to="/" className="lp-brand">
            Mach<span className="lp-brand-dot">.</span>
          </Link>

          <div className="lp-footer-right">
            <span className="lp-body-sm" style={{ color: 'var(--lp-text-muted)' }}>
              Live voice AI interviews for first round screening.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
