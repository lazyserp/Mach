import type {
  CandidatePiq,
  SsbCommissionType,
  SsbEntryType,
  SsbService,
} from '../types/interview';

export const DEFAULT_PIQ: CandidatePiq = {
  entry_type: 'NDA',
  nature_of_commission: 'Permanent Commission',
  preferred_service: 'Army',
  place_max_residence: '',
  place_present_residence: '',
  place_permanent_residence: '',
  mother_tongue: '',
  dob: '',
  marital_status: 'Single',
  age: '',
  height_m: '',
  weight_kg: '',
  present_occupation_income: '',
  parents_alive: 'Yes',
  father_details: '',
  mother_details: '',
  siblings_details: '',
  edu_matric: '',
  edu_12th: '',
  edu_graduation: '',
  edu_postgrad: '',
  ncc_training: '',
  games_sports: '',
  hobbies_interests: '',
  extracurricular_activities: '',
  positions_of_responsibility: '',
  chances_availed: '0',
  previous_interviews: '',
};

const ENTRY_OPTIONS: Array<{ value: SsbEntryType; label: string }> = [
  { value: 'NDA', label: 'NDA (10+2)' },
  { value: 'TES', label: '10+2 TES' },
  { value: 'CDS', label: 'CDS (IMA/OTA/INA/AFA)' },
  { value: 'AFCAT', label: 'AFCAT (Air Force)' },
  { value: 'TGC_SSC_TECH', label: 'TGC / SSC Tech' },
  { value: 'NCC_SPECIAL', label: 'NCC Special Entry' },
];

const COMMISSION_OPTIONS: SsbCommissionType[] = [
  'Permanent Commission',
  'Short Service Commission',
];

const SERVICE_OPTIONS: SsbService[] = ['Army', 'Air Force', 'Navy'];

export function buildSsbJobDescription(piq: CandidatePiq): string {
  const entryLabel =
    ENTRY_OPTIONS.find((e) => e.value === piq.entry_type)?.label || piq.entry_type;
  const isSchool = piq.entry_type === 'NDA' || piq.entry_type === 'TES';
  return [
    `SSB Personal Interview (DIPR 107-A) — Entry: ${piq.entry_type} (${entryLabel})`,
    `Nature of Commission: ${piq.nature_of_commission} | Choice of Service: Indian ${piq.preferred_service}`,
    isSchool
      ? 'Focus: 10+2 school-level entry — emphasize school academics, teachers, friends, family dynamics, sports, hobbies, and foundational Officer Like Qualities.'
      : 'Focus: Graduate/Officer entry — emphasize college life, graduation stream/projects, occupation/work, leadership, achievements, service/geopolitical awareness, and Officer Like Qualities.',
  ].join('\n');
}

export function formatPiqAsText(piq: CandidatePiq, candidateName: string): string {
  const lines: string[] = [
    'PERSONAL INFORMATION QUESTIONNAIRE (DIPR 107-A REVISED)',
    `Name: ${candidateName || 'Candidate'}`,
    `Entry: ${piq.entry_type} | Nature of Commission: ${piq.nature_of_commission} | Choice of Service: Indian ${piq.preferred_service}`,
  ];

  const add = (label: string, val: string) => {
    const cleaned = (val || '').trim();
    if (cleaned) lines.push(`${label}: ${cleaned}`);
  };

  add('Place of Maximum Residence (with approx. population)', piq.place_max_residence);
  add('Place of Present Residence (with approx. population)', piq.place_present_residence);
  add('Place of Permanent Residence (with District HQ status)', piq.place_permanent_residence);
  add('Mother Tongue', piq.mother_tongue);
  add('Date of Birth', piq.dob);
  add('Marital Status', piq.marital_status);
  add('Age (Years & Months)', piq.age);
  add('Height (m)', piq.height_m);
  add('Weight (kg)', piq.weight_kg);
  add('Present Occupation & Monthly Income', piq.present_occupation_income);
  add('Parents Alive', piq.parents_alive);
  add('Father (Education, Occupation, Monthly Income)', piq.father_details);
  add('Mother (Education, Occupation, Monthly Income)', piq.mother_details);
  add('Siblings (Education, Occupation, Income)', piq.siblings_details);
  add('Matric / Class 10th Record', piq.edu_matric);
  add('10+2 / Equivalent Record', piq.edu_12th);
  add('Graduation Record', piq.edu_graduation);
  add('Post-Graduation / Professional', piq.edu_postgrad);
  add('NCC Training (Wing, Division, Duration, Certificate)', piq.ncc_training);
  add('Games & Sports Participation', piq.games_sports);
  add('Hobbies & Interests', piq.hobbies_interests);
  add('Extra-Curricular Activities', piq.extracurricular_activities);
  add('Positions of Responsibility / Offices Held', piq.positions_of_responsibility);
  add('Chances Availed Across All 3 Services', piq.chances_availed || '0');
  add('Previous SSB Interviews', piq.previous_interviews || 'None (Fresher)');

  return lines.join('\n');
}

interface PiqFormProps {
  value: CandidatePiq;
  onChange: (next: CandidatePiq) => void;
  onSave?: () => void;
  saving?: boolean;
  savedNotice?: string;
}

const SUBHEAD_STYLE = {
  fontSize: '0.76rem',
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase' as const,
  color: 'var(--muted)',
  marginTop: 6,
  marginBottom: 0,
  paddingTop: 10,
  borderTop: '1px solid var(--border)',
};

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
            PIQ Form (DIPR 107-A)
          </h2>
          <p className="subtitle" style={{ fontSize: '0.82rem', margin: 0 }}>
            Saved to your profile for future SSB mocks. Every field becomes an IO probe.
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

      {/* Entry, Commission & Choice of Service (Item 12) */}
      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-entry" className="field-label-clean">
            Type of Entry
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
          <label htmlFor="piq-commission" className="field-label-clean">
            Nature of Commission
          </label>
          <select
            id="piq-commission"
            value={value.nature_of_commission}
            onChange={(e) =>
              update('nature_of_commission', e.target.value as SsbCommissionType)
            }
          >
            {COMMISSION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="field-label-clean">Choice of Service</label>
        <div className="option-tile-row cols-3" role="radiogroup" aria-label="Choice of Service">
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

      {/* Residence & Personal Details (Items 4, 5, 8, 9) */}
      <p style={SUBHEAD_STYLE}>Residence &amp; Personal Details</p>

      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor="piq-max-res" className="field-label-clean">
          Place of Maximum Residence{' '}
          <span className="field-optional">Place, District, State &amp; approx. population</span>
        </label>
        <input
          id="piq-max-res"
          type="text"
          required
          placeholder="e.g. Dehradun, Uttarakhand (~8 lakh)"
          value={value.place_max_residence}
          onChange={(e) => update('place_max_residence', e.target.value)}
        />
      </div>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-pres-res" className="field-label-clean">
            Present Residence
          </label>
          <input
            id="piq-pres-res"
            type="text"
            placeholder="e.g. Pune, Maharashtra (~35 lakh)"
            value={value.place_present_residence}
            onChange={(e) => update('place_present_residence', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-perm-res" className="field-label-clean">
            Permanent Residence &amp; District HQ
          </label>
          <input
            id="piq-perm-res"
            type="text"
            placeholder="e.g. Dehradun, UK (District HQ: Yes)"
            value={value.place_permanent_residence}
            onChange={(e) => update('place_permanent_residence', e.target.value)}
          />
        </div>
      </div>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-dob" className="field-label-clean">
            Date of Birth &amp; Age (Yrs &amp; Mos)
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              id="piq-dob"
              type="text"
              placeholder="e.g. 14 Aug 2005"
              value={value.dob}
              onChange={(e) => update('dob', e.target.value)}
            />
            <input
              aria-label="Age"
              type="text"
              placeholder="e.g. 20 yrs 4 mos"
              value={value.age}
              onChange={(e) => update('age', e.target.value)}
            />
          </div>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-lang" className="field-label-clean">
            Mother Tongue &amp; Marital Status
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              id="piq-lang"
              type="text"
              placeholder="e.g. Hindi"
              value={value.mother_tongue}
              onChange={(e) => update('mother_tongue', e.target.value)}
            />
            <input
              aria-label="Marital Status"
              type="text"
              placeholder="Single"
              value={value.marital_status}
              onChange={(e) => update('marital_status', e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-height" className="field-label-clean">
            Height (m) &amp; Weight (kg)
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              id="piq-height"
              type="text"
              placeholder="e.g. 1.74 m"
              value={value.height_m}
              onChange={(e) => update('height_m', e.target.value)}
            />
            <input
              aria-label="Weight"
              type="text"
              placeholder="e.g. 66 kg"
              value={value.weight_kg}
              onChange={(e) => update('weight_kg', e.target.value)}
            />
          </div>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-occ" className="field-label-clean">
            Present Occupation &amp; Monthly Income{' '}
            <span className="field-optional">If any</span>
          </label>
          <input
            id="piq-occ"
            type="text"
            placeholder="e.g. Student / Software Engineer, ₹65,000/mo"
            value={value.present_occupation_income}
            onChange={(e) => update('present_occupation_income', e.target.value)}
          />
        </div>
      </div>

      {/* Family Background (Item 6) */}
      <p style={SUBHEAD_STYLE}>Family Background</p>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-parents-alive" className="field-label-clean">
            Parents Alive?
          </label>
          <input
            id="piq-parents-alive"
            type="text"
            placeholder="Yes (or mention age at time if not alive)"
            value={value.parents_alive}
            onChange={(e) => update('parents_alive', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-father" className="field-label-clean">
            Father (Education, Occupation, Income/mo)
          </label>
          <input
            id="piq-father"
            type="text"
            required
            placeholder="e.g. B.A., Subedar (Retd) Army, ₹70,000/mo"
            value={value.father_details}
            onChange={(e) => update('father_details', e.target.value)}
          />
        </div>
      </div>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-mother" className="field-label-clean">
            Mother (Education, Occupation, Income/mo)
          </label>
          <input
            id="piq-mother"
            type="text"
            placeholder="e.g. M.A., Homemaker / Govt Teacher"
            value={value.mother_details}
            onChange={(e) => update('mother_details', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-siblings" className="field-label-clean">
            Siblings (Elder/Younger, Education, Occupation)
          </label>
          <input
            id="piq-siblings"
            type="text"
            placeholder="e.g. 1 Younger Sister (Class 11), 1 Elder Brother (B.Tech, TCS)"
            value={value.siblings_details}
            onChange={(e) => update('siblings_details', e.target.value)}
          />
        </div>
      </div>

      {/* Educational Record (Item 7) */}
      <p style={SUBHEAD_STYLE}>Educational Record</p>

      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor="piq-matric" className="field-label-clean">
          Matric / Class 10th{' '}
          <span className="field-optional">Institution, Board, Year, %, Medium, Day/Boarder</span>
        </label>
        <input
          id="piq-matric"
          type="text"
          required
          placeholder="e.g. KV No. 1, CBSE, 2021, 91%, English, Day Scholar"
          value={value.edu_matric}
          onChange={(e) => update('edu_matric', e.target.value)}
        />
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor="piq-12th" className="field-label-clean">
          10+2 / Equivalent{' '}
          <span className="field-optional">Institution, Stream, Year, %, Achievements</span>
        </label>
        <input
          id="piq-12th"
          type="text"
          required
          placeholder="e.g. KV No. 1, PCM, CBSE, 2023, 86%, School Topper in Physics"
          value={value.edu_12th}
          onChange={(e) => update('edu_12th', e.target.value)}
        />
      </div>

      {!isSchoolEntry && (
        <div className="setup-row">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="piq-grad" className="field-label-clean">
              Graduation (Institution, University, Year, %)
            </label>
            <input
              id="piq-grad"
              type="text"
              required
              placeholder="e.g. B.Tech CSE, NIT Kurukshetra, 2026, 8.2 CGPA"
              value={value.edu_graduation}
              onChange={(e) => update('edu_graduation', e.target.value)}
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="piq-pg" className="field-label-clean">
              Post-Graduation / Professional <span className="field-optional">Optional</span>
            </label>
            <input
              id="piq-pg"
              type="text"
              placeholder="e.g. MBA / M.Tech (if applicable)"
              value={value.edu_postgrad}
              onChange={(e) => update('edu_postgrad', e.target.value)}
            />
          </div>
        </div>
      )}

      {/* NCC, Sports, Hobbies & Responsibilities (Items 10, 11) */}
      <p style={SUBHEAD_STYLE}>NCC, Sports, Hobbies &amp; Leadership</p>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-ncc" className="field-label-clean">
            NCC Training <span className="field-optional">Wing, Division, Certificate</span>
          </label>
          <input
            id="piq-ncc"
            type="text"
            placeholder="e.g. Yes — Army Wing, Senior Div, C-Certificate (or No)"
            value={value.ncc_training}
            onChange={(e) => update('ncc_training', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-sports" className="field-label-clean">
            Games &amp; Sports (Game, Duration, Level, Achievements)
          </label>
          <input
            id="piq-sports"
            type="text"
            placeholder="e.g. Football (4 yrs, School/District team, Runners-up)"
            value={value.games_sports}
            onChange={(e) => update('games_sports', e.target.value)}
          />
        </div>
      </div>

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
          <label htmlFor="piq-extra" className="field-label-clean">
            Extra-Curricular Activities <span className="field-optional">Groups &amp; Achievements</span>
          </label>
          <input
            id="piq-extra"
            type="text"
            placeholder="e.g. Debate Society (2 yrs, Inter-college winner)"
            value={value.extracurricular_activities}
            onChange={(e) => update('extracurricular_activities', e.target.value)}
          />
        </div>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor="piq-por" className="field-label-clean">
          Positions of Responsibility / Offices Held{' '}
          <span className="field-optional">NCC, Sports, School/College</span>
        </label>
        <input
          id="piq-por"
          type="text"
          placeholder={
            isSchoolEntry
              ? 'e.g. House Captain, Class Monitor, School Football Captain'
              : 'e.g. NCC Senior Under Officer, Tech Club Lead, Hostel Secretary'
          }
          value={value.positions_of_responsibility}
          onChange={(e) => update('positions_of_responsibility', e.target.value)}
        />
      </div>

      {/* Previous SSB Attempts (Items 13, 14) */}
      <p style={SUBHEAD_STYLE}>Previous SSB Interviews</p>

      <div className="setup-row">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-chances" className="field-label-clean">
            Chances Availed (All 3 Services)
          </label>
          <input
            id="piq-chances"
            type="text"
            placeholder="e.g. 0 (Fresher) or 2"
            value={value.chances_availed}
            onChange={(e) => update('chances_availed', e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="piq-prev" className="field-label-clean">
            Previous SSB Details <span className="field-optional">Entry, Board, Date, Result</span>
          </label>
          <input
            id="piq-prev"
            type="text"
            placeholder="e.g. NDA 153, 18 SSB Allahabad, Jan 2025, Conference Out"
            value={value.previous_interviews}
            onChange={(e) => update('previous_interviews', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
