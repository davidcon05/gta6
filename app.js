'use strict';
const TABS = [
  { id: 'start', label: 'Start' },
  { id: 'ch1', label: 'Chapter 1' },
  { id: 'ch2', label: 'Chapter 2' },
  { id: 'ch3', label: 'Chapter 3' },
  { id: 'ch4', label: 'Chapter 4' },
  { id: 'ch5', label: 'Chapter 5' },
  { id: 'after', label: 'After & anytime' },
  { id: 'cars', label: 'Garage' },
  { id: 'stats', label: 'Stats & quests' },
  { id: 'robberies', label: 'Robberies' },
  { id: 'bank', label: 'Bank jobs' },
  { id: 'complete', label: '100%' },
  { id: 'platinum', label: 'Platinum' },
  { id: 'tattoos', label: 'Tattoos' },
  { id: 'rules', label: 'Rules' },
];

// Chapters share one "Story" tab; a drop-down picks which one is shown.
const isChapter = (id) => /^ch\d$/.test(id);

// "hate" shows the hate-run notes inside each chapter.
const PLAYTHROUGHS = {
  main: { label: 'Main run', rules: [] },
  hate: { label: 'Hate run', rules: ['hate-run'], hate: true },
  punisher: { label: 'Punisher', rules: ['punisher'] },
  dean: { label: 'Dean Winchester', rules: ['dean'] },
  wick: { label: 'John Wick', rules: ['john-wick', 'hate-run'], hate: true },
  joker: { label: 'The Joker', rules: ['joker'] },
};

const TICKS = 'gta6.ticks';
const VIEW = 'gta6.view';
const $ = (selector) => document.querySelector(selector);
const files = new Map();

const stored = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
};

let view = stored(VIEW, { playthrough: 'main', tab: 'start', hideDone: false });

// The Tattoos tab's Ink filter. A design sold in outline, shaded and colored
// versions shows under both Black & White and Colored.
const INKS = {
  all: { label: 'All', shows: null },
  bw: { label: 'Black & White', shows: ['Black & White', 'Black & White or Colored'] },
  col: { label: 'Colored', shows: ['Colored', 'Black & White or Colored'] },
};

function applyInk() {
  const shows = (INKS[view.ink] || INKS.all).shows;
  for (const cell of document.querySelectorAll('#content td[data-label="Ink"]')) {
    cell.closest('tr').classList.toggle('ink-hidden', Boolean(shows) && !shows.includes(cell.textContent.trim()));
  }
  for (const block of document.querySelectorAll('#content details')) {
    const rows = block.querySelectorAll('td[data-label="Ink"]');
    if (!rows.length) continue;
    const visible = [...rows].some((cell) => !cell.closest('tr').classList.contains('ink-hidden'));
    block.classList.toggle('ink-hidden', !visible);
  }
}
let latestRender = 0;

const readTicks = () => stored(TICKS, {});
function writeTicks(ticks) {
  localStorage.setItem(TICKS, JSON.stringify(ticks));
  applyTicks();
}

async function load(path) {
  if (!files.has(path)) {
    const response = await fetch(path, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Could not load ${path}`);
    files.set(path, await response.text());
  }
  return files.get(path);
}

function applyTicks() {
  const mine = readTicks()[view.playthrough] || {};
  const showHate = Boolean(PLAYTHROUGHS[view.playthrough].hate);
  // A box can appear twice (a card in its set chart and on the county route); count it once.
  const counted = new Map();
  for (const box of document.querySelectorAll('#content input[data-id]')) {
    const ticked = Boolean(mine[box.dataset.id]?.[0]);
    box.checked = ticked;
    box.closest('.task')?.classList.toggle('done', ticked);
    if (showHate || !box.closest('.hate-only')) counted.set(box.dataset.id || box, ticked);
  }
  const total = counted.size;
  const done = [...counted.values()].filter(Boolean).length;
  $('#progress').textContent = total ? `${done} of ${total} done on this tab` : '';
}

function renderTabs() {
  const hasRules = PLAYTHROUGHS[view.playthrough].rules.length > 0;
  const inStory = isChapter(view.tab);
  const story = { id: inStory ? view.tab : view.chapter || 'ch1', label: 'Story' };
  $('#tabs').innerHTML = TABS
    .filter((tab) => tab.id !== 'rules' || hasRules)
    .flatMap((tab) => (tab.id === 'ch1' ? [story] : isChapter(tab.id) ? [] : [tab]))
    .map((tab) => `<a href="#${view.playthrough}/${tab.id}"${tab.id === view.tab ? ' aria-current="page"' : ''}>${tab.label.replace('&', '&amp;')}</a>`)
    .join('');
  $('#chapter-picker').hidden = !inStory;
  $('#ink-picker').hidden = view.tab !== 'tattoos';
  $('#ink').value = INKS[view.ink] ? view.ink : 'all';
  if (inStory) $('#chapter').value = view.tab;
  $('#tabs [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

async function show() {
  const render = ++latestRender;
  const { playthrough, tab } = view;
  const paths = tab === 'rules'
    ? PLAYTHROUGHS[playthrough].rules.map((name) => `content/rules-${name}.md`)
    : [`content/${tab}.md`];

  $('#profile').value = playthrough;
  document.body.classList.toggle('hate', Boolean(PLAYTHROUGHS[playthrough].hate));
  renderTabs();

  try {
    const texts = await Promise.all(paths.map(load));
    if (render !== latestRender) return;
    $('#content').innerHTML = texts.map(Markdown.render).join('<hr>');
    applyInk();
  } catch (error) {
    if (render !== latestRender) return;
    $('#content').textContent = `${error.message}. Check your connection and reload.`;
  }
  applyTicks();
}

// Addresses look like #dean/rules, or just #cars to stay in the same play-through.
function route() {
  const parts = location.hash.slice(1).split('/');
  let [playthrough, tab] = parts.length === 2 ? parts : [view.playthrough, parts[0]];
  if (!PLAYTHROUGHS[playthrough]) playthrough = 'main';
  if (!TABS.some((known) => known.id === tab)) tab = view.tab;
  if (tab === 'rules' && !PLAYTHROUGHS[playthrough].rules.length) tab = 'start';
  view = { ...view, playthrough, tab, chapter: isChapter(tab) ? tab : view.chapter };
  localStorage.setItem(VIEW, JSON.stringify(view));
  window.scrollTo(0, 0);
  show();
}

$('#profile').innerHTML = Object.entries(PLAYTHROUGHS)
  .map(([id, { label }]) => `<option value="${id}">${label}</option>`)
  .join('');
$('#profile').addEventListener('change', (event) => {
  location.hash = `${event.target.value}/${view.tab}`;
});

$('#chapter').innerHTML = TABS
  .filter((tab) => isChapter(tab.id))
  .map(({ id, label }) => `<option value="${id}">${label}</option>`)
  .join('');
$('#chapter').addEventListener('change', (event) => {
  location.hash = `${view.playthrough}/${event.target.value}`;
});

$('#ink').innerHTML = Object.entries(INKS)
  .map(([id, { label }]) => `<option value="${id}">${label.replace('&', '&amp;')}</option>`)
  .join('');
$('#ink').addEventListener('change', (event) => {
  view = { ...view, ink: event.target.value };
  localStorage.setItem(VIEW, JSON.stringify(view));
  applyInk();
});

$('#content').addEventListener('change', (event) => {
  const id = event.target.dataset?.id;
  if (!id) return;
  const ticks = readTicks();
  (ticks[view.playthrough] ??= {})[id] = [event.target.checked ? 1 : 0, Date.now()];
  writeTicks(ticks);
  Sync.changed();
});

$('#hide-done').checked = Boolean(view.hideDone);
document.body.classList.toggle('hide-done', Boolean(view.hideDone));
$('#hide-done').addEventListener('change', (event) => {
  view = { ...view, hideDone: event.target.checked };
  localStorage.setItem(VIEW, JSON.stringify(view));
  document.body.classList.toggle('hide-done', view.hideDone);
});

$('#sync-button').addEventListener('click', () => {
  const panel = $('#sync-panel');
  panel.hidden = !panel.hidden;
  $('#sync-button').setAttribute('aria-expanded', String(!panel.hidden));
});
$('#token-save').addEventListener('click', () => {
  const input = $('#token');
  if (!input.value.trim()) return;
  Sync.setToken(input.value);
  input.value = '';
});
$('#token-forget').addEventListener('click', () => Sync.forget());
$('#sync-now').addEventListener('click', () => Sync.now());

window.addEventListener('storage', (event) => {
  if (event.key === TICKS) applyTicks();
});
window.addEventListener('hashchange', route);

route();
Sync.start({
  read: readTicks,
  write: writeTicks,
  status(text, isError) {
    $('#sync-status').textContent = text;
    $('#sync-status').classList.toggle('bad', Boolean(isError));
  },
});
