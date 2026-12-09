'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Brain, ArrowRight, Loader2, AlertCircle, Paperclip, X,
  FileText, Image as ImageIcon, Sparkles, Send, CheckCircle2,
  Copy, Download, History, Lightbulb, UploadCloud,
} from 'lucide-react';
import { projectsAPI, pipelineAPI } from '@/services/api';

const SAMPLE_EXAMPLES = [
  {
    label: 'Crop Yield AI',
    text: 'Build a low-compute crop yield prediction pipeline for smallholder farms in India using Sentinel-2 satellite imagery and weather time-series, targeting <10% RMSE.',
  },
  {
    label: 'Medical Triage',
    text: 'Design a multimodal clinical triage assistant that combines chest X-ray images and patient symptom notes to flag high-risk pneumonia cases for rural clinics.',
  },
  {
    label: 'IoT Anomaly Detection',
    text: 'Create a real-time edge AI anomaly detection system for industrial motor vibration and temperature sensor streams with <50ms inference latency.',
  },
];

function analysisToMarkdown(a: any): string {
  if (!a) return '';
  const lines: string[] = [];
  if (a.domain) lines.push(`**Domain:** ${a.domain}\n`);
  if (a.summary) lines.push(`## Summary\n${a.summary}\n`);
  if (a.problem_statement) lines.push(`## Problem Statement\n${a.problem_statement}\n`);
  if (Array.isArray(a.objectives) && a.objectives.length) {
    lines.push(`## Key Objectives\n${a.objectives.map((o: string) => `- ${o}`).join('\n')}\n`);
  }
  if (Array.isArray(a.methodology_outline) && a.methodology_outline.length) {
    lines.push(
      `## Methodology Outline\n` +
        a.methodology_outline
          .map((m: any, i: number) => `### ${m.phase || `Phase ${i + 1}`}\n${m.details || ''}`)
          .join('\n\n') +
        '\n'
    );
  }
  if (Array.isArray(a.tech_stack_and_data) && a.tech_stack_and_data.length) {
    lines.push(`## Tech Stack & Data\n${a.tech_stack_and_data.map((t: string) => `- ${t}`).join('\n')}\n`);
  }
  if (Array.isArray(a.deliverables) && a.deliverables.length) {
    lines.push(`## Deliverables\n${a.deliverables.map((d: string) => `- ${d}`).join('\n')}\n`);
  }
  if (Array.isArray(a.risks_and_questions) && a.risks_and_questions.length) {
    lines.push(`## Risks & Open Questions\n${a.risks_and_questions.map((r: string) => `- ${r}`).join('\n')}\n`);
  }
  return lines.join('\n');
}

export default function ProjectAnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [project, setProject] = useState<any>(null);
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [activeVersion, setActiveVersion] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [refining, setRefining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const p = await projectsAPI.get(id);
        setProject(p);
        setDescription(p.raw_input || '');
        if (p.outputs?.analysis) setAnalysis(p.outputs.analysis);
        if (p.outputs?.analysis_history?.versions) {
          const vers = p.outputs.analysis_history.versions;
          setHistory(vers);
          if (vers.length > 0) setActiveVersion(vers[vers.length - 1].version);
        }
      } catch (e: any) {
        setError(e.response?.data?.detail || 'Failed to load project');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setFiles((prev) => [...prev, ...Array.from(incoming)]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    addFiles(e.dataTransfer.files);
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAnalyze = async () => {
    if (!description.trim() && files.length === 0) {
      setError('Please enter a project description or attach at least one file.');
      return;
    }
    setAnalyzing(true);
    setError('');
    try {
      const result = await pipelineAPI.projectAnalysis(id, description, files);
      setAnalysis(result.analysis);
      if (result.history) {
        setHistory(result.history);
        setActiveVersion(result.history[result.history.length - 1]?.version ?? null);
      }
    } catch (e: any) {
      setError(e.response?.data?.detail || e.message || 'Project analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRefine = async () => {
    if (!feedback.trim()) return;
    setRefining(true);
    setError('');
    try {
      const result = await pipelineAPI.refineProjectAnalysis(id, feedback);
      setAnalysis(result.analysis);
      if (result.history) {
        setHistory(result.history);
        setActiveVersion(result.history[result.history.length - 1]?.version ?? null);
      }
      setFeedback('');
    } catch (e: any) {
      setError(e.response?.data?.detail || e.message || 'Failed to refine project analysis.');
    } finally {
      setRefining(false);
    }
  };

  const handleCopyMarkdown = () => {
    navigator.clipboard.writeText(analysisToMarkdown(analysis));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([analysisToMarkdown(analysis)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(project?.title || 'project-analysis').replace(/\s+/g, '-').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleProceedToPapers = async () => {
    try {
      await pipelineAPI.extractIntent(id);
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Failed to extract search intent.');
      return;
    }
    try {
      await pipelineAPI.retrievePapers(id, 20);
      router.push(`/projects/${id}/papers`);
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Failed to retrieve papers.');
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex justify-center">
        <Loader2 className="animate-spin text-brand-400" size={24} />
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3 text-sm text-red-400 flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span className="break-words">{String(error)}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-color)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-brand-500/15 px-2 py-0.5 text-[11px] font-medium text-brand-400">
              Step 1 of 13
            </span>
            <h1 className="text-xl font-bold text-[var(--text-primary)] truncate">
              {project?.title || 'Project Analysis'}
            </h1>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Describe your project and attach supporting files to generate a structured research & engineering outline.
          </p>
        </div>

        {analysis && (
          <button onClick={handleProceedToPapers} className="btn-primary flex items-center gap-2 text-xs shrink-0">
            Proceed to Literature <ArrowRight size={14} />
          </button>
        )}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Input & Attachments (5 cols) */}
        <div className="lg:col-span-5 space-y-4 min-w-0">
          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain size={16} className="text-brand-400" />
                <h2 className="font-semibold text-sm text-[var(--text-primary)]">Project Brief</h2>
              </div>
              {analysis && (
                <span className="badge-green flex items-center gap-1 text-[11px]">
                  <CheckCircle2 size={12} /> Generated
                </span>
              )}
            </div>

            {/* Sample Examples */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Lightbulb size={12} className="text-amber-400" />
                <span>Sample templates:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_EXAMPLES.map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => setDescription(ex.text)}
                    className="rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-brand-500 hover:text-[var(--text-primary)] transition"
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={7}
              placeholder="Describe your research or software project, goals, constraints, datasets, and expected outcomes..."
              className="w-full rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] p-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-brand-500 resize-y leading-relaxed"
            />

            {/* Native label-wrapped file input for guaranteed click-to-browse + drag/drop */}
            <label
              htmlFor="project-file-input"
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`block cursor-pointer rounded-lg border border-dashed p-4 text-center transition ${
                dragActive
                  ? 'border-brand-500 bg-brand-500/10'
                  : 'border-[var(--border-color)] bg-[var(--bg-secondary)]/50 hover:border-brand-500/60'
              }`}
            >
              <input
                id="project-file-input"
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,.gif,.svg"
                onChange={handleFileChange}
                className="sr-only"
              />
              <UploadCloud size={18} className="mx-auto text-brand-400 mb-1" />
              <p className="text-xs text-[var(--text-secondary)]">
                Drop files here or <span className="text-brand-400 font-medium underline">browse files</span>
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                Supports PDF, DOCX, TXT, MD, CSV, JSON, PNG, JPG
              </p>
            </label>

            {files.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Attached ({files.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {files.map((f, idx) => (
                    <span
                      key={`${f.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-secondary)] border border-[var(--border-color)] px-2.5 py-1 text-xs text-[var(--text-primary)] max-w-full"
                    >
                      {f.type.startsWith('image/') ? (
                        <ImageIcon size={12} className="text-brand-400 shrink-0" />
                      ) : (
                        <FileText size={12} className="text-brand-400 shrink-0" />
                      )}
                      <span className="truncate max-w-[150px]">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="text-[var(--text-muted)] hover:text-red-400 shrink-0"
                        aria-label={`Remove ${f.name}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analyzing}
              className="btn-primary w-full flex items-center justify-center gap-2 text-xs py-2.5"
            >
              {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {analyzing ? 'Generating Project Analysis...' : 'Generate Project Analysis'}
            </button>
          </div>
        </div>

        {/* RIGHT: Structured Project Outline & Refinement (7 cols) */}
        <div className="lg:col-span-7 space-y-4 min-w-0">
          <div className="card space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
              <h2 className="font-semibold text-sm text-[var(--text-primary)]">Detailed Project Outline</h2>

              {analysis && (
                <div className="flex items-center gap-2">
                  {history.length > 1 && (
                    <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <History size={12} />
                      <select
                        value={activeVersion ?? ''}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          const found = history.find((h) => h.version === v);
                          if (found) {
                            setActiveVersion(v);
                            setAnalysis(found.analysis);
                          }
                        }}
                        className="rounded bg-[var(--bg-secondary)] border border-[var(--border-color)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                      >
                        {history.map((h) => (
                          <option key={h.version} value={h.version}>
                            v{h.version}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="btn-secondary flex items-center gap-1 text-[11px] px-2.5 py-1"
                  >
                    <Copy size={12} /> {copied ? 'Copied' : 'Copy MD'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="btn-secondary flex items-center gap-1 text-[11px] px-2.5 py-1"
                  >
                    <Download size={12} /> Export .md
                  </button>
                </div>
              )}
            </div>

            {!analysis ? (
              <div className="py-16 text-center space-y-2">
                <Paperclip size={28} className="mx-auto text-[var(--text-muted)] opacity-40" />
                <p className="text-sm font-medium text-[var(--text-secondary)]">No Project Analysis Yet</p>
                <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                  Fill in your project brief or pick a sample template on the left, attach any supporting documents, and click <strong>Generate Project Analysis</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-5 text-xs text-[var(--text-primary)] break-words">
                {analysis.domain && (
                  <div className="inline-block rounded-full bg-brand-500/15 border border-brand-500/30 px-3 py-1 text-[11px] font-medium text-brand-400">
                    {analysis.domain}
                  </div>
                )}

                {analysis.summary && (
                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Executive Summary
                    </h3>
                    <p className="leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
                      {analysis.summary}
                    </p>
                  </section>
                )}

                {analysis.problem_statement && (
                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Problem Statement
                    </h3>
                    <p className="leading-relaxed text-[var(--text-secondary)]">{analysis.problem_statement}</p>
                  </section>
                )}

                {Array.isArray(analysis.objectives) && analysis.objectives.length > 0 && (
                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Key Objectives
                    </h3>
                    <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                      {analysis.objectives.map((o: string, i: number) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {Array.isArray(analysis.methodology_outline) && analysis.methodology_outline.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Methodology Outline
                    </h3>
                    <div className="space-y-2">
                      {analysis.methodology_outline.map((m: any, i: number) => (
                        <div
                          key={i}
                          className="rounded-lg bg-[var(--bg-secondary)] p-3 border border-[var(--border-color)]"
                        >
                          <p className="font-semibold text-[var(--text-primary)]">{m.phase || `Phase ${i + 1}`}</p>
                          <p className="text-[var(--text-secondary)] mt-1 leading-relaxed">{m.details}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {Array.isArray(analysis.tech_stack_and_data) && analysis.tech_stack_and_data.length > 0 && (
                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Tech Stack & Data
                    </h3>
                    <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                      {analysis.tech_stack_and_data.map((t: string, i: number) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {Array.isArray(analysis.deliverables) && analysis.deliverables.length > 0 && (
                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Deliverables
                    </h3>
                    <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                      {analysis.deliverables.map((d: string, i: number) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {Array.isArray(analysis.risks_and_questions) && analysis.risks_and_questions.length > 0 && (
                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Risks & Open Questions
                    </h3>
                    <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                      {analysis.risks_and_questions.map((r: string, i: number) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}
          </div>

          {/* Suggest Changes / Edit Box */}
          {analysis && (
            <div className="card space-y-3">
              <h3 className="font-semibold text-xs text-[var(--text-primary)]">
                Suggest Changes or Edit Analysis
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleRefine()}
                  placeholder="e.g., Focus more on real-time inference, add a benchmark dataset..."
                  className="flex-1 min-w-0 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={handleRefine}
                  disabled={refining || !feedback.trim()}
                  className="btn-primary flex items-center gap-1.5 text-xs px-3.5 shrink-0"
                >
                  {refining ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  Update
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
