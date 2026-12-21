import type {
  ApplyToRolePayload,
  CandidateInsights,
  CandidatePiq,
  CreateInterviewPayload,
  CreateInterviewResponse,
  CreateRolePayload,
  InterviewDetail,
  InterviewSummary,
  LoginPayload,
  PublicRoleInfo,
  RegisterPayload,
  ReviewStatus,
  RoleDetail,
  RoleSummary,
  User,
} from '../types/interview';

export const API_BASE =
  import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? 'http://localhost:8000' : '');

export const WS_BASE =
  import.meta.env.VITE_WS_BASE ??
  (import.meta.env.DEV
    ? 'ws://localhost:8000'
    : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`);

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
      if (typeof data?.detail === 'string' && data.detail.trim()) {
        message = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
        message = data.detail
          .map((item: { msg?: string }) => item?.msg || 'Invalid input')
          .join('; ');
      }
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

export async function forgotPassword(email: string): Promise<{ message: string }> {
  return apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<{ status: string }> {
  return apiFetch('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, new_password: newPassword }),
  });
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

export async function getCandidateInsights(): Promise<CandidateInsights> {
  return apiFetch('/api/candidate/insights');
}

export async function getCandidatePiq(): Promise<Partial<CandidatePiq>> {
  const data = await apiFetch('/api/candidate/piq');
  return data.piq || {};
}

export async function saveCandidatePiq(piq: CandidatePiq): Promise<CandidatePiq> {
  const data = await apiFetch('/api/candidate/piq', {
    method: 'PUT',
    body: JSON.stringify(piq),
  });
  return data.piq;
}

export async function getInterview(
  interviewId: string,
  options?: { wait?: boolean },
): Promise<InterviewDetail> {
  const qs = options?.wait ? '?wait=true' : '';
  return apiFetch(`/api/interviews/${interviewId}${qs}`);
}

export async function getRecruiterInterview(interviewId: string): Promise<InterviewDetail> {
  return apiFetch(`/api/recruiter/interviews/${interviewId}`);
}

export async function updateInterviewReviewStatus(
  interviewId: string,
  reviewStatus: ReviewStatus,
): Promise<{ id: string; review_status: ReviewStatus }> {
  return apiFetch(`/api/recruiter/interviews/${interviewId}/review-status`, {
    method: 'PATCH',
    body: JSON.stringify({ review_status: reviewStatus }),
  });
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

export async function createRole(
  payload: CreateRolePayload,
): Promise<{ role: RoleSummary; apply_path: string }> {
  return apiFetch('/api/roles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function listMyRoles(): Promise<RoleSummary[]> {
  const data = await apiFetch('/api/roles');
  return data.roles;
}

export async function getRoleDetail(roleId: string): Promise<RoleDetail> {
  return apiFetch(`/api/roles/${roleId}`);
}

export async function getPublicRole(roleToken: string): Promise<PublicRoleInfo> {
  return apiFetch(`/api/apply/${roleToken}`);
}

export async function parsePublicRoleResume(
  roleToken: string,
  file: File,
): Promise<{ filename: string; text: string; char_count: number }> {
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${API_BASE}/api/apply/${roleToken}/parse-resume`, {
    method: 'POST',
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

export async function startRoleApplication(
  roleToken: string,
  payload: ApplyToRolePayload,
): Promise<{
  interview_id: string;
  role_title: string;
  duration_minutes: number;
  total_questions: number;
}> {
  return apiFetch(`/api/apply/${roleToken}/start`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitDemoRequest(payload: {
  name: string;
  company: string;
  work_email: string;
}): Promise<{ status: string; email_sent: boolean }> {
  return apiFetch('/api/demo', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}