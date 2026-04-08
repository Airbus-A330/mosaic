/**
 * @file Keyword lexicons used by the first-stage matching detector. All terms
 * are centralized here to keep the detection layer simple and readable.
 */

/**
 * Full pet species and ownership-context lexicon.
 * @type {string[]}
 */
export const PET_LEXICON = [
  'dog',
  'dogs',
  'puppy',
  'puppies',
  'pup',
  'pups',
  'canine',
  'cat',
  'cats',
  'kitten',
  'kittens',
  'kitty',
  'rabbit',
  'rabbits',
  'bunny',
  'bunnies',
  'bird',
  'birds',
  'parrot',
  'parakeet',
  'hamster',
  'hamsters',
  'gerbil',
  'my pet',
  'our pet',
  'my dog',
  'our dog',
  'my cat',
  'our cat',
  'my puppy',
  'my kitten',
  'my bunny',
  'my rabbit',
  'my bird',
  'my hamster'
];

/**
 * Hometown and location-indicator lexicon.
 * @type {string[]}
 */
export const LOCATION_LEXICON = [
  'grew up in',
  'born in',
  'raised in',
  'where i grew up',
  'my hometown',
  'our town',
  'back in my hometown',
  'miss home',
  'originally from',
  'from my hometown',
  'moved back to'
];

/**
 * School-indicator lexicon.
 * @type {string[]}
 */
export const SCHOOL_LEXICON = [
  'high school',
  'alma mater',
  'class of',
  'old hallways'
];

/**
 * U.S. state abbreviations used as secondary location signals.
 * @type {string[]}
 */
export const US_STATE_ABBREVIATIONS = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
];

/**
 * U.S. state names used as secondary location signals.
 * @type {string[]}
 */
export const US_STATE_NAMES = [
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado',
  'connecticut', 'delaware', 'florida', 'georgia', 'hawaii', 'idaho',
  'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana',
  'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota',
  'mississippi', 'missouri', 'montana', 'nebraska', 'nevada',
  'new hampshire', 'new jersey', 'new mexico', 'new york',
  'north carolina', 'north dakota', 'ohio', 'oklahoma', 'oregon',
  'pennsylvania', 'rhode island', 'south carolina', 'south dakota',
  'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington',
  'west virginia', 'wisconsin', 'wyoming'
];

/**
 * Category-to-lexicon mapping consumed by the detector.
 * @type {Record<string, string[]>}
 */
export const LEXICONS = {
  pet: PET_LEXICON,
  location: LOCATION_LEXICON,
  school: SCHOOL_LEXICON
};
