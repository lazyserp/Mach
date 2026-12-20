import type { CandidatePiq, SsbEntryType, SsbService } from '../types/interview';

export const DEFAULT_PIQ: CandidatePiq = {
  entry_type: 'NDA',
  preferred_service: 'Army',
  hometown: '',
  current_city: '',
  age: '',
  education_10th: '',
  education_12th: '',
  graduation: '',
  current_status: '',
  father_occupation: '',
  mother_occupation: '',
  siblings: '',
  hobbies_interests: '',
  sports_fitness: '',
  positions_of_responsibility: '',
  ncc_achievements: '',
  previous_ssb_attempts: '',
  strengths_weaknesses: '',
  extra_notes: '',
};

const ENTRY_OPTIONS: Array<{ value: SsbEntryType; label: string }> = [
  { value: 'NDA', label: 'NDA (10+2)' },
  { value: 'TES', label: '10+2 TES' },
  { value: 'CDS', label: 'CDS (IMA/OTA/INA/AFA)' },
  { value: 'AFCAT', label: 'AFCAT (Air Force)' },
  { value: 'TGC_SSC_TECH', label: 'TGC / SSC Tech' },
  { value: 'NCC_SPECIAL', label: 'NCC Special Entry' },
];

const SERVICE_OPTIONS: SsbService[] = ['Army', 'Air Force', 'Navy'];

export function buildSsbJobDescription(piq: CandidatePiq): string {
  const entryLabel =
    ENTRY_OPTIONS.find((e) => e.value === piq.entry_type)?.label || piq.entry_type;
  const isSchool = piq.entry_type === 'NDA' || piq.entry_type === 'TES';
  return [
    `SSB Personal Interview — Entry: ${piq.entry_type} (${entryLabel})`,
    `Preferred Service: Indian ${piq.preferred_service}`,
    isSchool
      ? 'Focus: 10+2 school-level entry — emphasize school academics, teachers, friends, family dynamics, sports, hobbies, and foundational Officer Like Qualities.'
      : 'Focus: Graduate/Officer entry — emphasize college life, graduation stream/projects, internships/work, leadership, achievements, service/geopolitical awareness, and Officer Like Qualities.',
  ].join('\n');
}

export function formatPiqAsText(piq: CandidatePiq, candidateName: string): string {
  const lines: string[] = [
    `CANDIDATE PIQ (PERSONAL INFORMATION QUESTIONNAIRE)`,
    `Name: ${candidateName || 'Candidate'}`,
    `Entry Type: ${piq.entry_type} | Preferred Service: Indian ${piq.preferred_service}`,
  ];

  const add = (label: string, val: string) => {
    const cleaned = (val || '').trim();
    if (cleaned) lines.push(`${label}: ${cleaned}`);
  };

  add('Age', piq.age);
  add('Hometown / Residence', piq.hometown);
  add('Current City', piq.current_city);
  add('Class 10th', piq.education_10th);
  add('Class 12th', piq.education_12th);
  add('Graduation / College', piq.graduation);
  add('Current Occupation / Status', piq.current_status);
  add("Father's Occupation", piq.father_occupation);
  add("Mother's Occupation", piq.mother_occupation);
  add('Siblings', piq.siblings);
  add('Hobbies & Interests', piq.hobbies_interests);
  add('Sports & Fitness', piq.sports_fitness);
  add('Positions of Responsibility', piq.positions_of_responsibility);
  add('NCC / Extra-Curricular Achievements', piq.ncc_achievements);
  add('Previous SSB Attempts', piq.previous_ssb_attempts || 'Fresher (First attempt)');
  add('Self-Described Strengths & Weaknesses', piq.strengths_weaknesses);
  add('Additional PIQ Details', piq.extra_notes);

  return lines.join('\n');
}

interface PiqFormProps {
  value: CandidatePiq;
  onChange: (next: CandidatePiq) => void;
  onSave?: () => void;
  saving?: boolean;
  savedNotice?: string;
}

export default function PiqForm({
  value,
  onChange,
  onSave,
  saving = false,
  savedNotice = '',
}: PiqFormProps) {
  const isSchoolEntry = value.entry_type === 'NDA' || value.entry_type === 'TES';

  function update<K extends keyof CandidatePiq>(key: K, nextVal: CandidatePiq[K]) {
    onChange({ ...value, [key]: nextVal });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h2 className="role-section-title" style={{ marginBottom: 2 }}>
            PIQ (Personal Information Questionnaire)
          </h2>
          <p className="subtitle" style={{ fontSize: '0.82rem', margin: 0 }}>
            Your PIQ is saved to your profile so you can reuse it across future SSB mocks.
          </p>
        </div>

        {onSave && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {savedNotice && (
              <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{savedNotice}</span>
            )}
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              disabled={saving}
              onClick={onSave}
            >
              {saving ? 'Saving...' : 'Save PIQ'}
            </button>
          </div>
        )}
      </div>

      {/* Entry Type & Service */}
      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-entry" className="field-label-clean">
            SSB Entry
          </label>
          <select
            id="piq-entry"
            value={value.entry_type}
            onChange={(e) => {
              const nextEntry = e.target.value as SsbEntryType;
              const nextService: SsbService =
                nextEntry === 'AFCAT' ? 'Air Force' : value.preferred_service;
              onChange({ ...value, entry_type: nextEntry, preferred_service: nextService });
            }}
          >
            {ENTRY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label className="field-label-clean">Preferred Service</label>
          <div className="option-tile-row cols-3" role="radiogroup" aria-label="Preferred Service">
            {SERVICE_OPTIONS.map((svc) => (
              <button
                key={svc}
                type="button"
                role="radio"
                aria-checked={value.preferred_service === svc}
                className={value.preferred_service === svc ? 'option-tile active' : 'option-tile'}
                onClick={() => update('preferred_service', svc)}
              >
                {svc}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Personal Location & Age */}
      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-hometown" className="field-label-clean">
            Hometown / District
          </label>
          <input
            id="piq-hometown"
            type="text"
            required
            placeholder="e.g. Dehradun, Uttarakhand"
            value={value.hometown}
            onChange={(e) => update('hometown', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-current-city" className="field-label-clean">
            Current City &amp; Age
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 84px', gap: 8 }}>
            <input
              id="piq-current-city"
              type="text"
              placeholder="e.g. Pune"
              value={value.current_city}
              onChange={(e) => update('current_city', e.target.value)}
            />
            <input
              aria-label="Age"
              type="text"
              placeholder="Age"
              value={value.age}
              onChange={(e) => update('age', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Education */}
      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-10th" className="field-label-clean">
            Class 10th (School, Board, %)
          </label>
          <input
            id="piq-10th"
            type="text"
            required
            placeholder="e.g. KV No. 1, CBSE, 91% (2022)"
            value={value.education_10th}
            onChange={(e) => update('education_10th', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-12th" className="field-label-clean">
            Class 12th (Stream, %)
          </label>
          <input
            id="piq-12th"
            type="text"
            required
            placeholder="e.g. PCM, CBSE, 86% (2024)"
            value={value.education_12th}
            onChange={(e) => update('education_12th', e.target.value)}
          />
        </div>
      </div>

      {!isSchoolEntry && (
        <div className="setup-row">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="piq-grad" className="field-label-clean">
              Graduation / College &amp; CGPA
            </label>
            <input
              id="piq-grad"
              type="text"
              required
              placeholder="e.g. B.Tech CSE, NIT Kurukshetra, 8.2 CGPA"
              value={value.graduation}
              onChange={(e) => update('graduation', e.target.value)}
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="piq-status" className="field-label-clean">
              Current Occupation / Status
            </label>
            <input
              id="piq-status"
              type="text"
              placeholder="e.g. Final year student / Software Engineer at TCS"
              value={value.current_status}
              onChange={(e) => update('current_status', e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Family */}
      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-father" className="field-label-clean">
            Father&rsquo;s Occupation
          </label>
          <input
            id="piq-father"
            type="text"
            required
            placeholder="e.g. Subedar (Retd), Indian Army / Govt Teacher"
            value={value.father_occupation}
            onChange={(e) => update('father_occupation', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-mother" className="field-label-clean">
            Mother&rsquo;s Occupation &amp; Siblings
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              id="piq-mother"
              type="text"
              placeholder="e.g. Homemaker"
              value={value.mother_occupation}
              onChange={(e) => update('mother_occupation', e.target.value)}
            />
            <input
              aria-label="Siblings"
              type="text"
              placeholder="e.g. 1 younger sister"
              value={value.siblings}
              onChange={(e) => update('siblings', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Hobbies & Sports */}
      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-hobbies" className="field-label-clean">
            Hobbies &amp; Interests
          </label>
          <input
            id="piq-hobbies"
            type="text"
            required
            placeholder="e.g. Trekking, chess, reading geopolitics"
            value={value.hobbies_interests}
            onChange={(e) => update('hobbies_interests', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-sports" className="field-label-clean">
            Sports &amp; Fitness
          </label>
          <input
            id="piq-sports"
            type="text"
            placeholder="e.g. Football (district), 5km running"
            value={value.sports_fitness}
            onChange={(e) => update('sports_fitness', e.target.value)}
          />
        </div>
      </div>

      {/* Leadership, NCC & Previous Attempts */}
      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-por" className="field-label-clean">
            Positions of Responsibility{' '}
            <span className="field-optional">
              {isSchoolEntry ? 'School Captain / Prefect' : 'Clubs / Fest / Teams'}
            </span>
          </label>
          <input
            id="piq-por"
            type="text"
            placeholder={
              isSchoolEntry
                ? 'e.g. House Captain, Class Monitor, School Football Captain'
                : 'e.g. Tech Club Lead, Hostel Secretary, NCC Senior Under Officer'
            }
            value={value.positions_of_responsibility}
            onChange={(e) => update('positions_of_responsibility', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-ncc" className="field-label-clean">
            NCC &amp; Key Achievements <span className="field-optional">Optional</span>
          </label>
          <input
            id="piq-ncc"
            type="text"
            placeholder="e.g. NCC C-Certificate, State Debate winner"
            value={value.ncc_achievements}
            onChange={(e) => update('ncc_achievements', e.target.value)}
          />
        </div>
      </div>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-attempts" className="field-label-clean">
            Previous SSB Attempts <span className="field-optional">Optional</span>
          </label>
          <input
            id="piq-attempts"
            type="text"
            placeholder="e.g. Fresher / 1x Conference Out (3 AFSB Gandhinagar)"
            value={value.previous_ssb_attempts}
            onChange={(e) => update('previous_ssb_attempts', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-sw" className="field-label-clean">
            Strengths &amp; Weaknesses <span className="field-optional">Optional</span>
          </label>
          <input
            id="piq-sw"
            type="text"
            placeholder="e.g. Calm under pressure; working on overthinking"
            value={value.strengths_weaknesses}
            onChange={(e) => update('strengths_weaknesses', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
