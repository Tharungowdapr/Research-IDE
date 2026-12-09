'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Brain, ArrowRight, Loader2, AlertCircle, Paperclip, X,
  FileText, Image as ImageIcon, Sparkles, Send, CheckCircle2,
} from 'lucide-react';
import { projectsAPI, pipelineAPI } from '@/services/api';
import AutoPipeline from '@/components/project/AutoPipeline';

export default function ProjectAnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [project, setProject] = useState<any>(null);
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [analysis, setAnalysis] = useState<any>(null);
  const [feedback, setFeedback] = useState('');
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
      } catch (e: any) {
        setError(e.response?.data?.detail || 'Failed to load project');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
    e.target.value = '';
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
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Project analysis failed.');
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
      setFeedback('');
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Failed to refine project analysis.');
    } finally {
      setRefining(false);
    }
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
    return <div className="p-8 flex justify-center"><Loader2 className="animate-spin text-brand-400" /></div>;
  }

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-3 text-sm text-red-400 flex items-center gap-2">
          <AlertCircle size={14} /> {String(error)}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">Project Analysis</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Step 1 of 13 — Describe your project and attach supporting files (PDFs, docs, images, data)
          </p>
        </div>
        {analysis && (
          <button onClick={handleProceedToPapers} className="btn-primary flex items-center gap-2 text-xs">
            Proceed to Papers <ArrowRight size={14} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT: ChatGPT / Claude-style Prompt & File Composer */}
        <div className="space-y-6">
          <div className="card space-y-4">
            <div className="flex items-center gap-2">
              <Brain size={16} className="text-brand-400" />
              <h2 className="font-semibold text-sm text-[var(--text-primary)]">Project Brief & Attachments</h2>
              {analysis && <span className="badge-green ml-auto flex items-center gap-1"><CheckCircle2 size={12} /> Generated</span>}
            </div>

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={7}
              placeholder="Describe your research or software project, goals, constraints, and any context..."
              className="w-full rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] p-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-brand-500"
            />

            {/* Attached files chips */}
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {files.map((f, idx) => (
                  <span
                    key={`${f.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-secondary)] border border-[var(--border-color)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {f.type.startsWith('image/') ? <ImageIcon size={12} className="text-brand-400" /> : <FileText size={12} className="text-brand-400" />}
                    <span className="max-w-[160px] truncate">{f.name}</span>
                    <button onClick={() => removeFile(idx)} className="text-[var(--text-muted)] hover:text-red-400">
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,.gif,.svg"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary flex items-center gap-2 text-xs"
              >
                <Paperclip size={14} /> Attach Files (PDF, Docs, Images)
              </button>

              <button
                onClick={handleAnalyze}
                disabled={analyzing}
                className="btn-primary flex items-center gap-2 text-xs"
              >
                {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {analyzing ? 'Generating Outline...' : 'Generate Project Analysis'}
              </button>
            </div>
          </div>

          <div id="auto-pipeline">
            <AutoPipeline projectId={id} />
          </div>
        </div>

        {/* RIGHT: Generated Project Analysis Outline + Suggest Changes Box */}
        <div className="space-y-6">
          <div className="card space-y-4">
            <h2 className="font-semibold text-sm text-[var(--text-primary)]">Detailed Project Outline</h2>

            {!analysis ? (
              <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                Add your project description or attach files on the left, then click <strong>Generate Project Analysis</strong>.
              </p>
            ) : (
              <div className="space-y-4 text-xs text-[var(--text-primary)]">
                {analysis.domain && (
                  <div>
                    <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Domain</span>
                    <p className="font-medium mt-0.5">{analysis.domain}</p>
                  </div>
                )}

                {analysis.summary && (
                  <div>
                    <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Summary</span>
                    <p className="mt-0.5 leading-relaxed whitespace-pre-wrap">{analysis.summary}</p>
                  </div>
                )}

                {analysis.problem_statement && (
                  <div>
                    <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Problem Statement</span>
                    <p className="mt-0.5 leading-relaxed">{analysis.problem_statement}</p>
                  </div>
                )}

                {Array.isArray(analysis.objectives) && analysis.objectives.length > 0 && (
                  <div>
                    <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Key Objectives</span>
                    <ul className="list-disc list-inside mt-1 space-y-1">
                      {analysis.objectives.map((o: string, i: number) => <li key={i}>{o}</li>)}
                    </ul>
                  </div>
                )}

                {Array.isArray(analysis.methodology_outline) && analysis.methodology_outline.length > 0 && (
                  <div>
                    <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Methodology Outline</span>
                    <div className="mt-1 space-y-2">
                      {analysis.methodology_outline.map((m: any, i: number) => (
                        <div key={i} className="rounded-md bg-[var(--bg-secondary)] p-2.5 border border-[var(--border-color)]">
                          <p className="font-semibold">{m.phase || `Phase ${i + 1}`}</p>
                          <p className="text-[var(--text-muted)] mt-0.5">{m.details}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {Array.isArray(analysis.tech_stack_and_data) && analysis.tech_stack_and_data.length > 0 && (
                  <div>
                    <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Tech Stack & Data</span>
                    <ul className="list-disc list-inside mt-1 space-y-1">
                      {analysis.tech_stack_and_data.map((t: string, i: number) => <li key={i}>{t}</li>)}
                    </ul>
                  </div>
                )}

                {Array.isArray(analysis.deliverables) && analysis.deliverables.length > 0 && (
                  <div>
                    <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Deliverables</span>
                    <ul className="list-disc list-inside mt-1 space-y-1">
                      {analysis.deliverables.map((d: string, i: number) => <li key={i}>{d}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Suggest Changes / Edit Box */}
          {analysis && (
            <div className="card space-y-3">
              <h3 className="font-semibold text-xs text-[var(--text-primary)]">Suggest Changes or Edit Analysis</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleRefine()}
                  placeholder="e.g., Focus more on real-time inference, add a benchmark dataset..."
                  className="flex-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-brand-500"
                />
                <button
                  onClick={handleRefine}
                  disabled={refining || !feedback.trim()}
                  className="btn-primary flex items-center gap-1.5 text-xs px-3"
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
