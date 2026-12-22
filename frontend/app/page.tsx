'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/store/useAuthStore';
import ReferenceArtwork from '@/components/ReferenceArtwork';
import { researchStages, researchSteps } from '@/lib/researchStages';
import {
  Brain, BookOpen, Search, Lightbulb, Cpu, BookOpenCheck,
  FileText, ArrowRight, Github,
  Star, FileCode2, Layers, Zap,
  Target, Database, Code2, FlaskConical, BarChart3, CheckCircle2,
} from 'lucide-react';

const STEPS = [
  { icon: Brain, label: 'NLP Analysis', desc: 'Extract topics, terms, and constraints from your research question.', color: 'from-blue-500 to-indigo-500' },
  { icon: BookOpen, label: 'Literature Review', desc: 'Retrieve papers from arXiv and multiple sources with inline abstract preview.', color: 'from-indigo-500 to-purple-500' },
  { icon: Search, label: 'Research Gap', desc: 'Identify underexplored areas with categorized gap analysis.', color: 'from-purple-500 to-pink-500' },
  { icon: Lightbulb, label: 'Research Ideas', desc: 'Generate novel ideas ranked by novelty and feasibility, then select the best one.', color: 'from-pink-500 to-rose-500' },
  { icon: Target, label: 'SMART Objectives', desc: 'Formulate specific, measurable, achievable, relevant, time-bound objectives.', color: 'from-rose-500 to-orange-500' },
  { icon: Cpu, label: 'Methodology', desc: 'Step-by-step plan with design, tools, timeline, and risk mitigation.', color: 'from-orange-500 to-amber-500' },
  { icon: Database, label: 'Data Pipeline', desc: 'Dataset suggestions, preprocessing steps, and ethical considerations.', color: 'from-amber-500 to-yellow-600' },
  { icon: Code2, label: 'Implementation', desc: 'Browse, upload, and generate code with syntax highlighting.', color: 'from-amber-500 to-yellow-500' },
  { icon: FlaskConical, label: 'Experiments', desc: 'Design experiments, hyperparameters, baselines, and ablation studies.', color: 'from-yellow-500 to-lime-500' },
  { icon: BarChart3, label: 'Results Analysis', desc: 'Comparison tables, visualization suggestions, and discussion points.', color: 'from-lime-500 to-green-500' },
  { icon: BookOpenCheck, label: 'Research Guide', desc: 'Comprehensive guide with checklists, slides, and submission tips.', color: 'from-green-500 to-emerald-500' },
  { icon: FileText, label: 'Paper Writing', desc: 'Full paper with section-by-section templates and smooth-scroll navigation.', color: 'from-emerald-500 to-teal-500' },
  { icon: CheckCircle2, label: 'Review & Publish', desc: 'Final checks, venue suggestions, cover letter, and publication roadmap.', color: 'from-teal-500 to-cyan-500' },
];

const FEATURES = [
  { icon: Layers, title: 'Multi-LLM Support', desc: 'Works with OpenAI, Anthropic, Groq, Gemini, Ollama, and more.' },
  { icon: FileCode2, title: 'Code Generation', desc: 'Get ready-to-run code with proper structure and documentation.' },
  { icon: Zap, title: 'Streaming Output', desc: 'Watch your research plan, code, and paper being generated in real-time.' },
  { icon: Star, title: 'Citation Management', desc: 'Zotero integration and automatic citation formatting for your papers.' },
];


function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { setHydrated(true); }, []);
  return hydrated;
}

export default function LandingPage() {
  const hydrated = useHydrated();
  const isAuthenticated = useAuthStore((s) => hydrated ? s.isAuthenticated() : false);


  const showAuth = hydrated && isAuthenticated;

  return (
<div className="pine-public min-h-screen">
      <header className="pine-wrap editorial-nav">
        <Link href="/" className="editorial-wordmark">ResearchIDE</Link>
        <a href="#how-it-works">Product</a>
        <Link href="/demo">Demo</Link>
        <Link href="/projects">Projects</Link>
        <a href="https://github.com/Tharungowdapr/Research-IDE#readme">Docs</a>
        <Link href={showAuth ? '/dashboard' : '/auth/login'} className="editorial-action">{showAuth ? 'Dashboard' : 'Sign in'}</Link>
        <Link href="/demo" className="btn-primary">Live Demo</Link>
      </header>
      <section className="pine-wrap pine-hero editorial-hero">
        <div>
          <h1>From question<br />to manuscript.</h1>
          <p className="max-w-[35ch] text-lg">An integrated research workstation for question design, evidence synthesis, empirical study, and scholarly writing.</p>
          <div id="sample-project" className="editorial-example">
            <p className="text-xs font-semibold uppercase tracking-widest">Example project</p>
            <h2 className="text-2xl font-semibold italic">Urban trees and heat exposure</h2>
            <p>Investigate how urban tree canopy affects heat exposure in city neighborhoods using multi-source evidence and spatial analysis.</p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/demo" className="btn-primary">Live Demo <ArrowRight size={15} /></Link>
            <Link href="/projects" className="btn-secondary">See Projects</Link>
          </div>
        </div>
        <ReferenceArtwork variant="layers" />
      </section>
      <section id="how-it-works" className="pine-wrap editorial-section project-start-spread items-center">
        <div>
          <h2 className="workspace-title">How it works</h2>
          <ol className="editorial-steps mt-5">
            <li><span>01</span><div><h3>Define the question</h3><p>Describe the research problem, the scope, and the constraints.</p></div></li>
            <li><span>02</span><div><h3>Build the evidence</h3><p>Compare papers, identify gaps, plan the study, and record results.</p></div></li>
            <li><span>03</span><div><h3>Draft and review</h3><p>Write from your sources, check citations, and export a draft.</p></div></li>
          </ol>
          <a href="#pipeline" className="btn-secondary mt-4">See the research stages</a>
        </div>
        <ReferenceArtwork variant="city" />
      </section>
      <section id="pipeline" className="pine-wrap editorial-section">
        <h2 className="workspace-title">Research workflow</h2>
        <p className="mt-2 text-[var(--text-secondary)]">Six workspace stages organize all 13 research tasks.</p>
        <div className="mt-4">
          {researchStages.map((stage, index) => (
            <details key={stage.label} className="editorial-disclosure">
              <summary><span className="editorial-index">{String(index + 1).padStart(2, '0')}</span><strong>{stage.label}</strong><span>{stage.steps.length} {stage.steps.length === 1 ? 'task' : 'tasks'}</span></summary>
              <dl className="ml-12 pb-4">
                {stage.steps.map((step) => <div key={step.key} className="mb-3"><dt className="font-semibold">{step.label}</dt><dd className="text-sm text-[var(--text-secondary)]">{STEPS[researchSteps.findIndex((entry) => entry.key === step.key)]?.desc}</dd></div>)}
              </dl>
            </details>
          ))}
        </div>
      </section>
      <section id="features" className="pine-wrap editorial-section project-start-spread items-center">
        <ReferenceArtwork variant="pinboard" />
        <div>
          <h2 className="workspace-title">Built for researchers</h2>
          <dl className="mt-4">
            {FEATURES.map((feature) => <div key={feature.title} className="editorial-feature"><dt><feature.icon size={16} /> {feature.title}</dt><dd>{feature.desc}</dd></div>)}
          </dl>
          <Link className="btn-primary mt-5" href={showAuth ? '/dashboard' : '/auth/register'}>{showAuth ? 'Open dashboard' : 'Create an account'} <ArrowRight size={15} /></Link>
        </div>
      </section>
      {/* ─── Footer ─── */}
      <footer className="border-t border-[var(--border)] py-12">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Brain size={12} />
              </div>
              <span className="font-semibold text-sm text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-heading)' }}>ResearchIDE</span>
            </div>
            <div className="flex items-center gap-6 text-xs text-[var(--text-muted)]">
              <span>AI-Powered Research Platform</span>
              <span>&copy; {new Date().getFullYear()}</span>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--text-secondary)] transition-colors duration-200">
                <Github size={14} />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
