const cliAddPipelineOrchestrationSteps = [
  'load dataset records',
  'run enabled detectors',
  'aggregate user signals',
  'write report outputs'
];

export function describeCliAddPipelineOrchestration() {
  return {
    id: '0109c70ae5',
    scope: 'cli',
    steps: cliAddPipelineOrchestrationSteps,
    enabled: true
  };
}
