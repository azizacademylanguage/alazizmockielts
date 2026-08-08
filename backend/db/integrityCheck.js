const { pool } = require('./database');

async function validateBuiltInTests() {
  const { rows: tests } = await pool.query('SELECT id, test_number, title FROM tests WHERE test_number BETWEEN 1 AND 4 ORDER BY test_number');
  if (tests.length < 4) throw new Error(`Expected 4 built-in mock tests, found ${tests.length}. Run the seed process.`);

  for (const test of tests) {
    for (const section of ['listening', 'reading']) {
      const { rows } = await pool.query(
        `SELECT question_number, correct_answer FROM questions WHERE test_id = $1 AND section = $2 ORDER BY question_number`,
        [test.id, section]
      );
      const numbers = rows.map((row) => Number(row.question_number));
      const expected = Array.from({ length: 40 }, (_, index) => index + 1);
      const completeNumbers = numbers.length === 40 && expected.every((number, index) => numbers[index] === number);
      const missingKey = rows.some((row) => !row.correct_answer || String(row.correct_answer).trim().toUpperCase() === 'TBD');
      if (!completeNumbers || missingKey) {
        throw new Error(`${test.title} ${section} data is incomplete. Expected questions 1-40 with answer keys.`);
      }
    }
  }
}

module.exports = { validateBuiltInTests };
