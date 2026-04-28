const testAddRegressionSuiteExpansionSteps = [
  'load dataset records',
  'run enabled detectors',
  'aggregate user signals',
  'write report outputs'
];

export function describeTestAddRegressionSuiteExpansion() {
  return {
    id: '95888fdb4b',
    scope: 'test',
    steps: testAddRegressionSuiteExpansionSteps,
    enabled: true
  };
}
