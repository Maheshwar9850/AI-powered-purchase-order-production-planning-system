import { GoogleGenAI } from '@google/genai';

const DEFAULT_MODEL = 'gemini-3.8-flash';
// Tried in order when the configured model is not available to this key (404 / not supported)
const DEFAULT_FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];
const MAX_INPUT_CHARS = 30000;

export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

// JSON schema Gemini must answer with. Gemini only turns text into fields;
// all matching, validation and planning stays deterministic in Node.
export const PO_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    customerName: { type: 'string', description: 'Buyer / customer company name as written on the PO. Empty string if absent.' },
    poNumber: { type: 'string', description: 'Customer purchase order number. Empty string if absent.' },
    orderDate: { type: 'string', description: 'PO date as YYYY-MM-DD. Empty string if absent.' },
    deliveryDate: { type: 'string', description: 'Required delivery date as YYYY-MM-DD. Empty string if absent.' },
    priority: { type: 'string', enum: PRIORITIES, description: 'Use Medium when the PO does not state urgency.' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          productCode: { type: 'string', description: 'Part number / SKU exactly as written. Empty string if absent.' },
          description: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: 'string', description: 'Unit of measure, e.g. SET, PCS. Empty string if absent.' }
        },
        required: ['productCode', 'description', 'quantity', 'unit']
      }
    },
    confidence: { type: 'number', description: 'Your confidence 0..1 that the fields are correct.' },
    warnings: { type: 'array', items: { type: 'string' }, description: 'Anything ambiguous, illegible or missing.' }
  },
  required: ['customerName', 'poNumber', 'orderDate', 'deliveryDate', 'priority', 'items', 'confidence', 'warnings']
};

const buildPrompt = (text) => `You extract structured data from customer purchase orders sent to an automotive brake-pad manufacturer.
Return ONLY JSON matching the provided schema.
Rules:
- Copy values exactly as they appear; never invent part numbers, quantities, dates or customer names.
- Use an empty string for any field not present in the document.
- Dates must be YYYY-MM-DD.
- One entry in items per ordered line; quantity is a number.
- Add a warning for anything illegible, ambiguous or missing.

Purchase order text:
"""
${text.slice(0, MAX_INPUT_CHARS)}
"""`;

let generator = null;

const modelCandidates = () => {
  const primary = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const fallbacks = process.env.GEMINI_FALLBACK_MODELS !== undefined
    ? process.env.GEMINI_FALLBACK_MODELS.split(',').map(m => m.trim()).filter(Boolean)
    : DEFAULT_FALLBACK_MODELS;
  return [...new Set([primary, ...fallbacks])];
};

/** Removes anything that looks like an API key from text that may reach logs or clients. */
const redactSecrets = (text) => {
  let out = String(text || '');
  const key = process.env.GEMINI_API_KEY;
  if (key && key.length > 4) out = out.split(key).join('***');
  return out
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '***')
    .replace(/([?&]key=)[^&\s"]+/gi, '$1***');
};

/**
 * Turns a @google/genai error into { httpStatus, apiStatus, reason, message }
 * with a human-readable, key-free message.
 */
export const describeGeminiError = (error) => {
  let httpStatus = typeof error?.status === 'number' ? error.status : null;
  let apiStatus = '';
  let reason = '';
  let apiMessage = '';
  try {
    const body = JSON.parse(error?.message);
    const e = body.error || body;
    httpStatus = e.code || httpStatus;
    apiStatus = e.status || '';
    apiMessage = e.message || '';
    reason = (e.details || []).find(d => d.reason)?.reason || '';
  } catch {
    apiMessage = error?.message || String(error);
  }

  let message;
  if (reason === 'API_KEY_INVALID' || /api key not valid/i.test(apiMessage)) {
    message = 'Gemini rejected the API key. Check GEMINI_API_KEY in backend/.env (no quotes or spaces) and restart the backend.';
  } else if (httpStatus === 404 || apiStatus === 'NOT_FOUND') {
    message = `Gemini model not available: ${apiMessage}`;
  } else if (httpStatus === 429 || apiStatus === 'RESOURCE_EXHAUSTED') {
    message = `Gemini quota or rate limit reached: ${apiMessage}`;
  } else if (httpStatus === 403 || apiStatus === 'PERMISSION_DENIED') {
    message = `Gemini denied access for this key (is the Generative Language API enabled for its project?): ${apiMessage}`;
  } else if (!httpStatus) {
    message = `Could not reach Gemini: ${apiMessage}`;
  } else {
    message = `Gemini error ${httpStatus}${apiStatus ? ` ${apiStatus}` : ''}: ${apiMessage}`;
  }
  return { httpStatus, apiStatus, reason, message: redactSecrets(message).slice(0, 500) };
};

const isModelUnavailable = (info) =>
  info.httpStatus === 404 || info.apiStatus === 'NOT_FOUND' ||
  /model .*(not found|not supported|is not available)/i.test(info.message);

const defaultGenerator = async (prompt) => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
  const tried = [];
  for (const model of modelCandidates()) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseJsonSchema: PO_EXTRACTION_SCHEMA
        }
      });
      if (tried.length) {
        console.warn(`[Gemini] Model(s) ${tried.join(', ')} unavailable; used ${model}. Set GEMINI_MODEL=${model} to skip the retry.`);
      }
      return response.text;
    } catch (error) {
      const info = describeGeminiError(error);
      error.geminiInfo = { ...info, model };
      if (!isModelUnavailable(info)) throw error;
      tried.push(model);
    }
  }
  const err = new Error(`None of the Gemini models are available to this key: ${tried.join(', ')}`);
  err.geminiInfo = { httpStatus: 404, apiStatus: 'NOT_FOUND', reason: '', message: `None of these Gemini models are available to this key: ${tried.join(', ')}. Set GEMINI_MODEL to a model your key can use.` };
  throw err;
};

/** Test hook: replace the Gemini call with a function (prompt) => jsonString. Pass null to restore. */
export const setGeminiGenerator = (fn) => {
  generator = fn;
};

export const isGeminiConfigured = () => Boolean(generator || process.env.GEMINI_API_KEY);

const toStr = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

/** Coerces the model output into the expected shape so downstream code never trusts it blindly. */
export const normalizeExtraction = (raw) => {
  const priority = PRIORITIES.find(p => p.toLowerCase() === toStr(raw?.priority).toLowerCase()) || 'Medium';
  const items = Array.isArray(raw?.items) ? raw.items : [];
  const confidence = Number(raw?.confidence);
  return {
    customerName: toStr(raw?.customerName),
    poNumber: toStr(raw?.poNumber),
    orderDate: toStr(raw?.orderDate),
    deliveryDate: toStr(raw?.deliveryDate),
    priority,
    items: items.map(item => ({
      productCode: toStr(item?.productCode),
      description: toStr(item?.description),
      quantity: Number(item?.quantity) > 0 ? Number(item.quantity) : 0,
      unit: toStr(item?.unit).toUpperCase()
    })),
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0.5,
    warnings: Array.isArray(raw?.warnings) ? raw.warnings.map(toStr).filter(Boolean) : []
  };
};

/**
 * Sends raw PO text to Gemini and returns normalized fields.
 * Throws an error with errorCode GEMINI_NOT_CONFIGURED / GEMINI_FAILED / GEMINI_BAD_JSON.
 */
export const extractPurchaseOrderFields = async (text) => {
  if (!isGeminiConfigured()) {
    const err = new Error('GEMINI_API_KEY is not set; AI extraction is unavailable.');
    err.errorCode = 'GEMINI_NOT_CONFIGURED';
    throw err;
  }

  let responseText;
  try {
    responseText = await (generator || defaultGenerator)(buildPrompt(text));
  } catch (error) {
    // Only a key-free summary of the failure is passed on to logs and clients
    const info = error.geminiInfo || describeGeminiError(error);
    const err = new Error(info.message);
    err.errorCode = 'GEMINI_FAILED';
    err.details = info;
    throw err;
  }

  try {
    return normalizeExtraction(JSON.parse(responseText));
  } catch {
    const err = new Error('Gemini returned a response that is not valid JSON. Try again.');
    err.errorCode = 'GEMINI_BAD_JSON';
    throw err;
  }
};

export default { extractPurchaseOrderFields, setGeminiGenerator, isGeminiConfigured };
