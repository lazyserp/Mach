export type InterviewMode = 'practice' | 'recruiter';
export type InterviewDuration = 10 | 30;
export type InterviewType = 'general' | 'technical';
export type InterviewDifficulty = 'foundational' | 'standard' | 'bar_raiser';

export interface CreateInterviewPayload {
  job_description: string;
  resume_text: string;
  mode: InterviewMode;
  candidate_name: string;
  duration_minutes: InterviewDuration;
  interview_type: InterviewType;
  difficulty: InterviewDifficulty;
  voice_name: string;
  language_code: string;
  additional_notes: string;
}

export interface CreateInterviewResponse {
  interview_id: string;
  mode: InterviewMode;
  role_title?: string;
  total_questions?: number;
  duration_minutes?: InterviewDuration;
  interview_type?: InterviewType;
  difficulty?: InterviewDifficulty;
  voice_name?: string;
  language_code?: string;
  invite_path: string;
  ws_path: string;
}

export interface ProgressState {
  current_index: number;
  total_questions: number;
  section: string;
  is_finished: boolean;
}

export interface TranscriptTurn {
  speaker: 'candidate' | 'mach';
  text: string;
}

export interface RubricScore {
  criterion: string;
  score: number;
  max_score: number;
  confidence: number;
}

export interface EvidencePoint {
  point: string;
  quote: string;
}

export interface ConsistencyFinding {
  claim: string;
  verdict: 'verified' | 'partial' | 'unverified';
  evidence: string;
}

export interface EvidenceReport {
  executive_summary: string;
  strengths: EvidencePoint[];
  gaps: EvidencePoint[];
  consistency_checks: ConsistencyFinding[];
  suggested_followups: string[];
}

export interface Scorecard {
  model: string;
  overall_score_10: number;
  recommendation: string;
  recommendation_confidence: number;
  concrete_examples_prob: number;
  rubric_scores: RubricScore[];
  integrity_flag_count: number;
  output_tokens_billed: number;
  evidence?: EvidenceReport | null;
}

export type UserRole = 'candidate' | 'recruiter';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  company_name: string;
  created_at: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  full_name: string;
  role: UserRole;
  company_name?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface InterviewSummary {
  id: string;
  mode: InterviewMode;
  status: string;
  candidate_name: string;
  role_title: string;
  created_at: string;
  overall_score_10: number | null;
  recommendation: string | null;
  duration_minutes?: number;
}

export interface InterviewDetail {
  id: string;
  mode: InterviewMode;
  status: string;
  candidate_name: string;
  role_title: string;
  created_at: string;
  duration_minutes?: number;
  total_questions?: number;
  transcript?: TranscriptTurn[];
  scorecard?: Scorecard | null;
  answer_notes?: Array<{ section: string; question: string; summary: string }>;
  integrity_events?: Array<{ event: string; detail: string; timestamp: string }>;
}

export interface CreateRolePayload {
  title: string;
  job_description: string;
  duration_minutes: InterviewDuration;
  interview_type: InterviewType;
  difficulty: InterviewDifficulty;
  voice_name: string;
  language_code: string;
  additional_notes: string;
}

export interface RoleSummary {
  id: string;
  token: string;
  title: string;
  duration_minutes: number;
  interview_type: InterviewType;
  difficulty: InterviewDifficulty;
  voice_name: string;
  language_code: string;
  created_at: string;
  applicant_count: number;
  completed_count: number;
  avg_score_10: number | null;
}

export type ReviewStatus = 'needs_review' | 'reviewed' | 'shortlisted' | 'rejected';

export interface RoleApplicant {
  id: string;
  status: string;
  candidate_name: string;
  candidate_email: string;
  role_title: string;
  duration_minutes: number;
  created_at: string;
  overall_score_10: number | null;
  recommendation: string | null;
  review_status?: ReviewStatus;
}

export interface RoleDetail extends RoleSummary {
  job_description: string;
  additional_notes: string;
  applicants: RoleApplicant[];
}

export interface PublicRoleInfo {
  token: string;
  title: string;
  company_name: string;
  job_description: string;
  duration_minutes: number;
  interview_type: InterviewType;
  difficulty: InterviewDifficulty;
  language_code: string;
}

export interface ApplyToRolePayload {
  candidate_name: string;
  candidate_email: string;
  resume_text: string;
}

export interface WeakSkill {
  criterion: string;
  avg_score_10: number;
  count: number;
}

export interface RecommendedPractice {
  title: string;
  subtitle: string;
  focus_note: string;
  role_title: string | null;
}

export interface CandidateInsights {
  interviews_this_month: number;
  completed_this_month: number;
  in_progress_this_month: number;
  average_rating: number | null;
  best_score: number | null;
  best_role_title: string | null;
  next_milestone: number;
  score_trend: number[];
  areas_to_improve: WeakSkill[];
  recommended_next: RecommendedPractice | null;
}
