'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Brain, ArrowRight, Loader2, AlertCircle, Sparkles, Send,
  CheckCircle2, Copy, Download, History, RefreshCw,
} from 'lucide-react';
import { projectsAPI, pipelineAPI } from '@/services/api';

function normalizeAnalysis(raw: any): any {
  if (!raw) return null;
  if (typeof raw === 'object' && typeof raw.summary === 'string' && raw.summary.trim().startsWith('{')) {
    const s = raw.summary.trim();
    for (const suffix of ['', '}', ']}', '"]}']) {
      try {
        const parsed = JSON.parse(s + suffix);
        if (parsed && typeof parsed === 'object') {
          return { ...raw, ...parsed };
        }
      } catch {}
    }
  }
  return raw;
}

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
  const stopAnalysis = useRef<(() => void) | null>(null);

  const [project, setProject] = useState<any>(null);
  const [description, setDescription] = useState('');
  const [analysis, setAnalysis] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [activeVersion, setActiveVersion] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [refining, setRefining] = useState(false);
  const [error, setError] = useState('');

  const runAnalysis = useCallback((desc: string) => {
    stopAnalysis.current?.();
    setAnalyzing(true);
    setStreamText('');
    setError('');
    stopAnalysis.current = pipelineAPI.streamProjectAnalysis(
      id,
      desc,
      (chunk) => setStreamText((prev) => prev + chunk),
      (data) => {
        setAnalysis(normalizeAnalysis(data.analysis));
        if (data.history) {
          setHistory(data.history);
          setActiveVersion(data.history[data.history.length - 1]?.version ?? null);
        }
        setAnalyzing(false);
      },
      (err) => {
        setError(err || 'Project analysis failed.');
        setAnalyzing(false);
      }
    );
  }, [id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAnalyzing(false);
    setAnalysis(null);
    setHistory([]);
    setActiveVersion(null);
    setError('');
    (async () => {
      try {
        const p = await projectsAPI.get(id);
        if (!active) return;
        setProject(p);
        const initialDesc = p.input_text || p.raw_input || '';
        setDescription(initialDesc);
        if (p.outputs?.analysis) {
          setAnalysis(normalizeAnalysis(p.outputs.analysis));
          if (p.outputs?.analysis_history?.versions) {
            const vers = p.outputs.analysis_history.versions;
            setHistory(vers);
            if (vers.length > 0) setActiveVersion(vers[vers.length - 1].version);
          }
        } else if (initialDesc) {
          runAnalysis(initialDesc);
        }
      } catch (e: any) {
        if (active) setError(e.response?.data?.detail || 'Failed to load project');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; stopAnalysis.current?.(); };
  }, [id, runAnalysis]);

  const handleRefine = async () => {
    if (!feedback.trim()) return;
    setRefining(true);
    setError('');
    try {
      const result = await pipelineAPI.refineProjectAnalysis(id, feedback);
      setAnalysis(normalizeAnalysis(result.analysis));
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
    <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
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
            Structured research & engineering outline generated from your project brief and uploaded files.
          </p>
        </div>

        {analysis && (
          <button onClick={handleProceedToPapers} className="btn-primary flex items-center gap-2 text-xs shrink-0">
            Proceed to Literature <ArrowRight size={14} />
          </button>
        )}
      </div>

      {/* 1. Project Brief (Top) */}
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Brain size={16} className="text-brand-400" />
            <h2 className="font-semibold text-sm text-[var(--text-primary)]">Project Brief</h2>
          </div>
          {analysis && (
            <span className="badge-green flex items-center gap-1 text-[11px]">
              <CheckCircle2 size={12} /> Analyzed
            </span>
          )}
        </div>

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] p-3 text-xs text-[var(--text-primary)] focus:outline-none focus:border-brand-500 resize-y leading-relaxed"
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => runAnalysis(description)}
            disabled={analyzing || !description.trim()}
            className="btn-secondary flex items-center gap-1.5 text-xs px-3 py-1.5"
          >
            {analyzing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            {analyzing ? 'Analyzing...' : analysis ? 'Re-analyze Project' : 'Run Analysis'}
          </button>
        </div>
      </div>

      {/* 2. Detailed Project Outline (Below) */}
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

        {analyzing ? (
          <div className="py-8 space-y-3">
            <div className="flex items-center gap-2 text-brand-400">
              <Loader2 size={16} className="animate-spin" />
              <p className="text-xs font-medium text-[var(--text-primary)]">
                Streaming Project Analysis...
              </p>
            </div>
            {streamText && (
              <pre className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] p-3 text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-72 overflow-y-auto font-mono">
                {streamText}
              </pre>
            )}
          </div>
        ) : !analysis ? (
          <div className="py-12 text-center space-y-2">
            <Sparkles size={24} className="mx-auto text-[var(--text-muted)] opacity-40" />
            <p className="text-xs text-[var(--text-muted)]">
              Click <strong>Run Analysis</strong> above to generate your Project Analysis.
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

      {/* 3. Suggest Changes / Edit Box (Bottom) */}
      {analysis && !analyzing && (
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
  );
}
