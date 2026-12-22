# ResearchIDE

ResearchIDE is a research workspace for turning a question into a reviewable manuscript draft. It brings literature discovery, study design, experiment records, citation checks, and export into one project.

[Live app](https://research-ide-frontend.vercel.app/) · [Live API docs](https://research-ide-backend.onrender.com/api/docs) · [GitHub repository](https://github.com/Tharungowdapr/Research-IDE)

## Research workflow

The table describes the workflow design, including the local redesign. The deployed version may group steps differently.

| Stage | What you do |
|---|---|
| Question | Define the problem and review the extracted scope and search terms. |
| Evidence | Retrieve papers, compare evidence, identify gaps, and choose an idea. |
| Study | Set objectives, plan methods and data, prepare implementation, and design experiments. |
| Results | Record measured results and interpret them against your plan. |
| Manuscript | Write from existing notes or generate a draft. Add figures and choose a paper layout. |
| Review | Check missing citations and empty sections, preview the actual PDF, and export a draft. |

The six stages group 13 research steps. **PaperOrchestra** is an optional manuscript workflow with its own local worker. See [upstream project](https://github.com/google-research/paper-orchestra).

## Run locally

Use **Python 3.12** and **Node.js 22**. The commands below use PowerShell and assume a terminal at the repository root.

### Backend

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(64)); print(secrets.token_hex(16))"
```

Set `SECRET_KEY` and `ENCRYPTION_KEY` in `backend/.env` using the generated values, in that order. Set `DEBUG=true` for local development. Keep the two keys stable between restarts and out of version control. The default database is SQLite.

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

### Frontend

Open a second terminal at the repository root.

```powershell
cd frontend
Copy-Item .env.local.example .env.local
npm ci
npm run dev
```

Open [the local app](http://localhost:3000/), or inspect [Swagger](http://localhost:8000/api/docs) and the [health endpoint](http://localhost:8000/api/health). Sign up and configure a model in **Settings → AI providers** if you want to run generation. Project management and manual drafting can be demonstrated without a model key.

## Verify changes

| Check | Command |
|---|---|
| Frontend lint | `cd frontend` and `npm run lint` |
| Production frontend build | `cd frontend` and `npm run build` |
| Backend tests | `cd backend`, set `$env:TESTING='1'`, then run `.\.venv\Scripts\python.exe -m pytest -q` |

See [CI](.github/workflows/ci.yml), [Docker Compose](docker-compose.yml), and [contributing](CONTRIBUTING.md) for additional development workflows.

## Documentation

| Guide | Covers |
|---|---|
| [Interview preparation](docs/INTERVIEW_PREPARATION.md) | Demo order, likely questions, sample answers, and trade-offs |
| [Architecture and request flow](docs/PROJECT_ARCHITECTURE.md) | Frontend event to API request, backend processing, storage, and file purposes |
| [PaperOrchestra upstream](https://github.com/google-research/paper-orchestra) | Research pipeline and model configuration |
| [Earlier architecture notes](architecture.md) and [viva notes](viva-qa.md) | Prior design context and additional background |
| [Changelog](CHANGELOG.md) | Project history |

Generated text, citations, and research claims require review against the underlying evidence. See [LICENSE](LICENSE).
