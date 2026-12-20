const mongoose = require('mongoose');

const parseBoolean = (value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return null;
};

const isValidObjectId = (id) =>
  typeof id === 'string' && mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;

const isValidDateInput = (value) => {
  if (value === undefined || value === null || value === '') return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
};

const isValidTimeString = (value) => {
  if (typeof value !== 'string') return false;
  // Accepts HH:MM (24h) or H:MM AM/PM
  const trimmed = value.trim();
  return /^([01]?\d|2[0-3]):[0-5]\d(\s?(AM|PM))?$/i.test(trimmed);
};

const pickFields = (source, allowedKeys) => {
  const result = {};
  if (!source || typeof source !== 'object') return result;
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      result[key] = source[key];
    }
  }
  return result;
};

module.exports = {
  parseBoolean,
  isValidObjectId,
  isValidDateInput,
  isValidTimeString,
  pickFields,
};
