import type {
  CreateInterviewPayload,
  CreateInterviewResponse,
  InterviewDetail,
  InterviewSummary,
  LoginPayload,
  RegisterPayload,
  User,
} from '../types/interview';

export const API_BASE = 'http://localhost:8000';
export const WS_BASE = 'ws://localhost:8000';

async function extractError(res: Response, fallback: string): Promise<Error> {
  try {
    const data = await res.json();
    if (typeof data?.detail === 'string') {
      return new Error(data.detail);
    }
  } catch {
    // Non-JSON error body
  }
  return new Error(`${fallback} (${res.status})`);
}

export async function register(payload: RegisterPayload): Promise<User> {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await extractError(res, 'Registration failed');
  const data = (await res.json()) as { user: User };
  return data.user;
}

export async function login(payload: LoginPayload): Promise<User> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await extractError(res, 'Login failed');
  const data = (await res.json()) as { user: User };
  return data.user;
}

export async function logout(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) throw await extractError(res, 'Logout failed');
}

export async function getMe(): Promise<User | null> {
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    credentials: 'include',
  });
  if (res.status === 401) return null;
  if (!res.ok) throw await extractError(res, 'Failed to load session');
  const data = (await res.json()) as { user: User };
  return data.user;
}

export async function createInterview(
  payload: CreateInterviewPayload,
): Promise<CreateInterviewResponse> {
  const res = await fetch(`${API_BASE}/api/interviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await extractError(res, 'Failed to create interview');
  return (await res.json()) as CreateInterviewResponse;
}

export async function listMyInterviews(): Promise<InterviewSummary[]> {
  const res = await fetch(`${API_BASE}/api/interviews`, {
    credentials: 'include',
  });
  if (!res.ok) throw await extractError(res, 'Failed to load interviews');
  const data = (await res.json()) as { interviews: InterviewSummary[] };
  return data.interviews;
}

export async function getInterview(interviewId: string): Promise<InterviewDetail> {
  const res = await fetch(`${API_BASE}/api/interviews/${interviewId}`, {
    credentials: 'include',
  });
  if (!res.ok) throw await extractError(res, 'Failed to load interview');
  return (await res.json()) as InterviewDetail;
}

export async function getRecruiterInterview(interviewId: string): Promise<InterviewDetail> {
  const res = await fetch(`${API_BASE}/api/recruiter/interviews/${interviewId}`, {
    credentials: 'include',
  });
  if (!res.ok) throw await extractError(res, 'Failed to load recruiter report');
  return (await res.json()) as InterviewDetail;
}

export function getInterviewWsUrl(interviewId: string): string {
  return `${WS_BASE}/ws/interview/${interviewId}`;
}
