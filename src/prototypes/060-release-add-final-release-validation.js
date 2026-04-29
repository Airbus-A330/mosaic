const releaseAddFinalReleaseValidationSteps = [
  'load dataset records',
  'run enabled detectors',
  'aggregate user signals',
  'write report outputs'
];

export function describeReleaseAddFinalReleaseValidation() {
  return {
    id: '23c9a70b09',
    scope: 'release',
    steps: releaseAddFinalReleaseValidationSteps,
    enabled: true
  };
}
