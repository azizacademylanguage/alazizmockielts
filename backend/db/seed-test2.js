// Adds Mock Test 2 without modifying Mock Test 1 or existing attempts.
const { pool, ensureSchema } = require('./database');

async function seedTest2() {
  await ensureSchema();
  const { rows: existing } = await pool.query('SELECT id FROM tests WHERE test_number = $1', [2]);
  if (existing[0]) {
    console.log('Mock Test 2 already exists; seed skipped.');
    return;
  }

  const { rows } = await pool.query(
    'INSERT INTO tests (title, test_number, audio_path, is_active) VALUES ($1, $2, $3, 1) RETURNING id',
    ['IELTS Mock Test 2', 2, '/uploads/IELTS_Test2_Full_Listening.mp3']
  );
  const testId = rows[0].id;

  const listening = [
    'Help with ___ books (times to be arranged)', 'Help needed to keep ___ of books up to date',
    'Library is in the ___ Room in the village hall', 'Help by providing ___',
    'Help with hobbies such as ___', 'Taking Mrs Carroll to ___',
    "Work in the ___ at Mr Selsbury's house", 'Village social event on 19 Oct: ___',
    'Village hall dance: checking ___', "New Year's Eve party: designing the ___",
    'Many past owners made changes to', 'Sir Edward Downes built Oniton Hall because he wanted',
    'Visitors can learn about the work of servants in the past from', 'What is new for children at Oniton Hall?',
    'dairy', 'large barn', 'small barn', 'stables', 'shed', 'parkland',
    'Things to include in reviews of Romeo and Juliet (first answer)',
    'Things to include in reviews of Romeo and Juliet (second answer)',
    'the set', 'the lighting', 'the costume design', 'the music', "the actors' delivery",
    'Why is Romeo and Juliet still relevant for young people?',
    'Watching Romeo and Juliet in another language was',
    "Why do Shakespeare's plays have such international appeal?",
    'The Icelandic language has approximately ___ speakers', 'It has a ___ that is still growing',
    'Icelandic word for a computer-based concept: ___', 'Young speakers use digital technology such as ___',
    'Young speakers are becoming ___ very quickly', 'English-only discussions in the ___ at school',
    'Identify the content of a ___ better in English', 'Its ___ is complicated',
    'Young Icelanders may lose their ___ as Icelanders', 'Children may not be ___ in either language',
  ];

  const reading = [
    'heard a noise when one teenager threw a ___', 'teenagers went into the ___',
    'containers made of ___', 'group known as the ___', 'written mainly in the ___ language',
    'The Bedouin teenagers were disappointed by how little money they received.',
    'There is agreement among academics about the origin of the Dead Sea Scrolls.',
    'Most Bible books on the scrolls are incomplete.', 'The Copper Scroll is written in an unusual way.',
    'Mar Samuel was given some scrolls as a gift.', 'US educational establishments wanted to buy the scrolls.',
    'The 2017 scroll contains information about annual occasions.',
    'Haifa academics are deciphering the final scroll.',
    'a tomato that can resist infection', 'problems from focusing on one tomato plant',
    'uncultivated plants useful as food', 'comparison of old domestication and recent research',
    'reaction to the flavour of an edited tomato', 'plants adapting to environmental challenges',
    'unusual plants may not be accepted widely', 'research direction should not be public',
    'groundcherry research is limited by costs', 'humans use few edible plants',
    'loss of ___ caused by a mutation', 'tomato became three times its original ___',
    'tomato not badly affected by ___', 'purpose of the first paragraph',
    'what the writers do in the second paragraph', 'what is suggested about Darwin and Einstein',
    "John Nicholson's idea", "key point about acey-deucy stirrup placement",
    'Geniuses help us understand how great minds create ideas.',
    'The Law of Effect was discovered while psychologists sought a reason for creativity.',
    'The Law of Effect states that no planning is involved.',
    'The Law of Effect explains the sources of new ideas clearly.',
    'Scientists are turning away from intelligent design and genius.',
    'breakthroughs happen when a great mind has sudden ___', 'the process involves ___',
    'there is often an element of ___', 'there may be no clear ___ involved',
  ];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < listening.length; i++) {
      const number = i + 1;
      const type = number <= 10 || number >= 31 ? 'note'
        : (number <= 14 || number >= 28 ? 'mcq_single' : (number <= 20 || (number >= 23 && number <= 27) ? 'matching' : 'mcq_multi'));
      await client.query(
        `INSERT INTO questions (test_id, section, part_number, question_number, question_type, question_text, correct_answer)
         VALUES ($1, 'listening', $2, $3, $4, $5, 'TBD')`,
        [testId, Math.ceil(number / 10), number, type, listening[i]]
      );
    }
    for (let i = 0; i < reading.length; i++) {
      const number = i + 1;
      const part = number <= 13 ? 1 : number <= 26 ? 2 : 3;
      const type = number <= 5 || (number >= 24 && number <= 26) ? 'note'
        : ((number >= 6 && number <= 13) || (number >= 32 && number <= 36) ? 'mcq_single' : 'matching');
      await client.query(
        `INSERT INTO questions (test_id, section, part_number, question_number, question_type, question_text, correct_answer)
         VALUES ($1, 'reading', $2, $3, $4, $5, 'TBD')`,
        [testId, part, number, type, reading[i]]
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  console.log(`Mock Test 2 created, id=${testId}. 80 questions written.`);
}

seedTest2()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Mock Test 2 seed failed:', error);
    process.exit(1);
  });
