'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Lightbulb, ArrowRight, Loader2, Sparkles, UploadCloud,
  Paperclip, FileText, Image as ImageIcon, X,
} from 'lucide-react';
import { projectsAPI, pipelineAPI } from '@/services/api';
import ReferenceArtwork from '@/components/ReferenceArtwork';

const EXAMPLES = [
  'Crop yield prediction in India using satellite imagery with low compute requirements',
  'Multilingual sentiment analysis for low-resource African languages',
  'Real-time anomaly detection in industrial IoT sensor data using edge AI',
  'Medical image segmentation for rural clinics with limited GPU resources',
];

export default function NewProjectPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [inputText, setInputText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    setError('');
    setLoading(true);
    try {
      const project = await projectsAPI.create({
        title: title.trim() || inputText.slice(0, 60) + (inputText.length > 60 ? '...' : ''),
        input_text: inputText.trim(),
      });
      if (files.length > 0) {
        await pipelineAPI.uploadProjectFiles(project.id, files);
      }
      router.push(`/projects/${project.id}/analysis`);
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Failed to create project');
      setLoading(false);
    }
  };

  return (
    <div className="workspace-content max-w-6xl mx-auto">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600/20">
            <Sparkles size={18} className="text-brand-400" />
          </div>
          <h1 className="workspace-title">New Research Project</h1>
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          Define the question you want to investigate. Add supporting files if you already have them.
        </p>
      </div>

      <div className="project-start-spread">
      <form onSubmit={handleSubmit} className="project-form space-y-5">
        {error && (
          <div className="settings-notice text-sm" role="alert">
            {error}
          </div>
        )}

        <section>
          <label htmlFor="project-title" className="block font-semibold mb-1.5">
            Project Title <span className="text-[var(--text-muted)]">(optional — auto-generated if empty)</span>
          </label>
          <input
            id="project-title"
            type="text"
            className="input"
            placeholder="e.g. Crop Yield Prediction with Satellite Data"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </section>

        <section className="space-y-3">
          <div>
            <label htmlFor="research-question" className="block font-semibold mb-1.5">
              Research problem or question <span className="text-sm font-normal">(required)</span>
            </label>
            <textarea
              id="research-question"
              className="input min-h-[160px] resize-y font-sans text-sm leading-relaxed"
              placeholder="How does tree shade affect midday temperature across comparable city blocks?"
              aria-describedby="research-question-help"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              required
              autoFocus
            />
            <div className="flex justify-between mt-1.5">
              <span id="research-question-help" className="text-xs text-[var(--text-secondary)]">Include what you want to learn, the setting, and any known constraints. Use at least 20 characters.</span>
              <span className="shrink-0 pl-2 text-xs text-[var(--text-secondary)]">
                {inputText.length} characters
              </span>
            </div>
          </div>

          {/* File Attachments (Drop + Direct Select Button) */}
          <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <Paperclip size={13} className="text-brand-400" />
                Supporting Files <span className="text-[var(--text-muted)]">(optional)</span>
              </label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"
              >
                <UploadCloud size={13} /> Select Files
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,.gif,.svg"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-lg border border-dashed p-4 text-center transition ${
                dragActive
                  ? 'border-brand-500 bg-brand-500/10'
                  : 'border-[var(--border)] bg-[var(--bg-secondary)]/40 hover:border-brand-500/50'
              }`}
            >
              <p className="text-xs text-[var(--text-secondary)]">
                Drag & drop files here, or click <span className="text-brand-400 font-medium">Select Files</span>
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                PDF, DOCX, TXT, MD, CSV, JSON, PNG, JPG
              </p>
            </div>

            {files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {files.map((f, idx) => (
                  <span
                    key={`${f.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-secondary)] border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {f.type.startsWith('image/') ? (
                      <ImageIcon size={12} className="text-brand-400 shrink-0" />
                    ) : (
                      <FileText size={12} className="text-brand-400 shrink-0" />
                    )}
                    <span className="truncate max-w-[180px]">{f.name}</span>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="text-[var(--text-muted)] hover:text-red-400"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Examples */}
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)] mb-2 flex items-center gap-1">
            <Lightbulb size={12} className="text-yellow-400" /> Example prompts
          </p>
          <div className="grid gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setInputText(ex)}
                className="btn-ghost justify-start text-left"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || inputText.trim().length < 20}
          className="btn-primary w-full justify-center py-3 text-sm"
        >
          {loading ? (
            <><Loader2 size={16} className="animate-spin" /> Creating project...</>
          ) : (
            <>Create project <ArrowRight size={16} /></>
          )}
        </button>
      </form>
      <aside className="project-start-aside">
        <ReferenceArtwork variant="layers" />
        <h2 className="mt-4 text-xl font-semibold">Start with a question</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Add the population, setting, and constraints you already know. You can refine the scope in Question analysis.</p>
      </aside>
      </div>
    </div>
  );
}
