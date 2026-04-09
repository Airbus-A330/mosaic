/**
 * @file Regular-expression detector. This second-stage matcher applies
 * pre-compiled category patterns and a pet behavior co-occurrence rule.
 */

import { DETECTION_PATTERNS, PET_BEHAVIOR_PATTERN } from '../config/patterns.js';
import { PET_LEXICON } from '../config/lexicons.js';

/**
 * Splits free text into sentence-like segments.
 *
 * @param {string} text - Post text.
 * @returns {string[]} Sentence-like segments.
 */
function splitSentences(text) {
  return text.split(/[.!?]+/).map((part) => part.trim()).filter(Boolean);
}

/**
 * Determines whether a sentence contains any pet keyword.
 *
 * @param {string} sentence - Sentence to inspect.
 * @returns {boolean} True when the sentence includes a pet term.
 */
function sentenceHasPetKeyword(sentence) {
  const loweredSentence = sentence.toLowerCase();
  return PET_LEXICON.some((term) => loweredSentence.includes(term.toLowerCase()));
}

/**
 * Runs the pet behavior co-occurrence rule.
 *
 * @param {string} text - Post text.
 * @returns {boolean} True when a behavior pattern and pet keyword co-occur.
 */
function matchPetBehavior(text) {
  return splitSentences(text).some((sentence) => {
    return PET_BEHAVIOR_PATTERN.test(sentence) && sentenceHasPetKeyword(sentence);
  });
}

/**
 * Tests a category's pattern list against text.
 *
 * @param {RegExp[]} patterns - Pre-compiled patterns.
 * @param {string} text - Post text.
 * @returns {boolean} True when any pattern matches.
 */
function matchPatternGroup(patterns, text) {
  return patterns.some((pattern) => pattern.test(text));
}

/**
 * Runs regex matching across categories.
 *
 * @param {string} text - Post text.
 * @returns {{pet: boolean, location: boolean, school: boolean}} Category matches.
 */
export function matchRegex(text) {
  return {
    pet: matchPatternGroup(DETECTION_PATTERNS.pet, text) || matchPetBehavior(text),
    location: matchPatternGroup(DETECTION_PATTERNS.location, text),
    school: matchPatternGroup(DETECTION_PATTERNS.school, text)
  };
}
