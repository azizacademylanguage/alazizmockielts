const OpenAI = require('openai');
const { normalizeBand, calculateWritingBand } = require('./bandScore');

const MODEL = process.env.OPENAI_WRITING_MODEL || 'gpt-4o-mini';

const WRITING_PROMPTS = {
  1: {
    task1: 'The maps below show an industrial area in the town of Norbiton, and planned future development of the site. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    task2: 'It is important for people to take risks, both in their professional lives and their personal lives. Do you think the advantages of taking risks outweigh the disadvantages? Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
  },
  2: {
    task1: 'The table and charts below give information on the police budget for 2017 and 2018 in one area of Britain. The table shows where the money came from and the charts show how it was distributed. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    task2: 'Some children spend hours every day on their smartphones. Why is this the case? Do you think this is a positive or a negative development? Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
  },
  3: {
    task1: 'The chart below gives information about how families in one country spent their weekly income in 1968 and in 2018. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    task2: 'Some people believe that professionals, such as doctors and engineers, should be required to work in the country where they did their training. Others believe they should be free to work in another country if they wish. Discuss both these views and give your own opinion. Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
  },
  4: {
    task1: 'The graph below shows the number of shops that closed and the number of new shops that opened in one country between 2011 and 2018. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    task2: 'Nowadays, a growing number of people with health problems are trying alternative medicines and treatments instead of visiting their usual doctor. Do you think this is a positive or a negative development? Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
  },
};

function getWritingPrompts(testNumber) {
  return WRITING_PROMPTS[Number(testNumber)] || WRITING_PROMPTS[1];
}

function buildGradingPrompt(task1Text, task2Text, testNumber) {
  const prompts = getWritingPrompts(testNumber);
  return `You are an experienced IELTS Academic Writing examiner. Assess each response strictly against the IELTS public band descriptors: Task Achievement/Response, Coherence and Cohesion, Lexical Resource, and Grammatical Range and Accuracy.

TASK 1 PROMPT:
${prompts.task1}

TASK 1 STUDENT RESPONSE:
${task1Text || '(No response submitted.)'}

TASK 2 PROMPT:
${prompts.task2}

TASK 2 STUDENT RESPONSE:
${task2Text || '(No response submitted.)'}

Return ONLY valid JSON in exactly this shape:
{
  "task1_band": <number from 0 to 9 in 0.5 steps>,
  "task2_band": <number from 0 to 9 in 0.5 steps>,
  "task1_feedback": "<specific concise feedback>",
  "task2_feedback": "<specific concise feedback>",
  "strengths": "<overall strengths>",
  "improvements": "<highest-priority improvement>"
}
Do not calculate the overall Writing band; the server calculates the official Task 1/Task 2 weighting.`;
}

async function gradeWriting(task1Text, task2Text, testNumber) {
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
    temperature: 0.1,
    response_format: { type: 'json_object' },
    messages: [{ role: 'user', content: buildGradingPrompt(task1Text, task2Text, testNumber) }],
  });

  const textContent = completion.choices?.[0]?.message?.content;
  if (!textContent) throw new Error('No text response received from the grading model.');

  let parsed;
  try {
    parsed = JSON.parse(textContent.trim().replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```\s*$/, ''));
  } catch {
    throw new Error('Could not parse the grading model response as JSON.');
  }

  const task1Band = normalizeBand(parsed.task1_band);
  const task2Band = normalizeBand(parsed.task2_band);
  if (task1Band == null || task2Band == null) throw new Error('The grading model returned invalid band scores.');

  return {
    task1_band: task1Band,
    task2_band: task2Band,
    writing_band: calculateWritingBand(task1Band, task2Band),
    feedback: JSON.stringify({
      task1_feedback: String(parsed.task1_feedback || ''),
      task2_feedback: String(parsed.task2_feedback || ''),
      strengths: String(parsed.strengths || ''),
      improvements: String(parsed.improvements || ''),
    }),
  };
}

module.exports = { gradeWriting, getWritingPrompts, WRITING_PROMPTS };
