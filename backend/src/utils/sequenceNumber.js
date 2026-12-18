/**
 * Deterministic document-number helpers (e.g. PR-2026-004, PO-CUST-2026-004).
 *
 * The next number is derived from the highest numeric suffix already stored
 * for the prefix, not from countDocuments(), so gaps in the sequence
 * (deleted or skipped records) never produce a duplicate number.
 */

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getNextSequenceNumber = async (Model, field, prefix, padLength = 3) => {
  const pattern = new RegExp(`^${escapeRegex(prefix)}(\\d+)$`);
  const docs = await Model.find({ [field]: { $regex: pattern } }, { [field]: 1, _id: 0 }).lean();

  let maxSuffix = 0;
  for (const doc of docs) {
    const match = pattern.exec(doc[field]);
    if (match) {
      maxSuffix = Math.max(maxSuffix, parseInt(match[1], 10));
    }
  }

  return `${prefix}${String(maxSuffix + 1).padStart(padLength, '0')}`;
};

/**
 * Creates a document with a generated sequence number, retrying with a fresh
 * number if a concurrent request took the same one (E11000 on that field).
 */
export const createWithSequenceNumber = async (Model, field, prefix, data, maxAttempts = 5) => {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const number = await getNextSequenceNumber(Model, field, prefix);
    try {
      return await Model.create({ ...data, [field]: number });
    } catch (error) {
      const isNumberCollision = error.code === 11000 && error.keyValue && field in error.keyValue;
      if (!isNumberCollision || attempt === maxAttempts) {
        throw error;
      }
    }
  }
  return null;
};

export default {
  getNextSequenceNumber,
  createWithSequenceNumber
};
