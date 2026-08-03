// JWT verification for the admin panel
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'al-aziz-ielts-mock-secret-key-2026';

function requireAdminAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No authorization token found. Please log in again.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token. Please log in again.' });
  }
}

module.exports = { requireAdminAuth, JWT_SECRET };
