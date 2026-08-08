import api, { storeAttemptSession } from './client';

export async function loadAttemptProgress(attemptId) {
  try {
    const response = await api.get(`/attempts/${attemptId}/progress`);
    return response.data;
  } catch (error) {
    // Seamless upgrade path for attempts created by an older build that had no access token yet.
    if (error.response?.status === 401) {
      const code = sessionStorage.getItem(`attempt_resume_code_${attemptId}`) || '';
      if (code.length === 6) {
        const recovered = await api.post('/attempts/resume', { code });
        if (Number(recovered.data.attempt_id) === Number(attemptId)) {
          storeAttemptSession(attemptId, recovered.data.access_token, recovered.data.resume_code);
          const retry = await api.get(`/attempts/${attemptId}/progress`);
          return retry.data;
        }
      }
    }
    throw error;
  }
}

export async function saveAttemptProgress(attemptId, progress) {
  return api.patch(`/attempts/${attemptId}/progress`, progress);
}

export function attemptRoute(attempt) {
  const base = `/test/${attempt.test_id}/attempt/${attempt.attempt_id}`;
  if (attempt.status === 'completed' || attempt.progress?.current_section === 'completed') return `/result/${attempt.attempt_id}`;
  if (attempt.progress?.current_section === 'writing') return `${base}/writing`;
  if (attempt.progress?.current_section === 'reading') return `${base}/reading`;
  return base;
}
