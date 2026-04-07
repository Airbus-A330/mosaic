/**
 * @file Lightweight logger for Mosaic. The logger prints meaningful
 * pipeline milestones with consistent coloring and timestamps.
 */

import chalk from 'chalk';
import { VERBOSE_LOGGING } from '../config/defaults.js';

/**
 * Supported logger levels and their color functions.
 * @type {Record<string, (text: string) => string>}
 */
const LEVEL_COLORS = {
  INFO: chalk.cyan,
  DEBUG: chalk.blue,
  WARN: chalk.yellow,
  ERROR: chalk.red,
  SUCCESS: chalk.green
};

/**
 * Formats the current local time as HH:MM:SS.
 *
 * @returns {string} Formatted timestamp.
 */
function getTimestamp() {
  return new Date().toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

/**
 * Writes a log line.
 *
 * @param {'INFO'|'DEBUG'|'WARN'|'ERROR'|'SUCCESS'} level - Log level name.
 * @param {string} message - Human-readable message.
 * @returns {void} Nothing.
 */
function write(level, message) {
  const color = LEVEL_COLORS[level] ?? ((text) => text);
  const line = `[${getTimestamp()}] ${level.padEnd(7, ' ')} ${message}`;
  console.log(color(line));
}

/**
 * Logger facade used across the project.
 * @type {{info: Function, debug: Function, warn: Function, error: Function, success: Function}}
 */
export const logger = {
  /**
   * Logs an informational milestone.
   *
   * @param {string} message - Message to log.
   * @returns {void} Nothing.
   */
  info(message) {
    write('INFO', message);
  },

  /**
   * Logs a verbose debugging message when verbose logging is enabled.
   *
   * @param {string} message - Message to log.
   * @returns {void} Nothing.
   */
  debug(message) {
    if (!VERBOSE_LOGGING) {
      return;
    }

    write('DEBUG', message);
  },

  /**
   * Logs a warning.
   *
   * @param {string} message - Message to log.
   * @returns {void} Nothing.
   */
  warn(message) {
    write('WARN', message);
  },

  /**
   * Logs an error.
   *
   * @param {string} message - Message to log.
   * @returns {void} Nothing.
   */
  error(message) {
    write('ERROR', message);
  },

  /**
   * Logs a success milestone.
   *
   * @param {string} message - Message to log.
   * @returns {void} Nothing.
   */
  success(message) {
    write('SUCCESS', message);
  }
};
