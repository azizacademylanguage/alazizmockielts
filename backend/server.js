require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { ensureSchema, usePostgres } = require('./db/database');
const { validateBuiltInTests } = require('./db/integrityCheck');

const testsRouter = require('./routes/tests');
const attemptsRouter = require('./routes/attempts');
const adminAuthRouter = require('./routes/adminAuth');

const app = express();
const PORT = process.env.PORT || 4000;

// CORS: if FRONTEND_URL is set (e.g. your Netlify site), only that origin is allowed.
// Otherwise all origins are allowed - fine for local development.
const allowedOrigin = process.env.FRONTEND_URL;
app.use(cors(allowedOrigin ? { origin: allowedOrigin } : {}));

app.use(express.json({ limit: '5mb' }));
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (req.path.includes('/attempts/') || req.path.includes('/admin/')) res.setHeader('Cache-Control', 'no-store');
  next();
});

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
  .then(validateBuiltInTests)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Backend running at http://localhost:${PORT} (${usePostgres ? 'PostgreSQL' : 'SQLite'})`);
    });
  })
  .catch((err) => {
    console.error('Failed to set up the database schema:', err);
    process.exit(1);
  });
