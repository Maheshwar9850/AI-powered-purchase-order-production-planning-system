import Customer from '../models/Customer.js';
import Product from '../models/Product.js';

// Deterministic matching of extracted PO fields against master data.

const normalizeCode = (s) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const COMPANY_NOISE = /\b(pvt|private|ltd|limited|llp|inc|corp|corporation|co|company|the)\b/g;
const normalizeName = (s) => (s || '')
  .toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ')
  .replace(COMPANY_NOISE, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const tokens = (s) => new Set(normalizeName(s).split(' ').filter(t => t.length > 1));

const tokenOverlap = (a, b) => {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.max(ta.size, tb.size);
};

export const matchCustomer = (customerName, customers) => {
  const target = normalizeName(customerName);
  if (!target) return null;
  const targetCode = normalizeCode(customerName);

  let best = null;
  for (const c of customers) {
    let score = 0;
    if (normalizeCode(c.customerCode) === targetCode) score = 1;
    else if (normalizeName(c.companyName) === target) score = 1;
    else score = tokenOverlap(c.companyName, customerName);
    if (!best || score > best.score) best = { customer: c, score };
  }
  return best && best.score >= 0.6 ? best : null;
};

export const matchProduct = (item, products) => {
  const code = normalizeCode(item.productCode);
  if (code) {
    const exact = products.find(p => normalizeCode(p.productCode) === code);
    if (exact) return { product: exact, matchType: 'CODE' };
  }
  if (item.description) {
    let best = null;
    for (const p of products) {
      const score = tokenOverlap(p.name, item.description);
      if (!best || score > best.score) best = { product: p, score };
    }
    if (best && best.score >= 0.6) return { product: best.product, matchType: 'DESCRIPTION' };
  }
  return null;
};

const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s).getTime());

/**
 * Builds the reviewable PO draft from normalized Gemini output, matching the
 * customer and each line item against MongoDB and collecting warnings.
 */
export const buildPurchaseOrderDraft = async (extracted) => {
  const [customers, products] = await Promise.all([
    Customer.find({ status: 'ACTIVE' }).lean(),
    Product.find({ isActive: true }).lean()
  ]);

  const warnings = [...extracted.warnings];

  const customerMatch = matchCustomer(extracted.customerName, customers);
  if (!extracted.customerName) {
    warnings.push('Customer name not found in the document.');
  } else if (!customerMatch) {
    warnings.push(`Customer "${extracted.customerName}" does not match any existing customer.`);
  }

  if (!isValidDate(extracted.orderDate)) {
    if (extracted.orderDate) warnings.push(`Order date "${extracted.orderDate}" is not a valid date.`);
    else warnings.push('Order date missing; today will be used unless you set one.');
  }
  if (!isValidDate(extracted.deliveryDate)) {
    warnings.push(extracted.deliveryDate
      ? `Delivery date "${extracted.deliveryDate}" is not a valid date.`
      : 'Delivery date missing; it is required before saving.');
  } else if (isValidDate(extracted.orderDate) && extracted.deliveryDate < extracted.orderDate) {
    warnings.push('Delivery date is before the order date.');
  }
  if (!extracted.poNumber) {
    warnings.push('PO number not found; one will be generated on save.');
  }
  if (extracted.items.length === 0) {
    warnings.push('No line items were extracted.');
  }

  const items = extracted.items.map((item, idx) => {
    const match = matchProduct(item, products);
    const label = item.productCode || item.description || `line ${idx + 1}`;
    if (!match) warnings.push(`Item "${label}" does not match any active product.`);
    else if (match.matchType === 'DESCRIPTION') warnings.push(`Item "${label}" matched ${match.product.productCode} by description; please confirm.`);
    if (!item.quantity) warnings.push(`Item "${label}" has no valid quantity.`);
    return {
      ...item,
      unit: item.unit || match?.product.unit || 'SET',
      productId: match ? String(match.product._id) : null,
      matchedProductCode: match ? match.product.productCode : null,
      matchedProductName: match ? match.product.name : null,
      matchStatus: match ? (match.matchType === 'CODE' ? 'MATCHED' : 'PARTIAL') : 'UNMATCHED'
    };
  });

  return {
    customerName: extracted.customerName,
    customerId: customerMatch ? String(customerMatch.customer._id) : null,
    customerMatch: customerMatch
      ? {
          customerCode: customerMatch.customer.customerCode,
          companyName: customerMatch.customer.companyName,
          exact: customerMatch.score === 1
        }
      : null,
    poNumber: extracted.poNumber,
    orderDate: isValidDate(extracted.orderDate) ? extracted.orderDate : '',
    deliveryDate: isValidDate(extracted.deliveryDate) ? extracted.deliveryDate : '',
    priority: extracted.priority.toUpperCase(),
    items,
    confidence: extracted.confidence,
    warnings
  };
};

export default { buildPurchaseOrderDraft, matchCustomer, matchProduct };
