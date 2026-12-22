'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import PaperOrchestra from '@/components/PaperOrchestra';
import { projectsAPI } from '@/services/api';

export default function OrchestraPage() {
  const { id } = useParams<{ id: string }>();
  const [materials, setMaterials] = useState<{ notes: string; title: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    projectsAPI.get(id).then((project) => {
      if (active) setMaterials({ title: project.title, notes: project.outputs?.report?.research_notes || project.input_text || '' });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id]);

  return (
    <div className="workspace-content mx-auto max-w-7xl">
      {failed ? <p role="alert">Could not load project materials.</p> : materials ? (
        <PaperOrchestra key={id} projectId={id} initialNotes={materials.notes} projectTitle={materials.title} />
      ) : <p role="status">Loading research materials…</p>}
    </div>
  );
}
