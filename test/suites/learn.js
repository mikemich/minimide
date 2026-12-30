// The learn package with no project open, against the fake Claude (test/fake-anthropic.mjs): the home
// screen, tests that run while typing, syntax errors and endless loops, hints, stars and progress on
// disk, a challenge Claude writes (and has to fix), challenge files dropped into the folder, and what
// the sandbox keeps away from the code.
(async () => {
  const app = window.minimide, ws = app.workspace, T = window.mideTest;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { let v; try { v = await fn(); } catch {} if (v) return v; await sleep(40); } return null; };
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const text = (s) => $(s)?.textContent;
  const out = { errors: [] };
  window.addEventListener('error', (e) => out.errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => out.errors.push(String(e.reason?.message || e.reason)));
  const step = (name) => console.log(`[test] step ${name}`);
  const dir = `${app.userInfo.dir}/learn`;
  const read = (p) => window.native.fs.read(p).catch(() => null);
  const progress = async () => JSON.parse((await read(`${dir}/progress.json`)) || '{}');
  const requests = async () => JSON.parse((await read(`${app.userInfo.dir}/ai-requests.json`)) || '[]');
  const button = (label, scope = 'body') => $$(`${scope} button`).find((b) => b.textContent.trim().startsWith(label) && !b.closest('[hidden]'));
  const summary = (words) => until(() => text('.learn-summary') === words && words);
  const type = (code) => { const { view } = ws.getActiveEditor(); view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code }, userEvent: 'input.type' }); };

  step('home');
  await until(() => $('.learn-home .learn-wish'));
  out.home = { shown: !!$('.learn-slot .learn-home'), next: text('.learn-next-title'), beads: $$('.learn-bead').length, connected: !!button('Make me a challenge') };

  step('start');
  $('.learn-next').click();
  await until(() => ws.getActiveEditor());
  out.start = { summary: await summary('0 of 3 tests pass'), tab: ws.getActiveEditor().getTitle(), sidebar: app.sidebar.isActive('learn') };
  // A package that is slower to start adds its view now: the challenge stays in front.
  const late = app.sidebar.addView({ id: 'late', title: 'Late', order: -1, element: document.createElement('div') });
  out.start.staysInFront = app.sidebar.isActive('learn');
  late.dispose();
  out.start.got = text('.learn-got');
  out.start.expected = $('.learn-test-detail .learn-line code').textContent;
  out.start.printed = text('.learn-output code');

  step('live');
  out.live = {};
  type('function greet(name) {\n  return "Hello, Ada!";\n}\n');
  out.live.partial = await summary('1 of 3 tests pass');
  type('function greet(name) {\n  return `Hello, ${name;\n}\n');
  out.live.syntax = await summary('The code doesn\'t run yet');
  out.live.syntaxLine = app.packages.services.get('diagnostics').get(ws.getActiveEditor().getPath())[0]?.range.start.line + 1;
  type('function greet(name) {\n  while (true) { name += "x".length; }\n}\n');
  out.live.loop = await until(() => /never stops/.test(text('.learn-problem') || '') && text('.learn-problem'));
  out.live.alive = true;

  step('hints');
  button('Give me a hint').click();
  await sleep(50);
  out.hint = { text: text('.learn-hint .learn-md'), focused: document.activeElement?.classList.contains('learn-hint'), count: $$('.learn-hint').length };
  type('function greet(name) {\n  return "Hello!";\n}\n');
  await summary('0 of 3 tests pass');
  await T.answers('confirm', 0); // "Send code to Anthropic?"
  button('Ask Claude about my code').click();
  await until(() => /for 4\?/.test(text('.learn-hint.claude .learn-md') || ''));
  out.claude = { hint: text('.learn-hint.claude .learn-md') };
  const asked = (await requests()).at(-1).body;
  const sent = asked.messages[0].content;
  out.claude.request = { schema: !!asked.output_config.format, hasCode: sent.includes('return "Hello!";'), hasResult: sent.includes('gave "Hello!", expected "Hello, Ada!"'), hasGiven: sent.includes('Where does `name` need to show up?'), noSolution: !sent.includes('Hello, ${name}!') };

  step('solve');
  await until(() => !button('Ask Claude about my code')?.disabled);
  type('function greet(name) {\n  return `Hello, ${name}!`;\n}\n');
  out.solve = { summary: await summary('All 3 tests pass') };
  await until(async () => (await progress()).solved?.['say-hello']);
  out.solve.stars = (await progress()).solved['say-hello'].stars; // one hint and one from Claude
  await until(() => !ws.getActiveEditor().isDirty());
  out.solve.saved = !ws.getActiveEditor().isDirty();
  out.solve.onDisk = (await read(`${dir}/code/say-hello.js`)).includes('${name}');
  out.solve.streak = (await progress()).days.length;
  button('Review my code').click();
  await until(() => $$('.learn-hint.claude .learn-md').some((e) => /Nothing worth/.test(e.textContent)));
  out.solve.review = $$('.learn-hint.claude .learn-md').at(-1)?.textContent;

  step('solution');
  await app.commands.run('learn:next');
  await until(() => text('.learn-body h2') === 'Split the bill');
  await T.answers('confirm', 0);
  await app.commands.run('learn:show-solution');
  type('function share(bill, tipPercent, people) {\n  return (bill + bill * tipPercent / 100) / people;\n}\n');
  await summary('All 4 tests pass');
  out.solution = { shown: !!$$('.learn-hint-head').find((e) => e.textContent === 'One way to do it') };
  await sleep(300);
  out.solution.stars = (await progress()).solved['split-the-bill'].stars;
  await app.commands.run('learn:start-over');
  out.reset = { starter: ws.getActiveEditor().getText().includes('return bill / people;') };
  await summary('1 of 4 tests pass');

  step('made by Claude');
  await app.commands.run('learn:new-challenge');
  await until(() => $('.learn-tab .learn-wish'));
  out.homeTab = { opened: ws.getActiveItem().type === 'learn-home', starsShown: /★/.test(text('.learn-bead.solved') || '') };
  let before = (await requests()).length;
  $('.learn-wish').value = 'multiplying';
  button('Make me a challenge').click();
  await until(() => text('.learn-body h2') === 'Double Trouble');
  let made = (await requests()).slice(before).map((r) => r.body);
  out.made = {
    title: text('.learn-body h2'), requests: made.length, schema: made[0].output_config.format?.type === 'json_schema',
    toldWhy: /gave 6, but the test expects 8/.test(made[1]?.messages.at(-1).content), thinkingKept: made[1]?.messages[1].content[0]?.signature,
  };
  await until(() => text('.learn-summary') === '1 of 2 tests pass');
  type('const double = (n) => n * 2;\n');
  out.made.solved = !!await summary('All 2 tests pass');
  await app.commands.run('learn:home');
  out.made.listed = $$('.learn-own').length;

  before = (await requests()).length;
  $('.learn-wish').value = 'IMPOSSIBLE';
  button('Make me a challenge').click();
  const note = (re) => until(() => $$('.notification').map((n) => n.textContent).find((t) => re.test(t)));
  out.impossible = { told: await note(/couldn't make one/) };
  out.impossible.requests = (await requests()).length - before;
  out.impossible.listed = $$('.learn-own').length;

  step('files');
  const [ownFile] = (await window.native.fs.readdir(`${dir}/challenges`)).filter((f) => f.name.endsWith('.json'));
  const challenge = JSON.parse(await read(ownFile.path));
  await window.native.fs.write(`${dir}/challenges/from-a-friend.json`, JSON.stringify({ ...challenge, title: 'From a Friend' }));
  out.dropped = { added: !!await until(() => $$('.learn-own').length === 2 && /From a Friend/.test(text('.learn-home'))) };
  await window.native.fs.write(`${dir}/challenges/too-easy.json`, JSON.stringify({ ...challenge, title: 'Too Easy', starter: challenge.solution }));
  out.dropped.refused = await note(/too-easy\.json/);

  step('home tab');
  while (ws.getActiveItem()) await ws.closeItem(ws.getActiveItem());
  out.homeTab.back = !!await until(() => $('.learn-slot .learn-home')?.offsetHeight > 100);

  step('sandbox');
  const worker = new Worker(new URL('challenge-worker.js', location.href));
  const seen = await new Promise((resolve) => {
    const got = {};
    const calls = { fetch: 'typeof fetch', indexedDB: 'typeof indexedDB', native: 'typeof native', importBlocked: 'throws(() => import("mide://app/app.js"))' };
    worker.onmessage = ({ data: m }) => { if (m.type === 'test') got[Object.keys(calls)[m.index]] = m.got; if (m.type === 'done') resolve(got); };
    worker.postMessage({ code: '', tests: Object.values(calls).map((call) => ({ call, expected: '1' })) });
  });
  out.sandbox = { fetch: JSON.parse(seen.fetch), indexedDB: JSON.parse(seen.indexedDB), native: JSON.parse(seen.native), importBlocked: seen.importBlocked === 'true' };

  step('claude code');
  const terminal = app.packages.services.get('terminal');
  const realRun = terminal.run;
  terminal.run = (command, opts) => { out.claudeCode = [command, opts.cwd === dir, opts.key]; };
  await app.commands.run('learn:open-claude-code');
  terminal.run = realRun;
  out.claudeMd = /Coach, don't solve/.test(await read(`${dir}/CLAUDE.md`));
  await sleep(300);
  return out;
})();
