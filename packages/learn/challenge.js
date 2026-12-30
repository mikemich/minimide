// What a challenge is, and running code against one. Built-in challenges (challenges.js), Claude's
// and ones dropped into ~/.minimide/learn/challenges all have this shape and go through checkShape().

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

const text = { type: 'string' };
/** The shape Claude is asked to answer in (a JSON Schema, for structured outputs). */
export const CHALLENGE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'topic', 'difficulty', 'brief', 'starter', 'solution', 'tests', 'hints', 'takeaway'],
  properties: {
    title: { ...text, description: 'Two to five words, playful' },
    topic: { ...text, description: 'The one idea it teaches, e.g. "closures"' },
    difficulty: { type: 'string', enum: DIFFICULTIES },
    brief: { ...text, description: 'What to build, in Markdown, under 90 words' },
    starter: { ...text, description: 'The code the learner starts from' },
    solution: { ...text, description: 'A complete, clean solution' },
    tests: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['name', 'call', 'expected'],
        properties: {
          name: { ...text, description: 'What it checks, in plain words' },
          call: { ...text, description: 'A JavaScript expression that uses the code' },
          expected: { ...text, description: 'A JavaScript expression for the right answer' },
        },
      },
    },
    hints: { type: 'array', items: text, description: 'Exactly three, each giving a little more away' },
    takeaway: { ...text, description: 'One sentence to remember, shown when it is solved' },
  },
};

const LIMITS = { title: 80, topic: 40, brief: 2000, starter: 6000, solution: 6000, takeaway: 400 };

/** The challenge with only known fields, or an Error saying what is wrong with it. */
export function checkShape(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('It is not a challenge.');
  const out = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    if (typeof raw[key] !== 'string' || !raw[key].trim()) throw new Error(`"${key}" is missing.`);
    if (raw[key].length > max) throw new Error(`"${key}" is too long.`);
    out[key] = raw[key].replace(/\r\n/g, '\n');
  }
  if (!DIFFICULTIES.includes(raw.difficulty)) throw new Error('"difficulty" must be easy, medium or hard.');
  out.difficulty = raw.difficulty;
  const isTest = (t) => t && ['name', 'call', 'expected'].every((k) => typeof t[k] === 'string' && t[k].trim() && t[k].length < 2000);
  if (!Array.isArray(raw.tests) || raw.tests.length < 2 || raw.tests.length > 12 || !raw.tests.every(isTest)) throw new Error('It needs 2 to 12 tests, each with a name, a call and an expected value.');
  out.tests = raw.tests.map(({ name, call, expected }) => ({ name, call, expected }));
  if (!Array.isArray(raw.hints) || !raw.hints.length || raw.hints.length > 5 || !raw.hints.every((h) => typeof h === 'string' && h.trim())) throw new Error('It needs 1 to 5 hints.');
  out.hints = [...raw.hints];
  return out;
}

/** Puts a __tick(line) call at the start of every loop's body, so a loop that never ends can be stopped. */
export function guardLoops(code, parser) {
  const inserts = [];
  let line = 1;
  let at = 0;
  const lineAt = (pos) => { for (; at < pos; at++) if (code[at] === '\n') line++; return line; };
  parser.parse(code).iterate({
    enter: (node) => {
      if (!/^(While|For|Do)Statement$/.test(node.name)) return;
      const n = lineAt(node.from);
      // The body: a do's comes right after the keyword, the others' comes last.
      const body = node.name === 'DoStatement' ? node.node.firstChild?.nextSibling : node.node.lastChild;
      if (!body || body.type.isError || body.from === body.to) return;
      const tick = `__tick(${n});`;
      if (body.name === 'Block') inserts.push([body.from + 1, tick, 1]);
      else if (/Statement$|Declaration$/.test(body.name)) inserts.push([body.from, `{${tick}`, 1], [body.to, '}', 0]);
    },
  });
  // At the same place an inner loop's closing brace goes before anything that opens.
  inserts.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  let out = '';
  let last = 0;
  for (const [pos, str] of inserts) { out += code.slice(last, pos) + str; last = pos; }
  return out + code.slice(last);
}

/** The 1-based line of the first thing the parser couldn't make sense of, or null. */
export function syntaxErrorLine(code, parser) {
  let found = null;
  parser.parse(code).iterate({ enter: (n) => { if (found == null && n.type.isError) found = n.from; } });
  return found == null ? null : code.slice(0, found).trimEnd().split('\n').length;
}

/**
 * Runs `code` against the challenge's tests in a sandboxed worker. Resolves with
 * { ok, passed, total, logs, error, tests: [{ name, call, ok, got, expected, error, logs }] }.
 */
export function runTests({ code, tests, parser, createWorker, timeout = 2500, signal }) {
  return new Promise((resolve) => {
    const result = { ok: false, passed: 0, total: tests.length, logs: [], error: null, tests: tests.map((t) => ({ name: t.name, call: t.call, ok: false, got: null, expected: null, error: null, logs: [] })) };
    const worker = createWorker();
    let reached = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      worker.terminate();
      result.passed = result.tests.filter((t) => t.ok).length;
      result.ok = !result.error && result.passed === result.total;
      resolve(result);
    };
    const timer = setTimeout(() => {
      const slow = { message: 'It took too long, so it was stopped. Does something wait forever or never end?' };
      if (result.tests[reached]) result.tests[reached].error = slow;
      for (const t of result.tests.slice(reached + 1)) t.error = { message: 'Not reached' };
      finish();
    }, timeout);
    signal?.addEventListener('abort', finish, { once: true });
    worker.onerror = (e) => { e.preventDefault?.(); result.error = { message: e.message || 'The tests could not start.' }; finish(); };
    // The code can send messages of its own at worst; only known fields of the right type are used.
    worker.onmessage = ({ data: m }) => {
      const lines = (v) => (Array.isArray(v) ? v.filter((l) => typeof l === 'string').slice(0, 61) : []);
      const error = (e) => (e && typeof e.message === 'string' ? { message: e.message.slice(0, 1000), line: Number.isInteger(e.line) ? e.line : null, syntax: !!e.syntax } : null);
      if (m?.type === 'loaded') {
        result.logs = lines(m.logs);
        result.error = error(m.error);
        if (result.error?.syntax) result.error.line = syntaxErrorLine(code, parser);
      } else if (m?.type === 'test' && result.tests[m.index]) {
        reached = m.index + 1;
        Object.assign(result.tests[m.index], { ok: m.ok === true, got: typeof m.got === 'string' ? m.got : null, expected: typeof m.expected === 'string' ? m.expected : null, error: error(m.error), logs: lines(m.logs) });
      } else if (m?.type === 'done') finish();
    };
    worker.postMessage({ code: guardLoops(code, parser), tests: tests.map(({ call, expected }) => ({ call, expected })) });
  });
}

/** Whether a challenge works: its solution passes every test and its starter runs but doesn't. Returns what is wrong, or null. */
export async function findProblem(challenge, run) {
  const solved = await run(challenge.solution, challenge.tests);
  if (solved.error) return `The solution doesn't run: ${solved.error.message}`;
  if (!solved.ok) {
    return `The solution fails some tests:\n${solved.tests.filter((t) => !t.ok).map((t) => `- ${t.name}: \`${t.call}\` ${t.error ? t.error.message : `gave ${t.got}, but the test expects ${t.expected}`}`).join('\n')}`;
  }
  const started = await run(challenge.starter, challenge.tests);
  if (started.error?.syntax) return `The starter code has a syntax error: ${started.error.message}`;
  if (started.ok) return 'The starter code already passes every test, so there is nothing to do.';
  return null;
}
