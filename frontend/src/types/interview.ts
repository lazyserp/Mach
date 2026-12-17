export type InterviewMode = 'practice' | 'recruiter';

export interface CreateInterviewPayload {
  job_description: string;
  resume_text: string;
  mode: InterviewMode;
  candidate_name: string;
}

export interface CreateInterviewResponse {
  interview_id: string;
  mode: InterviewMode;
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

export interface Scorecard {
  model: string;
  overall_score_10: number;
  recommendation: string;
  recommendation_confidence: number;
  concrete_examples_prob: number;
  rubric_scores: RubricScore[];
  integrity_flag_count: number;
  output_tokens_billed: number;
}
