'use client';

import { useState } from 'react';

export type PaperLayout = 'ieee' | 'journal' | 'apa';
export type ManuscriptFigure = { data_url: string; caption: string; source: string };

export function PaperLayoutSelect({ value, onChange }: { value: PaperLayout; onChange: (layout: PaperLayout) => void }) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
      Paper layout
      <select className="input w-auto" value={value} onChange={(event) => onChange(event.target.value as PaperLayout)}>
        <option value="ieee">IEEE-style conference · two columns</option>
        <option value="journal">Journal draft · one column</option>
        <option value="apa">APA-style manuscript · double-spaced body</option>
      </select>
    </label>
  );
}

function workflowFigure(): ManuscriptFigure {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 330;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw the workflow figure.');
  ctx.fillStyle = '#f6f2e7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#173d30';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Georgia';
  ctx.fillText('Research workflow', 600, 68);
  ctx.font = '25px Georgia';
  ['Question & scope', 'Evidence review', 'Study design', 'Draft & review'].forEach((label, index) => {
    const x = 35 + index * 295;
    ctx.fillStyle = '#dce5d2';
    ctx.fillRect(x, 112, 245, 106);
    ctx.strokeStyle = '#235845';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, 112, 245, 106);
    ctx.fillStyle = '#173d30';
    ctx.fillText(label, x + 122, 176);
    if (index < 3) ctx.fillText('→', x + 269, 176);
  });
  ctx.fillText('Conceptual diagram · no measured results', 600, 280);
  return { data_url: canvas.toDataURL('image/png'), caption: 'Research workflow from question and evidence to draft review.', source: 'Conceptual diagram created in ResearchIDE.' };
}

export function ManuscriptFigures({ figures, editing, onChange }: {
  figures: ManuscriptFigure[]; editing: boolean; onChange: (figures: ManuscriptFigure[]) => void;
}) {
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const addFigure = async (file?: File) => {
    if (!file || figures.length >= 4) return;
    setNotice('');
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1_500_000) {
      setNotice('Choose a PNG or JPEG under 1.5 MB.');
      return;
    }
    setLoading(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      onChange([...figures, { data_url: data, caption: '', source: '' }]);
    } catch {
      setNotice('Could not read the image.');
    } finally {
      setLoading(false);
    }
  };

  const update = (index: number, patch: Partial<ManuscriptFigure>) =>
    onChange(figures.map((figure, position) => position === index ? { ...figure, ...patch } : figure));

  return (
    <section id="manuscript-figures" className="space-y-3 border-t border-[var(--border)] py-4">
      <h2 className="text-xl font-semibold">Figures</h2>
      {!figures.length && <p className="text-sm text-[var(--text-secondary)]">No figures attached. Add a captioned image or a conceptual workflow diagram in Edit.</p>}
      {editing && <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold">Upload a figure
          <input className="input ml-2 w-auto max-w-full" type="file" accept="image/png,image/jpeg" disabled={loading || figures.length >= 4}
            onChange={(event) => { void addFigure(event.target.files?.[0]); event.target.value = ''; }} />
        </label>
        <button type="button" className="btn-secondary" disabled={loading || figures.length >= 4} onClick={() => {
          try { onChange([...figures, workflowFigure()]); }
          catch { setNotice('Could not draw the workflow figure.'); }
        }}>Add workflow diagram</button>
      </div>}
      {notice && <p role="alert" className="text-sm">{notice}</p>}
      {figures.map((figure, index) => (
        <figure key={index} className="border-t border-[var(--border)] pt-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={figure.data_url} alt={figure.caption || `Figure ${index + 1}`} className="mx-auto max-h-56 max-w-full object-contain" />
          {editing ? <div className="mt-2 space-y-2">
            <label className="block text-sm">Figure {index + 1} caption
              <input className="input mt-1" maxLength={300} value={figure.caption} onChange={(event) => update(index, { caption: event.target.value })} />
            </label>
            <label className="block text-sm">Source or credit
              <input className="input mt-1" maxLength={300} value={figure.source} onChange={(event) => update(index, { source: event.target.value })} />
            </label>
            <button type="button" className="btn-ghost-destructive" onClick={() => onChange(figures.filter((_, position) => position !== index))}>Remove figure {index + 1}</button>
          </div> : <figcaption className="mt-2 text-sm">
            Figure {index + 1}. {figure.caption}{figure.source && <span className="block">Source: {figure.source}</span>}
          </figcaption>}
        </figure>
      ))}
    </section>
  );
}
