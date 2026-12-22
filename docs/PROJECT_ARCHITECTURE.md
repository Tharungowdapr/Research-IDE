# ResearchIDE architecture and request flow

> The redesigned stage navigation, publication profile, PDF page preview, and PaperOrchestra worker described here are local integration work. Check the branch you are demonstrating for feature availability.

[README](../README.md) · [Interview preparation](INTERVIEW_PREPARATION.md) · [Swagger](https://research-ide-backend.onrender.com/api/docs)

## Architecture

```mermaid
flowchart LR
    U[Researcher] --> UI[Next.js workspace]
    UI --> S[Zustand session]
    UI --> C[Axios and SSE client]
    C --> F[FastAPI routers]
    F --> A[Auth and project ownership]
    A --> DB[(SQLite or PostgreSQL)]
    F --> R[Intent and paper retrieval]
    R --> P[Scholarly APIs]
    R --> DB
    F --> W[Research agents]
    W --> M[Configured model provider]
    W --> DB
    F --> E[PDF, DOCX and previews]
    F --> O[Optional PaperOrchestra Docker worker]
```

The browser sends requests directly to FastAPI. `NEXT_PUBLIC_API_URL` supplies the backend origin and [the API client](../frontend/services/api.ts) adds the `/api` prefix. There is no Next.js API proxy in this path. Axios handles JSON, multipart, and blob requests. Streaming helpers use fetch-based server-sent events (SSE) so POST requests can carry a JSON body and bearer token.

## Track a request from the screen

| UI action | Request | Backend destination and result |
|---|---|---|
| Sign in / register | `POST /api/auth/login`, `POST /api/auth/register` | [Auth routes](../backend/api/routes/auth.py) return the user and tokens. [Zustand](../frontend/store/useAuthStore.ts) persists the session. |
| Update publication details | `PATCH /api/auth/me` | The auth route updates the user and optional publication profile. New manuscripts copy these values as editable author metadata. |
| Create a project | `POST /api/projects/` | [Project routes](../backend/api/routes/project.py) create an owned project and return its ID. [New Project](<../frontend/app/(app)/projects/new/page.tsx>) can send attachments via `POST /api/pipeline/upload-files`. |
| Open or resume a project | `GET /api/projects/{id}` | The route checks ownership and returns project metadata plus saved outputs keyed by output type. |
| Analyze a question | `POST /api/pipeline/project-analysis/stream` | [Analysis screen](<../frontend/app/(app)/projects/[id]/analysis/page.tsx>) receives token, completion, or error events from [pipeline.py](../backend/api/routes/pipeline.py). The backend saves completed analysis and version history. |
| Find and compare papers | `POST /api/pipeline/intent`, `POST /api/pipeline/retrieve` | Intent extraction yields search inputs. [Retrieval](../backend/services/retrieval/retrieval_service.py) gathers papers, deduplicates, ranks, and enriches results. [ResearchEvidence](../frontend/components/ResearchEvidence.tsx) compares the project’s returned fields. |
| Generate a study artifact | For example, `POST /api/agents/plan` or `POST /api/agents/stream/{stage}` | [Agent routes](../backend/api/routes/agents.py) load project inputs, select the provider, invoke an agent, and save the output. |
| Run Auto-Pipeline | `POST /api/pipeline/run-full` | The pipeline orchestrates steps and streams stage status. Some steps share a status message. It can stop when it cannot select an idea, and can report partial failures. |
| Save measured results | `POST /api/agents/upload-results` | The Results editor sends a replacement snapshot so deleted rows and cleared notes stay deleted. Older callers can still merge a patch. |
| Generate, save, or revise a draft | `POST /api/agents/generate-report`, `/save-report`, or `/regenerate-section` | [Manuscript](<../frontend/app/(app)/projects/[id]/report/page.tsx>) calls the writer or saves edits. A revision preview returns proposed prose without replacing the saved draft. |
| Review and export | `GET /api/agents/{id}/preview/pdf`, `/download/pdf`, or `/download/docx` | [Export service](../backend/services/export_service.py) builds the document. Preview rasterizes a requested page of the real PDF. Citation metadata and claim support are separate checks. |
| Start PaperOrchestra | `GET /api/paper-orchestra/status`, `POST /api/paper-orchestra/{id}/run` | `Worker routes` check Docker, model configuration, and ownership, then run the upstream pipeline. Artifacts remain separate from the native editable draft. |
| Open System Monitor | `GET /api/system/stream` | [System routes](../backend/api/routes/system.py) stream telemetry for the backend host. The values describe that host, which may be remote from the browser. |

### Example trace for a draft

1. A user selects a layout and clicks Generate in [the report page](<../frontend/app/(app)/projects/[id]/report/page.tsx>).
2. `agentsAPI.generateReport` sends the project ID and layout to `POST /api/agents/generate-report`.
3. The route checks ownership and loads the selected idea, papers, gaps, plan, intent, and any supplied results.
4. [The writer](../backend/agents/writer/writer_agent.py) produces section text through [the configured model client](../backend/core/llm_client.py). The route adds publication metadata and saves an output with type `report`.
5. Review reads that saved report. `ManuscriptPreflight` asks the backend to render the selected page and format. The exporter supplies both the downloadable PDF and the data for preview.

## File map

| Location | Responsibility |
|---|---|
| [frontend/app](../frontend/app/) | Next.js page and layout entry points. `(app)` is a route group and does not appear in URLs. `[id]` is the project identifier. |
| `researchStages.ts` | Maps six navigation groups to 13 existing project steps. |
| [frontend/components](../frontend/components/) | Shared manuscript format, preflight, paper comparison, chart-related UI, and other presentation components. |
| [api.ts](../frontend/services/api.ts) and [useAuthStore.ts](../frontend/store/useAuthStore.ts) | Browser transport and persisted auth state. Auth failures are retried at most once per protected Axios request after a shared refresh. Sign-in errors stay on the form. |
| [backend/main.py](../backend/main.py) | FastAPI entry point, router registration, CORS, error handling, health, and table initialization. |
| [backend/api/routes](../backend/api/routes/) | Request parsing, ownership checks, coordination, and response formatting. |
| [backend/core](../backend/core/) | Configuration, SQLAlchemy engine and sessions, authentication helpers, provider selection, and extraction utilities. |
| [backend/agents](../backend/agents/) | Task prompts and orchestration for ideas, gaps, planning, writing, review, and more. |
| [backend/services](../backend/services/) | Retrieval, intent/NLP processing, citations, exports, cache, and integrations. |
| [backend/models](../backend/models/) | Users, publication profiles, projects, outputs, paper cache, and usage records. Outputs use JSON so different agents can store different structures. |
| [backend/tests](../backend/tests/) | Regression, API, retrieval, generation-helper, and export tests. |

## Data, operations, and trade-offs

- **Project ownership.** The server checks the authenticated owner on protected project operations. Hiding a page in the browser is navigation UX, not authorization.
- **Generation and evidence.** The retriever fans out to arXiv, Semantic Scholar, OpenAlex, and Papers with Code. It tolerates source failures, deduplicates titles, and ranks candidates using relevance (50%), recency (30%), and citation weight (20%). This is a ranking heuristic. Provider availability and abstract/full-text coverage vary.
- **Storage.** SQLite is convenient locally. PostgreSQL is supported for deployment. Startup creates missing tables, including publication profiles, but table creation is not a versioned migration system.
- **Streaming.** SSE is a server-to-client progress channel. Native long-running requests are tied to the request lifecycle. Durable background jobs and resumable progress would need a separate queue and persisted job state.
- **Document formats.** PDF and DOCX support IEEE-style, journal, and APA-style layout presets. A venue’s official template and reference rules still need final review. The PaperOrchestra worker has its own upstream template and artifacts.
- **Session and secrets.** The browser persists the session locally. Provider keys are handled on the server and stored encrypted for the account. Production hardening should evaluate cookie-based sessions, migration tooling, observable job execution, and failure handling across workers.

## Bugs fixed in the cleanup

| Issue | Change |
|---|---|
| Agent stage SSE used an undefined JSON name. | The route now serializes events with the module it imports. |
| Duplicate manuscript routes shadowed the revision and LaTeX implementations. | Each route has a single handler. |
| Concurrent 401 responses could refresh independently or leave the session store stale. | Protected requests share refresh work, update Zustand, and retry once. Login and registration errors bypass refresh. |
| Analysis streams could keep updating state after leaving the page. | The page cancels the stream on exit and ignores stale project loads. |
| Deleted result metrics and notes came back after reload. | The editor saves a replacement snapshot while the API retains merge behavior for older callers. |
| Results values such as `12 ms` could become `12`. | Only whole numeric inputs are converted to numbers. |

See [workflow regression tests](../backend/tests/test_workflow_regressions.py) for the SSE, route, and results-save checks.
