// PostgreSQL connection pool, schema setup, and migration helpers.
// Requires DATABASE_URL to be set (Railway provides this automatically
// when you attach a PostgreSQL plugin to this service).
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Attach a PostgreSQL database to this service (Railway: New -> Database -> PostgreSQL) and make sure DATABASE_URL is available as an environment variable.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Railway's internal Postgres connections don't require SSL, but the
  // public/proxy connection string does. This works for both.
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('railway')
    ? { rejectUnauthorized: false }
    : (process.env.PGSSLMODE === 'disable' ? false : undefined),
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

async function query(sql, params = []) {
  // SQLite's "INSERT OR IGNORE" -> Postgres equivalent.
  const converted = sql.replace(/INSERT OR IGNORE INTO/gi, 'INSERT INTO');
  const isInsertOrIgnore = /INSERT OR IGNORE INTO/i.test(sql);

  if (isInsertOrIgnore) {
    // Only used for attempt_progress(attempt_id) which is the primary key.
    const withConflict = `${converted} ON CONFLICT (attempt_id) DO NOTHING`;
    return pool.query(withConflict, params);
  }

  return pool.query(converted, params);
}

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admins (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS students (
      id SERIAL PRIMARY KEY,
      full_name TEXT NOT NULL,
      first_name TEXT,
      family_name TEXT,
      birth_year INTEGER,
      birth_date TEXT,
      phone TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tests (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      test_number INTEGER NOT NULL UNIQUE,
      audio_path TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS questions (
      id SERIAL PRIMARY KEY,
      test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      section TEXT NOT NULL DEFAULT 'listening',
      part_number INTEGER NOT NULL,
      question_number INTEGER NOT NULL,
      question_type TEXT NOT NULL,
      question_text TEXT,
      options_json TEXT,
      correct_answer TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attempts (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      started_at TIMESTAMP DEFAULT NOW(),
      finished_at TIMESTAMP,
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
      writing_graded_at TIMESTAMP,
      speaking_band REAL,
      speaking_graded_at TIMESTAMP,
      total_score INTEGER,
      total_questions INTEGER,
      band_score REAL,
      overall_band REAL,
      certificate_released INTEGER DEFAULT 0,
      certificate_token TEXT,
      candidate_id TEXT,
      sex TEXT,
      status TEXT DEFAULT 'in_progress'
    );

    CREATE TABLE IF NOT EXISTS attempt_answers (
      id SERIAL PRIMARY KEY,
      attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      student_answer TEXT,
      is_correct INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS attempt_progress (
      attempt_id INTEGER PRIMARY KEY REFERENCES attempts(id) ON DELETE CASCADE,
      current_section TEXT NOT NULL DEFAULT 'listening',
      current_part INTEGER NOT NULL DEFAULT 1,
      listening_answers TEXT NOT NULL DEFAULT '{}',
      reading_answers TEXT NOT NULL DEFAULT '{}',
      writing_task1_text TEXT NOT NULL DEFAULT '',
      writing_task2_text TEXT NOT NULL DEFAULT '',
      listening_time_left INTEGER NOT NULL DEFAULT 2100,
      reading_time_left INTEGER NOT NULL DEFAULT 3600,
      writing_time_left INTEGER NOT NULL DEFAULT 3600,
      audio_position REAL NOT NULL DEFAULT 0,
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await ensureColumn('students', 'birth_date', 'TEXT');
  await ensureColumn('students', 'first_name', 'TEXT');
  await ensureColumn('students', 'family_name', 'TEXT');
  await ensureColumn('tests', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('attempts', 'speaking_band', 'REAL');
  await ensureColumn('attempts', 'speaking_graded_at', 'TIMESTAMP');
  await ensureColumn('attempts', 'certificate_released', 'INTEGER DEFAULT 0');
  await ensureColumn('attempts', 'certificate_token', 'TEXT');
  await ensureColumn('attempts', 'overall_band', 'REAL');
  await ensureColumn('attempts', 'resume_code', 'TEXT');
  await ensureColumn('attempts', 'candidate_id', 'TEXT');
  await ensureColumn('attempts', 'sex', 'TEXT');
  await pool.query('ALTER TABLE attempt_progress ALTER COLUMN listening_time_left SET DEFAULT 2100');
  await pool.query("UPDATE attempt_progress SET listening_time_left = 2100 WHERE current_section = 'listening' AND listening_time_left > 2100");
  await ensureResumeCodes();

  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_attempts_resume_code ON attempts(resume_code) WHERE resume_code IS NOT NULL');
  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_attempts_certificate_token ON attempts(certificate_token) WHERE certificate_token IS NOT NULL');
  await pool.query("UPDATE tests SET title = 'Cambridge 17 Mock ' || test_number::text WHERE test_number BETWEEN 1 AND 4");
  await ensureDefaultAdmin();
}

async function ensureColumn(table, column, definition) {
  const { rows } = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`,
    [table, column]
  );
  if (rows.length === 0) {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function ensureDefaultAdmin() {
  const { rows } = await pool.query('SELECT * FROM admins WHERE username = $1', ['admin']);
  if (rows.length === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    await pool.query('INSERT INTO admins (username, password_hash) VALUES ($1, $2)', ['admin', hash]);
    console.log('Default admin created -> login: admin / password: admin123');
  }
}

async function ensureResumeCodes() {
  const { rows: usedRows } = await pool.query('SELECT resume_code FROM attempts WHERE resume_code IS NOT NULL');
  const usedCodes = new Set(usedRows.map((row) => row.resume_code));

  const { rows: missing } = await pool.query(
    "SELECT id FROM attempts WHERE resume_code IS NULL OR length(resume_code) != 6"
  );

  for (const attempt of missing) {
    let code;
    do {
      code = String(crypto.randomInt(100000, 1000000));
    } while (usedCodes.has(code));
    usedCodes.add(code);
    await pool.query('UPDATE attempts SET resume_code = $1 WHERE id = $2', [code, attempt.id]);
  }
}

module.exports = { pool: { query, connect: () => pool.connect(), end: () => pool.end(), on: (...a) => pool.on(...a) }, ensureSchema };
