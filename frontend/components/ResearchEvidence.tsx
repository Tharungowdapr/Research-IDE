'use client';

import { useState } from 'react';

export type EvidencePaper = {
  id: string;
  title: string;
  year?: number;
  source?: string;
  url?: string;
  doi?: string;
  abstract?: string;
  methodology?: string;
  findings?: string;
};

function sourceUrl(value?: string) {
  return value && /^https?:\/\//i.test(value) ? value : undefined;
}

function doi(value: string) {
  return value.match(/10\.\d{4,9}\/[\w.();/:+-]+/i)?.[0].replace(/[.);]+$/, '').toLowerCase();
}

const titleSeparators = new RegExp('[^\\p{L}\\p{N}]+', 'gu');

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(titleSeparators, ' ').trim();
}

export function EvidenceComparison({ papers }: { papers: EvidencePaper[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  if (!papers.length) return null;

  const comparison = papers.filter((paper) => selected.includes(paper.id));
  return (
    <section className="pine-panel my-5 p-4">
      <h2 className="text-xl font-bold">Evidence comparison</h2>
      <p className="mb-3 text-sm text-[var(--text-secondary)]">Select papers to compare. Missing fields are marked rather than inferred from the abstract.</p>
      <details className="mb-3">
        <summary className="cursor-pointer font-semibold">Choose papers ({comparison.length} selected)</summary>
        <div className="mt-2 grid max-h-56 gap-2 overflow-auto">
          {papers.map((paper) => (
            <label key={paper.id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-[var(--pine)]" checked={selected.includes(paper.id)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((current) => checked ? [...current, paper.id] : current.filter((id) => id !== paper.id));
                }} />
              {paper.title}
            </label>
          ))}
        </div>
      </details>
      {comparison.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] text-left text-sm">
            <caption className="sr-only">Selected research papers</caption>
            <thead className="bg-[var(--bg-hover)]"><tr>
              {['Paper', 'Year', 'Method', 'Findings'].map((label) => <th key={label} scope="col" className="p-3">{label}</th>)}
            </tr></thead>
            <tbody>{comparison.map((paper) => {
              const url = sourceUrl(paper.url);
              return <tr key={paper.id} className="border-t border-[var(--border)] align-top">
                <th scope="row" className="p-3 font-semibold">
                  {url ? <a href={url} className="underline">{paper.title}</a> : paper.title}
                  {paper.abstract && <details className="mt-2 font-normal"><summary>Abstract</summary>{paper.abstract}</details>}
                </th>
                <td className="p-3">{paper.year || 'Unavailable'}</td>
                <td className="p-3">{paper.methodology || 'Not recorded'}</td>
                <td className="p-3">{paper.findings || 'Not recorded'}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function getMissingCitationNumbers(manuscript: string, references: unknown[]) {
  const citations = Array.from(new Set(Array.from(manuscript.matchAll(/\[(\d+)\]/g), (match) => Number(match[1]))));
  return citations.filter((number) => number < 1 || number > references.length || !references[number - 1]);
}

export function CitationReview({ references, manuscript, papers }: {
  references: (string | { title?: string; doi?: string; url?: string })[];
  manuscript: string;
  papers: EvidencePaper[];
}) {
  const missing = getMissingCitationNumbers(manuscript, references);

  return (
    <section id="citation-verification" className="pine-panel my-4 p-4">
      <h2 className="text-lg font-semibold">Citation verification</h2>
      <p className="mb-3 text-sm text-[var(--text-secondary)]">Checks numbered citations and matches reference metadata against retrieved project papers. Read the source to verify the claim it supports.</p>
      {missing.length > 0 && <p className="mb-3 font-semibold">Missing references: {missing.map((number) => `[${number}]`).join(', ')}</p>}
      {references.length === 0 && <p className="text-sm">No references recorded.</p>}
      <ol className="space-y-2 text-sm">
        {references.map((reference, index) => {
          const label = typeof reference === 'string' ? reference : reference?.title || 'Untitled reference';
          const referenceDoi = doi(typeof reference === 'string' ? reference : `${reference?.doi || ''} ${reference?.url || ''}`);
          const title = normalize(label);
          const match = papers.find((paper) => {
            const paperDoi = doi(paper.doi || paper.url || '');
            if (referenceDoi && paperDoi) return referenceDoi === paperDoi;
            const paperTitle = normalize(paper.title);
            return paperTitle.length >= 12 && (title === paperTitle || ` ${title} `.includes(` ${paperTitle} `));
          });
          const url = sourceUrl(match?.url);
          return (
            <li key={index} className="border-t border-[var(--border)] pt-2">
              <span className="font-semibold">[{index + 1}] {match ? 'Matched to project paper' : 'Needs source review'}</span>
              <p>{label}{url && <> · <a className="underline" href={url}>Open source</a></>}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
