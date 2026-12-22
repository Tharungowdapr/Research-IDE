"""
Writer Agent — IEEE-format Research Paper Generation
Generates a complete IEEE-format research paper with proper citations.
"""

import json
import re
from typing import Dict, List
from core.llm_client import LLMClient


async def run_report_generation(
    idea: Dict,
    papers: List[Dict],
    gaps: List[Dict],
    plan: Dict,
    intent: Dict,
    llm: LLMClient,
) -> Dict:
    """Generate an IEEE-format research paper."""
    domain = ", ".join(intent.get("domain", ["AI/ML"]))
    related = _format_papers_for_prompt(papers[:10])[:3000]
    gap_titles = [g.get("title", "") for g in gaps[:3]]

    try:
        llm.max_tokens = 1500
        title = idea.get("title", "Research Project")
        base_ctx = (
            f"Paper Title: {title}\n"
            f"Domain: {domain}\n"
            f"Idea: {idea.get('description', '')[:800]}\n"
            f"Approach: {idea.get('approach', '')[:600]}\n"
            f"Novelty: {idea.get('novelty', '')[:400]}\n"
            f"Gaps: {', '.join(gap_titles) or 'identified gaps'}\n"
            f"Plan: {plan.get('overview', '')[:600]}\n"
        )

        # 1. Abstract
        abstract = await llm.complete(
            f"{base_ctx}\nWrite a rigorous 200-word academic Abstract for this IEEE paper. Return only the abstract text.",
            system="You are an expert academic researcher. Write concise, publication-ready prose.",
            json_mode=False,
        )

        # 2. Multi-part section generation (keeps each call well under 8000 TPM while producing 4+ pages)
        section_specs = [
            ("1. Introduction", "Write a detailed Introduction (500-700 words) covering motivation, problem statement, research gaps, and key contributions. Cite relevant papers as [1], [2], etc.\n\nRelated Papers:\n" + related[:1800]),
            ("2. Related Work", "Write a comprehensive Related Work section (500-700 words) comparing prior approaches, their limitations, and how this work differs. Cite papers as [1], [2], etc.\n\nRelated Papers:\n" + related[:2500]),
            ("3. Methodology", "Write a thorough Methodology section (600-800 words) detailing system architecture, algorithms, mathematical/technical formulation, and workflow."),
            ("4. Experimental Setup & Results", "Write a detailed Experimental Setup & Evaluation section (500-700 words) covering datasets, baselines, evaluation metrics, ablation studies, and expected/observed results."),
            ("5. Discussion & Limitations", "Write a critical Discussion & Limitations section (400-500 words) analyzing trade-offs, failure modes, threats to validity, and practical implications."),
            ("6. Conclusion & Future Work", "Write a strong Conclusion & Future Work section (300-400 words) summarizing contributions and concrete next steps."),
        ]

        sections = []
        for heading, instruction in section_specs:
            content = await llm.complete(
                f"{base_ctx}\nSection: {heading}\n{instruction}\n\nReturn only the section prose (no heading).",
                system="You are an expert IEEE researcher. Write detailed, rigorous academic prose.",
                json_mode=False,
            )
            sections.append({"heading": heading, "content": content.strip()})

        result = {
            "title": title,
            "abstract": abstract.strip(),
            "sections": sections,
            "references": [],
        }
        result = _postprocess_citations(result, papers)
        return result
    except Exception as e:
        raise ValueError(f"Report generation failed: {e}") from e


def _format_papers_for_prompt(papers: List[Dict]) -> str:
    """Format papers for the LLM prompt with reference numbers."""
    lines = []
    for i, p in enumerate(papers, 1):
        authors = ", ".join(p.get("authors", ["Unknown"])[:3])
        title = p.get("title", "Untitled")
        year = p.get("year", "N/A")
        venue = p.get("source", "")
        lines.append(f"[{i}] {authors} ({year}). \"{title}\". {venue}.")
    return "\n".join(lines)


def _postprocess_citations(report: Dict, papers: List[Dict]) -> Dict:
    """Validate and fix citations in the report."""
    refs = report.get("references", [])

    # Build set of valid reference ids
    valid_ids = {r.get("id") for r in refs if isinstance(r, dict) and "id" in r}

    # If references array is empty, auto-build from papers
    if not refs:
        refs = []
        for i, paper in enumerate(papers[:15], 1):
            refs.append({
                "id": i,
                "authors": ", ".join(paper.get("authors", ["Unknown"])[:3]),
                "title": paper.get("title", ""),
                "venue": paper.get("source", ""),
                "year": paper.get("year", ""),
            })
        report["references"] = refs
        valid_ids = {r["id"] for r in refs}

    # Scan all section content and validate [N] references
    for section in report.get("sections", []):
        content = section.get("content", "")
        # Find all [N] patterns
        citation_pattern = re.compile(r'\[(\d+)\]')
        matches = citation_pattern.findall(content)
        for match in matches:
            ref_id = int(match)
            if ref_id not in valid_ids:
                # Remove invalid citation
                content = content.replace(f"[{match}]", "")
        section["content"] = content

    # Ensure sections have proper id fields
    section_ids = ["introduction", "related_work", "research_gap", "methodology",
                   "experimental_setup", "results", "discussion", "conclusion", "future_work"]
    for i, section in enumerate(report.get("sections", [])):
        if "id" not in section and i < len(section_ids):
            section["id"] = section_ids[i]

    # Ensure acknowledgements exists
    if "acknowledgements" not in report:
        report["acknowledgements"] = "The authors would like to thank the research community for their valuable contributions."

    # Ensure affiliations and emails exist
    authors = report.get("authors", ["Author"])
    if "affiliations" not in report or not report["affiliations"]:
        report["affiliations"] = ["Department of Computer Science, University, City, Country"]
    if "emails" not in report or not report["emails"]:
        report["emails"] = ["author@university.edu"]

    return report



def _parse_json(raw: str) -> Dict:
    """Parse JSON from LLM response."""
    clean = re.sub(r"```(?:json)?\s*", "", raw).strip().rstrip("`").strip()
    s, e = clean.find("{"), clean.rfind("}") + 1
    return json.loads(clean[s:e]) if s != -1 and e > s else {}
