import { GoogleGenAI } from '@google/genai';

const DEFAULT_MODEL = 'gemini-3.8-flash';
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

const defaultGenerator = async (prompt) => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
    contents: prompt,
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseJsonSchema: PO_EXTRACTION_SCHEMA
    }
  });
  return response.text;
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
    // Never echo request details (which could include the key) back to clients or logs
    const err = new Error(`Gemini request failed: ${error.status || ''} ${error.name || 'Error'}`.trim());
    err.errorCode = 'GEMINI_FAILED';
    throw err;
  }

  try {
    return normalizeExtraction(JSON.parse(responseText));
  } catch {
    const err = new Error('Gemini returned a response that is not valid JSON.');
    err.errorCode = 'GEMINI_BAD_JSON';
    throw err;
  }
};

export default { extractPurchaseOrderFields, setGeminiGenerator, isGeminiConfigured };
