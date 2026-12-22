'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Trash2 } from 'lucide-react';
import { projectsAPI } from '@/services/api';
import { researchStages } from '@/lib/researchStages';

type Project = { id: string; title: string; input_text?: string; current_stage?: string; updated_at?: string };

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<string>();

  useEffect(() => {
    projectsAPI.list().then(setProjects).catch(() => setError('Could not load projects.'));
  }, []);

  const deleteProject = async (project: Project) => {
    if (!confirm(`Delete “${project.title}”?`)) return;
    setDeleting(project.id);
    setError('');
    try {
      await projectsAPI.delete(project.id);
      setProjects((current) => current?.filter((item) => item.id !== project.id));
    } catch {
      setError('The project could not be deleted.');
    } finally {
      setDeleting(undefined);
    }
  };

  const term = query.trim().toLowerCase();
  const filtered = projects?.filter((project) => `${project.title} ${project.input_text || ''}`.toLowerCase().includes(term));

  return (
    <div className="workspace-content mx-auto max-w-7xl">
      <header className="pine-rule flex flex-wrap items-center justify-between gap-4 pb-4">
        <div><h1 className="workspace-title">Projects</h1><p className="mt-1 text-[var(--text-secondary)]">Find, resume, or manage your research projects.</p></div>
        <Link href="/projects/new" className="btn-primary"><Plus size={16} /> New project</Link>
      </header>
      {error && <p className="settings-notice mt-4" role="alert">{error}</p>}
      {projects === undefined ? !error && <p className="mt-4" role="status">Loading projects…</p> : projects.length === 0 ? (
        <p className="mt-5">Your research projects will appear here.</p>
      ) : (
        <>
          <label className="my-4 block max-w-sm font-semibold">Find a project
            <input type="search" className="input mt-2" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          {!filtered?.length ? <p>No projects match your search.</p> : (
            <div className="overflow-x-auto">
              <table className="review-table text-left text-sm">
                <thead><tr><th scope="col">Project</th><th scope="col">Stage</th><th scope="col">Updated</th><th scope="col">Actions</th></tr></thead>
                <tbody>{filtered.map((project) => (
                  <tr key={project.id}>
                    <th scope="row">
                      <Link className="underline underline-offset-2" href={`/projects/${project.id}`}>{project.title}</Link>
                      {project.input_text && <p className="mt-1 max-w-prose font-normal text-[var(--text-secondary)]">{project.input_text}</p>}
                    </th>
                    <td>{researchStages.find((stage) => stage.steps.some((step) => step.key === project.current_stage))?.label || 'Question'}</td>
                    <td className="whitespace-nowrap">{project.updated_at ? new Date(project.updated_at).toLocaleDateString() : '—'}</td>
                    <td><button className="btn-ghost-destructive" type="button" disabled={Boolean(deleting)} onClick={() => deleteProject(project)}
                      aria-label={`Delete ${project.title}`}><Trash2 size={15} />{deleting === project.id ? 'Deleting…' : 'Delete'}</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
