/**
 * @file Exposure scoring logic. This module computes both the weighted exposure
 * score and the normalized 0-1 exposure index for each user.
 */

import { EXPOSURE_BANDS, EXPOSURE_THRESHOLD, EXPOSURE_WEIGHTS } from '../config/defaults.js';

/**
 * Rounds a numeric value to two decimal places.
 *
 * @param {number} value - Raw value.
 * @returns {number} Rounded value.
 */
function roundValue(value) {
  return Number(value.toFixed(2));
}

/**
 * Resolves an exposure level label from the normalized index.
 *
 * @param {number} exposureIndex - Normalized 0-1 index.
 * @returns {'LOW'|'MODERATE'|'HIGH'|'CRITICAL'} Exposure level label.
 */
function getExposureLevel(exposureIndex) {
  if (exposureIndex <= EXPOSURE_BANDS.LOW) {
    return 'LOW';
  }

  if (exposureIndex <= EXPOSURE_BANDS.MODERATE) {
    return 'MODERATE';
  }

  if (exposureIndex <= EXPOSURE_BANDS.HIGH) {
    return 'HIGH';
  }

  return 'CRITICAL';
}

/**
 * Computes the weighted exposure score and normalized index.
 *
 * @param {{pet: number, location: number, school: number}} signalCounts - Per-category signal counts.
 * @param {number} totalPosts - Total analyzed posts.
 * @returns {{exposureScore: number, exposureIndex: number, exposureLevel: 'LOW'|'MODERATE'|'HIGH'|'CRITICAL', highExposure: boolean}} Exposure summary.
 */
export function calculateExposure(signalCounts, totalPosts) {
  const exposureScore =
    (signalCounts.pet * EXPOSURE_WEIGHTS.pet) +
    (signalCounts.location * EXPOSURE_WEIGHTS.location) +
    (signalCounts.school * EXPOSURE_WEIGHTS.school);

  const maxPossibleScore = totalPosts * (
    EXPOSURE_WEIGHTS.pet +
    EXPOSURE_WEIGHTS.location +
    EXPOSURE_WEIGHTS.school
  );

  const exposureIndex = maxPossibleScore > 0 ? exposureScore / maxPossibleScore : 0;

  return {
    exposureScore: roundValue(exposureScore),
    exposureIndex: roundValue(exposureIndex),
    exposureLevel: getExposureLevel(exposureIndex),
    highExposure: exposureScore >= EXPOSURE_THRESHOLD
  };
}
