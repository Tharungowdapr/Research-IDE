'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus } from 'lucide-react';
import { projectsAPI } from '@/services/api';
import { researchStages } from '@/lib/researchStages';
import ReferenceArtwork from '@/components/ReferenceArtwork';

type Project = { id: string; title: string; current_stage?: string; updated_at?: string; input_text?: string };

function stageLabel(key?: string) {
  return researchStages.find((stage) => stage.steps.some((step) => step.key === key))?.label || 'Question';
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    projectsAPI.list().then(setProjects).catch(() => setError(true));
  }, []);

  const recent = projects?.[0];
  return (
    <div className="workspace-content mx-auto max-w-7xl">
      <header className="pine-rule flex flex-wrap items-center justify-between gap-4 pb-4">
        <h1 className="text-lg font-semibold">Projects</h1>
        <Link href="/projects/new" className="btn-primary"><Plus size={16} /> New project</Link>
      </header>
      <section className="project-start-spread pine-rule items-center py-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--pine)]">{recent ? 'Project' : 'Research workspace'}</p>
          <h2 className="workspace-title my-2">{recent?.title || 'Start with a research question'}</h2>
          <p className="mb-4 text-[var(--text-secondary)]">
            {recent ? recent.input_text || `Current stage: ${stageLabel(recent.current_stage)}` : 'Create a project to collect evidence, plan your study, and develop a draft.'}
          </p>
          <Link className="btn-secondary" href={recent ? `/projects/${recent.id}` : '/projects/new'}>
            {recent ? 'Resume project' : 'Create a project'} <ArrowRight size={14} />
          </Link>
          {recent && <Link className="btn-ghost ml-2" href={`/projects/${recent.id}/orchestra`}>PaperOrchestra</Link>}
        </div>
        <ReferenceArtwork variant="pinboard" />
      </section>
      <section className="py-6">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-2xl font-semibold">Recent projects</h2>
          <Link href="/projects" className="btn-ghost">All projects</Link>
        </div>
        {error ? <p role="alert">Could not load projects.</p> : !projects ? <p role="status">Loading projects…</p> : !projects.length ? (
          <p className="text-sm">Your recent projects will appear here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="review-table text-left text-sm">
              <thead><tr><th scope="col">Project</th><th scope="col">Stage</th><th scope="col">Updated</th></tr></thead>
              <tbody>{projects.slice(0, 5).map((project) => (
                <tr key={project.id}>
                  <th scope="row"><Link className="underline underline-offset-2" href={`/projects/${project.id}`}>{project.title}</Link></th>
                  <td>{stageLabel(project.current_stage)}</td>
                  <td>{project.updated_at ? new Date(project.updated_at).toLocaleDateString() : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
