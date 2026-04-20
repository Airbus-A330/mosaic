/**
 * @file PDF exporter. Uses Puppeteer to render the HTML report to PDF.
 * Mirrors the approach used by Fauxbook's pdfExporter.js.
 */

import path from 'path';
import { pathToFileURL } from 'url';
import puppeteer from 'puppeteer';
import { logger } from '../io/logger.js';

const PDF_MARGIN = { top: '16mm', bottom: '16mm', left: '12mm', right: '12mm' };
const BROWSER_ARGS = ['--no-sandbox', '--disable-setuid-sandbox'];

/**
 * Exports an HTML report file to PDF using Puppeteer headless Chromium.
 *
 * @param {string} htmlPath - Absolute path to the HTML file to export.
 * @param {string} outputDir - Directory to write the PDF file to.
 * @returns {Promise<string|null>} Absolute path to the written PDF file, or null on failure.
 */
export async function exportToPdf(htmlPath, outputDir) {
  const pdfPath = path.join(path.resolve(outputDir), path.basename(htmlPath).replace(/\.html$/i, '.pdf'));
  let browser;

  logger.info(`Exporting PDF report to ${pdfPath}`);

  try {
    browser = await puppeteer.launch({ headless: true, args: BROWSER_ARGS });
    const page = await browser.newPage();
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle0' });
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: PDF_MARGIN
    });
    logger.success('PDF report written');
    return pdfPath;
  } catch (error) {
    logger.warn(`PDF report export skipped: ${error.message}`);
    return null;
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (error) {
        logger.warn(`PDF browser cleanup failed: ${error.message}`);
      }
    }
  }
}
