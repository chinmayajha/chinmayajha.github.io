import { clock, make } from './stats';

interface TrackedEvent { t: number; type: string; data: Record<string, any> }
export interface VisitDetail {
  visit: Record<string, any> & { info: Record<string, any> };
  events: TrackedEvent[];
  points: number[][];
  others: { id: string; start: number }[];
}

const LONGEST_PAUSE = 2000;
const SCENE_CHANGE = 150;

function sentence({ type, data }: TrackedEvent, chapterName: (id: unknown) => string) {
  switch (type) {
    case 'chapter': return `Reached ${chapterName(data.id)}`;
    case 'screen': return `Saw ${data.name}`;
    case 'click': return data.href ? `Clicked ${data.on}, opened ${data.href}` : data.dead ? `Clicked text: ${data.on}` : `Clicked ${data.on}`;
    case 'tile': return `Touched ${data.part} in the 3D picture`;
    case 'miss': return 'Clicked beside the 3D picture';
    case 'rage': return 'Clicked the same spot again and again';
    case 'key': return `Typed ${data.k === ' ' ? 'a space' : data.k}`;
    case 'set': return `Set the ${data.field === 'select' ? 'project list' : 'slider'} to ${data.value}`;
    case 'hover': return `Pointer rested on ${data.on} for ${clock(data.ms / 1000)}`;
    case 'copy': return `Copied: ${data.text}`;
    case 'email': return `Copied ${data.text}`;
    case 'menu': return `Opened the right-click menu on ${data.on}`;
    case 'print': return 'Printed the page';
    case 'resize': return `Changed the window to ${data.w} x ${data.h}`;
    case 'hide': return 'Left the tab';
    case 'show': return 'Came back to the tab';
    case 'error': return `Error: ${data.text}`;
    case 'frames': return `Scrolled at ${data.fps} frames each second`;
    case 'speed': return `Page looked complete after ${data.lcp} ms`;
    default: return undefined;
  }
}

export function watchVisit(root: HTMLElement, { visit, events, points, others }: VisitDetail, chapterName: (id: unknown) => string) {
  const { info } = visit;
  const end = Math.max(1000, events.at(-1)?.t ?? 0, points.at(-1)?.[0] ?? 0);
  let width = Number(info.w) || 1440;
  let height = Number(info.h) || 810;

  const frame = make('iframe', { title: 'Replay of the visit' }) as HTMLIFrameElement;
  const cursor = make('i', { class: 'cursor', hidden: '' });
  const screen = make('div', { class: 'screen' }, frame, cursor);
  const bar = make('input', { type: 'range', min: 0, max: end, value: 0, 'aria-label': 'Position' }) as HTMLInputElement;
  const time = make('output');
  const button = make('button', { click: () => (playing ? pause() : play()) }, 'Play');
  const speed = make('select', { 'aria-label': 'Speed' }, ...[1, 2, 4, 8].map((n) => make('option', { value: n }, `${n}x`))) as HTMLSelectElement;

  const told = events.flatMap((event) => {
    const words = sentence(event, chapterName);
    return words ? [{ t: event.t, el: make('li', { click: () => seek(event.type === 'chapter' ? event.t + SCENE_CHANGE : event.t) }, make('time', {}, stamp(event.t)), make('span', {}, words)) }] : [];
  });
  const log = make('ol', { class: 'log' }, ...told.map(({ el }) => el));

  let playing = false;
  let at = 0;
  let nextEvent = 0;
  let nextPoint = 0;
  let scale = 1;
  let last = 0;
  let seeking = 0;
  let over: Element | null = null;

  function stamp(ms: number) {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function fit() {
    const most = Math.min(screen.parentElement?.clientWidth ?? width, width);
    scale = Math.min(most / width, (innerHeight * 0.72) / height);
    frame.width = String(width);
    frame.height = String(height);
    frame.style.transform = `scale(${scale})`;
    screen.style.width = `${width * scale}px`;
    screen.style.height = `${height * scale}px`;
  }

  function under(x: number, y: number) {
    return frame.contentDocument?.elementFromPoint(x, y) ?? null;
  }

  function fire(target: Element, type: string, x: number, y: number, bubbles = true) {
    const view = frame.contentWindow as (Window & typeof globalThis) | null;
    if (view) target.dispatchEvent(new view.PointerEvent(type, { bubbles, cancelable: true, clientX: x, clientY: y, pointerType: 'mouse' }));
  }

  function moveTo([, x, y, top]: number[]) {
    const room = frame.contentDocument!.documentElement.scrollHeight - height;
    const roomThen = Number(info.room) - Number(info.h);
    frame.contentWindow!.scrollTo({ top: roomThen > 0 ? (top * room) / roomThen : top, behavior: 'instant' });
    cursor.toggleAttribute('hidden', x < 0);
    if (x < 0) return;
    cursor.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
    const target = under(x, y);
    if (!target) return;
    if (target !== over) {
      for (let el: Element | null = over; el && !el.contains(target); el = el.parentElement) fire(el, 'pointerleave', x, y, false);
      for (let el: Element | null = target; el && !el.contains(over); el = el.parentElement) fire(el, 'pointerenter', x, y, false);
      over = target;
    }
    fire(target, 'pointermove', x, y);
  }

  function repeat({ type, data }: TrackedEvent) {
    const page = frame.contentDocument!;
    if (type === 'click') {
      cursor.removeAttribute('hidden');
      cursor.style.transform = `translate(${data.x * scale}px, ${data.y * scale}px)`;
      cursor.classList.remove('press');
      void cursor.offsetWidth;
      cursor.classList.add('press');
      const target = under(data.x, data.y);
      if (target && !target.closest('a, .copy-email, select, input')) fire(target, 'click', data.x, data.y);
    }
    if (type === 'set') {
      const field = page.querySelector<HTMLInputElement>(data.field === 'select' ? '.projects' : '.slider input');
      if (!field) return;
      field.value = data.value;
      field.dispatchEvent(new Event(data.field === 'select' ? 'change' : 'input', { bubbles: true }));
    }
    if (type === 'key' && !data.tile) page.dispatchEvent(new KeyboardEvent('keydown', { key: data.k, bubbles: true, cancelable: true }));
    if (type === 'resize') {
      width = data.w;
      height = data.h;
      fit();
    }
  }

  function reach(t: number) {
    let point: number[] | undefined;
    while (nextPoint < points.length && points[nextPoint][0] <= t) {
      point = points[nextPoint++];
      while (nextEvent < events.length && events[nextEvent].t <= point[0]) {
        moveTo(point);
        repeat(events[nextEvent++]);
      }
    }
    if (point) moveTo(point);
    while (nextEvent < events.length && events[nextEvent].t <= t) repeat(events[nextEvent++]);
    at = t;
    bar.value = String(t);
    time.textContent = `${stamp(t)} of ${stamp(end)}`;
    const current = told.findLast((entry) => entry.t <= t);
    if (current?.el.hasAttribute('data-now')) return;
    told.forEach(({ el }) => el.toggleAttribute('data-now', el === current?.el));
    if (current) log.scrollTo({ top: current.el.offsetTop - log.offsetTop - log.clientHeight / 2 });
  }

  function step(now: number) {
    if (!playing || !frame.isConnected) return;
    const upcoming = Math.min(points[nextPoint]?.[0] ?? end, events[nextEvent]?.t ?? end);
    if (upcoming - at > LONGEST_PAUSE) at = upcoming - LONGEST_PAUSE;
    reach(Math.min(end, at + (now - last) * Number(speed.value)));
    last = now;
    if (at >= end) return pause();
    requestAnimationFrame(step);
  }

  function pause() {
    playing = false;
    button.textContent = at >= end ? 'Play again' : 'Play';
  }

  async function play() {
    if (at >= end) await restart();
    playing = true;
    button.textContent = 'Pause';
    last = performance.now();
    requestAnimationFrame(step);
  }

  function restart() {
    at = nextEvent = nextPoint = 0;
    over = null;
    width = Number(info.w) || 1440;
    height = Number(info.h) || 810;
    fit();
    return new Promise<void>((done) => {
      frame.addEventListener('load', () => done(), { once: true });
      frame.src = info.flat ? '/?watch&flat' : '/?watch';
    });
  }

  async function seek(t: number) {
    pause();
    const id = ++seeking;
    if (t < at) await restart();
    for (const { t: reached } of events.filter((event) => event.type === 'chapter' && event.t + SCENE_CHANGE > at && event.t + SCENE_CHANGE < t)) {
      reach(reached + SCENE_CHANGE);
      await new Promise((done) => setTimeout(done, 60));
      if (id !== seeking) return;
    }
    reach(t);
  }
  bar.addEventListener('change', () => seek(Number(bar.value)));

  const facts: [string, unknown][] = [
    ['Started', new Date(visit.start).toLocaleString('en-GB')], ['Time', clock(visit.seen)], ['Scrolled', `${visit.depth}%`],
    ['Place', [visit.city, visit.region, visit.country].filter(Boolean).join(', ')], ['Network', visit.org], ['Time zone', info.zone],
    ['Came from', visit.source], ['Link', info.ref], ['Address', info.url], ['Visit no.', (info.before ?? 0) + 1],
    ['Device', [visit.device, visit.os, visit.browser].join(', ')], ['Window', `${info.w} x ${info.h}`], ['Screen', `${info.screen} at ${info.dpr}x`],
    ['Graphics', info.gpu], ['Processor', info.cores && `${info.cores} cores`], ['Memory', info.memory && `${info.memory} GB`], ['Connection', info.network],
    ['Languages', info.languages], ['Dark mode', info.dark ? 'Yes' : 'No'], ['Less motion', info.still ? 'Yes' : 'No'], ['Browser text', info.agent],
  ];
  root.replaceChildren(
    make('header', {}, make('h1', {}, [visit.city, visit.org].filter(Boolean).join(', ') || 'Visit'),
      make('button', { class: 'back', click: () => (location.hash = '') }, 'All visits')),
    make('div', { class: 'watch' }, make('div', {}, screen, make('div', { class: 'player' }, button, bar, time, speed)), log),
    make('dl', {}, ...facts.filter(([, value]) => value).map(([name, value]) => make('div', {}, make('dt', {}, name), make('dd', {}, String(value))))),
    ...(others.length ? [make('section', {}, make('h2', {}, 'Other visits by this person'), make('ul', { class: 'log' },
      ...others.map(({ id, start }) => make('li', {}, make('a', { href: `#${id}` }, new Date(start).toLocaleString('en-GB'))))))] : []),
  );
  restart().then(() => reach(0));
}
