/**
 * @file Named-entity-based supplemental detector using compromise. The NER
 * stage adds contextual evidence for location, school, and pet signals.
 */

import nlp from 'compromise';
import { NER_POSSESSIVE_PATTERNS } from '../config/defaults.js';
import { GRADUATION_YEAR_PATTERN } from '../config/patterns.js';
import { LOCATION_LEXICON, SCHOOL_LEXICON, PET_LEXICON } from '../config/lexicons.js';

/**
 * Splits text into sentence-like units.
 *
 * @param {string} text - Post text.
 * @returns {string[]} Sentence-like units.
 */
function splitSentences(text) {
  return text.split(/[.!?]+/).map((part) => part.trim()).filter(Boolean);
}

/**
 * Tests whether a sentence contains any of the given phrases.
 *
 * @param {string} sentence - Sentence to inspect.
 * @param {string[]} phrases - Phrases to look for.
 * @returns {boolean} True when any phrase appears.
 */
function containsPhrase(sentence, phrases) {
  const loweredSentence = sentence.toLowerCase();
  return phrases.some((phrase) => loweredSentence.includes(phrase.toLowerCase()));
}

/**
 * Escapes regex metacharacters in dynamic text before interpolation.
 *
 * @param {string} value - Raw text to escape.
 * @returns {string} Regex-safe text.
 */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Detects location evidence from compromise place entities.
 *
 * @param {string[]} sentences - Sentence-like units.
 * @returns {boolean} True when place context suggests a personal location.
 */
function detectLocation(sentences) {
  return sentences.some((sentence) => {
    const places = nlp(sentence)
      .places()
      .out('array')
      .filter((place) => place.trim().length >= 4);

    if (places.length === 0) {
      return false;
    }

    return containsPhrase(sentence, LOCATION_LEXICON);
  });
}

/**
 * Detects school evidence from organization entities under school context.
 *
 * @param {string[]} sentences - Sentence-like units.
 * @returns {boolean} True when an organization appears in school context.
 */
function detectSchool(sentences) {
  return sentences.some((sentence) => {
    const organizations = nlp(sentence).organizations().out('array');
    if (organizations.length === 0) {
      return false;
    }

    const hasSchoolContext = containsPhrase(sentence, SCHOOL_LEXICON);
    const hasGraduationContext = GRADUATION_YEAR_PATTERN.test(sentence);
    return hasSchoolContext || hasGraduationContext;
  });
}

/**
 * Detects pet evidence from person entities under possessive context.
 *
 * @param {string[]} sentences - Sentence-like units.
 * @param {string} text - Full post text.
 * @returns {boolean} True when a person-like entity appears to be a pet name.
 */
function detectPet(sentences, text) {
  return sentences.some((sentence) => {
    const people = nlp(sentence).people().out('array');
    if (people.length === 0) {
      return false;
    }

    return people.some((name) => {
      const hasPossessivePattern = NER_POSSESSIVE_PATTERNS.some((pattern) => pattern.test(sentence) && sentence.includes(name));
      if (!hasPossessivePattern) {
        return false;
      }

      const loweredText = text.toLowerCase();
      const loweredName = name.toLowerCase();
      const escapedName = escapeRegExp(loweredName);
      const nonPossessiveOccurrences = (loweredText.match(new RegExp(`\\b${escapedName}\\b`, 'g')) ?? []).length;
      const hasPetCooccurrence = containsPhrase(sentence, PET_LEXICON);

      return hasPetCooccurrence || nonPossessiveOccurrences <= 1;
    });
  });
}

/**
 * Runs the NER matcher for all categories.
 *
 * @param {string} text - Post text.
 * @returns {{pet: boolean, location: boolean, school: boolean}} Category matches.
 */
export function matchNamedEntities(text) {
  const sentences = splitSentences(text);

  return {
    pet: detectPet(sentences, text),
    location: detectLocation(sentences),
    school: detectSchool(sentences)
  };
}
