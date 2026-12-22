import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { useAuthStore, type PublicationProfile } from '@/store/useAuthStore';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const publicAuthPaths = new Set(['/auth/login', '/auth/register', '/auth/refresh']);
const pendingRefreshes = new Map<string, Promise<string>>();
type RetryableRequest = InternalAxiosRequestConfig & { authRetried?: boolean };

function getAccessToken(): string {
  return typeof window === 'undefined' ? '' : useAuthStore.getState().accessToken || '';
}

function refreshAccessToken(refreshToken: string): Promise<string> {
  const pending = pendingRefreshes.get(refreshToken);
  if (pending) return pending;

  const request = axios.post<{ access_token: string }>(`${API_URL}/api/auth/refresh`, {
    refresh_token: refreshToken,
  }, { timeout: 15000 }).then(({ data }) => {
    const state = useAuthStore.getState();
    if (state.refreshToken !== refreshToken) throw new Error('The active session changed.');
    state.setAccessToken(data.access_token);
    return data.access_token;
  }).finally(() => { pendingRefreshes.delete(refreshToken); });

  pendingRefreshes.set(refreshToken, request);
  return request;
}

const api: AxiosInstance = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 300000,
});

api.interceptors.request.use((config) => {
  if (config.data instanceof FormData) delete config.headers['Content-Type'];
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  const config: RetryableRequest | undefined = error.config;
  if (typeof window === 'undefined' || error.response?.status !== 401 || !config ||
      config.authRetried || publicAuthPaths.has(config.url || '')) throw error;

  const { refreshToken } = useAuthStore.getState();
  if (!refreshToken) throw error;

  config.authRetried = true;
  const currentToken = getAccessToken();
  if (currentToken && config.headers.Authorization !== `Bearer ${currentToken}`) {
    return api.request(config);
  }

  try {
    config.headers.Authorization = `Bearer ${await refreshAccessToken(refreshToken)}`;
  } catch (failure) {
    if (axios.isAxiosError(failure) && [400, 401, 403].includes(failure.response?.status || 0) &&
        useAuthStore.getState().refreshToken === refreshToken) {
      useAuthStore.getState().logout();
      window.location.assign('/auth/login');
    }
    throw failure;
  }
  return api.request(config);
});

export const authAPI = {
  register: (data: { email: string; password: string; name: string; skill_level?: string }) =>
    api.post('/auth/register', data).then((r) => r.data),

  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data).then((r) => r.data),

  me: () => api.get('/auth/me').then((r) => r.data),

  updateMe: (data: Partial<{ name: string; skill_level: string; interests: string[]; publication_profile: PublicationProfile }>) =>
    api.patch('/auth/me', data).then((r) => r.data),
};

// ── Projects ──────────────────────────────────────────────────────────────────
export const projectsAPI = {
  list: () => api.get('/projects/').then((r) => r.data),

  create: (data: { title: string; input_text: string }) =>
    api.post('/projects/', data).then((r) => r.data),

  get: (id: string) => api.get(`/projects/${id}`).then((r) => r.data),

  updateStage: (id: string, stage: string) =>
    api.patch(`/projects/${id}/stage`, { stage }).then((r) => r.data),

  delete: (id: string) => api.delete(`/projects/${id}`).then((r) => r.data),
};

// ── Pipeline ──────────────────────────────────────────────────────────────────
export const pipelineAPI = {
  analyzeNLP: (projectId: string, text?: string) =>
    api.post('/pipeline/analyze', { project_id: projectId, text }).then((r) => r.data),

  uploadProjectFiles: (projectId: string, files: File[]) => {
    const form = new FormData();
    form.append('project_id', projectId);
    files.forEach((f) => form.append('files', f));
    return api.post('/pipeline/upload-files', form).then((r) => r.data);
  },

  projectAnalysis: (projectId: string, description: string, files: File[] = []) => {
    const form = new FormData();
    form.append('project_id', projectId);
    form.append('description', description);
    files.forEach((f) => form.append('files', f));
    return api.post('/pipeline/project-analysis', form).then((r) => r.data);
  },

  streamProjectAnalysis: (
    projectId: string,
    description: string,
    onToken: (chunk: string) => void,
    onDone: (data: { analysis: any; history: any[] }) => void,
    onError: (err: string) => void
  ) => {
    const token = getAccessToken();
    const controller = new AbortController();
    let completed = false;
    fetchEventSource(`${API_URL}/api/pipeline/project-analysis/stream`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ project_id: projectId, description }),
      onmessage(ev) {
        if (!ev.data) return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'token') onToken(msg.content);
          else if (msg.type === 'done') {
            completed = true;
            onDone({ analysis: msg.analysis, history: msg.history });
          } else if (msg.type === 'error') {
            completed = true;
            onError(msg.message);
          }
        } catch {}
      },
      onclose() { if (!completed) throw new Error('Analysis stream ended before returning a result.'); },
      onerror(err) { throw err; },
    }).catch((error) => { if (!controller.signal.aborted) onError(error?.message || 'Stream connection error'); });
    return () => controller.abort();
  },

  refineProjectAnalysis: (projectId: string, feedback: string) =>
    api.post('/pipeline/project-analysis/refine', { project_id: projectId, feedback }).then((r) => r.data),

  extractIntent: (projectId: string, text?: string) =>
    api.post('/pipeline/intent', { project_id: projectId, text }).then((r) => r.data),

  retrievePapers: (projectId: string, maxPapers = 20) =>
    api.post('/pipeline/retrieve', { project_id: projectId, max_papers: maxPapers }).then((r) => r.data),

  runFullPipeline: (projectId: string, onMessage: (data: any) => void, onDone: () => void, onError: (e: any) => void) => {
    const token = getAccessToken();

    fetchEventSource(`${API_URL}/api/pipeline/run-full`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ project_id: projectId }),
      onmessage(ev) {
        if (ev.data === '[DONE]') { onDone(); return; }
        try { onMessage(JSON.parse(ev.data)); }
        catch (e) { console.error('Failed to parse SSE message:', e); }
      },
      onerror(err) { onError(err); throw err; }
    });
  },
};

// ── Papers (Full Text) ──────────────────────────────────────────────
export const papersAPI = {
  getFullText: (projectId: string, paperId: string) =>
    api.get(`/projects/${projectId}/papers/${paperId}/full-text`).then((r) => r.data),
};

export const orchestraAPI = {
  status: () => api.get('/paper-orchestra/status').then((response) => response.data),
  run: (projectId: string, idea: string, experimentLog: string) =>
    api.post(`/paper-orchestra/${projectId}/run`, { idea, experiment_log: experimentLog }, { timeout: 46 * 60 * 1000 })
      .then((response) => response.data),
  download: (projectId: string, runId: string, name: string) =>
    api.get<Blob>(`/paper-orchestra/${projectId}/${runId}/${name}`, { responseType: 'blob' })
      .then((response) => response.data),
};

// ── Agents ───────────────────────────────────────────────────────────────────
export const agentsAPI = {
  analyzeGaps: (projectId: string) =>
    api.post('/agents/analyze-gaps', { project_id: projectId }).then((r) => r.data),


  createPlan: (projectId: string) =>
    api.post('/agents/plan', { project_id: projectId }).then((r) => r.data),

  createPlanStream: (projectId: string, onMessage: (chunk: string) => void, onDone: () => void, onError: (e: any) => void) => {
    const token = getAccessToken();
    
    fetchEventSource(`${API_URL}/api/agents/plan/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ project_id: projectId }),
      onmessage(ev) {
        if (ev.data === '[DONE]') {
          onDone();
        } else {
          try {
            const parsed = JSON.parse(ev.data);
            if (parsed.error) onError(new Error(parsed.error));
            else if (parsed.chunk) onMessage(parsed.chunk);
          } catch (e) {
            console.error('Failed to parse SSE message:', e);
          }
        }
      },
      onerror(err) {
        onError(err);
        throw err; // Stop retrying
      }
    });
  },

  generateCodeStream: (projectId: string, onMessage: (chunk: string) => void, onDone: () => void, onError: (e: any) => void) => {
    const token = getAccessToken();
    
    fetchEventSource(`${API_URL}/api/agents/generate-code/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ project_id: projectId }),
      onmessage(ev) {
        if (ev.data === '[DONE]') {
          onDone();
        } else {
          try {
            const parsed = JSON.parse(ev.data);
            if (parsed.error) onError(new Error(parsed.error));
            else if (parsed.chunk) onMessage(parsed.chunk);
          } catch (e) {
            console.error('Failed to parse SSE message:', e);
          }
        }
      },
      onerror(err) {
        onError(err);
        throw err;
      }
    });
  },

  generateCode: (projectId: string) =>
    api.post('/agents/generate-code', { project_id: projectId }).then((r) => r.data),

  generateIdeas: (projectId: string) =>
    api.post('/agents/generate-ideas', { project_id: projectId }).then((r) => r.data),

  selectIdea: (projectId: string, index: number) =>
    api.post('/agents/select-idea', { project_id: projectId, idea_index: index }).then((r) => r.data),

  generateObjectives: (projectId: string) =>
    api.post('/agents/generate-objectives', { project_id: projectId }).then((r) => r.data),

  generateDataPlan: (projectId: string) =>
    api.post('/agents/generate-data-plan', { project_id: projectId }).then((r) => r.data),

  generateExperiments: (projectId: string) =>
    api.post('/agents/generate-experiments', { project_id: projectId }).then((r) => r.data),

  generateAnalysis: (projectId: string) =>
    api.post('/agents/generate-analysis', { project_id: projectId }).then((r) => r.data),

  generateReview: (projectId: string) =>
    api.post('/agents/generate-review', { project_id: projectId }).then((r) => r.data),

  generateGuide: (projectId: string) =>
    api.post('/agents/generate-guide', { project_id: projectId }).then((r) => r.data),

  generatePresentation: (projectId: string) =>
    api.post('/agents/generate-presentation', { project_id: projectId }).then((r) => r.data),

  generateReport: (projectId: string, layout = 'ieee') =>
    api.post('/agents/generate-report', { project_id: projectId, paper_layout: layout }).then((r) => r.data),

  previewReportPdf: (projectId: string, page: number, layout: string, signal?: AbortSignal) =>
    api.get<{ pages: number; image: string }>(`/agents/${projectId}/preview/pdf`, {
      params: { page, layout }, timeout: 30000, signal,
    }).then((r) => r.data),

  streamStage: (
    stage: string,
    projectId: string,
    onStatus: (msg: string) => void,
    onDone: (data: any) => void,
    onError: (err: string) => void
  ) => {
    const token = getAccessToken();
    fetchEventSource(`${API_URL}/api/agents/stream/${stage}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ project_id: projectId }),
      onmessage(ev) {
        if (!ev.data) return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'status') onStatus(msg.message);
          else if (msg.type === 'done') onDone(msg.data);
          else if (msg.type === 'error') onError(msg.message);
        } catch {}
      },
      onerror(err) {
        onError(err?.message || 'Stream connection error');
        throw err;
      },
    });
  },

  generateReportStream: (
    projectId: string,
    onStatus: (msg: string) => void,
    onDone: (report: any) => void,
    onError: (err: string) => void
  ) => {
    const token = getAccessToken();
    fetchEventSource(`${API_URL}/api/agents/generate-report/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ project_id: projectId }),
      onmessage(ev) {
        if (!ev.data) return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'status') onStatus(msg.message);
          else if (msg.type === 'done') onDone(msg.report);
          else if (msg.type === 'error') onError(msg.message);
        } catch {}
      },
      onerror(err) {
        onError(err?.message || 'Stream connection error');
        throw err;
      },
    });
  },

  uploadResults: (projectId: string, metrics: Record<string, string | number>) =>
    api.post('/agents/upload-results', { project_id: projectId, metrics, replace: true }).then((r) => r.data),

  saveReport: (projectId: string, report: Record<string, any>) =>
    api.post('/agents/save-report', { project_id: projectId, report }).then((r) => r.data),

  regenerateSection: (projectId: string, heading: string, instructions?: string) =>
    api.post('/agents/regenerate-section', { project_id: projectId, heading, instructions }).then((r) => r.data),

  previewSectionRevision: (projectId: string, heading: string) =>
    api.post<{ suggestion: string }>('/agents/regenerate-section', { project_id: projectId, heading, preview: true }).then((r) => r.data),

  downloadLatexUrl: (projectId: string) => `${API_URL}/api/agents/${projectId}/download/latex`,
};

// ── LLM Config ───────────────────────────────────────────────────────────────
export const llmAPI = {
  listProviders: () => api.get('/llm/providers').then((r) => r.data),

  getOllamaModels: (baseUrl?: string) =>
    api.get('/llm/ollama/models', { params: { base_url: baseUrl } }).then((r) => r.data),

  saveApiKey: (provider: string, apiKey: string) =>
    api.post('/llm/keys', { provider, api_key: apiKey }).then((r) => r.data),

  deleteApiKey: (provider: string) =>
    api.delete(`/llm/keys/${provider}`).then((r) => r.data),

  getKeysStatus: () => api.get('/llm/keys/status').then((r) => r.data),

  setPreferences: (provider: string, model: string, ollamaBaseUrl?: string) =>
    api
      .post('/llm/preferences', { provider, model, ollama_base_url: ollamaBaseUrl })
      .then((r) => r.data),

  testConnection: (data: { provider: string; model?: string; api_key?: string; ollama_base_url?: string }) =>
    api.post('/llm/test', data).then((r) => r.data),

  getUsage: () => api.get('/llm/usage').then((r) => r.data),

  resetUsage: () => api.delete('/llm/usage').then((r) => r.data),
};

// ── Chat ──────────────────────────────────────────────────────────────────────
export const chatAPI = {
  sendMessage: (projectId: string, question: string, history?: any[]) =>
    api.post('/agents/chat', { project_id: projectId, question, conversation_history: history }).then((r) => r.data),

  sendMessageStream: (projectId: string, question: string, history: any[],
    onMessage: (chunk: string) => void, onDone: () => void, onError: (e: any) => void) => {
    const token = getAccessToken();

    fetchEventSource(`${API_URL}/api/agents/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ project_id: projectId, question, conversation_history: history }),
      onmessage(ev) {
        if (ev.data === '[DONE]') { onDone(); return; }
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed.error) onError(new Error(parsed.error));
          else if (parsed.chunk) onMessage(parsed.chunk);
        } catch (e) { console.error('Failed to parse SSE message:', e); }
      },
      onerror(err) { onError(err); throw err; }
    });
  },
};

export default api;

// ── System Monitor ────────────────────────────────────────────────────────────
export const systemAPI = {
  snapshot: () => api.get('/system/snapshot').then((r) => r.data),

  stream: (onData: (data: any) => void, onError?: (e: any) => void): (() => void) => {
    const token = getAccessToken();

    const ctrl = new AbortController();
    fetchEventSource(`${API_URL}/api/system/stream`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ctrl.signal,
      onmessage(ev) {
        try { onData(JSON.parse(ev.data)); } catch {}
      },
      onclose() { throw new Error('The system metrics connection closed.'); },
      onerror(err) { throw err; },
    }).catch((error) => { if (!ctrl.signal.aborted) onError?.(error); });
    return () => ctrl.abort();
  },
};
