import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
from uuid import UUID, uuid4
from zipfile import ZIP_DEFLATED, ZipFile

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from api.routes.agents import _get_project
from core.config import settings
from core.database import get_db
from core.security import decrypt_api_key, get_current_user
from models.user import User

router = APIRouter()
MAX_ARTIFACT_BYTES = 40 * 1024 * 1024
PROVIDER_VARIABLES = (
    "GEMINI_API_KEY", "SEMANTIC_SCHOLAR_API_KEY",
)
_worker_lock = Lock()


class ManuscriptInput(BaseModel):
    idea: str = Field(min_length=1, max_length=40000)
    experiment_log: str = Field(min_length=1, max_length=80000)


def _gemini_key(user: User) -> str:
    stored = (user.llm_api_keys or {}).get("gemini")
    return (decrypt_api_key(stored) if stored else "") or os.getenv("GEMINI_API_KEY") or settings.GEMINI_API_KEY


def _settings_problem(key: str):
    if not os.getenv("PAPER_ORCHESTRA_ARTIFACTS_DIR"):
        return "Set PAPER_ORCHESTRA_ARTIFACTS_DIR to enable the PaperOrchestra worker."
    if not shutil.which("docker"):
        return "Install and start Docker to run the PaperOrchestra worker."
    try:
        subprocess.run(["docker", "info", "--format", "{{.ServerVersion}}"], check=True, timeout=8, capture_output=True)
    except (OSError, subprocess.SubprocessError):
        return "Start Docker Desktop with the Linux engine enabled, then check the worker again."
    if not key:
        return "Save a Gemini key in AI providers or configure GEMINI_API_KEY in the backend."
    try:
        subprocess.run(
            ["docker", "image", "inspect", os.getenv("PAPER_ORCHESTRA_IMAGE", "researchide-paperorchestra:local")],
            check=True, timeout=8, capture_output=True,
        )
    except (OSError, subprocess.SubprocessError):
        return "Build the PaperOrchestra worker image before generating a draft."
    return None


def _artifact_dir(project_id, run_id):
    return Path(os.environ["PAPER_ORCHESTRA_ARTIFACTS_DIR"]).resolve() / str(project_id) / str(run_id)


def _run_pipeline(project_id, inputs, gemini_key):
    run_id = uuid4()
    container_name = f"researchide-orchestra-{run_id.hex}"
    output_dir = _artifact_dir(project_id, run_id)
    with TemporaryDirectory(prefix="researchide-orchestra-") as directory:
        work = Path(directory).resolve()
        sources = work / "materials"
        sources.mkdir()
        (sources / "idea_sparse.md").write_text(inputs.idea, encoding="utf-8")
        (sources / "experimental_log.md").write_text(inputs.experiment_log, encoding="utf-8")
        model = os.getenv("PAPER_ORCHESTRA_MODEL", "gemini-3.1-pro-preview")
        command = [
            "docker", "run", "--rm", "--name", container_name, "--read-only",
            "--cap-drop=ALL", "--security-opt=no-new-privileges", "--pids-limit=256",
            "--tmpfs", "/tmp:rw,size=2g", "--mount", f"type=bind,source={work},target=/run-data",
        ]
        worker_env = {**os.environ, "GEMINI_API_KEY": gemini_key}
        for key in PROVIDER_VARIABLES:
            if worker_env.get(key):
                command.extend(("--env", key))
        command.extend((
            os.getenv("PAPER_ORCHESTRA_IMAGE", "researchide-paperorchestra:local"),
            "--raw_materials_dir", "/run-data/materials",
            "--latex_template_dir", "/opt/paper-orchestra/templates/cvpr2025",
            "--output_dir", "/run-data/output",
            "--writer_model_name", model, "--reflection_model_name", model,
            "--plotting_model_name", model, "--use_plotting", "true",
        ))
        try:
            subprocess.run(command, check=True, timeout=2700, env=worker_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except subprocess.TimeoutExpired as exc:
            subprocess.run(["docker", "rm", "-f", container_name], timeout=30, check=False, capture_output=True)
            raise HTTPException(504, "PaperOrchestra exceeded the 45-minute run limit.") from exc
        except (OSError, subprocess.CalledProcessError) as exc:
            raise HTTPException(502, "PaperOrchestra failed. Check the worker image, Docker, and model configuration.") from exc

        result = work / "output"
        pdf = result / "final_paper.pdf"
        refinement = result / "content_refinement_workdir"
        tex = refinement / "final_refined_paper.tex"
        if not pdf.is_file() or not tex.is_file():
            raise HTTPException(502, "PaperOrchestra did not produce both a final PDF and LaTeX draft.")
        files = [pdf, tex]
        files.extend(
            entry for entry in refinement.rglob("*")
            if entry.is_file() and entry.suffix.lower() in {".bib", ".bst", ".cls", ".sty", ".png", ".jpg", ".jpeg", ".pdf"}
        )
        if any(not entry.resolve().is_relative_to(result) for entry in files):
            raise HTTPException(502, "PaperOrchestra produced an invalid artifact path.")
        if sum(entry.stat().st_size for entry in files) > MAX_ARTIFACT_BYTES:
            raise HTTPException(502, "PaperOrchestra artifacts exceed the 40 MB export limit.")

        output_dir.mkdir(parents=True, exist_ok=False)
        shutil.copyfile(pdf, output_dir / "manuscript.pdf")
        with ZipFile(output_dir / "latex.zip", "w", ZIP_DEFLATED) as archive:
            archive.write(tex, "final_refined_paper.tex")
            for entry in files[2:]:
                archive.write(entry, entry.relative_to(refinement))
    return {"run_id": str(run_id), "model": model}


@router.get("/status")
def status(user: User = Depends(get_current_user)):
    reason = _settings_problem(_gemini_key(user))
    return {"configured": reason is None, "reason": reason}


@router.post("/{project_id}/run")
async def run(
    project_id: UUID,
    body: ManuscriptInput,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _get_project(str(project_id), user.id, db)
    if not body.idea.strip() or not body.experiment_log.strip():
        raise HTTPException(422, "Add research notes and an experiment log before running.")
    key = _gemini_key(user)
    reason = await run_in_threadpool(_settings_problem, key)
    if reason:
        raise HTTPException(503, reason)
    if not _worker_lock.acquire(blocking=False):
        raise HTTPException(409, "A PaperOrchestra run is already in progress on this worker.")
    try:
        return await run_in_threadpool(_run_pipeline, project_id, body, key)
    finally:
        _worker_lock.release()


@router.get("/{project_id}/{run_id}/{artifact}")
def download(
    project_id: UUID,
    run_id: UUID,
    artifact: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _get_project(str(project_id), user.id, db)
    if artifact not in {"manuscript.pdf", "latex.zip"} or not os.getenv("PAPER_ORCHESTRA_ARTIFACTS_DIR"):
        raise HTTPException(404, "Artifact not found.")
    path = _artifact_dir(project_id, run_id) / artifact
    if not path.is_file():
        raise HTTPException(404, "Artifact not found.")
    return FileResponse(path, filename=artifact)
