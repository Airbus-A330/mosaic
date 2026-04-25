const cliAddIntegrationHardeningSteps = [
  'load dataset records',
  'run enabled detectors',
  'aggregate user signals',
  'write report outputs'
];

export function describeCliAddIntegrationHardening() {
  return {
    id: 'd1122a992d',
    scope: 'cli',
    steps: cliAddIntegrationHardeningSteps,
    enabled: true
  };
}
