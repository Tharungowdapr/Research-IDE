export const researchStages = [
  { label: 'Question', steps: [{ key: 'analysis', label: 'Question analysis' }] },
  { label: 'Evidence', steps: [
    { key: 'papers', label: 'Literature review' },
    { key: 'gaps', label: 'Research gaps' },
    { key: 'ideas', label: 'Research ideas' },
  ] },
  { label: 'Study', steps: [
    { key: 'objectives', label: 'Objectives' },
    { key: 'planner', label: 'Methodology' },
    { key: 'data', label: 'Data pipeline' },
    { key: 'code', label: 'Implementation' },
    { key: 'experiments', label: 'Experiments' },
  ] },
  { label: 'Results', steps: [{ key: 'results', label: 'Results analysis' }] },
  { label: 'Manuscript', steps: [
    { key: 'guide', label: 'Research guide' },
    { key: 'report', label: 'Paper writing' },
  ] },
  { label: 'Review', steps: [{ key: 'publish', label: 'Review and publish' }] },
];

export const researchSteps = researchStages.flatMap((stage) => stage.steps);
