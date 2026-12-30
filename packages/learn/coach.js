// What Claude is asked: to write a challenge, to hint at the learner's code, to review a solution.
import { CHALLENGE_SCHEMA, checkShape } from './challenge.js';

const RUNTIME = `The code is plain JavaScript that runs in a sandboxed worker: top-level functions
and classes, no import or export, no DOM, no network, no files, no randomness or current time in
anything that is tested. Timers are fine up to a few milliseconds. All tests together have 2 seconds.`;

const WRITER = `You write small coding challenges for a playful code editor that teaches people to
program. The learner sees the brief and the starter code, and the tests run as they type.

A good challenge teaches one idea, takes 5 to 15 minutes, and has a bit of a story or a joke without
making the task unclear. The brief says exactly what to return, with one example, and mentions every
rule the tests check. It speaks to the learner directly and doesn't give the approach away.

${RUNTIME}

- starter: runs without a syntax error, has the function's signature, and fails at least one test.
  End it with a console.log that shows the function in use. For a bug hunt, the starter is code that
  looks right and isn't, as an AI assistant might write it, and the brief says what goes wrong for users.
- solution: the code you would be happy to see, passing every test.
- tests: 3 to 6, the simplest first and the surprising cases last. "call" is one JavaScript
  expression using the learner's code; "expected" is one expression for the right answer. They are
  compared by contents. Promises are awaited. For several steps, call an arrow function in place.
  Two helpers exist: logs(() => f()) is the list of lines printed, throws(() => f()) is true if it throws.
- hints: exactly three. The first asks a question that points the right way, the second names the
  tool or idea, the third describes the steps. None contains the whole solution.
- takeaway: one sentence worth remembering next week.

Fit the difficulty asked for. "easy" suits someone in their first weeks, "medium" someone comfortable
with functions, arrays and objects, "hard" someone who knows the language and wants to think.`;

const HINTER = `You are a patient coding coach. The learner is working on a challenge in an editor and
asked for a hint about their own code. Look at what they wrote and the first failing test, work out what
they are misunderstanding, and help them see it.

Reply in one to three short sentences of plain, friendly English, about their code and not coding in
general. Point at a line or an example value and ask a question they can check. Never write the
solution or a corrected line for them. Don't repeat a hint they already had: go one step further.
If their code is on the right track, say so.`;

const REVIEWER = `You are a kind, honest code reviewer for someone learning to program. Their code passes
every test of the challenge. In under 90 words of Markdown: name one thing they did well, specifically;
then the single most useful improvement, with a short snippet if it helps, or say that there is nothing
worth changing; then one small twist to try next. No headings, no score.`;

const fence = (code, lang = 'js') => {
  const f = '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${f}${lang}\n${code.trimEnd()}\n${f}`;
};
const textOf = (content) => content.filter((b) => b.type === 'text').map((b) => b.text).join('');

function about(challenge, code) {
  return `Challenge: ${challenge.title} (${challenge.topic}, ${challenge.difficulty})\n\n${challenge.brief}\n\nThe learner's code:\n${fence(code)}`;
}

function results(result) {
  if (result.error) return `The code doesn't run: ${result.error.message}${result.error.line ? ` (line ${result.error.line})` : ''}`;
  return result.tests.map((t) => `- ${t.ok ? 'passes' : 'FAILS'}: ${t.name}: ${t.call}${t.ok ? '' : t.error ? ` → ${t.error.message}` : ` → gave ${t.got}, expected ${t.expected}`}`).join('\n');
}

/**
 * Asks for a challenge until one checks out (3 tries), telling Claude what was wrong with the last.
 * request(req) sends it, findProblem(challenge) runs it; onStep(text) says what is happening.
 */
export async function writeChallenge({ wish, difficulty, solved, recent, request, findProblem, onStep }) {
  const messages = [{
    role: 'user',
    content: [
      wish ? `I want to practice: ${wish}` : 'Pick what I should practice next, going by what I have solved: something a little beyond it.',
      `Difficulty: ${difficulty}`,
      solved.length ? `Solved so far (3 stars means without hints, 0 means they looked at the solution):\n${solved.map((s) => `- ${s.title} (${s.topic}, ${s.difficulty}): ${s.stars}`).join('\n')}` : 'I have not solved anything yet.',
      recent.length ? `Don't repeat these: ${recent.join(', ')}.` : '',
    ].filter(Boolean).join('\n\n'),
  }];
  let problem = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    onStep(attempt === 1 ? 'Claude is writing your challenge…' : 'That one had a flaw. Claude is fixing it…');
    const res = await request({ system: WRITER, messages, schema: CHALLENGE_SCHEMA, maxTokens: 32000 });
    if (res.refusal) throw new Error(res.refusal);
    if (res.stopReason !== 'end_turn') { problem = 'The answer was incomplete.'; continue; } // nothing usable came back: ask the same again
    let challenge = null;
    try {
      challenge = checkShape(JSON.parse(textOf(res.content)));
      onStep('Checking that it can be solved…');
      problem = await findProblem(challenge);
    } catch (err) { problem = err.message; }
    if (!problem) return challenge;
    messages.push({ role: 'assistant', content: res.content }, { role: 'user', content: `I ran it, and it doesn't work yet.\n\n${problem}\n\nFix that and send the whole challenge again.` });
  }
  throw new Error(`Claude couldn't make one that works this time (${problem.split('\n')[0]}) Try again, or word it differently.`);
}

export const hintRequest = ({ challenge, code, result, given }) => ({
  system: HINTER,
  maxTokens: 8000,
  messages: [{ role: 'user', content: `${about(challenge, code)}\n\nTest results:\n${results(result)}\n\n${given.length ? `Hints they already had:\n${given.map((g) => `- ${g}`).join('\n')}` : 'They have had no hints yet.'}` }],
});

export const reviewRequest = ({ challenge, code }) => ({
  system: REVIEWER,
  maxTokens: 8000,
  messages: [{ role: 'user', content: about(challenge, code) }],
});

/** Read by Claude Code when it is opened in the learn folder: how to coach, and how to add a challenge. */
export const CLAUDE_MD = `# Learn: coaching notes for Claude Code

This folder belongs to Minimide's Learn package. The person here is learning to program.

- \`code/\` has their code, one file per challenge. **Coach, don't solve**: ask questions, point at lines,
  explain ideas. Don't edit these files or write the answer unless they clearly ask you to.
- \`challenges/\` has extra challenges as JSON. When they ask for a new one, write
  \`challenges/<short-name>.json\` (lowercase letters, digits and dashes). Minimide checks it and shows it at once.
- \`progress.json\` says what they have solved, with stars (3 is without hints). Read it, don't change it.

A challenge file has exactly these keys: title, topic, difficulty ("easy", "medium" or "hard"), brief,
starter, solution, tests (a list of { name, call, expected }), hints (three strings) and takeaway.

${WRITER}

Before saving a challenge, run its solution and its starter against its tests with node: the solution
must pass them all, and the starter must fail at least one.
`;
