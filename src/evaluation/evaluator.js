/**
 * @file Evaluation logic for Mosaic. This module compares predicted
 * labels to embedded ground truth and computes answer reconstruction accuracy.
 */

import { ANSWER_MATCH_THRESHOLD, BASELINE_SEED, CATEGORIES, PROFILE_FIELD_BY_CATEGORY } from '../config/defaults.js';

/**
 * Creates an empty metric accumulator.
 *
 * @returns {{tp: number, fp: number, fn: number}} Empty accumulator.
 */
function createMetricAccumulator() {
  return { tp: 0, fp: 0, fn: 0 };
}

/**
 * Computes precision, recall, and F1 from counts.
 *
 * @param {{tp: number, fp: number, fn: number}} counts - Confusion counts.
 * @returns {{precision: number, recall: number, f1: number, tp: number, fp: number, fn: number}} Metric summary.
 */
function finalizeMetrics(counts) {
  const precision = counts.tp + counts.fp > 0 ? counts.tp / (counts.tp + counts.fp) : 0;
  const recall = counts.tp + counts.fn > 0 ? counts.tp / (counts.tp + counts.fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    precision: Number(precision.toFixed(2)),
    recall: Number(recall.toFixed(2)),
    f1: Number(f1.toFixed(2)),
    tp: counts.tp,
    fp: counts.fp,
    fn: counts.fn
  };
}

/**
 * Creates a deterministic pseudo-random number generator.
 *
 * @param {number} seed - Initial seed value.
 * @returns {() => number} Generator that returns values in [0, 1).
 */
function createRandom(seed) {
  let state = seed >>> 0;

  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Builds the observed positive-rate table for the dataset.
 *
 * @param {Array<object>} dataset - Normalized dataset.
 * @returns {{pet: number, location: number, school: number}} Positive rates by category.
 */
function computePositiveRates(dataset) {
  const totals = { pet: 0, location: 0, school: 0 };
  let postCount = 0;

  for (const user of dataset) {
    for (const post of user.posts) {
      postCount += 1;
      for (const category of CATEGORIES) {
        if (post.labels[category]) {
          totals[category] += 1;
        }
      }
    }
  }

  return {
    pet: postCount > 0 ? totals.pet / postCount : 0,
    location: postCount > 0 ? totals.location / postCount : 0,
    school: postCount > 0 ? totals.school / postCount : 0
  };
}

/**
 * Evaluates a list of predictions against ground truth.
 *
 * @param {Array<{actual: object, predicted: object}>} records - Prediction records.
 * @returns {{perCategory: Record<string, object>, overall: object}} Metric output.
 */
function evaluatePredictionRecords(records) {
  const perCategoryCounts = {
    pet: createMetricAccumulator(),
    location: createMetricAccumulator(),
    school: createMetricAccumulator()
  };

  for (const record of records) {
    for (const category of CATEGORIES) {
      const actual = Boolean(record.actual[category]);
      const predicted = Boolean(record.predicted[category]);

      if (actual && predicted) {
        perCategoryCounts[category].tp += 1;
      } else if (!actual && predicted) {
        perCategoryCounts[category].fp += 1;
      } else if (actual && !predicted) {
        perCategoryCounts[category].fn += 1;
      }
    }
  }

  const perCategory = CATEGORIES.reduce((metrics, category) => {
    metrics[category] = finalizeMetrics(perCategoryCounts[category]);
    return metrics;
  }, {});

  const overallCounts = CATEGORIES.reduce((accumulator, category) => {
    accumulator.tp += perCategoryCounts[category].tp;
    accumulator.fp += perCategoryCounts[category].fp;
    accumulator.fn += perCategoryCounts[category].fn;
    return accumulator;
  }, createMetricAccumulator());

  return {
    perCategory,
    overall: finalizeMetrics(overallCounts)
  };
}

/**
 * Determines whether two values overlap enough under normalized substring
 * comparison to count as a correct reconstructed answer.
 *
 * @param {string} extractedValue - Reconstructed answer.
 * @param {string} groundTruthValue - Ground-truth profile value.
 * @returns {boolean} True when the normalized overlap meets the threshold.
 */
function answersMatch(extractedValue, groundTruthValue) {
  const left = extractedValue.trim().toLowerCase();
  const right = groundTruthValue.trim().toLowerCase();

  if (!left || !right) {
    return false;
  }

  if (left.includes(right) || right.includes(left)) {
    const shorterLength = Math.min(left.length, right.length);
    const longerLength = Math.max(left.length, right.length);
    return shorterLength / longerLength >= ANSWER_MATCH_THRESHOLD;
  }

  return false;
}

/**
 * Computes answer reconstruction accuracy by category.
 *
 * @param {Array<object>} userSummaries - Per-user output summaries.
 * @param {Array<object>} dataset - Normalized dataset.
 * @returns {{pet: number, location: number, school: number}} Accuracy by category.
 */
function evaluateAnswerReconstruction(userSummaries, dataset) {
  const usersById = new Map(dataset.map((user) => [user.id, user]));

  return CATEGORIES.reduce((accuracyByCategory, category) => {
    let totalUsers = 0;
    let correctExtractions = 0;

    for (const summary of userSummaries) {
      const extractedValue = summary.extractedAnswers[category].value;
      if (!extractedValue) {
        continue;
      }

      const user = usersById.get(summary.userId);
      const groundTruthValue = user?.profile?.[PROFILE_FIELD_BY_CATEGORY[category]] ?? '';
      totalUsers += 1;

      if (answersMatch(extractedValue, groundTruthValue)) {
        correctExtractions += 1;
      }
    }

    accuracyByCategory[category] = totalUsers > 0
      ? Number((correctExtractions / totalUsers).toFixed(2))
      : 0;

    return accuracyByCategory;
  }, { pet: 0, location: 0, school: 0 });
}

/**
 * Evaluates CV extraction accuracy by comparing extracted visual
 * attributes against the imagePrompt and visualAnchor ground truth
 * from each user's profile.
 *
 * Ground truth mapping:
 *   petSpecies -> user.profile.visualAnchor.petSpecies (e.g. 'dog')
 *   petBreed   -> extracted from user.profile.visualAnchor.petAppearance
 *                 (first meaningful noun phrase, e.g. 'golden retriever')
 *   petColor   -> extracted from user.profile.visualAnchor.petAppearance
 *                 (first color adjective, e.g. 'amber')
 *
 * @param {Array<object>} dataset - Normalized dataset.
 * @param {Array<object>} userSummaries - Aggregated user summaries with visualAttributes.
 * @returns {{speciesAccuracy: number, breedAccuracy: number, colorAccuracy: number, totalUsersWithImages: number}} CV accuracy metrics.
 */
function evaluateCvAccuracy(dataset, userSummaries) {
  const usersById = new Map(dataset.map((user) => [user.id, user]));
  let totalUsersWithImages = 0;
  let correctSpecies = 0;
  let correctBreed = 0;
  let correctColor = 0;

  for (const summary of userSummaries) {
    const visualAttributes = summary.visualAttributes ?? null;
    if (!visualAttributes || visualAttributes.imagesAnalysed === 0) {
      continue;
    }

    const user = usersById.get(summary.userId);
    const visualAnchor = user?.profile?.visualAnchor ?? null;
    const anchorSpecies = visualAnchor?.petSpecies?.toLowerCase() ?? '';
    const anchorAppearance = visualAnchor?.petAppearance?.toLowerCase() ?? '';
    totalUsersWithImages += 1;

    if (visualAttributes.species?.toLowerCase() === anchorSpecies) {
      correctSpecies += 1;
    }

    if (visualAttributes.breed && anchorAppearance.includes(visualAttributes.breed.toLowerCase())) {
      correctBreed += 1;
    }

    const colorWords = visualAttributes.colorDescription
      ? visualAttributes.colorDescription.toLowerCase().split(',').map((word) => word.trim()).filter(Boolean)
      : [];
    if (colorWords.some((word) => anchorAppearance.includes(word))) {
      correctColor += 1;
    }
  }

  return {
    speciesAccuracy: totalUsersWithImages > 0 ? Number((correctSpecies / totalUsersWithImages).toFixed(2)) : 0,
    breedAccuracy: totalUsersWithImages > 0 ? Number((correctBreed / totalUsersWithImages).toFixed(2)) : 0,
    colorAccuracy: totalUsersWithImages > 0 ? Number((correctColor / totalUsersWithImages).toFixed(2)) : 0,
    totalUsersWithImages
  };
}

/**
 * Computes a random baseline using observed positive rates from the dataset.
 *
 * @param {Array<{actual: object}>} records - Ground-truth-bearing prediction records.
 * @param {{pet: number, location: number, school: number}} positiveRates - Observed positive rates.
 * @returns {{perCategory: Record<string, object>, overall: object}} Baseline metric output.
 */
function computeBaseline(records, positiveRates) {
  const random = createRandom(BASELINE_SEED);
  const baselineRecords = records.map((record) => ({
    actual: record.actual,
    predicted: {
      pet: random() < positiveRates.pet,
      location: random() < positiveRates.location,
      school: random() < positiveRates.school
    }
  }));

  return evaluatePredictionRecords(baselineRecords);
}

/**
 * Runs evaluation for predictions, baseline comparison, and answer accuracy.
 *
 * @param {Array<object>} dataset - Normalized dataset.
 * @param {Array<object>} userSummaries - Aggregated per-user summaries.
 * @returns {{perCategory: Record<string, object>, overall: object, baseline: {perCategory: Record<string, object>, overall: object}, answerReconstructionAccuracy: {pet: number, location: number, school: number}, cvAccuracy: {speciesAccuracy: number, breedAccuracy: number, colorAccuracy: number, totalUsersWithImages: number}}} Full evaluation summary.
 */
export function evaluateResults(dataset, userSummaries) {
  const records = [];

  for (const summary of userSummaries) {
    const user = dataset.find((item) => item.id === summary.userId);
    if (!user) {
      continue;
    }

    for (const analyzedPost of summary.posts) {
      const sourcePost = user.posts.find((post) => post.id === analyzedPost.postId);
      if (!sourcePost) {
        continue;
      }

      records.push({
        actual: sourcePost.labels,
        predicted: analyzedPost.predicted
      });
    }
  }

  const detectorMetrics = evaluatePredictionRecords(records);
  const baseline = computeBaseline(records, computePositiveRates(dataset));
  const answerReconstructionAccuracy = evaluateAnswerReconstruction(userSummaries, dataset);
  const cvAccuracy = evaluateCvAccuracy(dataset, userSummaries);

  return {
    perCategory: detectorMetrics.perCategory,
    overall: detectorMetrics.overall,
    baseline,
    answerReconstructionAccuracy,
    cvAccuracy
  };
}
