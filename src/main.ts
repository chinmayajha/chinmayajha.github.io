import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './style.css';
import { animate, spring } from 'animejs';
import github from './data/github.json';
import {
  activeJob, activeLayer, aversion, heroRows, keyAt, pulls, selection, shapeCurve, typeKey, typing, type FormationName,
} from './formations';
import type { Region, Stage } from './stage';
import { startTracking, track, trackChapter } from './track';
import { offerTools } from './tools';

const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)!;
const $$ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => [...root.querySelectorAll<T>(selector)];

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mark = (el: Element, on: boolean) => (on ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current'));
const narrow = matchMedia('(max-width: 819px)');
const host = $('.stage');
let stage: Stage | undefined;

const chapters = $$('.chapter').map((el) => ({
  el,
  id: el.id,
  forms: el.dataset.form!.split(',') as FormationName[],
  ground: el.dataset.ground!,
  right: el.dataset.side === 'right',
  title: $('h1, h2', el),
  steps: $$<HTMLButtonElement>('.devices button', el),
  nav: el.dataset.nav ?? el.id,
}));
type Chapter = (typeof chapters)[number];
let current: Chapter | undefined;
let step = -1;

const navLinks = $$<HTMLAnchorElement>('.bar nav a');
const jobItems = $$('.jobs li');

function stretch(el: HTMLElement, to: number, from?: number) {
  if (still) return void el.style.setProperty('--w', String(to));
  animate(el, { '--w': from === undefined ? to : [from, to], ease: spring({ duration: 700, bounce: 0 }) });
}

const regionFor = (chapter: Chapter): Region => narrow.matches
  ? { x: 0.5, y: 0.53, w: 0.84, h: 0.8 }
  : { x: chapter.right ? 0.27 : 0.735, y: 0.53, w: 0.41, h: 0.74 };

function pickStep(chapter: Chapter, index: number) {
  if (index === step) return;
  step = index;
  track('screen', { name: chapter.steps[index].textContent!.trim() });
  chapter.steps.forEach((button, i) => {
    mark(button, i === index);
    stretch(button, i === index ? Number(button.dataset.width) : 66);
  });
}

function enter(chapter: Chapter, form: number) {
  if (chapter !== current) {
    host.classList.remove('touchable');
    current?.el.classList.remove('active');
    current = chapter;
    trackChapter(chapter.id);
    chapter.el.classList.add('active');
    document.body.dataset.ground = chapter.ground;
    document.body.dataset.chapter = chapter.id;
    $('meta[name="theme-color"]').setAttribute('content', getComputedStyle(document.body).getPropertyValue('--ground').trim());
    step = -1;
    navLinks.forEach((link) => mark(link, link.hash === `#${chapter.nav}`));
    stretch(chapter.title, Number(chapter.title.dataset.width), 50);
  }
  if (chapter.steps.length) pickStep(chapter, form);
  stage?.show(chapter.forms[form], regionFor(chapter));
}

function follow() {
  const line = innerHeight * (narrow.matches ? 0.7 : 0.55);
  const chapter = chapters.findLast(({ el }) => el.getBoundingClientRect().top <= line) ?? chapters[0];
  const box = chapter.el.getBoundingClientRect();
  const travel = Math.max(1, box.height - innerHeight);
  const progress = Math.min(0.999, Math.max(0, -box.top / travel));
  enter(chapter, Math.floor(progress * chapter.forms.length));
}

chapters.forEach(({ el, steps }) => steps.forEach((button, i) => button.addEventListener('click', () => {
  const box = el.getBoundingClientRect();
  window.scrollTo(0, scrollY + box.top + (box.height - innerHeight) * ((i + 0.5) / steps.length));
})));

const projectList = $<HTMLSelectElement>('.projects');
const pullList = $('.pulls');
const SHOWN = 3;
projectList.append(...github.projects.map(({ repo, pulls: merged }, i) => new Option(`${merged.length} merged in ${repo.split('/')[1]}`, String(i))));
projectList.addEventListener('change', () => selectProject(Number(projectList.value)));

function pullRow(text: string, href: string, index = -1) {
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.href = href;
  link.textContent = text;
  if (index >= 0) {
    mark(link, index === selection.pull);
    const point = (on: boolean) => () => {
      selection.pull = on ? index : -1;
      stage?.repaint();
    };
    link.addEventListener('pointerenter', point(true));
    link.addEventListener('pointerleave', point(false));
    link.addEventListener('focus', point(true));
    link.addEventListener('blur', point(false));
  }
  row.append(link);
  return row;
}

function selectProject(index: number, pull = -1) {
  selection.project = index;
  selection.pull = pull;
  projectList.value = String(index);
  history.replaceState({ project: index }, '');
  const { repo } = github.projects[index];
  const all = pulls.flatMap((item, i) => (item.project === index ? [i] : []));
  const shown = [...new Set(pull < 0 ? all : [pull, ...all])].slice(0, SHOWN);
  const rows = shown.map((i) => pullRow(pulls[i].title, pulls[i].url, i));
  if (all.length > SHOWN) {
    rows.push(pullRow(`All ${all.length} on GitHub`, `https://github.com/${repo}/pulls?q=is%3Apr+is%3Amerged+author%3Achinmayajha`));
  }
  pullList.replaceChildren(...rows);
  stage?.repaint();
}
selectProject(github.projects[history.state?.project] ? history.state.project : 0);

function selectJob(index: number) {
  activeJob.index = index;
  jobItems.forEach((item) => item.toggleAttribute('data-on', Number(item.dataset.job) === index));
  stage?.repaint();
}
jobItems.forEach((item) => {
  item.addEventListener('pointerenter', () => selectJob(Number(item.dataset.job)));
  item.addEventListener('click', () => selectJob(Number(item.dataset.job)));
});
selectJob(4);

const layerRows = $$('.layers div');
function selectLayer(index: number) {
  activeLayer.index = index;
  layerRows.forEach((row, i) => row.toggleAttribute('data-on', i === index));
  stage?.repaint();
}
layerRows.forEach((row, i) => {
  row.addEventListener('pointerenter', () => selectLayer(i));
  row.addEventListener('focusin', () => selectLayer(i));
  row.addEventListener('click', () => selectLayer(i));
});

const copyEmail = $<HTMLButtonElement>('.copy-email');
let copied = 0;
copyEmail.addEventListener('click', async () => {
  const done = await navigator.clipboard?.writeText('chinmayajha@gmail.com').then(() => true, () => false);
  copyEmail.textContent = done ? 'Copied' : 'Not copied';
  if (done) track('email', { text: 'the email address' });
  clearTimeout(copied);
  copied = window.setTimeout(() => (copyEmail.textContent = 'Copy'), 2000);
});

const slider = $<HTMLInputElement>('.slider input');
slider.addEventListener('input', () => {
  aversion.lambda = slider.valueAsNumber;
  $('.slider output').textContent = slider.valueAsNumber.toFixed(2);
  slider.setAttribute('aria-valuetext', `${slider.valueAsNumber.toFixed(2)} times`);
  shapeCurve();
  stage?.reshape();
});

const heroTargets: Record<(typeof heroRows)[number], string> = {
  OPTICS: '#optics', MODEL: '#model', DRIVER: '#drivers', FIXES: '#fixes', WORK: '#work',
};

const tileName = (tag: number) => {
  switch (stage?.name) {
    case 'phone': return heroRows[tag].toLowerCase();
    case 'fixes': return `pull request: ${pulls[tag].title}`;
    case 'career': return `job: ${$(`.jobs [data-job="${tag}"] h3`).textContent}`;
    case 'stack': return `layer: ${$('dt', layerRows[tag]).textContent!.trim()}`;
    case 'keyboard': return `key: ${keyAt(tag)}`;
    default: return stage?.name;
  }
};

function press(tag: number) {
  if (!stage) return;
  if (tag < 0) return track('miss');
  track('tile', { part: tileName(tag) });
  if (stage.name === 'phone') $(heroTargets[heroRows[tag]]).scrollIntoView();
  if (stage.name === 'fixes') selectProject(pulls[tag].project, tag);
  if (stage.name === 'career') selectJob(tag);
  if (stage.name === 'stack') selectLayer(tag);
  if (stage.name === 'keyboard' && typeKey(keyAt(tag), stage.seconds)) {
    track('key', { k: keyAt(tag), tile: true });
    stage.repaint();
  }
}

function flatten() {
  host.remove();
  document.body.classList.replace('staged', 'flat');
}

async function raise() {
  const { Stage } = await import('./stage');
  const scene = new Stage(host, still);
  stage = scene;
  const clickable: FormationName[] = ['phone', 'stack', 'fixes', 'career', 'keyboard'];
  const overText = (event: Event) => (event.target as Element).closest?.('.copy, .bar') !== null;
  let checked = 0;
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const covered = overText(event);
    if (covered) host.classList.remove('touchable');
    if (covered) scene.leave();
    else scene.point(event.clientX, event.clientY);
    if (event.timeStamp - checked < 90) return;
    checked = event.timeStamp;
    host.classList.toggle('touchable', !covered && clickable.includes(scene.name!) && scene.pick() >= 0);
  });
  document.documentElement.addEventListener('pointerleave', () => scene.leave());
  host.addEventListener('click', (event) => {
    scene.point(event.clientX, event.clientY);
    press(scene.pick());
    if (narrow.matches) setTimeout(() => scene.leave(), 260);
  });
  addEventListener('keydown', (event) => {
    if (scene.name !== 'keyboard' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.length !== 1 || (event.key === ' ' && !typing.manual)) return;
    if (!typeKey(event.key, scene.seconds)) return;
    track('key', { k: event.key.toUpperCase() });
    event.preventDefault();
    scene.repaint();
  });
  scene.start();
  document.addEventListener('visibilitychange', () => (document.hidden ? scene.stop() : scene.start()));
  new ResizeObserver(() => {
    scene.resize();
    follow();
  }).observe(host);
}

const holds = new ResizeObserver((entries) => requestAnimationFrame(() => entries.forEach(({ target }) => {
  (target as HTMLElement).style.setProperty('--tall', `${(target as HTMLElement).offsetHeight}px`);
})));
$$('.hold').forEach((hold) => holds.observe(hold));

addEventListener('scroll', follow, { passive: true });
narrow.addEventListener('change', follow);
document.fonts.ready.then(follow);
follow();
document.body.classList.add('running');
startTracking();
offerTools();
if (document.body.classList.contains('flat')) flatten();
else requestAnimationFrame(() => setTimeout(() => raise().catch(flatten)));
