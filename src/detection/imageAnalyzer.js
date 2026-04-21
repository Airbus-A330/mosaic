/**
 * @file Computer vision image analysis for Mosaic.
 *
 * Runs two @xenova/transformers models locally via WebAssembly:
 *   1. Xenova/vit-gpt2-image-captioning - natural language image description
 *   2. Xenova/clip-vit-base-patch32 - zero-shot species classification
 *
 * Models download automatically (~1.1GB total) on first use and cache
 * in ./.cache/. All inference runs locally - no GPU, no API calls.
 *
 * Results are compared against dataset imagePrompt and visualAnchor
 * fields during evaluation to measure CV extraction accuracy.
 */

// IMPORTANT: If VISION_SPECIES_CONFIDENCE_THRESHOLD is changed or
// breed/color extraction logic is updated, delete data/vision-cache.json
// to force re-analysis. Cached results will not reflect the new logic.

import fs from 'fs';
import path from 'path';
import { env, pipeline } from '@xenova/transformers';
import {
  VISION_CAPTION_MODEL,
  VISION_CLASSIFY_MODEL,
  VISION_PET_LABELS,
  VISION_SPECIES_CONFIDENCE_THRESHOLD
} from '../config/defaults.js';
import { logger } from '../io/logger.js';
import { getCachedResult, setCachedResult } from './visionCache.js';

const BREED_LABELS_BY_SPECIES = {
  dog: [
    'golden retriever', 'labrador retriever', 'beagle', 'chihuahua',
    'corgi', 'border collie', 'miniature schnauzer', 'german shepherd',
    'poodle', 'bulldog', 'husky', 'dachshund', 'boxer', 'pomeranian',
    'shih tzu', 'yorkshire terrier', 'pug', 'samoyed', 'rottweiler',
    'doberman', 'cocker spaniel', 'great dane', 'dalmatian', 'maltese'
  ],
  cat: [
    'orange tabby cat', 'tuxedo cat', 'siamese cat', 'british shorthair cat',
    'maine coon cat', 'calico cat', 'persian cat', 'ragdoll cat',
    'bengal cat', 'scottish fold cat', 'sphynx cat', 'russian blue cat'
  ],
  rabbit: [
    'lop rabbit', 'holland lop', 'rex rabbit', 'lionhead rabbit',
    'dutch rabbit', 'angora rabbit', 'mini rex rabbit'
  ],
  bird: [
    'parakeet', 'budgerigar', 'cockatiel', 'african grey parrot',
    'lovebird', 'conure', 'cockatoo', 'macaw'
  ],
  hamster: [
    'syrian hamster', 'dwarf hamster', 'golden hamster',
    'roborovski hamster', 'chinese hamster'
  ]
};

const COLOR_KEYWORDS = [
  'golden', 'amber', 'white', 'black', 'brown', 'grey', 'gray',
  'orange', 'cream', 'spotted', 'striped', 'tuxedo', 'calico',
  'tortoiseshell', 'fawn', 'brindle', 'chocolate', 'liver',
  'red', 'blue', 'silver', 'rust', 'tricolor', 'tri-color',
  'seal-point', 'tabby', 'slate', 'tawny', 'pale'
];

const SCHOOL_VISUAL_KEYWORDS = [
  'locker', 'lockers', 'hallway', 'classroom', 'school building',
  'graduation', 'diploma', 'yearbook', 'yearbooks', 'gymnasium',
  'cafeteria', 'auditorium', 'blackboard', 'chalkboard',
  'school bus', 'bleachers', 'stadium', 'jersey', 'jerseys'
];

const LOCATION_VISUAL_KEYWORDS = [
  'street sign', 'road sign', 'storefront', 'city skyline',
  'downtown', 'city hall', 'landmark', 'church steeple',
  'bridge', 'town square', 'main street', 'neighborhood sign'
];

const NULL_RESULT = {
  hasPet: false,
  petSpecies: null,
  speciesConfidence: 0,
  petBreed: null,
  colorDescription: null,
  caption: null,
  hasSchoolVisual: false,
  schoolVisualClue: null,
  hasLocationVisual: false,
  locationVisualClue: null
};

/**
 * @typedef {object} VisionResult
 * @property {boolean} hasPet - Image contains a pet animal.
 * @property {string|null} petSpecies - Detected species or null.
 * @property {number} speciesConfidence - CLIP score for top species (0-1).
 * @property {string|null} petBreed - Breed from CLIP zero-shot classification or null.
 * @property {string|null} colorDescription - Color words from caption or null.
 * @property {string|null} caption - Full raw caption text or null.
 * @property {boolean} hasSchoolVisual - Image contains school visual markers.
 * @property {string|null} schoolVisualClue - Matched keyword phrase or null.
 * @property {boolean} hasLocationVisual - Image contains location visual markers.
 * @property {string|null} locationVisualClue - Matched keyword phrase or null.
 */

/**
 * Initialises both CV pipelines. Must be called once before
 * analyseImagesForUser. Models are downloaded on first call
 * (~1.1GB) and cached in ./.cache/ for all subsequent runs.
 *
 * @returns {Promise<{captioner: object, classifier: object}|null>}
 *   Loaded pipeline pair, or null if initialisation fails.
 */
export async function initVisionPipeline() {
  try {
    env.cacheDir = '.cache';

    if (!fs.existsSync(path.resolve('.cache'))) {
      logger.info('[Vision] First run: downloading CV models (~1.1GB total). This takes a few minutes.');
    } else {
      logger.info('[Vision] Loading cached CV models...');
    }

    logger.info('[Vision] Loading caption model...');
    const captioner = await pipeline('image-to-text', VISION_CAPTION_MODEL);

    logger.info('[Vision] Loading classification model...');
    const classifier = await pipeline('zero-shot-image-classification', VISION_CLASSIFY_MODEL);

    logger.success('[Vision] CV models ready');
    return { captioner, classifier };
  } catch (error) {
    logger.error(`[Vision] Model init failed: ${error.message}`);
    return null;
  }
}

/**
 * Analyses a single image file and returns extracted identity signals.
 *
 * @param {string} imagePath - Absolute path to the PNG file.
 * @param {{captioner: object, classifier: object}} models - Loaded pipelines.
 * @returns {Promise<VisionResult>} Extracted signals from the image.
 */
export async function analyseImage(imagePath, models) {
  try {
    const captionOutput = await models.captioner(imagePath);
    const caption = captionOutput?.[0]?.generated_text ?? null;
    const captionLower = caption?.toLowerCase() ?? '';

    const classOutput = await models.classifier(imagePath, VISION_PET_LABELS);
    const sortedClasses = [...classOutput].sort((left, right) => right.score - left.score);
    const topClass = sortedClasses[0] ?? { label: 'no animal', score: 0 };
    const topScore = Number(topClass.score) || 0;
    const hasPet = topClass.label !== 'no animal' && topScore >= VISION_SPECIES_CONFIDENCE_THRESHOLD;
    const petSpecies = hasPet ? topClass.label : null;
    const speciesConfidence = hasPet ? Math.round(topScore * 100) / 100 : 0;
    let petBreed = null;

    if (hasPet && petSpecies && BREED_LABELS_BY_SPECIES[petSpecies]) {
      const breedLabels = BREED_LABELS_BY_SPECIES[petSpecies];
      const breedClassOutput = await models.classifier(imagePath, breedLabels);
      const sortedBreeds = [...breedClassOutput].sort((left, right) => right.score - left.score);
      const topBreed = sortedBreeds[0];
      const topBreedScore = Number(topBreed?.score) || 0;
      // Breed labels are more visually similar than species labels, so
      // this threshold is intentionally lower than the species threshold.
      if (topBreed && topBreedScore >= 0.20) {
        petBreed = topBreed.label;
      }
    }

    let colorDescription = null;
    if (hasPet && caption) {
      const firstPhrase = caption.split(/[,.]/, 1)[0].toLowerCase();
      const firstWords = firstPhrase.split(/\s+/).slice(0, 8).join(' ');
      const matchedColors = COLOR_KEYWORDS
        .filter((keyword) => firstWords.includes(keyword))
        .slice(0, 3);
      colorDescription = matchedColors.length > 0 ? matchedColors.join(', ') : null;
    }
    const schoolVisualClue = captionLower
      ? SCHOOL_VISUAL_KEYWORDS.find((keyword) => captionLower.includes(keyword)) ?? null
      : null;
    const locationVisualClue = captionLower
      ? LOCATION_VISUAL_KEYWORDS.find((keyword) => captionLower.includes(keyword)) ?? null
      : null;

    return {
      hasPet,
      petSpecies,
      speciesConfidence,
      petBreed,
      colorDescription,
      caption,
      hasSchoolVisual: schoolVisualClue !== null,
      schoolVisualClue,
      hasLocationVisual: locationVisualClue !== null,
      locationVisualClue
    };
  } catch (error) {
    logger.warn(`[Vision] Image analysis failed: ${error.message}`);
    return { ...NULL_RESULT };
  }
}

/**
 * Analyses all images for one user's posts.
 * Uses the vision cache to skip already-processed images.
 *
 * @param {Array<object>} posts - User's normalized posts.
 * @param {string} imageBasePath - Base directory for image resolution (e.g. './data').
 * @param {{captioner: object, classifier: object}} models - Loaded pipelines.
 * @param {Record<string, object>} cache - In-memory vision cache.
 * @param {string} userName - For log messages.
 * @returns {Promise<Map<string, VisionResult>>} Results keyed by post.id.
 */
export async function analyseImagesForUser(posts, imageBasePath, models, cache, userName) {
  const imagePosts = posts.filter((post) => post.imageRelativePath);
  if (imagePosts.length === 0) {
    return new Map();
  }

  logger.info(`[Vision] ${userName}: analysing ${imagePosts.length} images`);

  const results = new Map();
  let cacheHits = 0;
  let freshCount = 0;

  for (const [index, post] of imagePosts.entries()) {
    const cached = getCachedResult(cache, post.imageRelativePath);

    if (cached) {
      cacheHits += 1;
      logger.debug(`[Vision] cache hit: ${post.imageRelativePath}`);
      results.set(post.id, cached);
      continue;
    }

    const absPath = path.resolve(imageBasePath, post.imageRelativePath);
    if (!fs.existsSync(absPath)) {
      logger.warn(`[Vision] Image not found: ${absPath}`);
      continue;
    }

    logger.debug(`[Vision] ${userName}: analysing ${post.imageRelativePath} (${index + 1}/${imagePosts.length})`);
    const result = await analyseImage(absPath, models);
    setCachedResult(cache, post.imageRelativePath, result);
    freshCount += 1;
    results.set(post.id, result);
  }

  logger.success(`[Vision] ${userName}: done - ${cacheHits} cached, ${freshCount} fresh`);
  return results;
}
