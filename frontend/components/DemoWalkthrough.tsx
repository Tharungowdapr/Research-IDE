'use client';

import { useState } from 'react';
import ReferenceArtwork from '@/components/ReferenceArtwork';

const chapters = [
  { title: 'Question', art: 'notebook', body: 'How does shade relate to midday air temperature across matched city blocks?' },
  { title: 'Evidence', art: 'pinboard', body: 'Compare studies by year, methods, and findings. Keep a linked source for each finding you use.' },
  { title: 'Study', art: 'city', body: 'Estimate the association between urban tree canopy and heat exposure across city neighborhoods.' },
  { title: 'Manuscript', art: 'orchestra', body: 'Use the study protocol to draft Methods and add citations from the project evidence.' },
] as const;
const studySections = [
  ['Overview', chapters[2].body],
  ['Data & area', 'Use tree canopy, land surface temperature, and neighborhood boundary data for the sample city of Rivermere.'],
  ['Methods', 'Fit a spatial regression at the neighborhood level. Record the analysis assumptions and limitations.'],
  ['Analysis', 'Compare neighborhood estimates and check sensitivity to canopy thresholds.'],
  ['Results', 'This sample describes the study protocol. It contains no measured results.'],
] as const;

export default function DemoWalkthrough() {
  const [chapterIndex, setChapterIndex] = useState(2);
  const [studySection, setStudySection] = useState(0);
  const chapter = chapters[chapterIndex];
  return (
    <section className="mb-8 py-4" aria-labelledby="sample-project-title">
      <header className="pine-rule flex flex-wrap items-end justify-between gap-3 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest">Project (sample)</p>
          <h1 id="sample-project-title" className="workspace-title mt-1">Urban trees and heat exposure</h1>
        </div>
        <p className="max-w-[35ch] text-sm">A guided research walkthrough from question to manuscript.</p>
      </header>
      <nav className="project-step-nav pine-rule justify-between" aria-label="Sample project stages">
        {chapters.map((item, index) => (
          <button type="button" className="btn-secondary" key={item.title}
            aria-pressed={chapterIndex === index} onClick={() => setChapterIndex(index)}><span aria-hidden="true">{index + 1}.</span> {item.title}</button>
        ))}
      </nav>
      <div className="demo-study-grid items-start py-4" aria-live="polite">
        {chapter.title === 'Study' && (
          <nav aria-label="Study sections" className="bg-[var(--bg-hover)] p-3">
            <h2 className="mb-3 text-lg font-semibold">3. Study</h2>
            {studySections.map(([label], index) => <button key={label} type="button" className="btn-ghost w-full justify-start"
              aria-current={index === studySection ? 'true' : undefined} onClick={() => setStudySection(index)}>{label}</button>)}
          </nav>
        )}
        <div>
          <h2 className="text-3xl font-semibold">{chapter.title}</h2>
          <p className="mt-2 text-[var(--text-secondary)]">{chapter.title === 'Study' ? studySections[studySection][1] : chapter.body}</p>
          {chapter.title === 'Study' && studySection === 0 && (
            <dl className="mt-5 space-y-3 text-sm">
              <div><dt className="font-semibold">Study area</dt><dd>Rivermere (sample city)</dd></div>
              <div><dt className="font-semibold">Data</dt><dd>Tree canopy · Land surface temperature · Neighborhood boundaries</dd></div>
              <div><dt className="font-semibold">Method</dt><dd>Spatial regression (neighborhood level)</dd></div>
            </dl>
          )}
        </div>
        <ReferenceArtwork variant={chapter.art} />
      </div>
    </section>
  );
}
