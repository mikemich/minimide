// Runs a learner's code against a challenge's tests (the learn package starts one per run).
//
// The code may be anything: half-typed, or written by a model. So it runs here, in a worker with no
// DOM, no Node and, by its CSP (see handleProtocol in main.js), no network. The page stops the worker
// if it takes too long. The code arrives with a call to __tick in every loop, which stops a loop that
// never ends before it can fill the memory.
//
// In:  { code, tests: [{ call, expected }] }, where both are JavaScript expressions.
// Out: { type: 'loaded', logs, error? }, then { type: 'test', index, ok, got, expected, error?, logs }
//      for each test, then { type: 'done' }.

const MAX_LOOPS = 3_000_000; // turns of a loop in one test
const MAX_LOGS = 60;

const post = self.postMessage.bind(self);

// This worker shares the editor's origin: take away everything it could store to or reach out with.
const hide = (obj, key) => {
  for (let o = obj; o; o = Object.getPrototypeOf(o)) {
    if (Object.prototype.hasOwnProperty.call(o, key)) {
      try { Object.defineProperty(o, key, { value: undefined, writable: false, configurable: false }); } catch {}
    }
  }
};
for (const key of ['indexedDB', 'caches', 'BroadcastChannel', 'SharedWorker', 'Worker', 'fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts',
  'webkitRequestFileSystem', 'webkitRequestFileSystemSync', 'webkitResolveLocalFileSystemURL', 'webkitResolveLocalFileSystemSyncURL', 'postMessage', 'close']) hide(self, key);
for (const key of ['storage', 'locks', 'serviceWorker', 'sendBeacon']) hide(self.navigator || {}, key);

/** A value as a person would write it: { a: 1 }, [1, 2], 'text'. */
function show(value, depth = 0, seen = new Set()) {
  if (typeof value === 'string') return depth || value.length < 400 ? JSON.stringify(value.length > 400 ? `${value.slice(0, 400)}…` : value) : JSON.stringify(`${value.slice(0, 400)}…`);
  if (typeof value === 'bigint') return `${value}n`;
  if (typeof value === 'function') return value.name ? `function ${value.name}` : 'function';
  if (Object.is(value, -0)) return '-0';
  if (value === null || typeof value !== 'object') return String(value);
  if (seen.has(value)) return '(circular)';
  if (depth > 5) return '…';
  const inner = new Set(seen).add(value);
  const list = (items, open, close) => {
    const shown = items.slice(0, 50);
    if (items.length > 50) shown.push(`… ${items.length - 50} more`);
    return shown.length ? `${open}${shown.join(', ')}${close}` : (open + close).replace(/\s+/g, '');
  };
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (value instanceof Date) return `Date(${Number.isNaN(+value) ? 'invalid' : value.toISOString()})`;
  if (value instanceof RegExp) return String(value);
  if (value instanceof Promise) return 'a Promise (did you forget await?)';
  if (value instanceof Map) return `Map ${list([...value].map(([k, v]) => `${show(k, depth + 1, inner)} => ${show(v, depth + 1, inner)}`), '{ ', ' }')}`;
  if (value instanceof Set) return `Set ${list([...value].map((v) => show(v, depth + 1, inner)), '{ ', ' }')}`;
  if (Array.isArray(value)) return list(Array.from(value.slice(0, 51), (v) => show(v, depth + 1, inner)).concat(value.length > 51 ? Array(value.length - 51) : []), '[', ']');
  const name = value.constructor?.name;
  const keys = Object.keys(value).map((k) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${show(value[k], depth + 1, inner)}`);
  return `${name && name !== 'Object' ? `${name} ` : ''}${list(keys, '{ ', ' }')}`;
}

/** Same value? By contents for arrays, objects, maps, sets and dates. 0.1 + 0.2 counts as 0.3. */
function same(a, b, pairs = []) {
  if (Object.is(a, b)) return true;
  if (typeof a === 'number' && typeof b === 'number') return a === b || Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (pairs.some(([x, y]) => x === a && y === b)) return true;
  const next = [...pairs, [a, b]];
  if (a instanceof Date) return +a === +b;
  if (a instanceof RegExp) return String(a) === String(b);
  if (a instanceof Error) return a.message === b.message;
  if (a instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && same(v, b.get(k), next));
  if (a instanceof Set) return a.size === b.size && [...a].every((v) => b.has(v) || [...b].some((w) => same(v, w, next)));
  if (Array.isArray(a) && a.length !== b.length) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k], next));
}

let loops = 0;
class EndlessLoop extends Error {}
const tick = (line) => {
  if (++loops > MAX_LOOPS) throw Object.assign(new EndlessLoop(`The loop on line ${line} never stops. What should make it end?`), { line });
};

let logs = [];
const print = (...args) => {
  if (logs.length < MAX_LOGS) logs.push(args.map((a) => (typeof a === 'string' ? a.slice(0, 2000) : show(a))).join(' '));
  else if (logs.length === MAX_LOGS) logs.push('… more output not shown');
};
const console_ = Object.freeze({ log: print, info: print, warn: print, error: print, debug: print, table: print, dir: print });

// What a test's `call` can use besides the learner's code.
const helpers = {
  /** The lines fn() prints. */
  logs(fn) {
    const before = logs;
    logs = [];
    try { fn(); return logs; } finally { logs = before; }
  },
  /** Whether fn() throws (or, for an async function, rejects). */
  throws(fn) {
    try {
      const r = fn();
      return typeof r?.then === 'function' ? r.then(() => false, (err) => { if (err instanceof EndlessLoop) throw err; return true; }) : false;
    } catch (err) {
      if (err instanceof EndlessLoop) throw err;
      return true;
    }
  },
};

const describe = (err) => {
  if (err instanceof EndlessLoop) return { message: err.message, line: err.line, loop: true };
  if (err instanceof RangeError && /call stack/i.test(err.message)) return { message: 'The function keeps calling itself and never stops. What is its last step?' };
  return { message: err instanceof Error ? `${err.name}: ${err.message}` : `Threw ${show(err)}` };
};

const PARAMS = ['console', '__tick', 'logs', 'throws'];
const ARGS = [console_, tick, helpers.logs, helpers.throws];

self.onmessage = async ({ data }) => {
  self.onmessage = null;
  const { code, tests } = data;
  // Each test gets the code fresh, so one test can't leave something behind for the next.
  try {
    new Function(...PARAMS, `"use strict";${code}\n;`)(...ARGS);
    post({ type: 'loaded', logs });
  } catch (err) {
    post({ type: 'loaded', logs, error: { ...describe(err), syntax: err instanceof SyntaxError } });
    return post({ type: 'done' });
  }
  for (const [index, test] of tests.entries()) {
    loops = 0;
    logs = [];
    const result = { type: 'test', index, ok: false, logs };
    try {
      const run = new Function(...PARAMS, `"use strict";${code}\n;return [async () => (${test.call}\n), async () => (${test.expected}\n)];`)(...ARGS);
      logs.length = 0; // only what this test prints, not what loading the code did
      const got = await run[0]();
      result.got = show(got);
      const expected = await run[1]();
      result.expected = show(expected);
      result.ok = same(got, expected);
    } catch (err) {
      result.error = describe(err);
    }
    post(result);
  }
  post({ type: 'done' });
};
