// The Learn home: what to do next, a box to ask Claude for a challenge, and the path of built-in ones.
import { PATH } from './challenges.js';
import { DIFFICULTIES } from './challenge.js';

export function createHome(mide, app) {
  const { h, icon } = mide.ui;
  const root = h('div.learn-home', { tabindex: '-1', role: 'region', 'aria-label': 'Learn' });
  const command = (label, id, iconName) => {
    const key = mide.keymap.bindingsFor(id)[0];
    return h('button.learn-link', { onclick: () => mide.commands.run(id) }, iconName ? icon(iconName, 14) : null, h('span', label), key ? h('kbd', mide.keymap.pretty(key)) : null);
  };

  // Kept between renders, so what was typed and the focus stay.
  const wish = h('input.learn-wish', { type: 'text', maxlength: '300', placeholder: 'closures, a tiny game, spotting bugs… or leave it to Claude', 'aria-label': 'What do you want to practice?' });
  let difficulty = 'easy';
  const levels = h('div.learn-levels', { role: 'group', 'aria-label': 'Difficulty' }, DIFFICULTIES.map((d) => h('button.learn-level', { 'aria-pressed': String(d === difficulty), onclick: () => setLevel(d) }, d[0].toUpperCase() + d.slice(1))));
  function setLevel(d) {
    difficulty = d;
    levels.childNodes.forEach((b, i) => b.setAttribute('aria-pressed', String(DIFFICULTIES[i] === d)));
  }
  const make = h('button.btn.primary', { onclick: () => ask() }, 'Make me a challenge');
  const stop = h('button.btn', { hidden: true, onclick: () => app.cancelWriting() }, 'Stop');
  const status = h('div.learn-status', { role: 'status' });
  const askRow = h('div.learn-ask-row', wish, make, stop);
  const ask = () => app.writeChallenge({ wish: wish.value.trim(), difficulty }).then((ok) => { if (ok) wish.value = ''; });
  wish.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ask(); } });

  function askCard() {
    const { claude, writing } = app.state;
    make.hidden = !!writing;
    stop.hidden = !writing;
    wish.disabled = !!writing;
    status.textContent = writing || '';
    const card = (...body) => h('section.learn-card.learn-ask', { 'aria-label': 'Challenges by Claude' }, h('h2', icon('sparkle', 16), 'Made for you by Claude'), ...body);
    if (claude === 'unavailable') return card(h('p', 'In the desktop app, connect Claude and it writes challenges for whatever you want to practice, hints at your own code and reviews your solutions.'));
    if (claude === 'connected') {
      return card(askRow, h('div.learn-ask-foot', levels, h('span.learn-model', `${mide.services.get('ai')?.modelLabel() || ''}`)), status);
    }
    return card(
      h('p', 'Connect Claude and it writes challenges for whatever you want to practice, hints at your own code and reviews your solutions. The path below works without it.'),
      h('div.learn-buttons',
        h('button.btn.primary', { onclick: () => app.connect() }, 'Connect with an API key…'),
        h('button.btn', { onclick: () => app.openClaudeCode() }, 'Use Claude Code')),
      h('p.learn-fine', 'An API key is billed by use at ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); mide.shell.openExternal('https://platform.claude.com/'); } }, 'platform.claude.com'),
        ', and Max, Ultra and Team plans include some API credits. Claude Code signs in with your Claude plan and coaches you from a terminal. ',
        h('a', { href: '#', onclick: (e) => { e.preventDefault(); mide.services.get('ai')?.chooseModel(); } }, 'A local model'), ' works too.'));
  }

  const bead = (c, i) => {
    const p = app.progressOf(c.id);
    const state = p ? (p.stars ? 'solved' : 'seen') : c.id === app.state.progress.current ? 'current' : 'new';
    const words = { solved: `solved, ${p?.stars} of 3 stars`, seen: 'solution seen', current: 'in progress', new: 'not started' }[state];
    return h(`button.learn-bead.${state}`, { 'aria-label': `${c.title}, ${c.difficulty}, ${words}`, onclick: () => app.start(c.id) },
      h('span.learn-dot', p?.stars ? '✓' : String(i + 1)),
      h('span.learn-bead-text', h('span.learn-bead-title', c.title), h('span.learn-bead-topic', p?.stars ? app.stars(p.stars) : c.topic)));
  };

  function render(context = render.context) {
    render.context = context;
    const scroll = root.scrollTop;
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const { solved, stars, streak } = app.totals();
    const next = app.nextChallenge();
    const mine = app.ownChallenges();
    const stat = (n, one, many) => h('span.learn-stat', h('b', String(n)), ` ${n === 1 ? one : many}`);
    const recents = mide.workspace.project ? [] : context?.recentProjects || [];
    root.replaceChildren(h('div.learn-inner',
      h('header.learn-hero',
        h('div.learn-logo', h('span.logo-mark', 'm'), h('span.logo-word', 'minimide')),
        h('p.learn-tagline', 'A toy editor that teaches you to code.'),
        solved ? h('div.learn-stats', stat(solved, 'solved', 'solved'), stat(stars, 'star', 'stars'), streak ? stat(streak, 'day in a row', 'days in a row') : null) : null),
      next ? h('button.learn-next', { onclick: () => app.start(next.id) },
        h('span.learn-next-text',
          h('span.learn-eyebrow', next.id === app.state.progress.current ? 'Carry on' : solved ? 'Up next' : 'Start here'),
          h('span.learn-next-title', next.title),
          h('span.learn-next-topic', `${next.topic} · ${next.difficulty}`)),
        h('span.learn-go', icon('play', 18))) : h('p.learn-all-done', 'You solved the whole path. Ask Claude for something new, or go back for the missing stars.'),
      askCard(),
      mine.length ? h('section.learn-track', h('h2', 'Your own'), h('div.learn-beads', mine.map((c, i) => h('div.learn-own', bead(c, i),
        h('button.icon-btn.learn-remove', { title: `Remove ${c.title}`, onclick: () => app.remove(c.id) }, icon('close', 12)))))) : null,
      PATH.map((s) => h('section.learn-track', h('h2', s.title, h('span.learn-blurb', s.blurb)), h('div.learn-beads', s.challenges.map(bead)))),
      h('footer.learn-foot',
        h('h2', 'Or just use the editor'),
        h('div.learn-links',
          mide.workspace.project ? command('Find File', 'fuzzy-finder:toggle', 'search') : command('Open Folder…', 'project:open-folder', 'folder'),
          command('New File', 'file:new', 'file'), command('Command Palette', 'command-palette:toggle', 'terminal'), command('Settings', 'settings:open', 'gear')),
        recents.length ? h('div.learn-recents', h('span', 'Recent'), recents.map((p) => h('button.learn-link', { title: p, onclick: () => context.openProject(p) }, mide.path.basename(p)))) : null)));
    root.scrollTop = scroll;
    if (focused?.isConnected) focused.focus();
  }

  return { element: root, render, focusWish: () => { if (wish.isConnected && !wish.disabled) wish.focus(); else root.focus(); } };
}
