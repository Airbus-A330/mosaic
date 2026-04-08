/**
 * @file Question bank loader and validator. This module reads the security
 * question bank, filters malformed entries, and warns on invalid categories.
 */

import fs from 'fs';
import path from 'path';
import { VALID_ANSWER_TYPES, VALID_QUESTION_CATEGORIES } from '../config/defaults.js';
import { logger } from './logger.js';

/**
 * Normalizes and validates question bank entries.
 *
 * @param {unknown[]} rawQuestions - Parsed JSON array.
 * @returns {Array<{id: string, category: string, answerType: string, question: string, visualField?: string}>} Valid questions.
 */
function normalizeQuestions(rawQuestions) {
  return rawQuestions.reduce((questions, rawQuestion, index) => {
    const item = rawQuestion && typeof rawQuestion === 'object' ? rawQuestion : {};
    const id = typeof item.id === 'string' ? item.id : `question_${index + 1}`;
    const category = typeof item.category === 'string' ? item.category : '';
    const answerType = typeof item.answerType === 'string' &&
      VALID_ANSWER_TYPES.has(item.answerType)
      ? item.answerType
      : 'detail';
    const question = typeof item.question === 'string' ? item.question : '';
    const visualField = typeof item.visualField === 'string' ? item.visualField : null;

    if (!VALID_QUESTION_CATEGORIES.has(category)) {
      logger.warn(`Skipping question "${id}" with unrecognized category "${category}"`);
      return questions;
    }

    if (!question) {
      logger.warn(`Skipping question "${id}" because it has no question text`);
      return questions;
    }

    if (answerType !== item.answerType) {
      logger.warn(`Question "${id}" missing or invalid answerType, defaulting to "detail"`);
    }

    questions.push({
      id,
      category,
      answerType,
      question,
      ...(visualField ? { visualField } : {})
    });
    return questions;
  }, []);
}

/**
 * Reads and validates the security question bank.
 *
 * @param {string} questionBankPath - Relative or absolute path to the question bank.
 * @returns {{questions: Array<object>, resolvedPath: string}} Loaded questions and path metadata.
 * @throws {Error} Thrown when the file cannot be read or parsed.
 */
export function loadQuestionBank(questionBankPath) {
  const resolvedPath = path.resolve(questionBankPath);
  logger.info(`Loading question bank from ${questionBankPath}`);

  try {
    const fileContents = fs.readFileSync(resolvedPath, 'utf8');
    const parsed = JSON.parse(fileContents);

    if (!Array.isArray(parsed)) {
      throw new Error('Question bank root must be an array.');
    }

    const questions = normalizeQuestions(parsed);
    const categoryCount = new Set(questions.map((question) => question.category)).size;

    logger.info(`Loaded ${questions.length} security questions across ${categoryCount} categories`);

    return { questions, resolvedPath };
  } catch (error) {
    logger.error(`Failed to read question bank: ${error.message}`);
    throw new Error(`Could not load question bank from ${resolvedPath}: ${error.message}`);
  }
}
