import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { User } from '../types/interview';
import '../styles/landing.css';

interface LandingPageProps {
  user: User | null;
}

type DemoMode = 'technical' | 'general' | 'ssb';

interface DemoScenario {
  id: DemoMode;
  label: string;
  roleTitle: string;
  duration: string;
  proctorStatus: string;
  verdict: string;
  score: string;
  turns: Array<{ speaker: 'mach' | 'candidate'; name: string; text: string }>;
  rubrics: Array<{ label: string; score: string; ratio: number }>;
  proctorNote: string;
}

const DEMO_SCENARIOS: Record<DemoMode, DemoScenario> = {
  technical: {
    id: 'technical',
    label: 'Technical',
    roleTitle: 'Backend Engineer',
    duration: '10 mins · Bar Raiser',
    proctorStatus: 'Proctored · Single Face · Gaze OK',
    verdict: 'Strong Hire · 88%',
    score: '8.4 / 10',
    turns: [
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'You mentioned migrating session lookups to Redis on your resume. What broke first when traffic spiked?',
      },
      {
        speaker: 'candidate',
        name: 'Rohan Mehta',
        text: 'Hot keys saturated a single shard during checkout peaks, so p99 latency jumped from 18ms to 420ms until we added local TTL caching.',
      },
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Got it. How did you handle stale session invalidation across nodes once you added that local cache?',
      },
    ],
    rubrics: [
      { label: 'System trade off judgment', score: '2.7 / 3', ratio: 0.9 },
      { label: 'Debugging and root cause', score: '2.6 / 3', ratio: 0.87 },
      { label: 'Production ownership', score: '2.5 / 3', ratio: 0.83 },
      { label: 'Clear spoken reasoning', score: '2.4 / 3', ratio: 0.8 },
    ],
    proctorNote: 'Zero tab switches, single face verified across 8 frames, natural spoken cadence.',
  },
  general: {
    id: 'general',
    label: 'General hiring',
    roleTitle: 'Product Manager',
    duration: '30 mins · Standard',
    proctorStatus: 'Proctored · Single Face · Gaze OK',
    verdict: 'Hire · 82%',
    score: '7.9 / 10',
    turns: [
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Walk me through a launch where engineering pushed back on your scope. What did you actually cut?',
      },
      {
        speaker: 'candidate',
        name: 'Ananya Verma',
        text: 'We dropped custom export templates and shipped CSV first so enterprise onboarding went live three weeks earlier.',
      },
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Interesting. Did any customer churn or stall because custom templates were missing?',
      },
    ],
    rubrics: [
      { label: 'Prioritization clarity', score: '2.6 / 3', ratio: 0.87 },
      { label: 'Stakeholder alignment', score: '2.4 / 3', ratio: 0.8 },
      { label: 'Metric ownership', score: '2.2 / 3', ratio: 0.73 },
      { label: 'Executive communication', score: '2.5 / 3', ratio: 0.83 },
    ],
    proctorNote: 'Fullscreen maintained throughout session. Resume claims verified against examples.',
  },
  ssb: {
    id: 'ssb',
    label: 'SSB Interview',
    roleTitle: 'SSB CDS Interview',
    duration: '30 mins · Colonel IO',
    proctorStatus: 'PIQ DIPR 107 A Loaded · Active',
    verdict: 'Recommended · 85%',
    score: '8.2 / 10',
    turns: [
      {
        speaker: 'mach',
        name: 'Mach IO',
        text: 'Your father served in the Army, yet you listed Air Force first on your PIQ. Explain that choice directly.',
      },
      {
        speaker: 'candidate',
        name: 'Arjun Rawat',
        text: 'Sir, my father taught me service discipline, and my engineering project in flight telemetry drew me toward aviation operations.',
      },
      {
        speaker: 'mach',
        name: 'Mach IO',
        text: 'Right. Now suppose police detain you over an unattended bag at a station and CCTV is broken. What is your exact next step?',
      },
    ],
    rubrics: [
      { label: 'Effective intelligence and reasoning', score: '2.6 / 3', ratio: 0.87 },
      { label: 'Power of expression and recall', score: '2.5 / 3', ratio: 0.83 },
      { label: 'Social adaptability and maturity', score: '2.4 / 3', ratio: 0.8 },
      { label: 'Composure under stress', score: '2.5 / 3', ratio: 0.83 },
    ],
    proctorNote: 'PIQ consistency verified across education, NCC, and hobbies. Strong composure under pressure.',
  },
};

const WAVE_HEIGHTS = [12, 22, 16, 28, 18, 30, 24, 14, 26, 20, 12, 24, 18, 14];

const TAGLINE_WORDS =
  'Every candidate gets a fair, probing voice conversation. Every hiring team gets verified signal in minutes, not weeks.'.split(
    ' ',
  );

const FAQ_ITEMS = [
  {
    q: 'Does Mach sound like a scripted chatbot?',
    a: 'No. Mach runs on live native audio streaming so candidates can pause to think, interrupt naturally, and answer in their own words. Mach listens to every answer and probes deeper into specifics instead of reading a static list of questions.',
  },
  {
    q: 'How does Mach verify claims on a resume or PIQ?',
    a: 'Before the call begins, Mach plans targeted questions around the candidate resume or DIPR 107 A PIQ. During the call, Mach drills two to three levels deep into vague claims, and after the call, the scoring engine cross checks resume claims against verbatim transcript quotes.',
  },
  {
    q: 'What does live AI proctoring detect?',
    a: 'During recruiter sessions, Mach monitors camera presence, multiple faces, sustained gaze off screen, tab switches, fullscreen exits, and clipboard activity. Mach can calmly address integrity issues aloud during the interview and attaches timestamped snapshots to the recruiter dossier.',
  },
  {
    q: 'How long are interviews and how fast is the report ready?',
    a: 'You choose between focused 10 minute screens and full 30 minute deep interviews. Scoring runs in parallel right as the call ends, producing calibrated rubric scores, quotes, and a downloadable PDF dossier within seconds.',
  },
  {
    q: 'Can candidates practice for SSB interviews too?',
    a: 'Yes. Mach includes a dedicated SSB Interview mode with a saved DIPR 107 A PIQ form, entry specific probing for NDA, TES, CDS, AFCAT, and NCC, rapid fire CIQ rounds, escalating stress dilemmas, and an OLQ debrief report.',
  },
  {
    q: 'How does the free pilot program work?',
    a: 'Founders and hiring teams can test Mach on an open role at zero cost during the pilot, with no credit card required. Candidates can also sign up directly to run practice interviews and download their reports.',
  },
];

function useRevealRef() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
}

function RevealBlock({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { ref, visible } = useRevealRef();
  return (
    <div ref={ref} className={`lp-reveal ${visible ? 'is-visible' : ''} ${className}`.trim()}>
      {children}
    </div>
  );
}

function TaglineRevealSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeCount, setActiveCount] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setActiveCount(TAGLINE_WORDS.length);
      return;
    }

    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.25;
      const raw = (start - rect.top) / (start - end + rect.height * 0.45);
      const clamped = Math.max(0, Math.min(1, raw));
      setActiveCount(Math.round(clamped * TAGLINE_WORDS.length));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section ref={sectionRef} className="lp-tagline-section" aria-label="Core promise">
      <div className="lp-container">
        <div className="lp-tagline-wrap">
          <p className="lp-heading-2 lp-tagline-text">
            {TAGLINE_WORDS.map((word, idx) => (
              <span
                key={`${word}-${idx}`}
                className={idx < activeCount ? 'lp-tagline-word active' : 'lp-tagline-word'}
              >
                {word}
              </span>
            ))}
          </p>
        </div>
      </div>
    </section>
  );
}

export default function LandingPage({ user }: LandingPageProps) {
  const [activeDemo, setActiveDemo] = useState<DemoMode>('technical');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const primaryHref = user
    ? user.role === 'recruiter'
      ? '/recruiter/roles'
      : '/candidate'
    : '/login';
  const primaryLabel = user ? 'Go to dashboard' : 'Start free pilot';

  const demo = DEMO_SCENARIOS[activeDemo];

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  return (
    <div className="lp-root">
      <a href="#main-content" className="lp-skip-link">
        Skip to content
      </a>

      {/* Floating Translucent Navigation */}
      <div className="lp-nav-wrap">
        <nav className="lp-nav" aria-label="Primary navigation">
          <Link to="/" className="lp-nav-brand">
            Mach<span className="lp-nav-dot">.</span>
          </Link>

          <div className="lp-nav-links">
            <a href="#features" className="lp-nav-link lp-title-4">
              Features
            </a>
            <a href="#how-it-works" className="lp-nav-link lp-title-4">
              How it works
            </a>
            <a href="#modes" className="lp-nav-link lp-title-4">
              Modes
            </a>
            <a href="#faq" className="lp-nav-link lp-title-4">
              FAQ
            </a>
          </div>

          <div className="lp-nav-actions">
            {!user && (
              <Link to="/login" className="lp-btn-ghost lp-button-sm">
                Sign in
              </Link>
            )}
            <Link to={primaryHref} className="lp-btn-primary lp-button-sm">
              {primaryLabel}
            </Link>
          </div>

          <button
            type="button"
            className={menuOpen ? 'lp-menu-toggle open' : 'lp-menu-toggle'}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="lp-menu-toggle-lines" aria-hidden="true">
              <span />
              <span />
            </span>
          </button>
        </nav>
      </div>

      {/* Full Height Mobile Menu (B7) */}
      <div className={menuOpen ? 'lp-mobile-menu open' : 'lp-mobile-menu'} aria-hidden={!menuOpen}>
        {[
          { label: 'Features', href: '#features' },
          { label: 'How it works', href: '#how-it-works' },
          { label: 'Modes', href: '#modes' },
          { label: 'FAQ', href: '#faq' },
        ].map((item, idx) => (
          <a
            key={item.href}
            href={item.href}
            className="lp-mobile-link lp-heading-3"
            style={{ transitionDelay: `${Math.min(idx * 60, 360)}ms` }}
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <div
          className="lp-mobile-link"
          style={{ transitionDelay: '240ms', display: 'flex', gap: 12, marginTop: 16 }}
        >
          <Link
            to={primaryHref}
            className="lp-btn-primary lp-button-md"
            onClick={() => setMenuOpen(false)}
          >
            {primaryLabel}
          </Link>
        </div>
      </div>

      <main id="main-content">
        {/* === HERO SECTION === */}
        <section className="lp-hero">
          <div className="lp-container">
            <div className="lp-hero-copy">
              <div className="lp-eyebrow lp-caption-4">
                <span className="lp-eyebrow-dot" aria-hidden="true" />
                <span>Live voice AI interviewer for hiring teams and SSB aspirants</span>
              </div>

              <h1 className="lp-heading-1 lp-hero-title">
                Voice interviews that
                <br />
                probe real judgment
              </h1>

              <p className="lp-body-3 lp-hero-sub">
                Mach conducts natural 10 or 30 minute spoken interviews tailored to each resume or
                PIQ, calls out integrity issues live, and delivers an evidence backed PDF dossier
                the moment the call ends.
              </p>

              <div className="lp-hero-cta-row">
                <Link to={primaryHref} className="lp-btn-primary lp-button-md">
                  <span>{primaryLabel}</span>
                  <span aria-hidden="true">→</span>
                </Link>
                <p className="lp-caption-2 lp-proof-line">
                  Free pilot access · No credit card required · Ready in under two minutes
                </p>
              </div>
            </div>

            {/* Interactive Live Product Console */}
            <div className="lp-console-shell" aria-label="Interactive Mach interview preview">
              <div className="lp-console-topbar">
                <div className="lp-mode-tabs" role="tablist" aria-label="Interview preview mode">
                  {(Object.keys(DEMO_SCENARIOS) as DemoMode[]).map((modeKey) => (
                    <button
                      key={modeKey}
                      type="button"
                      role="tab"
                      aria-selected={activeDemo === modeKey}
                      className={
                        activeDemo === modeKey
                          ? 'lp-mode-tab lp-button-sm active'
                          : 'lp-mode-tab lp-button-sm'
                      }
                      onClick={() => setActiveDemo(modeKey)}
                    >
                      {DEMO_SCENARIOS[modeKey].label}
                    </button>
                  ))}
                </div>

                <div className="lp-console-badges">
                  <span className="lp-status-chip lp-caption-4 lp-mono">
                    <span className="lp-dot-live" aria-hidden="true" />
                    {demo.proctorStatus}
                  </span>
                  <span className="lp-status-chip lp-caption-4 lp-mono">{demo.duration}</span>
                </div>
              </div>

              <div className="lp-console-grid">
                {/* Left: Live Voice & Probing Transcript */}
                <div className="lp-console-panel">
                  <div className="lp-wave-stage">
                    <div>
                      <p className="lp-caption-3" style={{ color: 'var(--lp-text-muted)' }}>
                        LIVE VOICE SESSION
                      </p>
                      <p className="lp-title-3">{demo.roleTitle}</p>
                    </div>
                    <div className="lp-wave-bars" aria-hidden="true">
                      {WAVE_HEIGHTS.map((h, idx) => (
                        <span
                          key={idx}
                          className="lp-wave-bar"
                          style={{ height: `${h}px`, animationDelay: `${idx * 80}ms` }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="lp-transcript-list">
                    {demo.turns.map((turn, idx) => (
                      <div key={idx} className="lp-turn">
                        <span
                          className={
                            turn.speaker === 'mach'
                              ? 'lp-turn-speaker lp-caption-3 mach'
                              : 'lp-turn-speaker lp-caption-3'
                          }
                        >
                          {turn.name}
                        </span>
                        <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                          {turn.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Calibrated Dossier Preview */}
                <div className="lp-console-panel">
                  <div className="lp-dossier-head">
                    <div>
                      <p className="lp-caption-3" style={{ color: 'var(--lp-text-muted)' }}>
                        CALIBRATED DOSSIER
                      </p>
                      <p className="lp-heading-4 lp-mono">{demo.score}</p>
                    </div>
                    <span className="lp-score-pill lp-caption-3">{demo.verdict}</span>
                  </div>

                  <div className="lp-rubric-list">
                    {demo.rubrics.map((item) => (
                      <div key={item.label} className="lp-rubric-row">
                        <div className="lp-rubric-meta lp-caption-4">
                          <span>{item.label}</span>
                          <span className="lp-mono">{item.score}</span>
                        </div>
                        <div className="lp-bar-track" aria-hidden="true">
                          <div
                            className="lp-bar-fill"
                            style={{ transform: `scaleX(${item.ratio})` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="lp-proctor-box">
                    <p className="lp-caption-3" style={{ color: '#ffffff' }}>
                      INTEGRITY AND CONSISTENCY SIGNAL
                    </p>
                    <p className="lp-caption-2" style={{ color: 'var(--lp-text-soft)' }}>
                      {demo.proctorNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === PROBLEM TO SOLUTION === */}
        <section className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <p className="lp-caption-3 lp-section-label">Why Mach</p>
                <h2 className="lp-heading-2">
                  Stop spending ten hours a week repeating the same screening call
                </h2>
                <p className="lp-body-3 lp-section-sub">
                  Resumes look identical on paper and keyword filters miss strong builders. Mach
                  gives every applicant a real spoken interview before your team steps in.
                </p>
              </div>

              <div className="lp-compare-grid">
                <article className="lp-card">
                  <p className="lp-caption-3" style={{ color: 'var(--lp-text-muted)' }}>
                    MANUAL FIRST ROUND SCREENS
                  </p>
                  <h3 className="lp-heading-5">Slow, inconsistent, and easy to game</h3>
                  <ul className="lp-check-list">
                    <li className="lp-check-item lp-body-6">
                      <span>Founders and engineers lose hours scheduling intro calls that go nowhere.</span>
                    </li>
                    <li className="lp-check-item lp-body-6">
                      <span>Shallow questions let rehearsed buzzwords pass while genuine builders get skipped.</span>
                    </li>
                    <li className="lp-check-item lp-body-6">
                      <span>Scattered interview notes make comparing five candidates across a week guesswork.</span>
                    </li>
                  </ul>
                </article>

                <article className="lp-card lp-card-highlight">
                  <p className="lp-caption-3" style={{ color: 'var(--lp-accent)' }}>
                    WITH MACH
                  </p>
                  <h3 className="lp-heading-5">Probing voice interviews with verified evidence</h3>
                  <ul className="lp-check-list">
                    <li className="lp-check-item lp-body-6" style={{ color: '#ffffff' }}>
                      <span>Share one reusable role link and let candidates interview on their own schedule.</span>
                    </li>
                    <li className="lp-check-item lp-body-6" style={{ color: '#ffffff' }}>
                      <span>Mach drills two to three levels deep into every resume claim at your chosen bar.</span>
                    </li>
                    <li className="lp-check-item lp-body-6" style={{ color: '#ffffff' }}>
                      <span>Review calibrated rubric scores, verbatim quotes, proctoring logs, and PDF reports.</span>
                    </li>
                  </ul>
                </article>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === CORE BENEFITS === */}
        <section id="features" className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <p className="lp-caption-3 lp-section-label">Core capabilities</p>
                <h2 className="lp-heading-2">Built for signal, not scripted Q and A</h2>
              </div>

              <div className="lp-benefits-grid">
                <article className="lp-benefit-card">
                  <span className="lp-icon-box" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="22" />
                    </svg>
                  </span>
                  <h3 className="lp-heading-5">Natural live voice conversations</h3>
                  <p className="lp-body-6 lp-benefit-desc">
                    Candidates speak, pause to think, and interrupt naturally over low latency audio
                    instead of typing into a robotic form.
                  </p>
                </article>

                <article className="lp-benefit-card">
                  <span className="lp-icon-box" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </span>
                  <h3 className="lp-heading-5">Deep probing on every resume claim</h3>
                  <p className="lp-body-6 lp-benefit-desc">
                    Mach reads the job description and candidate resume, calibrates to Foundational,
                    Standard, or Bar Raiser rigor, and refuses to move past vague answers.
                  </p>
                </article>

                <article className="lp-benefit-card">
                  <span className="lp-icon-box" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                    </svg>
                  </span>
                  <h3 className="lp-heading-5">Live AI proctoring and verbal callouts</h3>
                  <p className="lp-body-6 lp-benefit-desc">
                    Detects tab switches, multiple faces, camera coverage, and gaze drift in real
                    time. In recruiter sessions, Mach calls out issues live and saves snapshots.
                  </p>
                </article>

                <article className="lp-benefit-card">
                  <span className="lp-icon-box" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="8" y1="13" x2="16" y2="13" />
                      <line x1="8" y1="17" x2="13" y2="17" />
                    </svg>
                  </span>
                  <h3 className="lp-heading-5">Instant downloadable PDF dossiers</h3>
                  <p className="lp-body-6 lp-benefit-desc">
                    Every completed session generates calibrated rubric scores, strengths and gaps
                    backed by verbatim quotes, consistency checks, and a shareable PDF report.
                  </p>
                </article>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === MANDATORY B11 TAGLINE REVEAL === */}
        <TaglineRevealSection />

        {/* === HOW IT WORKS === */}
        <section id="how-it-works" className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <p className="lp-caption-3 lp-section-label">How it works</p>
                <h2 className="lp-heading-2">From role setup to shortlisted candidates in three steps</h2>
              </div>

              <div className="lp-steps-grid">
                <article className="lp-step-card">
                  <span className="lp-caption-3 lp-mono lp-step-num">01</span>
                  <h3 className="lp-title-2">Create one link or practice session</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Paste your job description, pick 10 or 30 minutes, set the difficulty bar, and
                    share one reusable apply link with every applicant.
                  </p>
                </article>

                <article className="lp-step-card">
                  <span className="lp-caption-3 lp-mono lp-step-num">02</span>
                  <h3 className="lp-title-2">Candidates speak live with Mach</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Applicants verify camera and mic, enter fullscreen, and complete a dynamic voice
                    interview tailored directly to their background.
                  </p>
                </article>

                <article className="lp-step-card">
                  <span className="lp-caption-3 lp-mono lp-step-num">03</span>
                  <h3 className="lp-title-2">Review verified dossiers and shortlist</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Inspect calibrated scores, verbatim quotes, integrity telemetry, and export the
                    full PDF report to share with your hiring panel.
                  </p>
                </article>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === INTERVIEW MODES === */}
        <section id="modes" className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <p className="lp-caption-3 lp-section-label">Specialized modes</p>
                <h2 className="lp-heading-2">One engine calibrated for engineering, hiring, and SSB</h2>
              </div>

              <div className="lp-modes-grid">
                <article className="lp-step-card">
                  <p className="lp-caption-3" style={{ color: 'var(--lp-text-muted)' }}>
                    ENGINEERING
                  </p>
                  <h3 className="lp-title-2">Technical screening</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Probes architecture choices, debugging instinct, scaling bottlenecks, and real
                    production trade offs grounded in shipped projects.
                  </p>
                </article>

                <article className="lp-step-card">
                  <p className="lp-caption-3" style={{ color: 'var(--lp-text-muted)' }}>
                    ALL ROLES
                  </p>
                  <h3 className="lp-title-2">General hiring</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Evaluates product, operations, sales, and analyst roles on real ownership,
                    clear reasoning, and measurable past outcomes.
                  </p>
                </article>

                <article className="lp-step-card">
                  <p className="lp-caption-3" style={{ color: 'var(--lp-accent)' }}>
                    DEFENCE ASPIRANTS
                  </p>
                  <h3 className="lp-title-2">SSB Personal Interview</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Saved official DIPR 107 A PIQ form, entry specific IO questioning for NDA and
                    CDS, rapid fire CIQ rounds, stress dilemmas, and OLQ debriefs.
                  </p>
                </article>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === FAQ === */}
        <section id="faq" className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <p className="lp-caption-3 lp-section-label">Questions</p>
                <h2 className="lp-heading-2">Answers before you start</h2>
              </div>

              <div className="lp-faq-list">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q} className={isOpen ? 'lp-faq-item open' : 'lp-faq-item'}>
                      <button
                        type="button"
                        className="lp-faq-trigger lp-title-3"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                      >
                        <span>{item.q}</span>
                        <span className="lp-faq-plus lp-title-2" aria-hidden="true">
                          +
                        </span>
                      </button>
                      {isOpen && <div className="lp-faq-body lp-body-6">{item.a}</div>}
                    </div>
                  );
                })}
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === FINAL CTA === */}
        <section className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-final-cta">
                <h2 className="lp-heading-2" style={{ maxWidth: 680 }}>
                  Hear how candidates actually think before you book the panel
                </h2>
                <p className="lp-body-3" style={{ maxWidth: 560, color: 'var(--lp-text-soft)' }}>
                  Join the free pilot program or run a practice interview right now. No credit card
                  required, cancel anytime.
                </p>
                <Link to={primaryHref} className="lp-btn-primary lp-button-md">
                  <span>{primaryLabel}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </RevealBlock>
          </div>
        </section>
      </main>

      {/* === FOOTER === */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div>
            <Link to="/" className="lp-nav-brand">
              Mach<span className="lp-nav-dot">.</span>
            </Link>
            <p className="lp-caption-2" style={{ color: 'var(--lp-text-muted)', marginTop: 4 }}>
              Live voice AI interviews for hiring teams and SSB aspirants.
            </p>
          </div>

          <div className="lp-footer-links">
            <button
              type="button"
              className="lp-btn-ghost lp-caption-4"
              onClick={() => setLegalModal('privacy')}
            >
              Privacy policy
            </button>
            <button
              type="button"
              className="lp-btn-ghost lp-caption-4"
              onClick={() => setLegalModal('terms')}
            >
              Terms of use
            </button>
            <a
              href="mailto:aman@trymach.dev?subject=Mach%20Pilot%20Access"
              className="lp-nav-link lp-caption-4"
            >
              Contact
            </a>
          </div>
        </div>
      </footer>

      {/* Simple Legal Info Modal (zero dead links) */}
      {legalModal && (
        <div
          className="snapshot-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="lp-card"
            style={{ maxWidth: 520, width: '92%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="lp-heading-5">
              {legalModal === 'privacy' ? 'Privacy policy' : 'Terms of use'}
            </h3>
            <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
              {legalModal === 'privacy'
                ? 'Mach stores your account profile, interview transcripts, PIQ data, and proctoring telemetry strictly to generate your interview reports and recruiter dossiers. Recruiter sessions disclose camera verification upfront before the interview begins.'
                : 'Mach provides AI assisted interview evaluation and practice debriefs to support human judgment. Hiring teams should always combine automated dossiers with human review before making employment decisions.'}
            </p>
            <div>
              <button
                type="button"
                className="lp-btn-primary lp-button-sm"
                onClick={() => setLegalModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
