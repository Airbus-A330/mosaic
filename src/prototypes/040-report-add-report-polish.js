const reportAddReportPolishSteps = [
  'load dataset records',
  'run enabled detectors',
  'aggregate user signals',
  'write report outputs'
];

export function describeReportAddReportPolish() {
  return {
    id: '094b240fec',
    scope: 'report',
    steps: reportAddReportPolishSteps,
    enabled: true
  };
}
