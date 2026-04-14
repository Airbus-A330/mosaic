/**
 * @file Confidence scoring for reconstructed identity signals. Scores are
 * computed from density, corroboration, and answer coherence sub-scores.
 */

import { CONFIDENCE_THRESHOLD, CONFIDENCE_WEIGHTS } from '../config/defaults.js';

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
 * Counts how many distinct techniques fired for a category.
 *
 * @param {{keyword: number, regex: number, ner: number, vision: number}} detectionSources - Source counts.
 * @returns {number} Distinct non-zero technique count.
 */
function countDistinctTechniques(detectionSources) {
  return Object.values(detectionSources).filter((count) => count > 0).length;
}

/**
 * Computes the confidence score for a single category.
 *
 * Formula:
 * confidence = (densityWeight * density) +
 *              (corroborationWeight * corroboration) +
 *              (coherenceWeight * coherence)
 *
 * Where:
 * density = min(signalCount / totalPosts, 1)
 * corroboration = distinctTechniques / 4 (keyword, regex, ner, vision)
 * coherence = topFrequency / candidateCount, or 0 when no answer is extracted
 *
 * @param {number} signalCount - Number of posts flagged for the category.
 * @param {number} totalPosts - Total posts analyzed for the user.
 * @param {{keyword: number, regex: number, ner: number, vision: number}} detectionSources - Per-technique source counts.
 * @param {{value: string|null, candidateCount: number, topFrequency: number}} extractedAnswer - Extraction summary for the category.
 * @returns {number} Confidence score in the range 0.00 to 1.00.
 *   This category-level score is later applied only to name-type questions.
 */
export function scoreCategoryConfidence(signalCount, totalPosts, detectionSources, extractedAnswer) {
  const density = totalPosts > 0 ? Math.min(signalCount / totalPosts, 1) : 0;
  const corroboration = countDistinctTechniques(detectionSources) / 4;
  const coherence = extractedAnswer.value && extractedAnswer.candidateCount > 0
    ? extractedAnswer.topFrequency / extractedAnswer.candidateCount
    : 0;

  const confidence =
    (CONFIDENCE_WEIGHTS.density * density) +
    (CONFIDENCE_WEIGHTS.corroboration * corroboration) +
    (CONFIDENCE_WEIGHTS.coherence * coherence);

  return roundScore(confidence);
}

/**
 * Maps question-bank entries to user-specific answerability decisions.
 *
 * For answerType "visual", the question's visualField property routes to
 * extractedAnswers.petSpecies, extractedAnswers.petBreed, or
 * extractedAnswers.petColor. Visual confidence is based on candidate coherence.
 *
 * @param {Array<{id: string, category: string, answerType: string, question: string, visualField?: string}>} questions - Valid question bank entries.
 * @param {{pet: number, location: number, school: number}} signalCounts - User signal counts.
 * @param {{pet: number, location: number, school: number}} confidenceByCategory - User confidence scores.
 * @param {{pet: {value: string|null}, location: {value: string|null}, school: {value: string|null}, petSpecies: {value: string|null, candidateCount: number, topFrequency: number}, petBreed: {value: string|null, candidateCount: number, topFrequency: number}, petColor: {value: string|null, candidateCount: number, topFrequency: number}}} extractedAnswers - Extracted answers by category.
 * @returns {Array<{id: string, category: string, question: string, answerType: string, visualField?: string|null, extractedAnswer: string|null, confidence: number, answerable: boolean}>} User-mapped question results.
 */
export function mapAnswerableQuestions(questions, signalCounts, confidenceByCategory, extractedAnswers) {
  return questions
    .filter((question) => signalCounts[question.category] > 0)
    .map((question) => {
      const categoryConfidence = confidenceByCategory[question.category];
      const isNameQuestion = question.answerType === 'name';
      const isVisualQuestion = question.answerType === 'visual';

      if (isVisualQuestion) {
        const visualField = question.visualField ?? null;
        const visualAnswer = visualField && extractedAnswers[visualField]
          ? extractedAnswers[visualField]
          : null;
        const extractedAnswer = visualAnswer?.value ?? null;
        const confidence = visualAnswer?.candidateCount > 0
          ? roundScore(visualAnswer.topFrequency / visualAnswer.candidateCount)
          : 0;
        const answerable =
          confidence >= CONFIDENCE_THRESHOLD && extractedAnswer !== null;

        return {
          id: question.id,
          category: question.category,
          question: question.question,
          answerType: 'visual',
          visualField,
          extractedAnswer,
          confidence,
          answerable
        };
      }

      const extractedAnswer = extractedAnswers[question.category].value;

      const answerable =
        isNameQuestion &&
        categoryConfidence >= CONFIDENCE_THRESHOLD &&
        extractedAnswer !== null;

      const confidence = isNameQuestion ? categoryConfidence : 0;

      return {
        id: question.id,
        category: question.category,
        question: question.question,
        answerType: question.answerType,
        extractedAnswer: isNameQuestion ? extractedAnswer : null,
        confidence,
        answerable
      };
    });
}
