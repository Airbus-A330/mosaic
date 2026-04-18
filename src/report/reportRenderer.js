/**
 * @file HTML report renderer. Compiles the Handlebars template with
 * results data and writes the HTML file to the output directory.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Handlebars from 'handlebars';
import { logger } from '../io/logger.js';

const CATEGORIES = ['pet', 'location', 'school'];
const TECHNIQUES = ['keyword', 'regex', 'ner', 'vision'];
const SPECIES = ['dog', 'cat', 'rabbit', 'bird', 'hamster'];
const EXPOSURE_LEVELS = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'];
const CATEGORY_COLORS = { pet: '#1870f2', location: '#e63946', school: '#4caf50' };
const TECHNIQUE_COLORS = { keyword: '#f39c12', regex: '#8e44ad', ner: '#16a085', vision: '#2980b9' };
const EXPOSURE_COLORS = { LOW: '#4caf50', MODERATE: '#ff9800', HIGH: '#f44336', CRITICAL: '#9c27b0' };
const SPECIES_COLORS = { dog: '#1870f2', cat: '#e67e22', rabbit: '#9b59b6', bird: '#27ae60', hamster: '#e74c3c' };
const DATE_FORMAT_OPTIONS = { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' };
const DELTA_POSITIVE_THRESHOLD = 0.05;
const DELTA_NEGATIVE_THRESHOLD = -0.05;
const PERCENT_MULTIPLIER = 100;
const MAX_PERCENT = 100;
const FALLBACK_VALUE = 'N/A';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const templatesDir = path.resolve(moduleDir, '../../templates');

Handlebars.registerHelper('eq', (a, b) => a === b);

function safeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function formatDecimal(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : FALLBACK_VALUE;
}

function formatPercent(value) {
  return Number.isFinite(value) ? `${Math.round(value * PERCENT_MULTIPLIER)}%` : FALLBACK_VALUE;
}

function formatWholePercent(value) {
  return Number.isFinite(value) ? `${Math.round(value)}%` : FALLBACK_VALUE;
}

function formatCategory(category) {
  return category ? `${category[0].toUpperCase()}${category.slice(1)}` : FALLBACK_VALUE;
}

function titleCase(value) {
  return String(value)
    .split(' ')
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(' ');
}

function firstName(name) {
  return String(name ?? FALLBACK_VALUE).split(' ')[0] || FALLBACK_VALUE;
}

function padDatePart(value, width = 2) {
  return String(value).padStart(width, '0');
}

function createFilenameTimestamp(date) {
  const year = date.getFullYear();
  const month = padDatePart(date.getMonth() + 1);
  const day = padDatePart(date.getDate());
  const hours = padDatePart(date.getHours());
  const minutes = padDatePart(date.getMinutes());
  const seconds = padDatePart(date.getSeconds());
  const milliseconds = padDatePart(date.getMilliseconds(), 3);
  return `${year}-${month}-${day}T${hours}-${minutes}-${seconds}.${milliseconds}`;
}

function formatGeneratedAt(isoTimestamp) {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return FALLBACK_VALUE;
  }

  const parts = new Intl.DateTimeFormat('en-US', DATE_FORMAT_OPTIONS)
    .formatToParts(date)
    .reduce((values, part) => ({ ...values, [part.type]: part.value }), {});
  return `${parts.month} ${parts.day}, ${parts.year} at ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
}

function deltaClass(delta) {
  if (delta > DELTA_POSITIVE_THRESHOLD) {
    return 'delta--positive';
  }
  if (delta < DELTA_NEGATIVE_THRESHOLD) {
    return 'delta--negative';
  }
  return 'delta--neutral';
}

function cvColorClass(accuracy) {
  if (accuracy >= 70) {
    return 'cv--green';
  }
  if (accuracy >= 40) {
    return 'cv--yellow';
  }
  return 'cv--red';
}

function confidenceClass(confidence) {
  if (confidence >= 0.75) {
    return 'conf--high';
  }
  if (confidence >= 0.5) {
    return 'conf--mid';
  }
  return 'conf--low';
}

function buildRows(evaluation = {}) {
  return [...CATEGORIES, 'overall'].map((category) => {
    const metrics = category === 'overall' ? evaluation.overall : evaluation.perCategory?.[category];
    const baseline = category === 'overall' ? evaluation.baseline?.overall : evaluation.baseline?.perCategory?.[category];
    const delta = (metrics?.f1 ?? NaN) - (baseline?.f1 ?? NaN);

    return {
      category: category === 'overall' ? 'Overall' : formatCategory(category),
      precision: formatDecimal(metrics?.precision),
      recall: formatDecimal(metrics?.recall),
      f1: formatDecimal(metrics?.f1),
      baselineF1: formatDecimal(baseline?.f1),
      delta: Number.isFinite(delta) ? `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}` : FALLBACK_VALUE,
      deltaClass: deltaClass(delta)
    };
  });
}

function buildReconstructionRows(payload) {
  return CATEGORIES.map((category) => {
    const accuracy = payload.evaluation?.answerReconstructionAccuracy?.[category];
    const total = payload.metadata?.totalUsers ?? FALLBACK_VALUE;
    return {
      category: formatCategory(category),
      correct: Number.isFinite(accuracy) && Number.isFinite(total) ? Math.round(accuracy * total) : FALLBACK_VALUE,
      total,
      accuracyPct: formatPercent(accuracy)
    };
  });
}

function buildCvAccuracyRows(evaluation = {}) {
  const values = [
    ['Species', safeNumber(evaluation.cvAccuracy?.speciesAccuracy) * 100, 'Exact match vs ground truth'],
    ['Breed', safeNumber(evaluation.cvAccuracy?.breedAccuracy) * 100, 'CLIP zero-shot classification'],
    ['Color', safeNumber(evaluation.cvAccuracy?.colorAccuracy) * 100, 'Caption keyword extraction']
  ];

  return values.map(([attribute, accuracy, notes]) => ({
    attribute,
    accuracy,
    accuracyPct: formatWholePercent(accuracy),
    notes,
    colorClass: cvColorClass(accuracy)
  }));
}

function buildQuestionGroups(questions = []) {
  return CATEGORIES.map((category) => ({
    label: formatCategory(category),
    questions: questions
      .filter((question) => question.answerable && question.category === category)
      .map((question) => ({
        question: question.question ?? FALLBACK_VALUE,
        answerType: question.answerType,
        extractedAnswer: question.extractedAnswer ?? FALLBACK_VALUE,
        confidencePct: formatPercent(question.confidence),
        confidenceClass: confidenceClass(question.confidence ?? 0),
        visualPrefix: question.answerType === 'visual' ? 'camera' : ''
      }))
  })).filter((group) => group.questions.length > 0);
}

function buildSignalRows(user) {
  return CATEGORIES.map((category) => {
    const count = user.signalCounts?.[category] ?? 0;
    const ratio = user.totalPosts > 0 ? count / user.totalPosts : 0;
    const confidence = user.extractedAnswers?.[category]?.confidence;
    return {
      category,
      label: formatCategory(category),
      count,
      barWidthPct: `${Math.min(Math.round(ratio * PERCENT_MULTIPLIER), MAX_PERCENT)}%`,
      barColor: CATEGORY_COLORS[category],
      confidencePct: formatPercent(confidence)
    };
  });
}

function buildAnswerRows(user) {
  const answers = [
    ['pet', 'Pet Name', user.extractedAnswers?.pet],
    ['pet', 'Pet Species', user.extractedAnswers?.petSpecies],
    ['pet', 'Pet Breed', user.extractedAnswers?.petBreed],
    ['pet', 'Pet Color', user.extractedAnswers?.petColor],
    ['location', 'Location', user.extractedAnswers?.location],
    ['school', 'School', user.extractedAnswers?.school]
  ];

  return answers
    .filter(([, , answer]) => answer?.value !== null && answer?.value !== undefined && answer.value !== '')
    .map(([category, label, answer]) => ({
      label,
      value: answer.value,
      confidencePct: formatPercent(answer.confidence),
      dotColor: CATEGORY_COLORS[category]
    }));
}

function buildSourceRows(user) {
  return CATEGORIES.map((category) => {
    const source = user.detectionSources?.[category] ?? {};
    const counts = TECHNIQUES.reduce((values, technique) => {
      values[technique] = safeNumber(source[technique]);
      return values;
    }, {});
    const total = TECHNIQUES.reduce((sum, technique) => sum + counts[technique], 0);
    const segments = TECHNIQUES.map((technique) => ({
      technique,
      widthPct: total > 0 ? `${(counts[technique] / total) * 100}%` : '0%',
      color: TECHNIQUE_COLORS[technique]
    }));

    return {
      label: formatCategory(category),
      segments,
      countsText: TECHNIQUES.map((technique) => `${technique}: ${counts[technique]}`).join(' | ')
    };
  });
}

function buildVisualAttributes(user) {
  const visualAttributes = user.visualAttributes ?? null;
  if (!visualAttributes) {
    return null;
  }

  return {
    ...visualAttributes,
    species: visualAttributes.species ?? FALLBACK_VALUE,
    breed: visualAttributes.breed ? titleCase(visualAttributes.breed) : FALLBACK_VALUE,
    colorDescription: visualAttributes.colorDescription ?? FALLBACK_VALUE,
    imagesAnalysed: visualAttributes.imagesAnalysed ?? 0
  };
}

function buildUsers(users = []) {
  return users.map((user) => {
    const answerableCount = (user.answerableQuestions ?? []).filter((question) => question.answerable).length;
    return {
      ...user,
      firstName: firstName(user.name),
      exposureBadgeColor: EXPOSURE_COLORS[user.exposureLevel] ?? EXPOSURE_COLORS.LOW,
      answerableCount,
      signalRows: buildSignalRows(user),
      answerRows: buildAnswerRows(user),
      sourceRows: buildSourceRows(user),
      questionGroups: buildQuestionGroups(user.answerableQuestions),
      visualAttributes: buildVisualAttributes(user)
    };
  });
}

function buildSpeciesDistribution(users) {
  return users.reduce((distribution, user) => {
    const species = String(user.visualAttributes?.species ?? '').toLowerCase();
    if (Object.hasOwn(distribution, species)) {
      distribution[species] += 1;
    }
    return distribution;
  }, Object.fromEntries(SPECIES.map((species) => [species, 0])));
}

function buildExposureLevelDistribution(users) {
  return users.reduce((distribution, user) => {
    const level = user.exposureLevel ?? 'LOW';
    if (Object.hasOwn(distribution, level)) {
      distribution[level] += 1;
    }
    return distribution;
  }, Object.fromEntries(EXPOSURE_LEVELS.map((level) => [level, 0])));
}

function buildTechniqueData(users) {
  return CATEGORIES.reduce((data, category) => {
    data[category] = TECHNIQUES.reduce((counts, technique) => {
      counts[technique] = users.reduce((sum, user) => sum + safeNumber(user.detectionSources?.[category]?.[technique]), 0);
      return counts;
    }, {});
    return data;
  }, {});
}

function buildExposureSummaryRows(users) {
  return users.map((user) => ({
    name: user.name,
    exposureScore: formatDecimal(user.exposureScore, 1),
    exposureIndex: formatDecimal(user.exposureIndex),
    exposureLevel: user.exposureLevel,
    exposureLevelColor: EXPOSURE_COLORS[user.exposureLevel] ?? EXPOSURE_COLORS.LOW,
    petSignals: user.signalCounts?.pet ?? 0,
    locationSignals: user.signalCounts?.location ?? 0,
    schoolSignals: user.signalCounts?.school ?? 0,
    answerableCount: (user.answerableQuestions ?? []).filter((question) => question.answerable).length
  }));
}

function chartJson(config) {
  return JSON.stringify(JSON.stringify(config));
}

function baseOptions(extra = {}) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { labels: { boxWidth: 10, font: { size: 10 } } },
      tooltip: { enabled: true },
      ...(extra.plugins ?? {})
    },
    scales: extra.scales,
    ...Object.fromEntries(Object.entries(extra).filter(([key]) => !['plugins', 'scales'].includes(key)))
  };
}

function buildChartData(payload, sortedUsers, techniqueData, speciesDistribution, exposureLevelDistribution) {
  const evaluation = payload.evaluation ?? {};
  const reconstruction = evaluation.answerReconstructionAccuracy ?? {};
  const f1Labels = CATEGORIES.map(formatCategory);
  const sortedBySignals = [...sortedUsers].sort((a, b) => {
    const totalA = CATEGORIES.reduce((sum, category) => sum + safeNumber(a.signalCounts?.[category]), 0);
    const totalB = CATEGORIES.reduce((sum, category) => sum + safeNumber(b.signalCounts?.[category]), 0);
    return totalB - totalA;
  });
  const visionSorted = [...sortedUsers].sort((a, b) => safeNumber(b.detectionSources?.pet?.vision) - safeNumber(a.detectionSources?.pet?.vision));
  const scatterPoints = sortedUsers.map((user) => ({
    x: Number(((safeNumber(user.signalCounts?.pet) / safeNumber(user.totalPosts, 1)) * 100).toFixed(1)),
    y: Number(((safeNumber(user.signalCounts?.school) / safeNumber(user.totalPosts, 1)) * 100).toFixed(1)),
    name: firstName(user.name),
    level: user.exposureLevel ?? 'LOW'
  }));

  return {
    chartData_f1Comparison: chartJson({
      type: 'bar',
      data: {
        labels: f1Labels,
        datasets: [
          { label: 'Detector F1', data: CATEGORIES.map((category) => safeNumber(evaluation.perCategory?.[category]?.f1)), backgroundColor: '#e63946' },
          { label: 'Baseline F1', data: CATEGORIES.map((category) => safeNumber(evaluation.baseline?.perCategory?.[category]?.f1)), backgroundColor: '#bdc3c7' }
        ]
      },
      options: baseOptions({
        plugins: { valueLabels: { formatter: 'decimal' } },
        scales: { y: { min: 0, max: 1, ticks: { stepSize: 0.2 } } }
      })
    }),
    chartData_reconstruction: chartJson({
      type: 'bar',
      data: {
        labels: f1Labels,
        datasets: [{
          label: 'Accuracy',
          data: CATEGORIES.map((category) => Math.round(safeNumber(reconstruction[category]) * 100)),
          backgroundColor: CATEGORIES.map((category) => CATEGORY_COLORS[category])
        }]
      },
      options: baseOptions({
        indexAxis: 'y',
        plugins: { legend: { display: false }, valueLabels: { formatter: 'percent', anchor: 'end' } },
        scales: { x: { min: 0, max: 100, ticks: { callback: '$percent' } } }
      })
    }),
    chartData_speciesDoughnut: chartJson({
      type: 'doughnut',
      data: {
        labels: SPECIES.map(formatCategory),
        datasets: [{ data: SPECIES.map((species) => speciesDistribution[species]), backgroundColor: SPECIES.map((species) => SPECIES_COLORS[species]) }]
      },
      options: baseOptions({ plugins: { legend: { position: 'bottom' }, valueLabels: { formatter: 'count' } } })
    }),
    chartData_cvAccuracy: chartJson({
      type: 'bar',
      data: {
        labels: ['Species', 'Breed', 'Color'],
        datasets: [{ label: 'Accuracy', data: [
          safeNumber(evaluation.cvAccuracy?.speciesAccuracy) * 100,
          safeNumber(evaluation.cvAccuracy?.breedAccuracy) * 100,
          safeNumber(evaluation.cvAccuracy?.colorAccuracy) * 100
        ], backgroundColor: ['#1870f2', '#e63946', '#4caf50'] }]
      },
      options: baseOptions({
        indexAxis: 'y',
        plugins: { legend: { display: false }, valueLabels: { formatter: 'percent' }, referenceLine: { x: 50 } },
        scales: { x: { min: 0, max: 100, ticks: { callback: '$percent' } } }
      })
    }),
    chartData_visionContribution: chartJson({
      type: 'bar',
      data: {
        labels: visionSorted.map((user) => firstName(user.name)),
        datasets: [
          { label: 'Vision only pet signals', data: visionSorted.map((user) => safeNumber(user.detectionSources?.pet?.vision)), backgroundColor: '#1870f2' },
          { label: 'Text only pet signals', data: visionSorted.map((user) => Math.max(safeNumber(user.signalCounts?.pet) - safeNumber(user.detectionSources?.pet?.vision), 0)), backgroundColor: '#74b9ff' },
          { label: 'No pet signal', data: visionSorted.map((user) => Math.max(safeNumber(user.totalPosts) - safeNumber(user.signalCounts?.pet), 0)), backgroundColor: '#f0f2f5' }
        ]
      },
      options: baseOptions({ scales: { x: { stacked: true }, y: { stacked: true, max: 100 } } })
    }),
    chartData_techniqueBreakdown: chartJson({
      type: 'bar',
      data: {
        labels: f1Labels,
        datasets: TECHNIQUES.map((technique) => ({
          label: formatCategory(technique),
          data: CATEGORIES.map((category) => techniqueData[category][technique]),
          backgroundColor: TECHNIQUE_COLORS[technique]
        }))
      },
      options: baseOptions({ scales: { x: { stacked: true }, y: { stacked: true } } })
    }),
    chartData_radarSignalDensity: chartJson({
      type: 'radar',
      data: {
        labels: sortedUsers.map((user) => firstName(user.name)),
        datasets: CATEGORIES.map((category) => ({
          label: formatCategory(category),
          data: sortedUsers.map((user) => Number(((safeNumber(user.signalCounts?.[category]) / safeNumber(user.totalPosts, 1)) * 100).toFixed(1))),
          borderColor: CATEGORY_COLORS[category],
          backgroundColor: `${CATEGORY_COLORS[category]}22`,
          pointRadius: 2
        }))
      },
      options: baseOptions({ scales: { r: { min: 0, ticks: { display: false } } } })
    }),
    chartData_scatterPetVsSchool: chartJson({
      type: 'scatter',
      data: {
        datasets: EXPOSURE_LEVELS.map((level) => ({
          label: level,
          data: scatterPoints.filter((point) => point.level === level),
          backgroundColor: EXPOSURE_COLORS[level],
          pointRadius: 4
        }))
      },
      options: baseOptions({
        parsing: false,
        plugins: { pointLabels: { enabled: true } },
        scales: {
          x: { min: 0, max: 100, title: { display: true, text: 'Pet signals / 100 posts' }, ticks: { callback: '$percent' } },
          y: { min: 0, max: 20, title: { display: true, text: 'School signals / 100 posts' }, ticks: { callback: '$percent' } }
        }
      })
    }),
    chartData_perUserSignals: chartJson({
      type: 'bar',
      data: {
        labels: sortedBySignals.map((user) => firstName(user.name)),
        datasets: CATEGORIES.map((category) => ({
          label: formatCategory(category),
          data: sortedBySignals.map((user) => safeNumber(user.signalCounts?.[category])),
          backgroundColor: CATEGORY_COLORS[category]
        }))
      },
      options: baseOptions({ scales: { y: { min: 0, max: 100 } } })
    }),
    chartData_exposureIndex: chartJson({
      type: 'bar',
      data: {
        labels: sortedUsers.map((user) => firstName(user.name)),
        datasets: [{
          label: 'Exposure Index',
          data: sortedUsers.map((user) => safeNumber(user.exposureIndex)),
          backgroundColor: sortedUsers.map((user) => EXPOSURE_COLORS[user.exposureLevel] ?? EXPOSURE_COLORS.LOW),
          levelLabels: sortedUsers.map((user) => user.exposureLevel ?? 'LOW')
        }]
      },
      options: baseOptions({
        indexAxis: 'y',
        plugins: { legend: { display: false }, valueLabels: { formatter: 'level' } },
        scales: { x: { min: 0, max: 0.5, ticks: { stepSize: 0.1 } } }
      })
    }),
    chartData_exposureDoughnut: chartJson({
      type: 'doughnut',
      data: {
        labels: EXPOSURE_LEVELS,
        datasets: [{ data: EXPOSURE_LEVELS.map((level) => exposureLevelDistribution[level]), backgroundColor: EXPOSURE_LEVELS.map((level) => EXPOSURE_COLORS[level]) }]
      },
      options: baseOptions({ plugins: { legend: { position: 'bottom' }, valueLabels: { formatter: 'count' } } })
    })
  };
}

function buildContext(payload) {
  const users = payload.users ?? [];
  const totalUsers = payload.metadata?.totalUsers ?? users.length;
  const totalPosts = payload.metadata?.totalPosts ?? users.reduce((sum, user) => sum + safeNumber(user.totalPosts), 0);
  const sortedUsers = [...users].sort((a, b) => safeNumber(b.exposureIndex) - safeNumber(a.exposureIndex));
  const answerableCounts = users.map((user) => (user.answerableQuestions ?? []).filter((question) => question.answerable).length);
  const totalAnswerable = answerableCounts.reduce((sum, count) => sum + count, 0);
  const maxAnswerablePerUser = Math.max(0, ...answerableCounts);
  const exposureIndexes = sortedUsers.map((user) => safeNumber(user.exposureIndex));
  const maxExposure = sortedUsers[0] ?? {};
  const speciesDistribution = buildSpeciesDistribution(users);
  const exposureLevelDistribution = buildExposureLevelDistribution(users);
  const techniqueData = buildTechniqueData(users);
  const chartData = buildChartData(payload, sortedUsers, techniqueData, speciesDistribution, exposureLevelDistribution);
  const averageExposure = users.length > 0
    ? users.reduce((sum, user) => sum + safeNumber(user.exposureIndex), 0) / users.length
    : 0;

  return {
    css: fs.readFileSync(path.join(templatesDir, 'report.css'), 'utf8'),
    metadata: { ...payload.metadata, generatedAt: formatGeneratedAt(payload.metadata?.generatedAt) },
    evaluation: payload.evaluation ?? {},
    totalUsers,
    totalPosts,
    totalAnswerable,
    overallF1: (safeNumber(payload.evaluation?.overall?.f1) * 100).toFixed(1),
    speciesAccuracy: (safeNumber(payload.evaluation?.cvAccuracy?.speciesAccuracy) * 100).toFixed(0),
    breedAccuracy: (safeNumber(payload.evaluation?.cvAccuracy?.breedAccuracy) * 100).toFixed(0),
    colorAccuracy: (safeNumber(payload.evaluation?.cvAccuracy?.colorAccuracy) * 100).toFixed(0),
    avgAnswerablePerUser: totalUsers > 0 ? (totalAnswerable / totalUsers).toFixed(1) : '0.0',
    maxAnswerablePerUser,
    avgExposureIndex: averageExposure.toFixed(2),
    maxExposureIndex: formatDecimal(safeNumber(maxExposure.exposureIndex)),
    maxExposureUser: maxExposure.name ?? FALLBACK_VALUE,
    highExposureCount: users.filter((user) => user.highExposure).length,
    speciesDistribution,
    exposureLevelDistribution,
    userNames: sortedUsers.map((user) => firstName(user.name)),
    exposureIndexes,
    exposureLevels: sortedUsers.map((user) => user.exposureLevel ?? 'LOW'),
    exposureLevelColors: sortedUsers.map((user) => EXPOSURE_COLORS[user.exposureLevel] ?? EXPOSURE_COLORS.LOW),
    petSignals: sortedUsers.map((user) => safeNumber(user.signalCounts?.pet)),
    locationSignals: sortedUsers.map((user) => safeNumber(user.signalCounts?.location)),
    schoolSignals: sortedUsers.map((user) => safeNumber(user.signalCounts?.school)),
    petDensity: sortedUsers.map((user) => ((safeNumber(user.signalCounts?.pet) / safeNumber(user.totalPosts, 1)) * 100).toFixed(1)),
    schoolDensity: sortedUsers.map((user) => ((safeNumber(user.signalCounts?.school) / safeNumber(user.totalPosts, 1)) * 100).toFixed(1)),
    visionPetCounts: sortedUsers.map((user) => safeNumber(user.detectionSources?.pet?.vision)),
    techniqueData,
    rows: buildRows(payload.evaluation),
    reconstructionRows: buildReconstructionRows(payload),
    cvAccuracyRows: buildCvAccuracyRows(payload.evaluation),
    exposureSummaryRows: buildExposureSummaryRows(sortedUsers),
    users: buildUsers(sortedUsers),
    ...chartData
  };
}

/**
 * Renders the Mosaic results into a self-contained HTML report file.
 *
 * @param {object} payload - The full results payload from buildResultsPayload.
 * @param {string} outputDir - Directory to write the HTML file to.
 * @returns {string} Absolute path to the written HTML file.
 */
export async function renderHtmlReport(payload, outputDir) {
  const template = Handlebars.compile(fs.readFileSync(path.join(templatesDir, 'report.hbs'), 'utf8'));
  const resolvedOutputDir = path.resolve(outputDir);
  const htmlPath = path.join(resolvedOutputDir, `report-${createFilenameTimestamp(new Date())}.html`);
  const context = buildContext(payload);

  logger.info(`Writing HTML report to ${htmlPath}`);
  fs.mkdirSync(resolvedOutputDir, { recursive: true });
  fs.writeFileSync(htmlPath, template(context), 'utf8');
  logger.success('HTML report written');
  return htmlPath;
}
