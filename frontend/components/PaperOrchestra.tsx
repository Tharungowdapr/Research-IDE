'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { orchestraAPI } from '@/services/api';
import ReferenceArtwork from '@/components/ReferenceArtwork';

const stages = [
  ['Outline', 'Paper structure and key sections'],
  ['Literature', 'Find, read, and organize sources'],
  ['Figures', 'Prepare maps, charts, and tables'],
  ['Writing', 'Draft sections from notes and results'],
  ['Refine', 'Improve clarity, claims, and style'],
];

export default function PaperOrchestra({ projectId, initialNotes, projectTitle }: {
  projectId: string;
  initialNotes: string;
  projectTitle: string;
}) {
  const [idea, setIdea] = useState(initialNotes);
  const [log, setLog] = useState('');
  const [status, setStatus] = useState<{ configured: boolean; reason?: string }>();
  const [run, setRun] = useState<{ run_id: string; model: string }>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [check, setCheck] = useState(0);

  useEffect(() => {
    orchestraAPI.status().then(setStatus).catch(() => {
      setStatus({ configured: false, reason: 'Could not check the PaperOrchestra worker.' });
    });
  }, [check]);

  const start = async () => {
    setRunning(true);
    setError('');
    try {
      setRun(await orchestraAPI.run(projectId, idea, log));
    } catch (failure: any) {
      setError(failure.response?.data?.detail || 'The PaperOrchestra run could not be completed.');
    } finally {
      setRunning(false);
    }
  };

  const download = async (name: 'manuscript.pdf' | 'latex.zip') => {
    if (!run) return;
    try {
      const file = await orchestraAPI.download(projectId, run.run_id, name);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Could not download the manuscript artifact.');
    }
  };

  return (
    <section>
      <form className="orchestra-spread" onSubmit={(event) => { event.preventDefault(); void start(); }}>
        <div className="space-y-5">
        <label className="block font-semibold">
          Research notes
          <textarea className="input mt-2" rows={4} maxLength={40000} required value={idea}
            onChange={(event) => setIdea(event.target.value)} />
        </label>
        <label className="block font-semibold">
          Experiment log
          <textarea className="input mt-2" rows={4} maxLength={80000} required value={log}
            onChange={(event) => setLog(event.target.value)} />
        </label>
        <p className="text-sm text-[var(--text-secondary)]">The configured model provider receives the materials entered here.</p>
        </div>
        <div>
          <h1 className="workspace-title">PaperOrchestra</h1>
          <p className="mt-1 mb-4">{projectTitle}</p>
          <ReferenceArtwork variant="orchestra" />
        </div>
        <div>
        <ol className="orchestra-stages">
          {stages.map(([title, detail]) => <li key={title}><strong>{title}</strong><p className="text-sm">{detail}</p></li>)}
        </ol>
        <button className="btn-primary" type="submit"
          disabled={!status?.configured || running || !idea.trim() || !log.trim()}>
          {running ? 'Running PaperOrchestra…' : 'Generate draft'}
        </button>
        {!status?.configured && <div className="mt-3 space-y-2">
          <p role="status">{status?.reason || 'Checking worker configuration…'}</p>
          {status && <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => { setStatus(undefined); setCheck((value) => value + 1); }}>Check worker again</button>
            <Link href="/settings/llm" className="btn-ghost">AI providers</Link>
          </div>}
        </div>}
        {running && <p role="status">The pipeline is running. Keep this page open until the manuscript is ready.</p>}
        </div>
      </form>
      {error && <p className="mt-4" role="alert">{error}</p>}
      {run && (
        <section className="mt-5 border-t border-[var(--border)] pt-4">
          <h3 className="text-lg font-semibold">Manuscript draft ready</h3>
          <p className="mb-3 text-sm">Model: {run.model}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => download('manuscript.pdf')}>Download draft PDF</button>
            <button type="button" className="btn-secondary" onClick={() => download('latex.zip')}>Download LaTeX source</button>
          </div>
        </section>
      )}
    </section>
  );
}
