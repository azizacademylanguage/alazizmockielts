// PostgreSQL database used by Railway and local development.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL is missing. Add a PostgreSQL service in Railway or set DATABASE_URL in backend/.env for local development.'
  );
}

const sslRequired = process.env.PGSSL === 'true' || process.env.PGSSLMODE === 'require';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslRequired ? { rejectUnauthorized: false } : false,
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admins (
      id SERIAL PRIMARY KEY,
      username VARCHAR(100) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS students (
      id SERIAL PRIMARY KEY,
      full_name TEXT NOT NULL,
      birth_year INTEGER,
      birth_date DATE,
      phone VARCHAR(50),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tests (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      test_number INTEGER NOT NULL UNIQUE,
      audio_path TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS questions (
      id SERIAL PRIMARY KEY,
      test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      section VARCHAR(30) NOT NULL DEFAULT 'listening',
      part_number INTEGER NOT NULL,
      question_number INTEGER NOT NULL,
      question_type VARCHAR(50) NOT NULL,
      question_text TEXT,
      options_json TEXT,
      correct_answer TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attempts (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      started_at TIMESTAMPTZ DEFAULT NOW(),
      finished_at TIMESTAMPTZ,
      listening_score INTEGER,
      listening_band REAL,
      reading_score INTEGER,
      reading_band REAL,
      writing_task1_text TEXT,
      writing_task2_text TEXT,
      writing_task1_band REAL,
      writing_task2_band REAL,
      writing_band REAL,
      writing_feedback TEXT,
      writing_graded_at TIMESTAMPTZ,
      speaking_band REAL,
      speaking_graded_at TIMESTAMPTZ,
      total_score INTEGER,
      total_questions INTEGER,
      band_score REAL,
      overall_band REAL,
      certificate_released INTEGER DEFAULT 0,
      status VARCHAR(50) DEFAULT 'in_progress'
    );

    CREATE TABLE IF NOT EXISTS attempt_answers (
      id SERIAL PRIMARY KEY,
      attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      student_answer TEXT,
      is_correct INTEGER DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_questions_test_section
      ON questions(test_id, section, part_number, question_number);
    CREATE INDEX IF NOT EXISTS idx_attempts_student ON attempts(student_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_test ON attempts(test_id);
    CREATE INDEX IF NOT EXISTS idx_attempt_answers_attempt ON attempt_answers(attempt_id);
  `);

  // Safe migrations for databases created by older project versions.
  await pool.query('ALTER TABLE students ADD COLUMN IF NOT EXISTS birth_date DATE');
  await pool.query('ALTER TABLE tests ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1');
  await pool.query('ALTER TABLE attempts ADD COLUMN IF NOT EXISTS speaking_band REAL');
  await pool.query('ALTER TABLE attempts ADD COLUMN IF NOT EXISTS speaking_graded_at TIMESTAMPTZ');
  await pool.query('ALTER TABLE attempts ADD COLUMN IF NOT EXISTS certificate_released INTEGER DEFAULT 0');
  await pool.query('ALTER TABLE attempts ADD COLUMN IF NOT EXISTS overall_band REAL');

  await ensureDefaultAdmin();
}

async function ensureDefaultAdmin() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  const { rows } = await pool.query('SELECT id FROM admins WHERE username = $1', [username]);
  if (rows.length === 0) {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO admins (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING',
      [username, hash]
    );
    console.log(`Initial admin account created for username: ${username}`);
  }
}

module.exports = { pool, ensureSchema };
