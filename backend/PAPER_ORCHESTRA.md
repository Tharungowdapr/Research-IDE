# PaperOrchestra worker

The Manuscript workspace has a **Draft with PaperOrchestra** panel. It sends the research notes and experiment log to the official pinned upstream pipeline, with plotting enabled and the bundled CVPR template. The worker produces a draft PDF and a LaTeX source archive. These are separate artifacts from the editable ResearchIDE report.

## Local setup

1. Start Docker Desktop with Linux containers enabled.
2. From the repository root, build the pinned worker image.

   ```powershell
   docker build -f backend/paper_orchestra.Dockerfile -t researchide-paperorchestra:local backend
   ```

3. Configure the backend process environment with a private absolute `PAPER_ORCHESTRA_ARTIFACTS_DIR` and a valid `GEMINI_API_KEY`. Use a secret manager or your shell's existing secret injection mechanism. If available, provide `SEMANTIC_SCHOLAR_API_KEY` for literature retrieval. `PAPER_ORCHESTRA_MODEL` overrides the upstream default Gemini model used for writing, plotting, and reflection. The upstream image-generation stage uses its own default model.
4. Start the backend and frontend. Sign in, open a project, navigate to **Paper Writing**, and expand **Draft with PaperOrchestra**. Enter the notes and experiment log, then select **Generate manuscript draft**.
5. Keep the page open during the run, then download the draft PDF and source archive. The worker permits one run per backend process and times out after 45 minutes. Serve the route through a proxy that supports the same request duration if using one.

The worker sends research materials to the configured model provider. Use only material authorized for that provider. The Docker worker runs with a read-only root filesystem and receives a dedicated per-run directory. Provider credentials are passed through its environment. Treat the worker host and its credentials as dedicated to this workload.
