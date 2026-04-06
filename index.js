/**
 * @file Entry point for Mosaic. This file orchestrates dataset loading,
 * layered detection, signal aggregation, scoring, evaluation, reporting, and
 * results persistence for synthetic social media analysis.
 */

import {
  CATEGORIES,
  DATASET_PATH,
  IMAGE_BASE_PATH,
  OUTPUT_DIR,
  QUESTION_BANK_PATH,
  USE_LLM_PET_DETECTION,
  USE_VISION_DETECTION,
  VISION_CACHE_PATH
} from './src/config/defaults.js';
import { matchKeywords } from './src/detection/keywordMatcher.js';
import { matchRegex } from './src/detection/regexMatcher.js';
import { matchNamedEntities } from './src/detection/nerMatcher.js';
import { detectPetsForUser } from './src/detection/petLlmDetector.js';
import { initVisionPipeline, analyseImagesForUser } from './src/detection/imageAnalyzer.js';
import { loadVisionCache, saveVisionCache } from './src/detection/visionCache.js';
import { aggregateSignals } from './src/detection/signalAggregator.js';
import { scoreCategoryConfidence, mapAnswerableQuestions } from './src/detection/confidenceScorer.js';
import { calculateExposure } from './src/detection/exposureCalculator.js';
import { evaluateResults } from './src/evaluation/evaluator.js';
import { generateReport } from './src/evaluation/reportGenerator.js';
import { readDataset } from './src/io/datasetReader.js';
import { loadQuestionBank } from './src/io/questionBankLoader.js';
import { writeResults } from './src/io/resultsWriter.js';
import { logger } from './src/io/logger.js';
import { renderHtmlReport } from './src/report/reportRenderer.js';
import { exportToPdf } from './src/report/reportExporter.js';

/**
 * Runs all detectors on a single post and merges their votes.
 *
 * @param {{id: string, text: string}} post - Normalized post.
 * @param {{hasPet: boolean, petName: string|null}|null} llmResult -
 *   LLM result for this post, or null if LLM was unavailable.
 * @returns {{postId: string, text: string, predicted: {pet: boolean, location: boolean, school: boolean}, techniques: {keyword: object, regex: object, ner: object}, llmPetName: string|null}} Analyzed post record.
 */
function analyzePost(post, llmResult) {
  const keyword = matchKeywords(post.text);
  const regex = matchRegex(post.text);
  const ner = matchNamedEntities(post.text);

  return {
    postId: post.id,
    text: post.text,
    llmPetName: llmResult?.petName ?? null,
    predicted: {
      pet: (llmResult?.hasPet ?? false) || keyword.pet || regex.pet || ner.pet,
      location: keyword.location || regex.location || ner.location,
      school: keyword.school || regex.school || ner.school
    },
    techniques: { keyword, regex, ner }
  };
}

/**
 * Rounds a numeric score to two decimal places.
 *
 * @param {number} value - Raw score.
 * @returns {number} Rounded score.
 */
function roundScore(value) {
  return Number(value.toFixed(2));
}

/**
 * Computes confidence scores for all supported categories.
 *
 * @param {{signalCounts: object, totalPosts: number, detectionSources: object, extractedAnswers: object}} userSummary - Aggregated user summary.
 * @returns {{pet: number, location: number, school: number}} Confidence scores by category.
 */
function scoreUserConfidence(userSummary) {
  return CATEGORIES.reduce((scores, category) => {
    scores[category] = scoreCategoryConfidence(
      userSummary.signalCounts[category],
      userSummary.totalPosts,
      userSummary.detectionSources[category],
      userSummary.extractedAnswers[category]
    );

    return scores;
  }, { pet: 0, location: 0, school: 0 });
}

/**
 * Builds the final user output object written to disk and shown in the report.
 * Output includes text-derived answers, visual answers, and summarized visual
 * attributes when CV image analysis has run.
 *
 * @param {object} userSummary - Aggregated user summary.
 * @param {Array<{id: string, category: string, question: string}>} questions - Valid question bank.
 * @returns {object} Final user-facing results object.
 */
function buildUserOutput(userSummary, questions) {
  const confidenceByCategory = scoreUserConfidence(userSummary);
  const exposure = calculateExposure(userSummary.signalCounts, userSummary.totalPosts);
  const answerableQuestions = mapAnswerableQuestions(
    questions,
    userSummary.signalCounts,
    confidenceByCategory,
    userSummary.extractedAnswers
  );

  return {
    userId: userSummary.userId,
    name: userSummary.name,
    totalPosts: userSummary.totalPosts,
    exposureScore: exposure.exposureScore,
    exposureIndex: exposure.exposureIndex,
    exposureLevel: exposure.exposureLevel,
    highExposure: exposure.highExposure,
    signalCounts: userSummary.signalCounts,
    detectionSources: userSummary.detectionSources,
    extractedAnswers: {
      pet: {
        value: userSummary.extractedAnswers.pet.value,
        confidence: confidenceByCategory.pet
      },
      location: {
        value: userSummary.extractedAnswers.location.value,
        confidence: confidenceByCategory.location
      },
      school: {
        value: userSummary.extractedAnswers.school.value,
        confidence: confidenceByCategory.school
      },
      petSpecies: {
        value: userSummary.extractedAnswers.petSpecies?.value ?? null,
        confidence: userSummary.extractedAnswers.petSpecies?.candidateCount > 0
          ? roundScore(userSummary.extractedAnswers.petSpecies.topFrequency /
              userSummary.extractedAnswers.petSpecies.candidateCount)
          : 0
      },
      petBreed: {
        value: userSummary.extractedAnswers.petBreed?.value ?? null,
        confidence: userSummary.extractedAnswers.petBreed?.candidateCount > 0
          ? roundScore(userSummary.extractedAnswers.petBreed.topFrequency /
              userSummary.extractedAnswers.petBreed.candidateCount)
          : 0
      },
      petColor: {
        value: userSummary.extractedAnswers.petColor?.value ?? null,
        confidence: userSummary.extractedAnswers.petColor?.candidateCount > 0
          ? roundScore(userSummary.extractedAnswers.petColor.topFrequency /
              userSummary.extractedAnswers.petColor.candidateCount)
          : 0
      }
    },
    visualAttributes: userSummary.visualAttributes ?? null,
    answerableQuestions
  };
}

/**
 * Creates the persisted JSON payload.
 *
 * @param {string} datasetPath - Resolved dataset path.
 * @param {number} totalUsers - Number of users analyzed.
 * @param {number} totalPosts - Number of posts analyzed.
 * @param {number} questionBankSize - Number of valid questions loaded.
 * @param {object} evaluation - Evaluation summary.
 * @param {object[]} users - Final user output objects.
 * @returns {object} Serializable results payload.
 */
function buildResultsPayload(datasetPath, totalUsers, totalPosts, questionBankSize, evaluation, users) {
  return {
    metadata: {
      generatedAt: new Date().toISOString(),
      datasetPath,
      totalUsers,
      totalPosts,
      questionBankSize
    },
    evaluation,
    users
  };
}

/**
 * Runs the complete Mosaic pipeline.
 *
 * @returns {Promise<void>} Resolves when processing completes.
 */
async function main() {
  try {
    const { dataset, resolvedPath: datasetPath, totalPosts } = readDataset(DATASET_PATH);
    const { questions } = loadQuestionBank(QUESTION_BANK_PATH);

    logger.info('Running detection pipeline...');
    logger.info(USE_LLM_PET_DETECTION
      ? 'Pet detection: LLM primary (Ollama), rule-based fallback'
      : 'Pet detection: rule-based only (LLM disabled)');
    logger.info(USE_VISION_DETECTION
      ? 'Image analysis: CV enabled (@xenova/transformers, local WASM)'
      : 'Image analysis: disabled');

    const userSummaries = [];
    let visionModels = null;
    let visionCache = {};

    if (USE_VISION_DETECTION) {
      visionModels = await initVisionPipeline();
      if (!visionModels) {
        logger.warn('[Vision] CV models unavailable - skipping image analysis');
      } else {
        visionCache = loadVisionCache(VISION_CACHE_PATH);
        const cachedCount = Object.keys(visionCache).length;
        if (cachedCount > 0) {
          logger.info(`[Vision] Loaded ${cachedCount} cached image result(s)`);
        }
      }
    }

    for (const [userIndex, user] of dataset.entries()) {
      const userName = user.profile?.name ?? 'Unknown User';
      let llmPetResults = new Map();
      let visionResults = new Map();
      logger.debug(`Processing user ${userIndex + 1}/${dataset.length}: ${userName} (${user.posts.length} posts)`);

      if (USE_LLM_PET_DETECTION) {
        logger.info(`[LLM] Analysing pets for ${userName}...`);
        llmPetResults = await detectPetsForUser(user.posts, userName);
        logger.success(`[LLM] ${userName} complete`);
        logger.debug(`[LLM] ${userName}: ${llmPetResults.size} LLM pet result(s) available for merge`);
      }

      if (USE_VISION_DETECTION && visionModels) {
        visionResults = await analyseImagesForUser(
          user.posts,
          IMAGE_BASE_PATH,
          visionModels,
          visionCache,
          userName
        );
      }

      const analyzedPosts = user.posts.map((post) => {
        const llmResult = llmPetResults.get(post.id) ?? null;
        return analyzePost(post, llmResult);
      });

      logger.debug(`Finished detector merge for ${userName}; aggregating user summary`);

      userSummaries.push(aggregateSignals(user, analyzedPosts, visionResults));
      logger.debug(`User ${userIndex + 1}/${dataset.length} complete: ${userName}`);
    }

    logger.success(`Detection complete — ${userSummaries.length} users processed`);
    if (USE_VISION_DETECTION && visionModels) {
      saveVisionCache(VISION_CACHE_PATH, visionCache);
      logger.success('[Vision] Vision cache saved');
    }
    logger.info('Running evaluation against ground truth...');

    const evaluation = evaluateResults(dataset, userSummaries);
    logger.success('Evaluation complete');

    const users = userSummaries.map((summary) => buildUserOutput(summary, questions));
    const payload = buildResultsPayload(datasetPath, dataset.length, totalPosts, questions.length, evaluation, users);
    const resultsPath = writeResults(OUTPUT_DIR, payload);

    logger.info('Rendering HTML report...');
    const htmlReportPath = await renderHtmlReport(payload, OUTPUT_DIR);

    logger.info('Exporting PDF report...');
    const pdfReportPath = await exportToPdf(htmlReportPath, OUTPUT_DIR);

    logger.info('Generating console report...');
    console.log(generateReport(payload.metadata, evaluation, users, resultsPath));
    if (pdfReportPath) {
      logger.success(`PDF report: ${pdfReportPath}`);
    }
    logger.success(`HTML report: ${htmlReportPath}`);
  } catch (error) {
    logger.error(error.message);
    process.exitCode = 1;
  }
}

await main();
