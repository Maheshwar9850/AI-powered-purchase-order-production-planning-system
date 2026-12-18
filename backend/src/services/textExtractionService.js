import fs from 'fs/promises';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import { createWorker } from 'tesseract.js';

// Below this many non-whitespace characters a PDF is treated as scanned and sent to OCR
export const MIN_TEXT_LENGTH = 40;
const MAX_OCR_PAGES = 5;

const meaningfulLength = (text) => (text || '').replace(/\s+/g, '').length;

const runOcr = async (images) => {
  // TESSERACT_LANG_PATH lets offline servers point at a local eng.traineddata folder;
  // by default tesseract.js downloads it once from its CDN and caches it.
  // The downloaded language data is cached in a gitignored folder, not the working directory.
  const options = { cachePath: path.resolve(process.env.TESSERACT_CACHE_PATH || '.cache/tesseract') };
  if (process.env.TESSERACT_LANG_PATH) options.langPath = process.env.TESSERACT_LANG_PATH;
  const worker = await createWorker('eng', 1, options);
  try {
    const texts = [];
    const confidences = [];
    for (const image of images) {
      const { data } = await worker.recognize(Buffer.from(image));
      texts.push(data.text || '');
      if (typeof data.confidence === 'number') confidences.push(data.confidence);
    }
    const avg = confidences.length
      ? confidences.reduce((a, b) => a + b, 0) / confidences.length / 100
      : null;
    return { text: texts.join('\n\n'), confidence: avg };
  } finally {
    await worker.terminate();
  }
};

/**
 * Extracts raw text from an uploaded PO document.
 * PDFs: embedded text via pdf-parse first; if that is empty/very short (scanned
 * PDF), the pages are rendered and OCR'd with tesseract.js.
 * Images: OCR directly.
 *
 * Returns { text, method: 'PDF_TEXT' | 'OCR' | 'NONE', ocrConfidence, warnings[] }
 */
export const extractTextFromDocument = async (filePath, mimeType) => {
  const warnings = [];
  const buffer = await fs.readFile(filePath);

  if (mimeType !== 'application/pdf') {
    try {
      const ocr = await runOcr([buffer]);
      return { text: ocr.text.trim(), method: 'OCR', ocrConfidence: ocr.confidence, warnings };
    } catch (error) {
      warnings.push(`OCR failed: ${error.message}`);
      return { text: '', method: 'NONE', ocrConfidence: null, warnings };
    }
  }

  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    let pdfText = '';
    try {
      const result = await parser.getText();
      pdfText = (result.text || '').trim();
    } catch (error) {
      warnings.push(`PDF text layer could not be read: ${error.message}`);
    }

    if (meaningfulLength(pdfText) >= MIN_TEXT_LENGTH) {
      return { text: pdfText, method: 'PDF_TEXT', ocrConfidence: null, warnings };
    }

    // Scanned PDF: render pages and OCR them
    try {
      const shots = await parser.getScreenshot({ first: MAX_OCR_PAGES, scale: 2, imageBuffer: true, imageDataUrl: false });
      const images = shots.pages.map(p => p.data).filter(Boolean);
      if (shots.total > MAX_OCR_PAGES) {
        warnings.push(`Only the first ${MAX_OCR_PAGES} pages were OCR'd.`);
      }
      const ocr = await runOcr(images);
      const ocrText = ocr.text.trim();
      if (meaningfulLength(ocrText) > meaningfulLength(pdfText)) {
        return { text: ocrText, method: 'OCR', ocrConfidence: ocr.confidence, warnings };
      }
    } catch (error) {
      warnings.push(`OCR fallback failed: ${error.message}`);
    }

    return { text: pdfText, method: pdfText ? 'PDF_TEXT' : 'NONE', ocrConfidence: null, warnings };
  } finally {
    await parser.destroy().catch(() => {});
  }
};

export default { extractTextFromDocument };
