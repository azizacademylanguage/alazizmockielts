require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { ensureSchema } = require('./db/database');

const testsRouter = require('./routes/tests');
const attemptsRouter = require('./routes/attempts');
const adminAuthRouter = require('./routes/adminAuth');

const app = express();
const PORT = process.env.PORT || 4000;

// FRONTEND_URL accepts one URL or a comma-separated list (Netlify URL + custom domain).
// If it is unset, all origins are allowed for local development.
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(cors(allowedOrigins.length ? {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
} : {}));

app.use(express.json({ limit: '5mb' }));

// serve audio and other static files from /uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API routes
app.use('/api/tests', testsRouter);
app.use('/api/attempts', attemptsRouter);
app.use('/api/admin', adminAuthRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'AL-AZIZ IELTS Mock backend is running' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

ensureSchema()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Backend running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to set up the database schema:', err);
    process.exit(1);
  });
