/**
 * @file Pre-compiled regular expressions used by the regex matcher and answer
 * extraction helpers. Patterns are compiled once at module load time.
 */

/**
 * Detection patterns grouped by category.
 * @type {Record<string, RegExp[]>}
 */
export const DETECTION_PATTERNS = {
  pet: [
    /\bmy\s+(first\s+)?(dog|cat|puppy|kitten|rabbit|bunny|bird|hamster|pet)\b/i,
    /\bpet['s]?\s+name\b/i
  ],
  location: [
    /\b(?:born\s+in|grew\s+up\s+in|raised\s+in)\s+[A-Z][A-Za-z]+/,
    /\bback\s+in\s+(?!my\b|the\b|time\b|touch\b|town\b|those\b|her\b|his\b|our\b|this\b|that\b|an\b|a\b)[A-Z][A-Za-z]+/,
    /\b(my|our)\s+hometown\b/i,
    /\bhome\s+in\s+[A-Z][A-Za-z]+/,
    /\b[A-Z][A-Za-z]+,\s*(ID|MT|WY|CO|UT|NV|AZ|OR|WA)\b/,
    /#([A-Z][A-Za-z]{4,})(Life|Forever|Weather|Blues|Vibes)\b/
  ],
  school: [
    /\bclass\s+of\s+\d{4}\b/i,
    /\b(MCHS|MCH|PJHS|PJH)\b/,
    /\b[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){1,4}\s+(?:High(?:\s+School)?|Academy)\b/,
    /\b[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)+\s+High\b/
  ]
};

/**
 * Pet sentence pattern that requires pet keyword co-occurrence.
 * @type {RegExp}
 */
export const PET_BEHAVIOR_PATTERN = /\b(he|she)\s+(loves?|likes?|enjoys?|hates?|is\s+being)\b/i;

/**
 * Location extraction patterns. The first capture group is the candidate.
 * @type {RegExp[]}
 */
export const LOCATION_EXTRACTION_PATTERNS = [
  /\b(?:back\s+in|born\s+in|grew\s+up\s+in|raised\s+in|home\s+in|here\s+in)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*(?:,\s*[A-Z]{2})?)/g,
  /#([A-Z][A-Za-z]{4,})(?:Life|Forever|Weather|Blues|Vibes)\b/g
];

/**
 * Pet answer extraction patterns. The first capture group is the candidate.
 * @type {RegExp[]}
 */
export const PET_EXTRACTION_PATTERNS = [
  /\bmy\s+([A-Z][a-z]+)\b/g,
  /\bwith\s+([A-Z][a-z]+)\b/g,
  /\b([A-Z][a-z]+)\s+(?:is|was)\b/g,
  /\b([A-Z][a-z]+)'s\b/g
];

/**
 * School answer extraction patterns. The first capture group is the candidate.
 * @type {RegExp[]}
 */
export const SCHOOL_EXTRACTION_PATTERNS = [
  /\b(?:at|from|back\s+at)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){1,5})/g,
  /\b([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){1,5})\s+(?:High|School)\b/g,
  /\b(MCHS|MCH|MC)\b/g
];

/**
 * Graduation year context pattern used by the NER matcher.
 * @type {RegExp}
 */
export const GRADUATION_YEAR_PATTERN = /\bclass\s+of\s+\d{4}\b/i;
