/**
 * @file Persistent cache for CV image analysis results. Inference takes
 * 2-8 seconds per image on CPU. This cache stores results keyed by
 * imageRelativePath so each image is only analysed once across runs.
 *
 * Cache file: VISION_CACHE_PATH (./data/vision-cache.json)
 * Format: { [imageRelativePath]: VisionResult }
 */

import fs from 'fs';
import { logger } from '../io/logger.js';

/**
 * Loads the vision cache from disk.
 * Returns an empty object if the file does not exist or is corrupted.
 *
 * @param {string} cachePath - Path to the cache JSON file.
 * @returns {Record<string, object>} Loaded cache, or {} on any error.
 */
export function loadVisionCache(cachePath) {
  try {
    return JSON.parse(fs.readFileSync(cachePath, 'utf8'));
  } catch {
    return {};
  }
}

/**
 * Saves the cache to disk. Logs a warning on failure, never throws.
 *
 * @param {string} cachePath - Path to write the JSON file.
 * @param {Record<string, object>} cache - Cache object to persist.
 * @returns {void}
 */
export function saveVisionCache(cachePath, cache) {
  try {
    fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2), 'utf8');
  } catch (error) {
    logger.warn(`[Vision] Could not save cache: ${error.message}`);
  }
}

/**
 * Returns a cached result for an image path, or null if not cached.
 *
 * @param {Record<string, object>} cache - In-memory cache object.
 * @param {string} imageRelativePath - Cache key.
 * @returns {object|null} Cached VisionResult or null.
 */
export function getCachedResult(cache, imageRelativePath) {
  return cache[imageRelativePath] ?? null;
}

/**
 * Stores a result in the in-memory cache. Call saveVisionCache
 * after processing all images to persist.
 *
 * @param {Record<string, object>} cache - Cache object to mutate.
 * @param {string} imageRelativePath - Cache key.
 * @param {object} result - VisionResult to store.
 * @returns {void}
 */
export function setCachedResult(cache, imageRelativePath, result) {
  cache[imageRelativePath] = result;
}
