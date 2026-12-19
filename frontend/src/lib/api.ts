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

// Helper to send requests to our FastAPI backend with login cookies included
async function apiFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.detail) message = data.detail;
    } catch {
      // Ignore if response is not JSON
    }
    throw new Error(message);
  }

  return res.json();
}

export async function register(payload: RegisterPayload): Promise<User> {
  const data = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function login(payload: LoginPayload): Promise<User> {
  const data = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function logout(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' });
}

export async function getMe(): Promise<User | null> {
  const res = await fetch(`${API_BASE}/api/auth/me`, { credentials: 'include' });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error('Failed to check login');
  const data = await res.json();
  return data.user;
}

export async function createInterview(payload: CreateInterviewPayload): Promise<CreateInterviewResponse> {
  return apiFetch('/api/interviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function listMyInterviews(): Promise<InterviewSummary[]> {
  const data = await apiFetch('/api/interviews');
  return data.interviews;
}

export async function getInterview(interviewId: string): Promise<InterviewDetail> {
  return apiFetch(`/api/interviews/${interviewId}`);
}

export async function getRecruiterInterview(interviewId: string): Promise<InterviewDetail> {
  return apiFetch(`/api/recruiter/interviews/${interviewId}`);
}

export function getInterviewWsUrl(interviewId: string): string {
  return `${WS_BASE}/ws/interview/${interviewId}`;
}


export async function parseResume(
  file: File,
): Promise<{ filename: string; text: string; char_count: number }> {
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${API_BASE}/api/resume/parse`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });

  if (!res.ok) {
    let message = `Upload failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.detail) message = data.detail;
    } catch {
      // Ignore non-JSON error
    }
    throw new Error(message);
  }

  return res.json();
}