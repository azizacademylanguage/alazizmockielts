// Grades IELTS Writing Task 1 and Task 2 using the OpenAI API (ChatGPT).
// Requires OPENAI_API_KEY to be set in the backend's .env file.
const OpenAI = require('openai');

const MODEL = 'gpt-4o-mini';

const TASK1_PROMPT_TEXT = `The maps below show an industrial area in the town of Norbiton, and planned future development of the site. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.`;

const TASK2_PROMPT_TEXT = `It is important for people to take risks, both in their professional lives and their personal lives. Do you think the advantages of taking risks outweigh the disadvantages? Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.`;

function buildGradingPrompt(task1Text, task2Text) {
  return `You are an experienced, certified IELTS Writing examiner. Grade the following two IELTS Academic Writing responses strictly according to the official IELTS band descriptors (Task Achievement/Response, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy).

=== TASK 1 PROMPT ===
${TASK1_PROMPT_TEXT}

=== TASK 1 STUDENT RESPONSE ===
${task1Text || '(No response submitted.)'}

=== TASK 2 PROMPT ===
${TASK2_PROMPT_TEXT}

=== TASK 2 STUDENT RESPONSE ===
${task2Text || '(No response submitted.)'}

Grade each task on the standard IELTS 0-9 band scale (in 0.5 increments). Then give one overall Writing band, calculated as the IELTS-standard weighted average (Task 2 counts twice as much as Task 1), rounded to the nearest 0.5.

Respond with ONLY a valid JSON object (no markdown fences, no extra commentary) in exactly this shape:
{
  "task1_band": <number>,
  "task2_band": <number>,
  "writing_band": <number>,
  "task1_feedback": "<2-4 sentences of specific, constructive feedback on task 1>",
  "task2_feedback": "<2-4 sentences of specific, constructive feedback on task 2>",
  "strengths": "<1-2 sentences on what the student did well overall>",
  "improvements": "<1-2 sentences on the most important thing to improve>"
}`;
}

async function gradeWriting(task1Text, task2Text) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const err = new Error('OPENAI_API_KEY is not configured on the server.');
    err.code = 'NO_API_KEY';
    throw err;
  }

  const client = new OpenAI({ apiKey });

  const completion = await client.chat.completions.create({
    model: MODEL,
    max_tokens: 1200,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'user', content: buildGradingPrompt(task1Text, task2Text) },
    ],
  });

  const textContent = completion.choices?.[0]?.message?.content;
  if (!textContent) {
    throw new Error('No text response received from the grading model.');
  }

  let cleaned = textContent.trim();
  cleaned = cleaned.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```\s*$/, '');

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    throw new Error('Could not parse the grading model response as JSON.');
  }

  return {
    task1_band: Number(parsed.task1_band) || 0,
    task2_band: Number(parsed.task2_band) || 0,
    writing_band: Number(parsed.writing_band) || 0,
    feedback: JSON.stringify({
      task1_feedback: parsed.task1_feedback || '',
      task2_feedback: parsed.task2_feedback || '',
      strengths: parsed.strengths || '',
      improvements: parsed.improvements || '',
    }),
  };
}

module.exports = { gradeWriting };
