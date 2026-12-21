import axios, { AxiosInstance } from 'axios';
import { fetchEventSource } from '@microsoft/fetch-event-source';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem('research-ide-auth');
    if (!stored) return null;
    return JSON.parse(stored)?.state?.accessToken || null;
  } catch {
    return null;
  }
}

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 300000, // 5 minutes for LLM calls with full text enrichment
});

// Request interceptor: attach auth token and let browser set multipart boundary for FormData
api.interceptors.request.use((config) => {
  if (config.data instanceof FormData && config.headers) {
    delete config.headers['Content-Type'];
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('research-ide-auth');
      if (stored) {
        const parsed = JSON.parse(stored);
        const token = parsed?.state?.accessToken;
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
    } catch {}
  }
  return config;
});

// Response interceptor: handle 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Try to refresh token
      try {
        const stored = localStorage.getItem('research-ide-auth');
        if (stored) {
          const parsed = JSON.parse(stored);
          const refreshToken = parsed?.state?.refreshToken;
          if (refreshToken) {
            const resp = await axios.post(`${API_URL}/api/auth/refresh`, {
              refresh_token: refreshToken,
            });
            const newToken = resp.data.access_token;
            // Update stored token
            parsed.state.accessToken = newToken;
            localStorage.setItem('research-ide-auth', JSON.stringify(parsed));
            // Retry original request
            error.config.headers.Authorization = `Bearer ${newToken}`;
            return api.request(error.config);
          }
        }
      } catch {}
      // Refresh failed — clear auth
      localStorage.removeItem('research-ide-auth');
      window.location.href = '/auth/login';
    }
    return Promise.reject(error);
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authAPI = {
  register: (data: { email: string; password: string; name: string; skill_level?: string }) =>
    api.post('/auth/register', data).then((r) => r.data),

  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data).then((r) => r.data),

  me: () => api.get('/auth/me').then((r) => r.data),

  updateMe: (data: Partial<{ name: string; skill_level: string; interests: string[] }>) =>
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
    fetchEventSource(`${API_URL}/api/pipeline/project-analysis/stream`, {
      method: 'POST',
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
          else if (msg.type === 'done') onDone({ analysis: msg.analysis, history: msg.history });
          else if (msg.type === 'error') onError(msg.message);
        } catch {}
      },
      onerror(err) {
        onError(err?.message || 'Stream connection error');
        throw err;
      },
    });
  },

  refineProjectAnalysis: (projectId: string, feedback: string) =>
    api.post('/pipeline/project-analysis/refine', { project_id: projectId, feedback }).then((r) => r.data),

  extractIntent: (projectId: string, text?: string) =>
    api.post('/pipeline/intent', { project_id: projectId, text }).then((r) => r.data),

  retrievePapers: (projectId: string, maxPapers = 20) =>
    api.post('/pipeline/retrieve', { project_id: projectId, max_papers: maxPapers }).then((r) => r.data),

  runFullPipeline: (projectId: string, onMessage: (data: any) => void, onDone: () => void, onError: (e: any) => void) => {
    let token = '';
    try {
      const stored = localStorage.getItem('research-ide-auth');
      if (stored) token = JSON.parse(stored)?.state?.accessToken || '';
    } catch {}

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

// ── Agents ───────────────────────────────────────────────────────────────────
export const agentsAPI = {
  analyzeGaps: (projectId: string) =>
    api.post('/agents/analyze-gaps', { project_id: projectId }).then((r) => r.data),


  createPlan: (projectId: string) =>
    api.post('/agents/plan', { project_id: projectId }).then((r) => r.data),

  createPlanStream: (projectId: string, onMessage: (chunk: string) => void, onDone: () => void, onError: (e: any) => void) => {
    let token = '';
    try {
      const stored = localStorage.getItem('research-ide-auth');
      if (stored) token = JSON.parse(stored)?.state?.accessToken || '';
    } catch {}
    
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
    let token = '';
    try {
      const stored = localStorage.getItem('research-ide-auth');
      if (stored) token = JSON.parse(stored)?.state?.accessToken || '';
    } catch {}
    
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

  generateReport: (projectId: string) =>
    api.post('/agents/generate-report', { project_id: projectId }).then((r) => r.data),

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

  uploadResults: (projectId: string, metrics: Record<string, any>) =>
    api.post('/agents/upload-results', { project_id: projectId, metrics }).then((r) => r.data),

  saveReport: (projectId: string, report: Record<string, any>) =>
    api.post('/agents/save-report', { project_id: projectId, report }).then((r) => r.data),

  regenerateSection: (projectId: string, heading: string, instructions?: string) =>
    api.post('/agents/regenerate-section', { project_id: projectId, heading, instructions }).then((r) => r.data),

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
    let token = '';
    try {
      const stored = localStorage.getItem('research-ide-auth');
      if (stored) token = JSON.parse(stored)?.state?.accessToken || '';
    } catch {}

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
    let token = '';
    try {
      const stored = localStorage.getItem('research-ide-auth');
      if (stored) token = JSON.parse(stored)?.state?.accessToken || '';
    } catch {}

    const ctrl = new AbortController();
    fetchEventSource(`${API_URL}/api/system/stream`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ctrl.signal,
      onmessage(ev) {
        try { onData(JSON.parse(ev.data)); } catch {}
      },
      onerror(err) { if (err?.name === 'AbortError') return; onError?.(err); throw err; },
    });
    return () => ctrl.abort();
  },
};
