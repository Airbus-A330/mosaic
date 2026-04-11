/**
 * @file LLM-based pet detection using a local Ollama instance.
 * This module is the primary pet detection layer. It sends a user's
 * full post archive to Llama 3.2 in a single batched request and
 * receives structured JSON indicating pet presence and name per post.
 */

import { OLLAMA_BATCH_SIZE, OLLAMA_MODEL, OLLAMA_TIMEOUT_MS } from '../config/defaults.js';
import { logger } from '../io/logger.js';
import { queryOllama } from './ollamaClient.js';

/**
 * Splits posts into chunks that fit inside one prompt batch.
 *
 * @param {Array<{id: string, text: string}>} posts - The user's posts.
 * @returns {Array<Array<{id: string, text: string}>>} Chunked posts.
 */
function chunkPosts(posts) {
  const chunks = [];

  for (let index = 0; index < posts.length; index += OLLAMA_BATCH_SIZE) {
    chunks.push(posts.slice(index, index + OLLAMA_BATCH_SIZE));
  }

  return chunks;
}

/**
 * Builds the full prompt for one Ollama batch.
 *
 * @param {Array<{id: string, text: string}>} posts - The posts in this batch.
 * @returns {string} Prompt text.
 */
function buildPrompt(posts) {
  return `You are an identity signal detector analysing social media posts.
Your task: for each post, determine whether it references a pet that
belongs to the author, and if so, extract the pet's name.

A pet reference means the post mentions an animal that the author
owns or lives with - their dog, cat, rabbit, bird, hamster, or any
other companion animal. References to other people's pets, animals
in the wild, or fictional animals do not count.

Respond ONLY with a JSON array. Each element corresponds to one post
in the order provided. Each element must have exactly these fields:
  "id": the post ID string
  "hasPet": true if the post references the author's own pet, false otherwise
  "petName": the pet's name as a string if detectable, or null if not

Do not include any text outside the JSON array. Do not use markdown.
Do not explain your reasoning.

Posts:
${JSON.stringify(posts, null, 2)}`;
}

/**
 * Strips accidental markdown fences from model output before JSON parsing.
 *
 * @param {string} responseText - Raw model output.
 * @returns {string} Cleaned JSON text.
 */
function stripMarkdownFences(responseText) {
  return responseText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Validates one parsed LLM response item.
 *
 * @param {unknown} item - Parsed JSON element.
 * @returns {{id: string, hasPet: boolean, petName: string|null}|null} Validated item or null.
 */
function validateItem(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }

  if (typeof item.id !== 'string' || typeof item.hasPet !== 'boolean') {
    return null;
  }

  if (item.petName !== null && typeof item.petName !== 'string') {
    return null;
  }

  return {
    id: item.id,
    hasPet: item.hasPet,
    petName: item.petName
  };
}

/**
 * Parses one Ollama batch response into validated pet decisions.
 *
 * @param {string} responseText - Raw model response text.
 * @returns {Array<{id: string, hasPet: boolean, petName: string|null}>|null} Parsed items, or null if parsing fails.
 */
function parseResponse(responseText) {
  try {
    const parsed = JSON.parse(stripMarkdownFences(responseText));
    if (!Array.isArray(parsed)) {
      logger.warn('Ollama pet detector returned a non-array response');
      return null;
    }

    return parsed.map((item) => {
      const validated = validateItem(item);
      if (validated) {
        return validated;
      }

      logger.warn('Ignoring malformed item in Ollama pet detector response');
      return {
        id: '',
        hasPet: false,
        petName: null
      };
    });
  } catch (error) {
    logger.warn(`Could not parse Ollama pet detector response: ${error.message}`);
    return null;
  }
}

/**
 * Analyses all posts for a single user using the local Ollama LLM
 * to detect pet references and extract pet names.
 *
 * Posts are batched into a single prompt per user to minimise the
 * number of Ollama calls (one per user, not one per post).
 *
 * @param {Array<{id: string, text: string}>} posts - The user's posts.
 * @param {string} [userName='Unknown User'] - User name for fallback logging.
 * @returns {Promise<Map<string, {hasPet: boolean, petName: string|null}>>}
 *   A Map keyed by post ID. Each value indicates whether the post
 *   references a pet and what name was detected. Returns an empty
 *   Map if Ollama is unavailable or returns malformed output.
 */
export async function detectPetsForUser(posts, userName = 'Unknown User') {
  const results = new Map();
  const batches = chunkPosts(posts);

  try {
    logger.debug(`[LLM] ${userName}: starting pet scan across ${posts.length} posts in ${batches.length} batch(es)`);

    for (const [batchIndex, batch] of batches.entries()) {
      logger.debug(
        `[LLM] ${userName}: sending batch ${batchIndex + 1}/${batches.length} (${batch.length} posts)`
      );
      const responseText = await queryOllama(buildPrompt(batch), OLLAMA_MODEL, OLLAMA_TIMEOUT_MS);
      if (responseText === null) {
        logger.warn(`Ollama unavailable - falling back to rule-based pet detection for user ${userName}`);
        return new Map();
      }

      const parsed = parseResponse(responseText);
      if (parsed === null) {
        logger.warn(`[LLM] ${userName}: malformed Ollama output in batch ${batchIndex + 1}, using fallback`);
        return new Map();
      }

      logger.debug(
        `[LLM] ${userName}: received ${parsed.length} result item(s) for batch ${batchIndex + 1}/${batches.length}`
      );

      for (const item of parsed) {
        if (!item.id) {
          continue;
        }

        results.set(item.id, {
          hasPet: item.hasPet,
          petName: item.petName
        });
      }
    }
  } catch (error) {
    logger.warn(`Ollama unavailable - falling back to rule-based pet detection for user ${userName}`);
    logger.debug(`[LLM] ${userName}: detector error was "${error.message}"`);
    return new Map();
  }

  logger.debug(`[LLM] ${userName}: finished pet scan with ${results.size} post result(s)`);
  return results;
}
