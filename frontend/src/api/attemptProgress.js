import api from './client';

export async function loadAttemptProgress(attemptId) {
  const response = await api.get(`/attempts/${attemptId}/progress`);
  if (response.data.resume_code) {
    sessionStorage.setItem(`attempt_resume_code_${attemptId}`, response.data.resume_code);
  }
  return response.data;
}

export async function saveAttemptProgress(attemptId, progress) {
  return api.patch(`/attempts/${attemptId}/progress`, progress);
}

export function attemptRoute(attempt) {
  const base = `/test/${attempt.test_id}/attempt/${attempt.attempt_id}`;
  if (attempt.status === 'completed' || attempt.progress?.current_section === 'completed') {
    return `/result/${attempt.attempt_id}`;
  }
  if (attempt.progress?.current_section === 'writing') return `${base}/writing`;
  if (attempt.progress?.current_section === 'reading') return `${base}/reading`;
  return base;
}

