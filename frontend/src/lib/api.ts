import { CreateInterviewPayload, CreateInterviewResponse } from "../types/interview"

export const API_BASE = 'http://127.0.0.1:8000'
export const WS_BASE = 'ws://127.0.0.1:8000'

export async function createInterview(payload: CreateInterviewPayload) : Promise<CreateInterviewResponse> {
    const res = await fetch(`${API_BASE}/api/interviews`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
    });

    if (!res.ok){
        const errText = await res.text();
        throw new Error(`Failed to create interview (${res.status}): ${errText}`);
    }

    return (await res.json()) as CreateInterviewResponse;
}

export function getInterviewWsUrl(interviewId: string): string {
     return `${WS_BASE}/ws/interview/${interviewId}`;
}