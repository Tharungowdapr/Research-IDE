'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Zap } from 'lucide-react';
import dynamic from 'next/dynamic';
import { projectsAPI } from '@/services/api';
import { researchStages, researchSteps } from '@/lib/researchStages';

const ChatPanel = dynamic(() => import('@/components/project/ChatPanel'), { ssr: false });

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const root = `/projects/${id}`;
  const pathname = usePathname();
  const key = pathname.slice(root.length + 1).split('/')[0];
  const stepIndex = researchSteps.findIndex((step) => step.key === key);
  const currentStage = researchStages.find((stage) => stage.steps.some((step) => step.key === key)) || researchStages[0];
  const previous = researchSteps[stepIndex - 1];
  const next = researchSteps[stepIndex + 1];
  const [title, setTitle] = useState('');
  const writingLayout = ['report', 'orchestra', 'publish'].includes(key);

  useEffect(() => {
    let active = true;
    setTitle('');
    projectsAPI.get(id).then((project) => {
      if (active) setTitle(project.title);
    }).catch(() => {});
    return () => { active = false; };
  }, [id]);

  return (
    <div className="project-desk min-h-screen">
      {writingLayout ? (
        <header className="writing-header">
          <Link href="/dashboard" className="editorial-wordmark">ResearchIDE</Link>
          <details className="relative border-l border-white/30 pl-4">
            <summary className="max-w-[32ch] cursor-pointer truncate">{title || 'Research project'}</summary>
            <nav aria-label="Project stages" className="writing-stage-menu review-paper absolute left-0 top-full z-30">
              <Link href="/projects">All projects</Link>
              {researchStages.map((stage) => <Link key={stage.label} href={`${root}/${stage.steps[0].key}`}>{stage.label}</Link>)}
            </nav>
          </details>
          <nav aria-label="Writing workspace">
            <Link href={`${root}/report`} aria-current={key === 'report' ? 'page' : undefined}>Manuscript</Link>
            <Link href={`${root}/orchestra`} aria-current={key === 'orchestra' ? 'page' : undefined}>PaperOrchestra</Link>
            <Link href={`${root}/publish`} aria-current={key === 'publish' ? 'page' : undefined}>Review</Link>
            <Link href="/settings/llm">Settings</Link>
          </nav>
        </header>
      ) : <header className="project-desk-header">
        <div className="project-desk-heading">
          <div className="min-w-0">
            <Link href="/projects" className="inline-flex items-center gap-1 text-sm"><ArrowLeft size={14} /> Projects</Link>
            <p className="mt-1 truncate text-xl font-bold">{title || 'Research project'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`${root}/orchestra`} className="btn-secondary">PaperOrchestra</Link>
            <Link href={`${root}/analysis#auto-pipeline`} className="btn-secondary"><Zap size={14} /> Run Auto-Pipeline</Link>
          </div>
        </div>
        <nav aria-label="Research stages" className="project-stage-nav">
          {researchStages.map((stage, index) => (
            <Link key={stage.label} href={`${root}/${stage.steps[0].key}`}
              aria-current={stage === currentStage ? 'location' : undefined}>
              <span aria-hidden="true">{index + 1}</span>{stage.label}
            </Link>
          ))}
        </nav>
        {currentStage.steps.length > 1 && (
          <nav aria-label={`${currentStage.label} steps`} className="project-step-nav">
            {currentStage.steps.map((step) => (
              <Link key={step.key} href={`${root}/${step.key}`} aria-current={step.key === key ? 'page' : undefined}>{step.label}</Link>
            ))}
          </nav>
        )}
      </header>}

      {children}

      {stepIndex >= 0 && (
        <nav aria-label="Previous and next research steps" className="project-step-footer">
          <div>{previous && <Link href={`${root}/${previous.key}`} className="btn-secondary"><ArrowLeft size={14} /> {previous.label}</Link>}</div>
          <p>Step {stepIndex + 1} of {researchSteps.length}</p>
          <div>{next && <Link href={`${root}/${next.key}`} className="btn-secondary">{next.label} <ChevronRight size={14} /></Link>}</div>
        </nav>
      )}
      <ChatPanel projectId={id} />
    </div>
  );
}
