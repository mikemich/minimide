// The learn package's engine: every built-in challenge can be solved, runaway loops are stopped, and
// values are compared and shown the way a learner expects. The real worker script runs in a vm context.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import { BUILT_IN, PATH } from '../../packages/learn/challenges.js';
import { checkShape, guardLoops, syntaxErrorLine, runTests, findProblem } from '../../packages/learn/challenge.js';

const { parser } = javascriptLanguage;
const source = fs.readFileSync(new URL('../../src/renderer/challenge-worker.js', import.meta.url), 'utf8');

function createWorker() {
  const worker = { onmessage: null, onerror: null, terminate() { this.gone = true; } };
  const self = { navigator: {}, postMessage: (m) => { const data = structuredClone(m); setImmediate(() => { if (!worker.gone) worker.onmessage({ data }); }); } };
  vm.runInNewContext(source, { self, setTimeout, clearTimeout });
  worker.postMessage = (m) => { self.onmessage({ data: vm.runInNewContext(`(${JSON.stringify(m)})`) }); };
  return worker;
}
const run = (code, tests, opts) => runTests({ code, tests, parser, createWorker, ...opts });
const value = async (code, call, expected = 'undefined') => (await run(code, [{ name: 'x', call, expected }])).tests[0];

test('every built-in challenge is well formed, solvable, and not solved already', async () => {
  assert.equal(new Set(BUILT_IN.map((c) => c.id)).size, BUILT_IN.length);
  assert.ok(PATH.every((s) => s.id && s.title && s.blurb && s.challenges.length));
  for (const c of BUILT_IN) {
    checkShape(c);
    assert.equal(c.hints.length, 3, c.id);
    assert.equal(await findProblem(c, run), null, c.id);
  }
});

test('loops that never end are stopped, with the line they are on', async () => {
  const cases = [
    'function f() {\n  while (true) {}\n}',
    'function f() {\n  const a = []; for (;;) a.push(1);\n}',
    'function f() {\n  let i = 0; do i++; while (true)\n}',
    'function f() {\n  while (true) for (const x of [1]) x;\n}',
  ];
  for (const code of cases) {
    const t = await value(code, 'f()');
    assert.match(t.error.message, /line 2 never stops/, code);
    assert.equal(t.error.line, 2);
  }
  const top = await run('while (true) {}', [{ name: 'x', call: '1', expected: '1' }]);
  assert.match(top.error.message, /line 1 never stops/);
  assert.match((await value('function f() { return f(); }', 'f()')).error.message, /keeps calling itself/);
  // A learner's own catch can't make it run forever: the next turn throws again.
  assert.match((await value('function f() { while (true) { try { while (true) {} } catch {} } }', 'f()')).error.message, /never stops/);
});

test('guarding loops keeps what the code does, and its lines', async () => {
  const code = 'function f(n) {\n  let s = 0;\n  for (let i = 0; i < n; i++) for (const j of [1, 2]) if (j > 1) s += j; else s--;\n  outer: while (true) { while (true) break outer; }\n  do s++; while (s < 10)\n  for (const k in { a: 1 }) { s += k.length }\n  return s;\n}';
  const guarded = guardLoops(code, parser);
  assert.equal(guarded.split('\n').length, code.split('\n').length);
  assert.equal((guarded.match(/__tick/g) || []).length, 6);
  const plain = new Function(`${code}; return f(3);`)();
  assert.equal((await value(code, 'f(3)', String(plain))).ok, true);
});

test('something that waits forever is stopped, and the tests before it keep their results', async () => {
  const r = await run('const f = () => new Promise(() => {});', [{ name: 'a', call: '1', expected: '1' }, { name: 'b', call: 'f()', expected: '1' }, { name: 'c', call: '1', expected: '1' }], { timeout: 200 });
  assert.deepEqual(r.tests.map((t) => t.ok), [true, false, false]);
  assert.match(r.tests[1].error.message, /took too long/);
  assert.equal(r.tests[2].error.message, 'Not reached');
});

test('values are compared by what they hold, and shown as you would write them', async () => {
  const same = [['[1, { a: [2] }]', '[1, { a: [2] }]'], ['0.1 + 0.2', '0.3'], ['NaN', 'NaN'], ['new Map([["a", [1]]])', 'new Map([["a", [1]]])'], ['new Set([1, 2])', 'new Set([2, 1])'], ['Promise.resolve(4)', '4'], ['-0', '0'], ['{ b: 1, a: 2 }', '{ a: 2, b: 1 }']];
  for (const [a, b] of same) assert.equal((await value('', a, b)).ok, true, `${a} should equal ${b}`);
  const different = [['[1, 2]', '[1, 2, 3]'], ['"1"', '1'], ['undefined', 'null'], ['{ a: undefined }', '{}'], ['[]', '{}'], ['0.1', '0.2'], ['[undefined]', '[,,]']];
  for (const [a, b] of different) assert.equal((await value('', a, b)).ok, false, `${a} should not equal ${b}`);
  const shown = [['{ a: 1, "b-c": [true, null] }', '{ a: 1, "b-c": [true, null] }'], ['"hi\\n"', '"hi\\n"'], ['[]', '[]'], ['undefined', 'undefined'], ['(() => { const o = {}; o.o = o; return o; })()', '{ o: (circular) }']];
  for (const [a, text] of shown) assert.equal((await value('', a)).got, text);
});

test('syntax errors name the line, and logs are captured', async () => {
  const broken = 'function f() {\n  const x = ;\n}';
  assert.equal(syntaxErrorLine(broken, parser), 2);
  assert.equal((await run(broken, [{ name: 'x', call: '1', expected: '1' }])).error.line, 2);
  const r = await run('console.log("top", { a: 1 });\nfunction f() { console.log("in"); return 1; }', [{ name: 'x', call: 'f()', expected: '1' }, { name: 'y', call: 'logs(() => f())', expected: '["in"]' }]);
  assert.deepEqual(r.logs, ['top { a: 1 }']);
  assert.deepEqual(r.tests[0].logs, ['in']);
  assert.equal(r.ok, true);
});

test('challenges that can\'t be solved, or are already, are refused', async () => {
  const good = { ...BUILT_IN[0] };
  assert.match(await findProblem({ ...good, solution: 'function greet() { return "no"; }' }, run), /fails some tests[\s\S]*gave "no"/);
  assert.match(await findProblem({ ...good, starter: good.solution }, run), /already passes/);
  assert.match(await findProblem({ ...good, starter: 'function (' }, run), /syntax error/);
  assert.throws(() => checkShape({ ...good, tests: [] }), /2 to 12 tests/);
  assert.throws(() => checkShape({ ...good, title: '' }), /"title" is missing/);
  assert.throws(() => checkShape(null), /not a challenge/);
  assert.equal(checkShape({ ...good, extra: 1 }).extra, undefined);
});
