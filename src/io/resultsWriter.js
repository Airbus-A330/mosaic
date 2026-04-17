/**
 * @file Results writer for Mosaic. This module ensures the output
 * directory exists and persists the structured JSON results payload.
 */

import fs from 'fs';
import path from 'path';
import { logger } from './logger.js';

/**
 * Creates a filesystem-safe ISO timestamp for filenames.
 *
 * @param {Date} date - Timestamp to format.
 * @returns {string} Safe timestamp string.
 */
function createFilenameTimestamp(date) {
  return date.toISOString().replace(/:/g, '-');
}

/**
 * Writes the results JSON file.
 *
 * @param {string} outputDir - Output directory path.
 * @param {object} payload - Serializable results payload.
 * @returns {string} Absolute path to the written file.
 * @throws {Error} Thrown when the file cannot be written.
 */
export function writeResults(outputDir, payload) {
  const resolvedOutputDir = path.resolve(outputDir);
  const filename = `results-${createFilenameTimestamp(new Date())}.json`;
  const resolvedFilePath = path.join(resolvedOutputDir, filename);

  logger.info(`Writing results to ${path.join(outputDir, filename)}`);

  try {
    fs.mkdirSync(resolvedOutputDir, { recursive: true });
    fs.writeFileSync(resolvedFilePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    logger.success('Results written');
    return resolvedFilePath;
  } catch (error) {
    logger.error(`Failed to write results: ${error.message}`);
    throw new Error(`Could not write results to ${resolvedFilePath}: ${error.message}`);
  }
}
