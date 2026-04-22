/**
 * @file Console report generator. This module produces the pretty-printed
 * terminal summary for detection quality, answer reconstruction, and exposure.
 */

import chalk from 'chalk';
import Table from 'cli-table3';
import { CATEGORIES, REPORT_BAR_WIDTH } from '../config/defaults.js';

/**
 * Selects a color for exposure level labels.
 *
 * @param {string} level - Exposure level label.
 * @returns {(text: string) => string} Chalk color function.
 */
function getExposureColor(level) {
  if (level === 'CRITICAL') {
    return chalk.red;
  }

  if (level === 'HIGH') {
    return chalk.yellow;
  }

  if (level === 'MODERATE') {
    return chalk.cyan;
  }

  return chalk.green;
}

/**
 * Colors the delta-to-baseline column based on the detector's relative F1.
 *
 * @param {number} detectorF1 - Detector F1 score.
 * @param {number} baselineF1 - Baseline F1 score.
 * @returns {(text: string) => string} Chalk color function.
 */
function getDeltaColor(detectorF1, baselineF1) {
  const delta = detectorF1 - baselineF1;

  if (delta > 0.05) {
    return chalk.green;
  }

  if (delta >= -0.05) {
    return chalk.yellow;
  }

  return chalk.red;
}

/**
 * Builds an ASCII bar showing how many posts in a user's archive were flagged.
 *
 * @param {number} count - Flagged post count.
 * @param {number} totalPosts - Total posts analyzed.
 * @returns {string} Fixed-width bar.
 */
function buildSignalBar(count, totalPosts) {
  const ratio = totalPosts > 0 ? count / totalPosts : 0;
  const filledWidth = Math.max(0, Math.min(REPORT_BAR_WIDTH, Math.round(ratio * REPORT_BAR_WIDTH)));
  return `${'█'.repeat(filledWidth)}${'░'.repeat(REPORT_BAR_WIDTH - filledWidth)}`;
}

/**
 * Pads or trims a line to the requested card width.
 *
 * @param {string} content - Line content.
 * @param {number} width - Total content width.
 * @returns {string} Padded content.
 */
function padLine(content, width) {
  return content.length >= width ? content.slice(0, width) : content.padEnd(width, ' ');
}

/**
 * Creates a simple box-card for a high-exposure user.
 *
 * @param {object} user - Final user output object.
 * @returns {string} Multi-line card string.
 */
function buildUserCard(user) {
  const width = 49;
  const color = getExposureColor(user.exposureLevel);
  const lines = [];

  lines.push(`┌${'─'.repeat(width)}┐`);
  lines.push(`│${padLine(`${user.name} ${color(user.exposureLevel)}`, width)}│`);
  lines.push(`│${padLine(`Exposure Score: ${user.exposureScore} | Index: ${user.exposureIndex}`, width)}│`);
  lines.push(`│${padLine(`Posts analyzed: ${user.totalPosts}`, width)}│`);
  lines.push(`├${'─'.repeat(width)}┤`);
  lines.push(`│${padLine('SIGNALS DETECTED', width)}│`);

  for (const category of CATEGORIES) {
    const count = user.signalCounts[category];
    const confidence = user.extractedAnswers[category].confidence;
    const categoryLine = `${category.padEnd(8, ' ')} ${String(count).padStart(3, ' ')} posts ${buildSignalBar(count, user.totalPosts)} conf ${confidence.toFixed(2)}`;
    lines.push(`│${padLine(categoryLine, width)}│`);
  }

  lines.push(`├${'─'.repeat(width)}┤`);
  lines.push(`│${padLine('ANSWERABLE SECURITY QUESTIONS', width)}│`);

  const answerable = user.answerableQuestions.filter((question) => question.answerable);
  if (answerable.length === 0) {
    lines.push(`│${padLine('None', width)}│`);
  } else {
    for (const question of answerable) {
      lines.push(`│${padLine(`✓ ${question.question}`, width)}│`);
      lines.push(`│${padLine(`  -> ${question.extractedAnswer} (${question.confidence.toFixed(2)})`, width)}│`);
    }
  }

  lines.push(`└${'─'.repeat(width)}┘`);
  return lines.join('\n');
}

/**
 * Computes the average of a numeric array.
 *
 * @param {number[]} values - Numeric values.
 * @returns {number} Rounded average.
 */
function average(values) {
  if (values.length === 0) {
    return 0;
  }

  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

/**
 * Builds the performance comparison table.
 *
 * @param {object} evaluation - Evaluation summary.
 * @returns {string} Table string.
 */
function buildDetectionPerformanceTable(evaluation) {
  const table = new Table({
    head: ['Category', 'Precision', 'Recall', 'F1', 'vs. Baseline F1', 'Delta']
  });

  for (const category of [...CATEGORIES, 'overall']) {
    const metrics = category === 'overall' ? evaluation.overall : evaluation.perCategory[category];
    const baselineMetrics = category === 'overall'
      ? evaluation.baseline.overall
      : evaluation.baseline.perCategory[category];
    const delta = Number((metrics.f1 - baselineMetrics.f1).toFixed(2));
    const color = getDeltaColor(metrics.f1, baselineMetrics.f1);

    table.push([
      category,
      metrics.precision.toFixed(2),
      metrics.recall.toFixed(2),
      metrics.f1.toFixed(2),
      baselineMetrics.f1.toFixed(2),
      color(delta.toFixed(2))
    ]);
  }

  return table.toString();
}

/**
 * Builds the answer reconstruction accuracy table.
 *
 * @param {object} evaluation - Evaluation summary.
 * @param {object[]} users - Final user output objects.
 * @returns {string} Table string.
 */
function buildAnswerReconstructionTable(evaluation, users) {
  const table = new Table({
    head: ['Category', 'Extracted Correctly', 'Total Users', 'Accuracy %']
  });

  for (const category of CATEGORIES) {
    const totalUsers = users.filter((user) => user.extractedAnswers[category].value !== null).length;
    const accuracy = evaluation.answerReconstructionAccuracy[category];
    const extractedCorrectly = Math.round(accuracy * totalUsers);

    table.push([
      category,
      extractedCorrectly,
      totalUsers,
      `${(accuracy * 100).toFixed(0)}%`
    ]);
  }

  return table.toString();
}

/**
 * Builds the CV image analysis accuracy table.
 *
 * @param {object} evaluation - Evaluation summary.
 * @returns {string} Table string.
 */
function buildCvAccuracyTable(evaluation) {
  const total = evaluation.cvAccuracy.totalUsersWithImages;
  const rows = [
    ['species', evaluation.cvAccuracy.speciesAccuracy],
    ['breed', evaluation.cvAccuracy.breedAccuracy],
    ['color', evaluation.cvAccuracy.colorAccuracy]
  ];
  const table = new Table({
    head: ['Attribute', 'Correct', 'Accuracy %']
  });

  for (const [attribute, accuracy] of rows) {
    table.push([
      attribute,
      `${Math.round(accuracy * total)} / ${total} users`,
      `${(accuracy * 100).toFixed(0)}%`
    ]);
  }

  return table.toString();
}

/**
 * Generates the full console report.
 *
 * @param {{generatedAt: string, datasetPath: string, totalUsers: number, totalPosts: number}} metadata - Result metadata.
 * @param {object} evaluation - Evaluation summary.
 * @param {object[]} users - Final user output objects.
 * @param {string} resultsPath - Absolute results file path.
 * @returns {string} Full report string.
 */
export function generateReport(metadata, evaluation, users, resultsPath) {
  const highExposureUsers = users.filter((user) => user.highExposure);
  const averageExposureIndex = average(users.map((user) => user.exposureIndex));
  const totalAnswerableQuestions = users.reduce((sum, user) => {
    return sum + user.answerableQuestions.filter((question) => question.answerable).length;
  }, 0);
  const averageConfidenceByCategory = CATEGORIES.reduce((averages, category) => {
    averages[category] = average(users.map((user) => user.extractedAnswers[category].confidence));
    return averages;
  }, {});
  const hasCvAccuracy = evaluation.cvAccuracy && evaluation.cvAccuracy.totalUsersWithImages > 0;

  const reportParts = [
    chalk.bold('Mosaic'),
    `Version: 1.0.0`,
    `Generated: ${metadata.generatedAt}`,
    `Dataset: ${metadata.datasetPath}`,
    `Users analyzed: ${metadata.totalUsers} | Posts analyzed: ${metadata.totalPosts}`,
    '',
    chalk.bold('Detection Performance'),
    buildDetectionPerformanceTable(evaluation),
    '',
    chalk.bold('Answer Reconstruction'),
    buildAnswerReconstructionTable(evaluation, users),
    ''
  ];

  if (hasCvAccuracy) {
    reportParts.push(
      chalk.bold('CV Image Analysis'),
      buildCvAccuracyTable(evaluation),
      ''
    );
  }

  reportParts.push(
    chalk.bold('High Exposure Users'),
    highExposureUsers.length > 0
      ? highExposureUsers.map((user) => buildUserCard(user)).join('\n\n')
      : 'None',
    '',
    chalk.bold('Summary Statistics'),
    `Total users analyzed: ${metadata.totalUsers}`,
    `High exposure users: ${highExposureUsers.length} (${metadata.totalUsers > 0 ? ((highExposureUsers.length / metadata.totalUsers) * 100).toFixed(0) : '0'}%)`,
    `Average exposure index: ${averageExposureIndex.toFixed(2)}`,
    `Average pet confidence: ${averageConfidenceByCategory.pet.toFixed(2)}`,
    `Average location confidence: ${averageConfidenceByCategory.location.toFixed(2)}`,
    `Average school confidence: ${averageConfidenceByCategory.school.toFixed(2)}`,
    `Total answerable questions identified: ${totalAnswerableQuestions}`,
    '',
    chalk.bold('Results File Path'),
    resultsPath
  );

  return reportParts.join('\n');
}
