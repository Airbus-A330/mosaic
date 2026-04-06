/**
 * @file Central configuration for Mosaic. This module contains all
 * tuneable constants used across detection, scoring, evaluation, and output.
 */

/**
 * Canonical identity categories supported by the pipeline.
 * @type {string[]}
 */
export const CATEGORIES = ['pet', 'location', 'school'];

/**
 * Absolute category-to-profile-field mapping used only during evaluation.
 * @type {Record<string, string>}
 */
export const PROFILE_FIELD_BY_CATEGORY = {
  pet: 'petName',
  location: 'hometown',
  school: 'highSchool'
};

/**
 * Common paths used by the engine.
 * @type {string}
 */
export const DATASET_PATH = './data/dataset.json';
export const QUESTION_BANK_PATH = './data/security-questions.json';
export const OUTPUT_DIR = './output';

/**
 * Base URL for the local Ollama inference server.
 * @type {string}
 */
export const OLLAMA_BASE_URL = 'http://localhost:11434';

/**
 * Ollama model to use for pet detection.
 * @type {string}
 */
export const OLLAMA_MODEL = 'llama3.2:3b';

/**
 * Timeout in milliseconds for a single Ollama API call.
 * @type {number}
 */
export const OLLAMA_TIMEOUT_MS = 240000;

/**
 * Maximum number of posts to include in a single Ollama prompt batch.
 * Prevents exceeding the model's context window.
 * @type {number}
 */
export const OLLAMA_BATCH_SIZE = 10;

/**
 * Whether to use the LLM for pet detection. Set to false to force
 * rule-based fallback (useful for testing or offline environments).
 * @type {boolean}
 */
export const USE_LLM_PET_DETECTION = true;

/**
 * Whether to run computer vision image analysis on post images.
 * When true, PNG files are analysed using @xenova/transformers models
 * running locally via WebAssembly. Models (~1.1GB total) are downloaded
 * automatically on first use and cached in ./.cache/.
 * Set false to skip image analysis entirely.
 * @type {boolean}
 */
export const USE_VISION_DETECTION = true;

/**
 * HuggingFace model ID for image-to-text captioning.
 * Generates a natural language description of each image.
 * @type {string}
 */
export const VISION_CAPTION_MODEL = 'Xenova/vit-gpt2-image-captioning';

/**
 * HuggingFace model ID for zero-shot image classification.
 * Used to identify whether an image contains a pet and what species.
 * @type {string}
 */
export const VISION_CLASSIFY_MODEL = 'Xenova/clip-vit-base-patch32';

/**
 * Candidate species labels for zero-shot pet classification.
 * @type {string[]}
 */
export const VISION_PET_LABELS = ['dog', 'cat', 'rabbit', 'bird', 'hamster', 'no animal'];

/**
 * Minimum CLIP confidence score to accept a species classification.
 * Note: if you change this value, delete data/vision-cache.json
 * to force re-analysis of all cached images.
 * @type {number}
 */
export const VISION_SPECIES_CONFIDENCE_THRESHOLD = 0.45;

/**
 * Base directory for resolving image file paths from dataset.json.
 * imageRelativePath values are resolved relative to this directory.
 * @type {string}
 */
export const IMAGE_BASE_PATH = './data';

/**
 * Path to the vision results cache file.
 * Caches per-image CV results to avoid re-running inference on
 * images already analysed in a previous run.
 * @type {string}
 */
export const VISION_CACHE_PATH = './data/vision-cache.json';

/**
 * Whether to emit verbose debug logging during long-running scans.
 * @type {boolean}
 */
export const VERBOSE_LOGGING = true;

/**
 * Exposure scoring weights and thresholds.
 * @type {Record<string, number>}
 */
export const EXPOSURE_WEIGHTS = {
  pet: 1.0,
  location: 1.2,
  school: 1.0
};

/**
 * Weighted-score threshold for high exposure.
 * @type {number}
 */
export const EXPOSURE_THRESHOLD = 2.5;

/**
 * Exposure band upper bounds keyed by label.
 * @type {Record<string, number>}
 */
export const EXPOSURE_BANDS = {
  LOW: 0.25,
  MODERATE: 0.5,
  HIGH: 0.75,
  CRITICAL: 1.0
};

/**
 * Confidence score weights.
 * @type {Record<string, number>}
 */
export const CONFIDENCE_WEIGHTS = {
  density: 0.4,
  corroboration: 0.35,
  coherence: 0.25
};

/**
 * Minimum confidence for a question to be considered answerable.
 * @type {number}
 */
export const CONFIDENCE_THRESHOLD = 0.5;

/**
 * Minimum substring overlap threshold used when evaluating extracted answers.
 * @type {number}
 */
export const ANSWER_MATCH_THRESHOLD = 0.4;

/**
 * Possessive patterns used by the NER pet matcher.
 * @type {RegExp[]}
 */
export const NER_POSSESSIVE_PATTERNS = [
  /\bmy\s+([A-Z][a-z]+)\b/i,
  /\bour\s+([A-Z][a-z]+)\b/i,
  /\b([A-Z][a-z]+)'s\b/i
];

/**
 * Question categories considered valid by the loader.
 * @type {Set<string>}
 */
export const VALID_QUESTION_CATEGORIES = new Set(CATEGORIES);

/**
 * Valid answer types used by question-bank entries.
 * @type {Set<string>}
 */
export const VALID_ANSWER_TYPES = new Set(['name', 'detail', 'visual']);

/**
 * Baseline classifier seed constant used for deterministic pseudo-randomness.
 * @type {number}
 */
export const BASELINE_SEED = 1337;

/**
 * Width of the console signal bar in the report.
 * @type {number}
 */
export const REPORT_BAR_WIDTH = 16;

/**
 * Minimum number of characters required for an extracted location candidate.
 * @type {number}
 */
export const MIN_LOCATION_LENGTH = 3;

/**
 * Minimum number of words preferred for school candidates.
 * @type {number}
 */
export const MIN_SCHOOL_WORDS = 2;

/**
 * Stoplisted human names used to reduce pet false positives.
 * @type {Set<string>}
 */
export const HUMAN_NAME_STOPLIST = new Set([
  'Alex',
  'Anna',
  'Ben',
  'Chris',
  'David',
  'Emily',
  'Emma',
  'Jake',
  'John',
  'Katie',
  'Lisa',
  'Mark',
  'Mary',
  'Mike',
  'Sarah'
]);

/**
 * Categories whose answer extraction should use frequency ranking.
 * @type {string[]}
 */
export const EXTRACTABLE_CATEGORIES = ['pet', 'location', 'school'];
