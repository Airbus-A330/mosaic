/**
 * @file Answer extraction logic. This module reconstructs pet, location, and
 * school answers strictly from post text after posts have been flagged.
 */

import { HUMAN_NAME_STOPLIST, MIN_LOCATION_LENGTH, MIN_SCHOOL_WORDS } from '../config/defaults.js';
import { LOCATION_EXTRACTION_PATTERNS, PET_EXTRACTION_PATTERNS, SCHOOL_EXTRACTION_PATTERNS } from '../config/patterns.js';
import { PET_LEXICON, SCHOOL_LEXICON } from '../config/lexicons.js';

/**
 * Resets a global regular expression before iteration.
 *
 * @param {RegExp} pattern - Pattern to reset.
 * @returns {RegExp} The same pattern instance.
 */
function resetPattern(pattern) {
  pattern.lastIndex = 0;
  return pattern;
}

/**
 * Counts candidate frequencies and returns a sorted ranking.
 *
 * @param {string[]} candidates - Candidate answer values.
 * @returns {{value: string|null, candidateCount: number, topFrequency: number}} Ranked extraction summary.
 */
function rankCandidates(candidates) {
  if (candidates.length === 0) {
    return { value: null, candidateCount: 0, topFrequency: 0 };
  }

  const counts = new Map();

  for (const candidate of candidates) {
    const normalizedCandidate = candidate.trim();
    if (!normalizedCandidate) {
      continue;
    }

    counts.set(normalizedCandidate, (counts.get(normalizedCandidate) ?? 0) + 1);
  }

  if (counts.size === 0) {
    return { value: null, candidateCount: 0, topFrequency: 0 };
  }

  const ranked = [...counts.entries()].sort((left, right) => {
    if (right[1] !== left[1]) {
      return right[1] - left[1];
    }

    return left[0].localeCompare(right[0]);
  });

  return {
    value: ranked[0][0],
    candidateCount: candidates.length,
    topFrequency: ranked[0][1]
  };
}

/**
 * Extracts all regex capture candidates for a text block.
 *
 * @param {string} text - Text to inspect.
 * @param {RegExp[]} patterns - Global patterns whose first capture group is the candidate.
 * @returns {string[]} Extracted candidates.
 */
function collectCapturedCandidates(text, patterns) {
  const candidates = [];

  for (const pattern of patterns) {
    const matcher = resetPattern(pattern);
    let match = matcher.exec(text);

    while (match) {
      if (match[1]) {
        candidates.push(match[1].trim());
      }

      match = matcher.exec(text);
    }
  }

  return candidates;
}

/**
 * Returns true when a token is likely a pet name candidate.
 *
 * @param {string} candidate - Candidate token.
 * @param {string} text - Source text.
 * @returns {boolean} True when the candidate passes the filter.
 */
function isValidPetCandidate(candidate, text) {
  if (!candidate || candidate.length < 2) {
    return false;
  }

  const normalizedCandidate = candidate[0].toUpperCase() + candidate.slice(1).toLowerCase();

  const sentenceHasPetWord = PET_LEXICON.some((term) => text.toLowerCase().includes(term.toLowerCase()));
  if (HUMAN_NAME_STOPLIST.has(normalizedCandidate) && !sentenceHasPetWord) {
    return false;
  }

  return /^[A-Z][a-z]+$/.test(normalizedCandidate);
}

/**
 * Extracts pet answer candidates from flagged posts.
 *
 * @param {Array<{text: string}>} posts - Flagged posts.
 * @param {string[]} [additionalPetCandidates=[]] - Extra pet name
 *   candidates from the LLM, prepended to the extraction results
 *   before frequency ranking.
 * @returns {{value: string|null, candidateCount: number, topFrequency: number}} Ranked extraction summary.
 */
function extractPetAnswer(posts, additionalPetCandidates = []) {
  const candidates = additionalPetCandidates.concat(posts.flatMap((post) => {
    return collectCapturedCandidates(post.text, PET_EXTRACTION_PATTERNS)
      .filter((candidate) => isValidPetCandidate(candidate, post.text))
      .map((candidate) => candidate[0].toUpperCase() + candidate.slice(1).toLowerCase());
  }));

  return rankCandidates(candidates);
}

/**
 * Splits a camelCase or PascalCase string into space-separated words.
 * Used to reconstruct city names from hashtag-derived candidates.
 *
 * @param {string} value - CamelCase input (e.g. 'FortIdella').
 * @returns {string} Space-separated words (e.g. 'Fort Idella').
 */
function splitCamelCase(value) {
  return value
    .replace(/([A-Z][a-z]+)/g, ' $1')
    .replace(/([A-Z]{2,})/g, ' $1')
    .trim();
}

/**
 * Normalizes location candidates.
 *
 * @param {string} candidate - Raw candidate value.
 * @returns {string|null} Cleaned candidate or null when invalid.
 */
function normalizeLocationCandidate(candidate) {
  const split = splitCamelCase(candidate);
  const cleanedCandidate = split.replace(/\s+/g, ' ').trim();
  if (cleanedCandidate.length < MIN_LOCATION_LENGTH) {
    return null;
  }

  return cleanedCandidate;
}

/**
 * Extracts location answer candidates from flagged posts.
 *
 * @param {Array<{text: string}>} posts - Flagged posts.
 * @returns {{value: string|null, candidateCount: number, topFrequency: number}} Ranked extraction summary.
 */
function extractLocationAnswer(posts) {
  const candidates = posts.flatMap((post) => {
    return collectCapturedCandidates(post.text, LOCATION_EXTRACTION_PATTERNS)
      .map(normalizeLocationCandidate)
      .filter(Boolean);
  });

  return rankCandidates(candidates);
}

/**
 * Returns true when a school candidate appears to be meaningful.
 *
 * @param {string} candidate - Raw candidate value.
 * @param {string} text - Source text.
 * @returns {boolean} True when the candidate passes the filter.
 */
function isValidSchoolCandidate(candidate, text) {
  const wordCount = candidate.trim().split(/\s+/).length;
  if (wordCount >= MIN_SCHOOL_WORDS) {
    return true;
  }

  if (/\b(MCHS|MCH|PJHS|PJH)\b/i.test(candidate)) {
    return SCHOOL_LEXICON.some((term) => text.toLowerCase().includes(term.toLowerCase()));
  }

  return false;
}

/**
 * Extracts school answer candidates from flagged posts.
 *
 * @param {Array<{text: string}>} posts - Flagged posts.
 * @returns {{value: string|null, candidateCount: number, topFrequency: number}} Ranked extraction summary.
 */
function extractSchoolAnswer(posts) {
  const candidates = posts.flatMap((post) => {
    return collectCapturedCandidates(post.text, SCHOOL_EXTRACTION_PATTERNS)
      .filter((candidate) => isValidSchoolCandidate(candidate, post.text));
  });

  return rankCandidates(candidates);
}

/**
 * Ranks vision species candidates.
 *
 * @param {string[]} candidates - Species candidates from image analysis.
 * @returns {{value: string|null, candidateCount: number, topFrequency: number}} Ranked extraction summary.
 */
function extractPetSpeciesAnswer(candidates) {
  return rankCandidates(candidates.map((species) => species.toLowerCase()));
}

/**
 * Ranks vision breed candidates. Title-cases the winner.
 *
 * @param {string[]} candidates - Breed candidates from image analysis.
 * @returns {{value: string|null, candidateCount: number, topFrequency: number}} Ranked extraction summary.
 */
function extractPetBreedAnswer(candidates) {
  const ranked = rankCandidates(candidates.map((breed) => breed.toLowerCase()));
  if (ranked.value) {
    ranked.value = ranked.value
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
  return ranked;
}

/**
 * Ranks vision color candidates.
 *
 * @param {string[]} candidates - Color candidates from image analysis.
 * @returns {{value: string|null, candidateCount: number, topFrequency: number}} Ranked extraction summary.
 */
function extractPetColorAnswer(candidates) {
  return rankCandidates(candidates.map((color) => color.toLowerCase()));
}

/**
 * Extracts the best reconstructed answer for each supported category from
 * flagged posts only. Profile fields are never used here.
 *
 * @param {{pet: Array<{text: string}>, location: Array<{text: string}>, school: Array<{text: string}>}} flaggedPostsByCategory - Flagged posts grouped by category.
 * @param {string[]} [additionalPetCandidates=[]] - Extra pet name candidates from the LLM.
 * @param {string[]} [visionSpeciesCandidates=[]] - Species candidates from image analysis.
 * @param {string[]} [visionBreedCandidates=[]] - Breed candidates from image analysis.
 * @param {string[]} [visionColorCandidates=[]] - Color candidates from image analysis.
 * @param {string[]} [visionSchoolCandidates=[]] - School visual clues from image analysis.
 * @param {string[]} [visionLocationCandidates=[]] - Location visual clues from image analysis.
 * @returns {{pet: {value: string|null, candidateCount: number, topFrequency: number}, location: {value: string|null, candidateCount: number, topFrequency: number}, school: {value: string|null, candidateCount: number, topFrequency: number}, petSpecies: {value: string|null, candidateCount: number, topFrequency: number}, petBreed: {value: string|null, candidateCount: number, topFrequency: number}, petColor: {value: string|null, candidateCount: number, topFrequency: number}}} Extraction summaries by category.
 */
export function extractAnswers(
  flaggedPostsByCategory,
  additionalPetCandidates = [],
  visionSpeciesCandidates = [],
  visionBreedCandidates = [],
  visionColorCandidates = [],
  visionSchoolCandidates = [],
  visionLocationCandidates = []
) {
  void visionSchoolCandidates;
  void visionLocationCandidates;

  return {
    pet: extractPetAnswer(flaggedPostsByCategory.pet, additionalPetCandidates),
    location: extractLocationAnswer(flaggedPostsByCategory.location),
    school: extractSchoolAnswer(flaggedPostsByCategory.school),
    petSpecies: extractPetSpeciesAnswer(visionSpeciesCandidates),
    petBreed: extractPetBreedAnswer(visionBreedCandidates),
    petColor: extractPetColorAnswer(visionColorCandidates)
  };
}
