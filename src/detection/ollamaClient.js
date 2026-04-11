/**
 * @file Lightweight HTTP client for the local Ollama inference server.
 * All requests are made using Node's built-in fetch (Node >= 18).
 * No external HTTP libraries are used.
 */

import { OLLAMA_BASE_URL } from '../config/defaults.js';
import { logger } from '../io/logger.js';

/**
 * Sends a prompt to the local Ollama server and returns the
 * model's text response.
 *
 * @param {string} prompt - The full prompt to send.
 * @param {string} model - The Ollama model name to use.
 * @param {number} timeoutMs - Request timeout in milliseconds.
 * @returns {Promise<string|null>} The model's response text, or null
 *   if the request fails for any reason (connection refused, timeout,
 *   malformed response, etc.).
 */
export async function queryOllama(prompt, model, timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    logger.debug(`Ollama request starting for model "${model}" with prompt length ${prompt.length}`);
    const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        prompt,
        stream: false
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      logger.warn(`Ollama request failed with status ${response.status}`);
      return null;
    }

    const data = await response.json();
    if (!data || typeof data.response !== 'string') {
      logger.warn('Ollama returned a malformed response payload');
      return null;
    }

    const elapsedMs = Date.now() - startedAt;
    logger.debug(`Ollama request completed in ${elapsedMs}ms with response length ${data.response.length}`);

    return data.response;
  } catch (error) {
    if (error?.name === 'AbortError') {
      logger.warn(`Ollama request timed out after ${timeoutMs}ms`);
      return null;
    }

    logger.warn(`Ollama request failed: ${error.message}`);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
