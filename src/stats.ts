import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './stats.css';
import { watchVisit, type VisitDetail } from './watch';

interface Row { name: string | number | null; n: number; visits?: number }
interface Visit {
  id: string; visitor: string; start: number; last: number; seen: number; depth: number; chapter: string; own: number; bot: number; before: number | null;
  source: string | null; country: string; city: string; org: string; device: string; os: string; browser: string; actions: number;
}
type Overview = Record<string, Row[]> & {
  totals: [{ visits: number; visitors: number; seen: number; depth: number; live: number; again: number }];
  actions: [{ resume: number; email: number; rage: number }];
  speed: { server: number; first: number; lcp: number; slowest: number }[];
  frames: { fps: number }[];
  recent: Visit[];
};
type Child = Node | string | number | null | undefined;

const root = document.querySelector<HTMLElement>('#stats')!;
const chapters: [string, string][] = [
  ['top', 'Opening'], ['stack', 'From model to firmware'], ['optics', 'Optics Framework'], ['model', 'AI model'], ['airhand', 'airhand'],
  ['drivers', 'Desktop driver'], ['fixes', 'Pull requests'], ['work', 'Experience'], ['economics', 'BITS Pilani'], ['hello', 'Contact'],
];
const chapterName = (id: unknown) => chapters.find(([key]) => key === id)?.[1] ?? String(id ?? '');
const filters = { days: '30', who: 'people' };

export function make(tag: string, props: Record<string, unknown> = {}, ...children: Child[]) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') el.addEventListener(key, value as EventListener);
    else if (value !== undefined) el.setAttribute(key, String(value));
  }
  el.append(...children.filter((child) => child !== null && child !== undefined).map((child) => (child instanceof Node ? child : String(child))));
  return el;
}

const number = (value: number | null) => Math.round(value ?? 0).toLocaleString('en');
function middle(values: number[]) {
  const sorted = values.filter((value) => value > 0).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
export const clock = (seconds: number) => (seconds < 60 ? `${Math.round(seconds)} s` : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`);
const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

async function read<T>(path: string): Promise<T | undefined> {
  const response = await fetch(`/stats/${path}`);
  if (response.status === 401) return void askForKey();
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  try {
    localStorage.setItem('own', '1');
  } catch { /* your own visits then count as visitors */ }
  return response.json();
}

function askForKey() {
  const input = make('input', { type: 'password', name: 'key', 'aria-label': 'Key', placeholder: 'Key', autocomplete: 'current-password', required: '' }) as HTMLInputElement;
  const result = make('output');
  root.replaceChildren(make('form', {
    submit: async (event: Event) => {
      event.preventDefault();
      const response = await fetch('/stats/key', { method: 'POST', body: input.value });
      if (response.ok) return route();
      result.textContent = response.status === 429 ? 'Too many tries. Wait one minute.' : 'Wrong key';
    },
  }, input, make('button', {}, 'Open'), result));
  input.focus();
}

function rank(title: string, rows: Row[], show = (row: Row) => number(row.n), name = (row: Row) => String(row.name ?? 'Unknown') || 'Unknown') {
  if (!rows.length) return null;
  const most = Math.max(...rows.map((row) => row.n), 1);
  return make('section', {}, make('h2', {}, title), make('ol', { class: 'rank' }, ...rows.map((row) =>
    make('li', { style: `--part:${(100 * row.n) / most}%` }, make('span', {}, name(row)), make('b', {}, show(row))))));
}

function columns(title: string, rows: { name: string; n: number }[]) {
  const most = Math.max(...rows.map((row) => row.n), 1);
  return make('section', {}, make('h2', {}, title),
    make('div', {},
      make('div', { class: 'columns', role: 'img', 'aria-label': rows.map((row) => `${row.name}: ${row.n}`).join(', ') },
        ...rows.map((row) => make('div', { title: `${row.name}: ${row.n}` }, row.n ? make('i', { style: `height:${(100 * row.n) / most}%` }) : null))),
      make('div', { class: 'ends' }, make('span', {}, rows[0].name), make('span', {}, `Most: ${number(most)}`), make('span', {}, rows.at(-1)!.name))));
}

function everyDay(rows: Row[]) {
  const found = new Map(rows.map((row) => [String(row.name), row.n]));
  const length = Math.min(Number(filters.days), 365);
  const today = Date.now() + 5.5 * 3_600_000;
  return Array.from({ length: Math.max(length, 1) + 1 }, (_, i) => {
    const name = new Date(today - (Math.max(length, 1) - i) * 86_400_000).toISOString().slice(0, 10);
    return { name, n: found.get(name) ?? 0 };
  });
}

function choice(key: keyof typeof filters, label: string, options: [string, string][]) {
  const select = make('select', { 'aria-label': label, change: () => {
    filters[key] = select.value;
    showOverview();
  } }, ...options.map(([value, text]) => make('option', { value }, text))) as HTMLSelectElement;
  select.value = filters[key];
  return select;
}

function visitRow(visit: Visit) {
  const open = () => (location.hash = visit.id);
  const live = Date.now() - visit.last < 60_000;
  return make('tr', { tabindex: 0, click: open, keydown: (event: KeyboardEvent) => event.key === 'Enter' && open() },
    make('td', {}, live ? 'On the site now' : when(visit.start)),
    make('td', {}, [visit.city, visit.country].filter(Boolean).join(', ')),
    make('td', {}, visit.org),
    make('td', {}, visit.own ? 'You' : visit.bot ? 'Bot' : visit.source),
    make('td', {}, [visit.device, visit.os, visit.browser].filter(Boolean).join(', ')),
    make('td', { class: 'n' }, clock(visit.seen)),
    make('td', { class: 'n' }, `${visit.depth}%`),
    make('td', { class: 'n' }, visit.actions),
    make('td', {}, chapterName(visit.chapter)),
    make('td', { class: 'n' }, (visit.before ?? 0) + 1));
}

async function showOverview() {
  const query = `days=${filters.days}&who=${filters.who}`;
  const data = await read<Overview>(`data?${query}`);
  if (!data) return;
  const [totals] = data.totals;
  const [actions] = data.actions;
  const fps = data.frames.map((row) => row.fps);
  const tile = (value: string, label: string) => make('div', {}, make('b', {}, value), make('span', {}, label));
  const ordered = (rows: Row[]) => chapters.flatMap(([id]) => rows.filter((row) => row.name === id));
  const asChapter = (row: Row) => chapterName(row.name);
  const hours = Array.from({ length: 24 }, (_, hour) => ({ name: `${hour}:00`, n: data.hours.find((row) => row.name === hour)?.n ?? 0 }));

  root.replaceChildren(
    make('header', {}, make('h1', {}, 'chinmayjha.com'),
      make('button', { class: 'back', click: () => (location.hash = 'clicks') }, 'Click map'),
      choice('days', 'Period', [['1', 'Last day'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['365', 'Last year']]),
      choice('who', 'Visitors', [['people', 'People'], ['everyone', 'People, bots and you']])),
    make('div', { class: 'tiles' },
      tile(number(totals.live), 'On the site now'), tile(number(totals.visitors), 'Visitors'), tile(number(totals.visits), 'Visits'),
      tile(number(totals.again), 'Came back'), tile(clock(totals.seen ?? 0), 'Average time'), tile(`${number(totals.depth)}%`, 'Average scroll'),
      tile(number(actions.resume), 'Resume clicks'), tile(number(actions.email), 'Email clicks')),
    make('div', { class: 'pair' }, columns('Visits each day', everyDay(data.days)), columns('Visits by hour, India time', hours)),
    make('section', {}, make('h2', {}, 'Visits'), make('div', { class: 'scroll' }, make('table', {},
      make('thead', {}, make('tr', {}, ...['When', 'Place', 'Network', 'Came from', 'Device', 'Time', 'Scroll', 'Actions', 'Left at', 'Visit no.'].map((name) => make('th', {}, name)))),
      make('tbody', {}, ...data.recent.map(visitRow))))),
    make('div', { class: 'lists' },
      rank('Came from', data.sources), rank('Companies and networks', data.orgs), rank('Places', data.places),
      rank('Sections reached', ordered(data.reached), undefined, asChapter),
      rank('Reading time for each visit', ordered(data.reading).map((row) => ({ ...row, n: row.n / Math.max(1, row.visits ?? 1) })), (row) => clock(row.n), asChapter),
      rank('Left at', ordered(data.left), undefined, asChapter),
      rank('Clicks', data.clicks), rank('Links opened', data.links), rank('3D picture touched', data.tiles),
      rank('Clicks on things that do nothing', data.dead), rank('Pointer rested on', data.hovers, (row) => clock(row.n)),
      rank('Typed on the 3D keyboard', data.typed), rank('Text copied', data.copied),
      rank('Devices', data.devices), rank('Window sizes', data.screens), rank('Graphics chips', data.graphics), rank('Languages', data.languages),
      rank('Speed', [
        { name: 'Server answered', n: middle(data.speed.map((row) => row.server)) }, { name: 'First text shown', n: middle(data.speed.map((row) => row.first)) },
        { name: 'Page looked complete', n: middle(data.speed.map((row) => row.lcp)) }, { name: 'Slowest reaction to a click', n: middle(data.speed.map((row) => row.slowest)) },
      ].filter((row) => row.n), (row) => `${number(row.n)} ms`),
      fps.length ? rank('Frames each second', [{ name: 'Usual', n: middle(fps) }, { name: 'Lowest', n: Math.min(...fps) }]) : null,
      rank('Errors', [...data.errors, ...(actions.rage ? [{ name: 'Angry repeated clicks', n: actions.rage }] : [])]),
      rank('Files opened', data.files), rank('Bots and link previews', data.bots), rank('Pages not found', data.missing)));
}

async function showVisit(id: string) {
  const detail = await read<VisitDetail>(`visit/${id}`);
  if (detail) watchVisit(root, detail, chapterName);
}

async function showClicks() {
  const clicks = await read<{ x: number; y: number; id: string; w: number; h: number }[]>(`clicks?days=${filters.days}&who=${filters.who}`);
  if (!clicks) return;
  const frame = make('iframe', { src: '/?watch', width: 1440, height: 810, title: 'Website' }) as HTMLIFrameElement;
  const screen = make('div', { class: 'screen' }, frame);
  const select = make('select', { 'aria-label': 'Section', change: () => draw() }, ...chapters.map(([key, name]) => make('option', { value: key }, name))) as HTMLSelectElement;
  const total = make('output');
  function draw() {
    frame.contentDocument?.getElementById(select.value)?.scrollIntoView({ behavior: 'instant' });
    screen.querySelectorAll('.dot').forEach((dot) => dot.remove());
    const shown = clicks!.filter((click) => click.id === select.value && click.w >= 820);
    total.textContent = `${number(shown.length)} clicks from laptops`;
    screen.append(...shown.map((click) => make('i', { class: 'dot', style: `left:${(100 * click.x) / click.w}%;top:${(100 * click.y) / click.h}%` })));
  }
  frame.addEventListener('load', draw);
  root.replaceChildren(make('header', {}, make('h1', {}, 'Click map'), total, select, make('button', { class: 'back', click: () => (location.hash = '') }, 'All visits')), screen);
  const scale = Math.min(1, screen.clientWidth / 1440);
  frame.style.transform = `scale(${scale})`;
  screen.style.width = `${1440 * scale}px`;
  screen.style.height = `${810 * scale}px`;
}

function route() {
  const id = location.hash.slice(1);
  const show = id === 'clicks' ? showClicks() : id ? showVisit(id) : showOverview();
  show.catch((error) => root.replaceChildren(make('p', {}, `The stats did not load. ${error.message}`)));
}

addEventListener('hashchange', route);
route();
