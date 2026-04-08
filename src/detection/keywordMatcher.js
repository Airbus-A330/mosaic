/**
 * @file Keyword-based detector. This first-stage matcher performs simple,
 * readable case-insensitive lexicon checks against normalized post text.
 */

import { CATEGORIES } from '../config/defaults.js';
import { LEXICONS } from '../config/lexicons.js';

/**
 * Normalizes post text for keyword matching.
 *
 * @param {string} text - Raw post text.
 * @returns {string} Lowercased, whitespace-normalized text.
 */
function normalizeText(text) {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Tests whether any lexicon term is present in normalized text.
 *
 * @param {string} normalizedText - Lowercased normalized text.
 * @param {string[]} lexicon - Category lexicon.
 * @returns {boolean} True when any term appears.
 */
function containsLexiconTerm(normalizedText, lexicon) {
  return lexicon.some((term) => normalizedText.includes(term.toLowerCase()));
}

/**
 * Runs keyword matching for every supported category.
 *
 * @param {string} text - Post text.
 * @returns {{pet: boolean, location: boolean, school: boolean}} Category matches.
 */
export function matchKeywords(text) {
  const normalizedText = normalizeText(text);

  return CATEGORIES.reduce((matches, category) => {
    matches[category] = containsLexiconTerm(normalizedText, LEXICONS[category]);
    return matches;
  }, { pet: false, location: false, school: false });
}
