'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { agentsAPI } from '@/services/api';
import { getMissingCitationNumbers } from '@/components/ResearchEvidence';
import { PaperLayoutSelect, type PaperLayout } from '@/components/ManuscriptFormat';

export type ReviewDraft = {
  title?: string;
  abstract?: string;
  sections?: { heading: string; content?: string }[];
  references?: unknown[];
  paper_layout?: PaperLayout;
  figures?: { caption: string }[];
};

export default function ManuscriptPreflight({ projectId, draft }: { projectId: string; draft: ReviewDraft | null }) {
  const [preview, setPreview] = useState<{ image: string; pages: number }>();
  const [layout, setLayout] = useState<PaperLayout>(draft?.paper_layout || 'ieee');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfError, setPdfError] = useState('');
  const manuscript = `/projects/${projectId}/report`;
  useEffect(() => {
    if (!draft) return;
    const request = new AbortController();
    setLoadingPdf(true);
    setPdfError('');
    setPreview(undefined);
    agentsAPI.previewReportPdf(projectId, page, layout, request.signal)
      .then((result) => { if (!request.signal.aborted) setPreview(result); })
      .catch(() => {
        if (!request.signal.aborted) setPdfError('Could not render the PDF preview. Try again or check the manuscript figures.');
      }).finally(() => {
        if (!request.signal.aborted) setLoadingPdf(false);
      });
    return () => request.abort();
  }, [projectId, draft, page, layout, attempt]);

  if (!draft) return (
    <section className="review-paper p-6">
      <h2 className="text-xl font-semibold">Preflight checklist</h2>
      <p className="my-3 text-sm">Create a manuscript draft to check references, sections, and figures.</p>
      <Link href={manuscript} className="btn-primary">Open Manuscript</Link>
    </section>
  );

  const sections = draft.sections || [];
  const text = [draft.abstract, ...sections.map((section) => section.content)].join('\n');
  const missingCitations = getMissingCitationNumbers(text, draft.references || []);
  const emptySections = sections.filter((section) => !section.content?.trim()).map((section) => section.heading);
  const missingSections = [
    ...(!draft.title?.trim() ? ['Title'] : []),
    ...(!draft.abstract?.trim() ? ['Abstract'] : []),
    ...(!sections.length ? ['Body sections'] : emptySections),
  ];
  const checks = [
    { label: 'Citations', status: missingCitations.length ? 'Issues found' : 'Needs review',
      detail: missingCitations.length ? `Missing entries for ${missingCitations.map((number) => `[${number}]`).join(', ')}.` : 'Match reference metadata and open the sources.',
      href: `${manuscript}#citation-verification` },
    { label: 'Claims', status: 'Needs review', detail: 'Check the supporting passage or research result for each key claim.', href: manuscript },
    { label: 'Figures', status: draft.figures?.length ? 'Needs review' : 'None attached',
      detail: draft.figures?.length ? `${draft.figures.length} attached. Check captions and in-text references.` : 'Add supporting images or a conceptual diagram if useful.',
      href: `${manuscript}#manuscript-figures` },
    { label: 'Sections', status: missingSections.length ? 'Issues found' : 'Present',
      detail: missingSections.length ? `Missing or empty: ${missingSections.join(', ')}.` : 'The title, abstract, and supplied body sections contain text.',
      href: `${manuscript}#section-0` },
  ];

  return (
    <div className="review-spread">
      <section className="review-paper p-5">
        <h2 className="text-xl font-semibold">Preflight checklist</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="review-table text-left text-sm">
            <thead><tr><th scope="col">Check</th><th scope="col">Status</th><th scope="col">Details</th></tr></thead>
            <tbody>{checks.map((check) => (
              <tr key={check.label}>
                <th scope="row">{check.label}</th>
                <td><span className="review-status">{check.status}</span></td>
                <td>{check.detail}<br /><Link className="underline underline-offset-2" href={check.href}>Review {check.label.toLowerCase()} in manuscript</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <section className="review-paper p-5" aria-labelledby="draft-preview">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="draft-preview" className="text-xl font-semibold">PDF preview</h2>
          <PaperLayoutSelect value={layout} onChange={(value) => { setLayout(value); setPage(1); }} />
        </div>
        {loadingPdf && <p className="mt-4 text-sm" role="status">Rendering PDF page {page}…</p>}
        {pdfError && <div className="mt-3"><p className="text-sm" role="alert">{pdfError}</p>
          <button type="button" className="btn-secondary mt-2" onClick={() => setAttempt((value) => value + 1)}>Retry preview</button>
        </div>}
        {preview && <div className="mt-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${preview.image}`} alt={`Manuscript PDF, page ${page}`} className="mx-auto w-full max-w-[42rem] border border-[var(--border)] bg-white" />
          <nav aria-label="PDF pages" className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous page</button>
            <span className="text-sm">{page} / {preview.pages}</span>
            <button type="button" className="btn-secondary" disabled={page >= preview.pages} onClick={() => setPage(page + 1)}>Next page</button>
          </nav>
        </div>}
      </section>
    </div>
  );
}
