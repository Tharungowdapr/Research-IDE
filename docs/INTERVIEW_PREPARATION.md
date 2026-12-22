# ResearchIDE interview preparation

> The redesigned stage navigation, publication profile, PDF page preview, and PaperOrchestra worker described here are local integration work. Check the branch you are demonstrating for feature availability.

[README](../README.md) · [Architecture and file map](PROJECT_ARCHITECTURE.md)

## 30-second introduction

ResearchIDE gives researchers one workspace to refine a question, compare papers, plan a study, record results, and review a manuscript draft. Next.js handles the interface, FastAPI runs the research and document-processing APIs, and SQLAlchemy saves each project’s outputs. The strongest demo is a draft with a real source, a missing citation, and a PDF preview that changes when you switch the layout.

## Five-minute demo

| Time | Show | Explain |
|---|---|---|
| 0:00–0:45 | Live Demo and New Project | Name the problem the app solves. Show the research question as the project entry point. |
| 0:45–1:45 | Evidence and the paper comparison | Show two papers, the source link, and an unavailable field. Explain that missing evidence stays visible. |
| 1:45–2:30 | Study and Results | Show the methodology, then enter or open measured results. Explain the difference between planning and observation. |
| 2:30–3:45 | Manuscript and Review | Open a saved draft, show an unresolved citation, and switch between PDF layout presets. |
| 3:45–5:00 | Swagger, one file, one test | Trace a request to its router and saved output. Explain one real bug you fixed and one remaining trade-off. |

Use a saved sample project if a model or scholarly API is unavailable. Label sample data as such. Show optional PaperOrchestra generation only when its worker and provider are configured.

## Product and decisions

1. **What problem does ResearchIDE solve?** It keeps the research question, evidence, methods, results, and draft attached to the same project so researchers can resume and inspect how a draft was built.
2. **Who is it for?** Students and researchers who need a guided workflow for literature review, study preparation, and drafting.
3. **How is it different from a general chatbot?** The app stores structured outputs, links them to projects, and gives users explicit screens to compare papers, record findings, and review drafts.
4. **Why are there six stages and 13 steps?** Six categories make navigation manageable. The 13 step routes preserve specific tasks, including objectives, data planning, code, experiments, and writing.
5. **What works without an LLM?** Account and project management, manual manuscript editing, documented citation checks, and exports from a saved draft. AI generation requires a working provider.
6. **What are the two drafting paths?** The native writer uses project context and produces an editable draft. The optional PaperOrchestra worker starts from notes and experiment logs and produces separate PDF and LaTeX artifacts.
7. **What did you personally contribute?** Name a change you can show, the bug or requirement behind it, and how you tested it. Avoid claiming modules you did not work on.
8. **What would you improve next?** Choose one bottleneck you observed. For example, use durable jobs so long runs can resume after the browser disconnects.

## Frontend, API, and database

9. **Why Next.js and FastAPI?** Next.js handles routing and the browser UI. FastAPI provides typed API contracts, dependency injection, Swagger, and direct access to Python research libraries.
10. **Where does a browser request start?** In a page handler or effect. It calls a function in `frontend/services/api.ts`, which sends the request to the configured backend origin.
11. **Trace Create Project.** The form calls `projectsAPI.create`. FastAPI validates the body and user, creates an owned row, and returns its ID. The browser navigates to analysis.
12. **Trace PDF preview.** Review loads the saved report, asks for a layout and page number, and renders the page generated from the same PDF exporter used for download.
13. **What is the role of Zustand?** It holds the signed-in user and tokens across pages. Project outputs live in the database.
14. **What happens when an access token expires?** Protected Axios calls share a refresh for the active session and retry once. Login and register errors are displayed directly on their forms.
15. **How do you prevent a user from loading someone else’s project?** Protected backend routes check the authenticated owner. Knowing a project URL or hiding links in the UI is irrelevant to that check.
16. **What do 401 and 404 mean in this app?** A 401 indicates missing or invalid authentication. An ownership-filtered lookup can return 404 when a project is unavailable to that user.
17. **What does CORS do?** It determines which browser origins can read the backend’s responses. Backend authentication still controls access.
18. **How is data modeled?** Users own projects. A project has typed outputs such as papers, plan, measured results, and report. Paper cache, usage records, and publication profile have their own models.
19. **Why JSON for outputs?** Agents return different structures and change independently. JSON keeps iteration simple. Stronger database validation or frequent cross-project analytics might justify normalized tables.
20. **How do SQLite and PostgreSQL differ in this project?** SQLite supports local development with a file. PostgreSQL supports a separate deployment database. Startup creates missing tables, so existing schema changes need a real migration strategy.
21. **What is SSE? Why use it?** It is a one-way HTTP event stream. It fits token delivery and stage progress. The client can initiate a POST and receive events throughout that request.
22. **What happens if analysis ends unexpectedly?** The client reports an incomplete stream or network error, cancels work on navigation, and avoids treating partial tokens as a saved result.
23. **What is the API contract for result edits?** The editor sends a replacement snapshot to reflect deleted fields. The endpoint still accepts merge updates for other clients.

## Research, NLP, and models

24. **What does intent extraction return?** Structured terms and candidate queries that turn a research description into inputs the retrieval service can use.
25. **What does NLP contribute beyond prompting?** It helps derive keywords, entities, and query terms. The analyzer can use optional NLP components and has fallback logic when they are unavailable.
26. **Where are papers retrieved from?** The retrieval service includes arXiv, Semantic Scholar, OpenAlex, and Papers with Code connectors. The app can still use results from responsive providers when another source fails.
27. **How are papers ranked?** The current heuristic combines relevance at 50%, recency at 30%, and citation weight at 20%. It helps order candidates and does not establish quality or truth.
28. **How are duplicates handled?** The service normalizes titles and deduplicates results before ranking. DOI-based identity and better fuzzy matching could strengthen this.
29. **What if full text is missing?** Keep the available metadata and abstract, show the limitation, and provide a source link. Do not infer missing methodology or findings.
30. **What is the difference between gap and idea generation?** A gap describes a limitation or unanswered question in the available evidence. An idea proposes a study to address it.
31. **How are model providers selected?** Account preferences and available provider configuration determine the adapter used by the backend model client. Settings can test a connection without generating a whole report.
32. **How do you manage API keys?** Keys are set in Settings or configured server-side, encrypted when stored per account, and used by the backend provider client. Example configuration files carry no secrets.
33. **How do you distinguish an experiment plan from a result?** Plans describe intended methods and metrics. The Results step stores user-supplied measurements, and the writer is instructed to report only supplied results.
34. **Does a DOI match prove a claim is supported?** A DOI match identifies source metadata. A human must still read the source or supporting passage and judge the claim.
35. **How would you measure retrieval and draft quality?** Use a benchmark of labeled relevant papers for retrieval, then evaluate citation validity, claim support, factual preservation, and editing time on held-out drafts.
36. **What is a realistic limit of the current guardrails?** A model can still produce unsupported statements or malformed output. Draft labels, source links, citation checks, and preflight support review.

## Exports, testing, and deployment

37. **Which formats are supported?** PDF and DOCX offer IEEE-style, journal, and APA-style presets. Markdown and LaTeX source are also available. Presets need review against a venue’s current template.
38. **How are figures and equations handled?** Supported image uploads carry captions and optional credit. Exporters render figures and format supported math rather than showing raw markup. A generated workflow diagram is conceptual.
39. **What does PaperOrchestra need?** A working Linux Docker engine, the worker image, valid model configuration, and an artifact directory. It does not update the editable manuscript in place.
40. **What does System Monitor measure?** CPU, memory, disk, network, and related metrics from the backend host. The energy and health values include estimates.
41. **Give an example of a bug you fixed.** Stage streaming used a wrong JSON module name. A regression test consumes the response body and asserts it contains a status event followed by a result.
42. **How did you test results deletion?** A focused regression checks replacement keeps the submitted values and drops deleted fields, while the merge mode still preserves existing keys.
43. **How would you debug a slow or broken request?** Reproduce the action, inspect the browser Network request and response, find the router in Swagger or source, and correlate backend logs with its database and provider calls.
44. **How is the app deployed?** The documented frontend is on Vercel and the API is on Render. Environment values connect the frontend, database, and providers. The deployed revision can differ from a local checkout.
45. **What would you change at scale?** Add durable jobs and progress state, introduce versioned migrations, add provider timeouts and tracing, and measure bottlenecks before adding workers or caches.
46. **What does your CI guarantee?** It installs dependencies, runs backend tests, and builds the frontend. Live provider availability and human assessment of manuscript claims need separate checks.
47. **What should you say if a demo feature fails?** Identify whether it is a session, configuration, network, data, or model problem. Show the saved fixture and explain what the failed check verifies.
