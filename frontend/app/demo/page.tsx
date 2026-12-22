import Link from 'next/link';
import DemoWalkthrough from '@/components/DemoWalkthrough';

const features = [
  {
    title: 'Find and review papers',
    description: 'Retrieve papers from academic sources, read abstracts, and explore citation relationships.',
  },
  {
    title: 'Define a research gap',
    description: 'Examine gaps in the literature, compare candidate ideas, and choose a question to investigate.',
  },
  {
    title: 'Plan the study',
    description: 'Turn the question into objectives, a methodology, and a data preparation plan.',
  },
  {
    title: 'Design experiments',
    description: 'Work through implementation, baselines, experiment settings, and results analysis.',
  },
  {
    title: 'Prepare a manuscript',
    description: 'Work with a research guide and draft paper, then export materials for review.',
  },
] as const;

export default function DemoPage() {
  return (
    <main className="pine-public min-h-screen">
      <div className="pine-wrap">
        <header className="editorial-nav">
          <Link href="/" className="editorial-wordmark">ResearchIDE</Link>
          <a href="#demo-features">Live Demo</a>
          <Link href="/auth/login" className="btn-primary editorial-action">Use ResearchIDE</Link>
        </header>

        <DemoWalkthrough />

        <section id="demo-features" className="scroll-mt-8 border-t border-[var(--border)] pt-8 pb-16">
          <h2 className="mb-5 text-2xl font-bold">What you can do</h2>
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {features.map((feature) => (
              <li key={feature.title}>
                <div className="project-start-spread items-center py-3">
                  <h3>{feature.title}</h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{feature.description}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link href="/auth/login" className="btn-primary">Use ResearchIDE</Link>
            <Link href="/#sample-project" className="btn-secondary">Read the sample project</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
