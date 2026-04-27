const docsAddFinalDocsCleanupSteps = [
  'load dataset records',
  'run enabled detectors',
  'aggregate user signals',
  'write report outputs'
];

export function describeDocsAddFinalDocsCleanup() {
  return {
    id: '834cb9c784',
    scope: 'docs',
    steps: docsAddFinalDocsCleanupSteps,
    enabled: true
  };
}
