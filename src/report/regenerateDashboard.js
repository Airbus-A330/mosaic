/**
 * @file Regenerates the HTML/PDF dashboard from a saved results payload.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { logger } from '../io/logger.js';
import { exportToPdf } from './reportExporter.js';
import { renderHtmlReport } from './reportRenderer.js';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '../..');
const defaultOutputDir = path.join(projectRoot, 'output');

function findLatestResultsFile(outputDir) {
  if (!fs.existsSync(outputDir)) {
    return null;
  }

  const candidates = fs.readdirSync(outputDir)
    .filter((filename) => /^results-.*\.json$/i.test(filename))
    .map((filename) => {
      const fullPath = path.join(outputDir, filename);
      return { fullPath, modifiedAt: fs.statSync(fullPath).mtimeMs };
    })
    .sort((a, b) => b.modifiedAt - a.modifiedAt);

  return candidates[0]?.fullPath ?? null;
}

function resolveResultsPath(argument) {
  if (argument) {
    return path.resolve(process.cwd(), argument);
  }

  return findLatestResultsFile(defaultOutputDir);
}

async function main() {
  const resultsPath = resolveResultsPath(process.argv[2]);
  if (!resultsPath) {
    throw new Error('No results JSON found. Run `npm start` once, or pass a results file path.');
  }

  if (!fs.existsSync(resultsPath)) {
    throw new Error(`Results file not found: ${resultsPath}`);
  }

  logger.info(`Loading results payload from ${resultsPath}`);
  const payload = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
  const outputDir = path.dirname(resultsPath);
  const htmlPath = await renderHtmlReport(payload, outputDir);
  const pdfPath = await exportToPdf(htmlPath, outputDir);

  logger.success(`Dashboard regenerated: ${htmlPath}`);
  if (pdfPath) {
    logger.success(`PDF regenerated: ${pdfPath}`);
  }
}

main().catch((error) => {
  logger.error(error.message);
  process.exitCode = 1;
});
