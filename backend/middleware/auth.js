const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID);
const configuredSecret = String(process.env.JWT_SECRET || '').trim();

if (isProduction && configuredSecret.length < 32) {
  throw new Error('Production requires JWT_SECRET with at least 32 characters.');
}

const JWT_SECRET = configuredSecret || 'local-development-only-secret-change-me-2026';

function requireAdminAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No authorization token found. Please log in again.' });
  }
  const token = authHeader.slice(7);
  try {
    req.admin = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token. Please log in again.' });
  }
}

function hashAttemptToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function tokenMatches(token, expectedHash) {
  if (!token || !expectedHash) return false;
  const actual = Buffer.from(hashAttemptToken(token), 'hex');
  const expected = Buffer.from(String(expectedHash), 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

module.exports = { requireAdminAuth, JWT_SECRET, hashAttemptToken, tokenMatches };
