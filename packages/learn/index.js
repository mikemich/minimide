// Learn: small challenges with tests that run as you type. The built-in path needs nothing else; with
// Claude connected (through the ai package) it also writes challenges, hints at your code and reviews it.
//
// Everything is kept as plain files in ~/.minimide/learn:
//   code/<id>.js           your code for a challenge
//   challenges/<id>.json   challenges Claude wrote, or you did
//   progress.json          what is solved, the hints used and the days you practiced
import { BUILT_IN } from './challenges.js';
import { checkShape, runTests, findProblem } from './challenge.js';
import { writeChallenge, hintRequest, reviewRequest, CLAUDE_MD } from './coach.js';
import { createHome } from './home.js';
import { createPanel } from './panel.js';

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const PAUSE = 450; // ms without typing before the tests run

export async function activate(mide) {
  const { h } = mide.ui;
  const root = `${mide.user.dir}/learn`;
  const codePath = (id) => `${root}/code/${id}.js`;
  const { parser } = (await mide.editor.languageFor('challenge.js')).language;
  const createWorker = () => new Worker(new URL('challenge-worker.js', location.href), { name: 'challenge' });
  const run = (code, tests, signal) => runTests({ code, tests, parser, createWorker, signal });

  const builtIn = new Map(BUILT_IN.map((c) => [c.id, c]));
  const own = new Map(); // id -> challenge, from challenges/
  const find = (id) => builtIn.get(id) || own.get(id);

  const state = {
    progress: { solved: {}, hints: {}, days: [], current: null },
    current: null, // { challenge, result, coach: [{ text, error }], asking, solution }
    claude: 'unavailable', // or 'connected' | 'disconnected'
    writing: null, // what Claude is doing for a new challenge
  };

  // --- progress ------------------------------------------------------------------------------
  const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  async function readProgress() {
    let raw = {};
    try { raw = object(JSON.parse(await mide.fs.read(`${root}/progress.json`))); } catch {}
    const solved = {};
    for (const [id, s] of Object.entries(object(raw.solved))) if (ID.test(id) && s && Number.isInteger(s.stars)) solved[id] = { stars: Math.min(3, Math.max(0, s.stars)), at: Number(s.at) || 0 };
    const hints = {};
    for (const [id, n] of Object.entries(object(raw.hints))) if (ID.test(id) && Number.isInteger(n) && n > 0) hints[id] = Math.min(n, 9);
    return { solved, hints, days: Array.isArray(raw.days) ? raw.days.filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)) : [], current: ID.test(raw.current) ? raw.current : null };
  }
  let saving = Promise.resolve();
  function saveProgress() {
    // Another window may have saved since: keep the best of both.
    saving = saving.then(async () => {
      const disk = await readProgress();
      const p = state.progress;
      for (const [id, s] of Object.entries(disk.solved)) if (!p.solved[id] || s.stars > p.solved[id].stars) p.solved[id] = s;
      for (const [id, n] of Object.entries(disk.hints)) p.hints[id] = Math.max(n, p.hints[id] || 0);
      p.days = [...new Set([...disk.days, ...p.days])].sort().slice(-400);
      await mide.fs.write(`${root}/progress.json`, `${JSON.stringify(p, null, 2)}\n`);
    }).catch((err) => mide.notify.error('Couldn\'t save your progress', err.message));
    return saving;
  }
  const day = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  function totals() {
    const { solved, days } = state.progress;
    const done = Object.values(solved).filter((s) => s.stars);
    const set = new Set(days);
    let streak = 0;
    for (let i = set.has(day()) ? 0 : 1; set.has(day(i)); i++) streak++; // today still counts as open
    return { solved: done.length, stars: done.reduce((n, s) => n + s.stars, 0), streak };
  }

  // --- what the views use ----------------------------------------------------------------------
  const app = {
    state, totals, start, reset, hint, askClaude, showSolution, openHome, connect, openClaudeCode, remove,
    writeChallenge: makeChallenge,
    cancelWriting: () => writing?.abort(),
    progressOf: (id) => state.progress.solved[id] || null,
    hintsShown: () => (state.current ? Math.min(state.progress.hints[state.current.challenge.id] || 0, state.current.challenge.hints.length) : 0),
    ownChallenges: () => [...own.values()],
    stars: (n) => h('span.learn-stars', { role: 'img', 'aria-label': `${n} of 3 stars` }, '★'.repeat(n), h('span.off', '★'.repeat(3 - n))),
    nextChallenge,
  };
  /** The one you're on, else the next unsolved one after it on the path, else any unsolved one. */
  function nextChallenge() {
    const { current, solved } = state.progress;
    const open = (c) => c && !solved[c.id];
    if (open(find(current))) return find(current);
    const at = BUILT_IN.findIndex((c) => c.id === current);
    return BUILT_IN.slice(at + 1).find(open) || BUILT_IN.find(open) || [...own.values()].find(open) || null;
  }

  const home = createHome(mide, app);
  const panel = createPanel(mide, app);
  const refresh = () => { home.render(); panel.render(); updateStatus(); };

  // --- the views ---------------------------------------------------------------------------------
  mide.sidebar.addView({ id: 'learn', title: 'Learn', icon: 'learn', order: 5, command: 'learn:show', element: panel.element, focus: panel.focus });
  const statusText = h('span');
  mide.statusBar.addItem({ id: 'learn', element: h('span.learn-statusbar', mide.ui.icon('learn', 13), statusText), align: 'right', priority: 70, tooltip: 'Learn: your challenges', command: 'learn:home', onClick: () => openHome() });
  function updateStatus() {
    const { stars } = totals();
    statusText.textContent = stars ? `${stars} ★` : 'Learn';
  }

  // The home is what you see with nothing open; with tabs open it gets one of its own. One element serves both.
  let homeItem = null;
  let slot = null; // its place on the start screen
  let homeSetting = null;
  mide.config.observe('learn.showHome', (on) => {
    homeSetting?.dispose();
    homeSetting = on === false ? null : mide.ui.setHome((context) => {
      home.render(context);
      slot = h('div.learn-slot');
      if (!homeItem) slot.append(home.element);
      return slot;
    });
  });
  function openHome() {
    home.render();
    if (homeItem) return mide.workspace.openItem(homeItem);
    if (slot?.isConnected) { slot.append(home.element); home.element.focus(); return null; }
    const element = h('div.learn-tab', home.element);
    homeItem = {
      type: 'learn-home', iconName: 'learn', getTitle: () => 'Learn', getElement: () => element, getPath: () => null, isDirty: () => false,
      focus: () => home.element.focus(), serialize: () => null, on: () => ({ dispose() {} }),
      destroy: () => { homeItem = null; slot?.append(home.element); },
    };
    return mide.workspace.openItem(homeItem);
  }

  // --- working on a challenge ----------------------------------------------------------------------
  const editorOf = (id) => mide.workspace.getItems().find((i) => i.type === 'editor' && i.getPath() === codePath(id));
  const idOf = (item) => { const p = item?.type === 'editor' && item.getPath(); return p && p.startsWith(`${root}/code/`) && p.endsWith('.js') ? p.slice(root.length + 6, -3) : null; };

  function select(challenge) {
    if (state.current?.challenge.id === challenge.id) return;
    testing?.abort();
    asking?.abort();
    state.current = { challenge, result: null, coach: [], asking: false, solution: false };
    state.progress.current = challenge.id;
    saveProgress();
    refresh();
    check();
  }

  async function start(id) {
    const challenge = find(id);
    if (!challenge) return;
    const path = codePath(id);
    if (!await mide.fs.stat(path)) await mide.fs.write(path, challenge.starter);
    const editor = await mide.workspace.open(path);
    select(challenge);
    mide.sidebar.show('learn');
    editor?.focus();
  }

  const problems = mide.services.get('diagnostics')?.create('learn');
  if (problems) mide.subscriptions.add(problems);
  function markProblem(id, result) {
    const at = result.error?.line || result.tests.find((t) => t.error?.line)?.error.line;
    const message = result.error?.message || result.tests.find((t) => t.error?.line)?.error.message;
    if (!at) return problems?.delete(codePath(id));
    problems?.set(codePath(id), [{ range: { start: { line: at - 1, character: 0 }, end: { line: at - 1, character: 1000 } }, severity: 1, message, source: 'Learn' }]);
  }

  let testing = null;
  /** Runs the tests of the open challenge. `typed`: after an edit, so passing now is news. */
  async function check({ typed = false } = {}) {
    const cur = state.current;
    const editor = cur && editorOf(cur.challenge.id);
    if (!editor) return;
    testing?.abort();
    const controller = testing = new AbortController();
    const before = cur.result;
    const result = await run(editor.getText(), cur.challenge.tests, controller.signal);
    if (controller.signal.aborted || state.current !== cur) return;
    cur.result = result;
    markProblem(cur.challenge.id, result);
    const news = result.ok && !before?.ok;
    if (news && (typed || !state.progress.solved[cur.challenge.id])) record(cur);
    panel.renderResult();
    if (news && typed) panel.celebrate();
  }

  function record({ challenge, solution, coach }) {
    const p = state.progress;
    const helped = (p.hints[challenge.id] || 0) + coach.filter((n) => n.kind === 'hint' && n.text).length;
    const stars = solution || p.solved[challenge.id]?.stars === 0 ? 0 : Math.max(1, 3 - helped);
    if (!p.solved[challenge.id] || stars > p.solved[challenge.id].stars) p.solved[challenge.id] = { stars, at: Date.now() };
    if (!p.days.includes(day())) p.days.push(day());
    saveProgress();
    home.render();
    updateStatus();
  }

  let pause = null;
  mide.workspace.onDidUpdateEditor((editor, update) => {
    if (!update?.docChanged || idOf(editor) !== state.current?.challenge.id || !mide.config.get('learn.runAsYouType')) return;
    clearTimeout(pause);
    pause = setTimeout(async () => {
      await check({ typed: true });
      // Kept as you go: there is nothing to decide about saving here.
      if (editor.isDirty() && editor.getPath() && mide.workspace.getItems().includes(editor)) await mide.workspace.save(editor);
    }, PAUSE);
  });
  mide.workspace.onDidSave((editor) => { if (idOf(editor) === state.current?.challenge.id && !mide.config.get('learn.runAsYouType')) check({ typed: true }); });
  mide.workspace.observeActiveItem((item) => { const c = find(idOf(item)); if (c) select(c); });

  async function reset() {
    const cur = state.current;
    if (!cur) return;
    const editor = await mide.workspace.open(codePath(cur.challenge.id));
    const { doc } = editor.view.state;
    editor.view.dispatch({ changes: { from: 0, to: doc.length, insert: cur.challenge.starter }, userEvent: 'input.reset' }); // ⌘Z brings it back
    editor.focus();
  }

  function hint() {
    const cur = state.current;
    if (!cur || app.hintsShown() >= cur.challenge.hints.length) return;
    state.progress.hints[cur.challenge.id] = app.hintsShown() + 1;
    saveProgress();
    mide.sidebar.show('learn');
    panel.renderHelp();
    panel.revealHelp();
  }

  async function showSolution() {
    const cur = state.current;
    if (!cur || cur.solution) return;
    if (!state.progress.solved[cur.challenge.id]) {
      const choice = await mide.ui.confirm({ type: 'question', message: 'Show a solution?', detail: 'This challenge then counts as seen and earns no stars.', buttons: ['Show It', 'Keep Trying'] });
      if (choice !== 0 || state.current !== cur) return;
      state.progress.solved[cur.challenge.id] = { stars: 0, at: Date.now() };
      saveProgress();
      home.render();
    }
    cur.solution = true;
    mide.sidebar.show('learn');
    panel.renderHelp();
    panel.revealHelp();
  }

  // --- Claude ---------------------------------------------------------------------------------------
  const ai = () => mide.services.get('ai');
  async function refreshClaude() {
    const next = !ai() ? 'unavailable' : await ai().isConnected().catch(() => false) ? 'connected' : 'disconnected';
    if (next === state.claude) return;
    state.claude = next;
    refresh();
  }
  mide.services.consume('ai', () => { refreshClaude(); });
  mide.packages.onDidChange(() => { if (!!ai() !== (state.claude !== 'unavailable')) refreshClaude(); }); // the AI package went on or off
  mide.config.onDidChange('ai.provider', refreshClaude);
  mide.config.onDidChange('ai.model', () => home.render());

  async function connect() {
    if (!ai()) return mide.notify.info('Claude needs the AI package', 'Turn on AI in Settings → Packages. In the browser demo, get the desktop app.');
    const ready = await ai().ensureReady();
    await refreshClaude();
    if (ready) { openHome(); home.focusWish(); }
    return ready;
  }
  const request = (signal, onText) => (req) => mide.ai.request({ ...ai().options('chat'), ...req }, { signal, onText });

  let writing = null;
  async function makeChallenge({ wish = '', difficulty = 'easy' } = {}) {
    if (writing) return false;
    const controller = writing = new AbortController(); // set before the first await: two clicks make one challenge
    const step = (text) => { state.writing = text; home.render(); };
    let busy = false;
    try {
      if (!ai() || !await ai().ensureReady()) return false;
      await refreshClaude();
      ai().setBusy(1);
      busy = true;
      const solved = Object.entries(state.progress.solved).filter(([id]) => find(id)).slice(-25).map(([id, s]) => ({ ...find(id), stars: s.stars }));
      const challenge = await writeChallenge({
        wish, difficulty, solved, recent: [...own.values()].slice(-15).map((c) => c.title),
        request: request(controller.signal), findProblem: (c) => findProblem(c, run), onStep: step,
      });
      if (controller.signal.aborted) return false;
      const base = challenge.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'challenge';
      const id = `${base}-${Date.now().toString(36)}`;
      own.set(id, { ...challenge, id });
      await mide.fs.write(`${root}/challenges/${id}.json`, `${JSON.stringify(challenge, null, 2)}\n`);
      state.writing = null;
      await start(id);
      return true;
    } catch (err) {
      if (err.kind !== 'cancelled') mide.notify.error('No new challenge', err.message, err.kind === 'auth' ? { actions: [{ label: 'Set API Key…', run: async () => { await ai().setKey(); refreshClaude(); } }] } : undefined);
      return false;
    } finally {
      if (busy) ai()?.setBusy(-1);
      writing = null;
      state.writing = null;
      home.render();
    }
  }

  let asking = null;
  /** kind: 'hint' (about the code so far) or 'review' (of a solution). */
  async function askClaude(kind) {
    const cur = state.current;
    if (!cur || cur.asking) return;
    cur.asking = true;
    const note = { kind, text: '', error: null };
    let busy = false;
    try {
      if (!ai() || !await ai().ensureReady()) return;
      await refreshClaude();
      const editor = editorOf(cur.challenge.id);
      if (!editor || state.current !== cur) return;
      const code = editor.getText();
      const result = await run(code, cur.challenge.tests);
      const given = [...cur.challenge.hints.slice(0, app.hintsShown()), ...cur.coach.filter((n) => n.kind === 'hint').map((n) => n.text)].filter(Boolean);
      cur.coach.push(note);
      mide.sidebar.show('learn');
      panel.renderResult();
      panel.revealHelp();
      ai().setBusy(1);
      busy = true;
      const controller = asking = new AbortController();
      let frame = 0;
      const res = await request(controller.signal, (t) => {
        note.text += t;
        frame ||= requestAnimationFrame(() => { frame = 0; if (state.current === cur) panel.renderHelp(); });
      })(kind === 'review' ? reviewRequest({ challenge: cur.challenge, code }) : hintRequest({ challenge: cur.challenge, code, result, given }));
      if (res.refusal) note.error = res.refusal;
      else if (res.stopReason === 'max_tokens') note.error = 'The answer was cut off.';
    } catch (err) {
      note.error = err.kind === 'cancelled' ? 'Stopped.' : err.message;
    } finally {
      if (busy) ai()?.setBusy(-1);
      cur.asking = false;
      if (state.current === cur) panel.renderResult();
    }
  }

  async function openClaudeCode() {
    if (!ai()) return mide.notify.info('Claude Code opens from the AI package', 'Turn on AI in Settings → Packages.');
    await mide.fs.mkdir(`${root}/challenges`);
    await mide.fs.write(`${root}/CLAUDE.md`, CLAUDE_MD);
    return ai().openClaudeCode({ cwd: root, title: 'Claude Code: Learn', key: 'claude-code-learn' });
  }

  // --- challenges on disk: Claude's, Claude Code's and your own ----------------------------------------
  async function loadOwn(paths) {
    const files = paths || (await mide.fs.readdir(`${root}/challenges`).catch(() => [])).filter((f) => !f.isDir).map((f) => f.path.replace(/\\/g, '/'));
    const added = [];
    for (const path of files) {
      const id = /\/([^/]+)\.json$/.exec(path)?.[1];
      if (!id || !ID.test(id) || builtIn.has(id)) continue;
      if (!await mide.fs.stat(path)) { own.delete(id); continue; }
      try {
        const challenge = { ...checkShape(JSON.parse(await mide.fs.read(path))), id };
        if (JSON.stringify(own.get(id)) === JSON.stringify(challenge)) continue;
        // A file that just arrived is tried out first; those from earlier were already.
        const problem = paths ? await findProblem(challenge, run) : null;
        if (problem) throw new Error(problem);
        own.set(id, challenge);
        added.push(challenge);
      } catch (err) {
        if (paths) mide.notify.warn(`The challenge ${id}.json can't be used yet`, err.message);
      }
    }
    return added;
  }
  let arrivals = null;
  const changedFiles = new Set();
  mide.workspace.onDidChangeUserFiles((paths) => {
    for (const p of paths) if (p.startsWith(`${root}/challenges/`) && p.endsWith('.json')) changedFiles.add(p);
    if (!changedFiles.size) return;
    clearTimeout(arrivals);
    arrivals = setTimeout(async () => {
      const batch = [...changedFiles];
      changedFiles.clear();
      const added = await loadOwn(batch);
      home.render();
      for (const c of added) mide.notify.success(`New challenge: ${c.title}`, `${c.topic} · ${c.difficulty}`, { actions: [{ label: 'Start', run: () => start(c.id) }] });
    }, 300);
  });

  async function remove(id) {
    if (!own.has(id)) return;
    const choice = await mide.ui.confirm({ type: 'question', message: `Remove “${own.get(id).title}”?`, detail: 'The challenge and your code for it go to the Trash.', buttons: ['Remove', 'Cancel'] });
    if (choice !== 0) return;
    if (state.current?.challenge.id === id) { testing?.abort(); asking?.abort(); state.current = null; }
    const editor = editorOf(id);
    if (editor) { clearTimeout(pause); if (editor.isDirty()) await mide.workspace.save(editor); await mide.workspace.closeItem(editor); }
    own.delete(id);
    for (const p of [`${root}/challenges/${id}.json`, codePath(id)]) if (await mide.fs.stat(p)) await mide.fs.trash(p);
    refresh();
  }

  // --- commands ---------------------------------------------------------------------------------------
  const working = () => !!state.current;
  const category = 'Learn';
  mide.commands.add({
    'learn:home': { title: 'All Challenges', category, run: () => { openHome(); } },
    'learn:show': { title: 'Show Current Challenge', category, run: () => mide.sidebar.show('learn', { focus: true }) },
    'learn:next': { title: 'Start Next Challenge', category, run: () => { const n = nextChallenge(); return n ? start(n.id) : void openHome(); } },
    'learn:new-challenge': { title: 'New Challenge from Claude…', category, run: () => { openHome(); home.focusWish(); } },
    'learn:run-tests': { title: 'Run the Tests', category, when: working, run: () => check({ typed: true }) },
    'learn:hint': { title: 'Give Me a Hint', category, when: working, run: hint },
    'learn:ask-claude': { title: 'Ask Claude About My Code', category, when: () => working() && !!ai(), run: () => askClaude(state.current.result?.ok ? 'review' : 'hint') },
    'learn:show-solution': { title: 'Show a Solution', category, when: working, run: showSolution },
    'learn:start-over': { title: 'Start This Challenge Over', category, when: working, run: reset },
    'learn:open-claude-code': { title: 'Practice with Claude Code', category, when: () => !!ai(), run: openClaudeCode },
  });

  mide.subscriptions.add({ dispose: () => {
    clearTimeout(pause);
    clearTimeout(arrivals);
    testing?.abort();
    asking?.abort();
    writing?.abort();
    homeSetting?.dispose();
    if (homeItem) mide.workspace.closeItem(homeItem);
  } });

  // Nothing to list yet: a new start is just the home screen. Opening a folder or a challenge brings the sidebar in.
  if (!mide.workspace.project && mide.config.get('learn.showHome') !== false && !mide.workspace.getItems().length) mide.sidebar.hide();

  state.progress = await readProgress();
  await loadOwn();
  const open = find(idOf(mide.workspace.getActiveItem()));
  if (open) select(open);
  refresh();
  return undefined;
}

