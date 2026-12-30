// The Learn sidebar view: the challenge you're on, its tests as they run, hints, and what comes after.

export function createPanel(mide, app) {
  const { h, icon } = mide.ui;
  const code = (text) => h('pre.learn-code', h('code', text));
  const markdown = (text) => h('div.learn-md', mide.ui.renderMarkdown(text, code));

  const head = h('div.learn-head');
  const summary = h('div.learn-summary', { role: 'status' });
  const bar = h('div.learn-bar', { 'aria-hidden': 'true' });
  const tests = h('div.learn-tests');
  const help = h('div.learn-help');
  const done = h('div.learn-done-slot');
  const empty = h('div.learn-empty',
    h('p', 'Small challenges whose tests run as you type.'),
    h('button.btn.primary', { onclick: () => app.openHome() }, 'Choose a challenge'));
  const body = h('div.learn-body', head, summary, bar, tests, done, help);
  const view = h('div.learn-view', empty, body);

  function renderHead() {
    const { current } = app.state;
    empty.hidden = !!current;
    body.hidden = !current;
    if (!current) return;
    const c = current.challenge;
    head.replaceChildren(
      h('div.learn-top',
        h('button.learn-back', { onclick: () => app.openHome() }, icon('chevron', 13), 'All challenges'),
        h('button.icon-btn', { title: 'Start over', onclick: () => app.reset() }, icon('refresh', 13))),
      h('h2', c.title),
      h('div.learn-tags', h(`span.learn-tag.${c.difficulty}`, c.difficulty), h('span.learn-tag', c.topic)),
      markdown(c.brief));
  }

  function testRow(t) {
    const detail = t.ok ? null : h('div.learn-test-detail',
      h('code.learn-call', t.call),
      t.error ? h('div.learn-line', h('span.learn-key', 'Problem'), h('span.learn-problem', t.error.message))
        : t.got != null ? [h('div.learn-line', h('span.learn-key', 'Expected'), h('code', t.expected)), h('div.learn-line', h('span.learn-key', 'Got'), h('code.learn-got', t.got))] : null,
      t.logs.length ? h('div.learn-line', h('span.learn-key', 'Printed'), h('code', t.logs.join('\n'))) : null);
    return h(`div.learn-test.${t.ok ? 'pass' : 'fail'}`, h('div.learn-test-name', h('span.learn-mark', { 'aria-hidden': 'true' }, t.ok ? '✓' : '○'), h('span', t.name), h('span.learn-sr', t.ok ? 'passes' : 'fails')), detail);
  }

  function renderTests() {
    const { current } = app.state;
    if (!current) return;
    const r = current.result;
    const total = current.challenge.tests.length;
    bar.replaceChildren(...current.challenge.tests.map((_, i) => h(`span${r && !r.error && r.tests[i].ok ? '.pass' : ''}`)));
    // A status region: only touched when the words change, so it is announced once.
    const words = !r ? 'Running the tests…' : r.error ? 'The code doesn\'t run yet' : r.ok ? `All ${total} tests pass` : `${r.passed} of ${total} tests pass`;
    if (summary.textContent !== words) summary.textContent = words;
    summary.classList.toggle('pass', !!r?.ok);
    if (!r) return tests.replaceChildren();
    // Show the details of the first failing test only: one thing to fix at a time.
    const first = r.tests.findIndex((t) => !t.ok);
    tests.replaceChildren(
      r.error ? h('div.learn-broken', h('b', r.error.syntax ? 'The code isn\'t finished' : 'Something went wrong'), r.error.line ? ` near line ${r.error.line}` : '', h('div', r.error.message)) : '',
      ...(r.error ? [] : r.tests.map((t, i) => testRow(t.ok || i === first ? t : { ...t, error: null, got: null, logs: [] }))),
      r.logs.length ? h('div.learn-output', h('div.learn-key', 'console.log'), code(r.logs.join('\n'))) : '');
  }

  function renderHelp() {
    const { current, claude } = app.state;
    if (!current) return;
    const { hints } = current.challenge;
    const shown = app.hintsShown();
    const solved = !!current.result?.ok;
    help.replaceChildren(
      ...hints.slice(0, shown).map((text, i) => h('div.learn-hint', { tabindex: '-1' }, h('div.learn-hint-head', `Hint ${i + 1}`), markdown(text))),
      ...current.coach.map((n) => h('div.learn-hint.claude', { tabindex: '-1' }, h('div.learn-hint-head', icon('sparkle', 12), 'Claude'), n.text ? markdown(n.text) : h('p.learn-wait', 'Looking at your code…'), n.error ? h('p.learn-problem', n.error) : null)),
      current.solution ? h('div.learn-hint', { tabindex: '-1' }, h('div.learn-hint-head', 'One way to do it'), code(current.challenge.solution.trimEnd())) : '',
      solved ? '' : h('div.learn-buttons',
        shown < hints.length ? h('button.btn', { onclick: () => app.hint() }, shown ? 'Another hint' : 'Give me a hint') : '',
        claude === 'unavailable' ? '' : h('button.btn', { disabled: current.asking, onclick: () => app.askClaude('hint') }, icon('sparkle', 13), 'Ask Claude about my code'),
        shown >= hints.length && !current.solution ? h('button.btn', { onclick: () => app.showSolution() }, 'Show a solution') : ''));
  }

  function renderDone() {
    const { current, claude } = app.state;
    if (!current?.result?.ok) return done.replaceChildren();
    const p = app.progressOf(current.challenge.id);
    const next = app.nextChallenge();
    done.replaceChildren(h('div.learn-done',
      h('div.learn-done-stars', p?.stars ? app.stars(p.stars) : 'Solved'),
      markdown(current.challenge.takeaway),
      h('div.learn-buttons',
        next ? h('button.btn.primary', { onclick: () => app.start(next.id) }, `Next: ${next.title}`) : h('button.btn.primary', { onclick: () => app.openHome() }, 'Choose another'),
        claude === 'unavailable' ? '' : h('button.btn', { disabled: current.asking, onclick: () => app.askClaude('review') }, icon('sparkle', 13), 'Review my code'))));
  }

  const colors = ['var(--c-red)', 'var(--c-yellow)', 'var(--c-green)', 'var(--c-blue)', 'var(--c-magenta)'];
  function celebrate() {
    if (!mide.config.get('learn.confetti') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = h('div.learn-confetti', { 'aria-hidden': 'true' });
    view.append(layer);
    for (let i = 0; i < 36; i++) {
      const bit = h('i', { style: { left: `${Math.random() * 100}%`, background: colors[i % colors.length] } });
      layer.append(bit);
      bit.animate([{ transform: 'translateY(-10px)', opacity: 1 }, { transform: `translate(${Math.random() * 80 - 40}px, ${260 + Math.random() * 260}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
        { duration: 1100 + Math.random() * 900, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' });
    }
    setTimeout(() => layer.remove(), 2200);
  }

  const render = () => { renderHead(); renderTests(); renderDone(); renderHelp(); };
  return {
    element: view, render, renderHelp, celebrate,
    renderResult: () => { renderTests(); renderDone(); renderHelp(); },
    /** Move to the newest hint, for the keyboard and screen readers. */
    revealHelp: () => { const all = help.querySelectorAll('.learn-hint'); const el = all[all.length - 1]; el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'nearest' }); },
    focus: () => (app.state.current ? head.querySelector('button') : empty.querySelector('button'))?.focus(),
  };
}
