type Data = Record<string, unknown>;
declare global { interface Window { gpu: string } }

const HOVER_MS = 600;
const SAMPLE_MS = 100;
const IDLE_MS = 30_000;
const SEND_EVERY = 5;
const BEAT_EVERY = 20;
const MAX_WAITING = 50_000;

const replaying = self !== top;
const endpoint = location.hostname.endsWith('.github.io') ? 'https://chinmayjha.com/e' : '/e';
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const now = () => Math.round(performance.now());

const visit = newId();
let visitor = newId();
let before = 0;
let own = false;
try {
  visitor = localStorage.getItem('visitor') ?? visitor;
  before = Number(localStorage.getItem('visits') ?? 0);
  own = localStorage.getItem('own') === '1';
  if (!replaying) {
    localStorage.setItem('visitor', visitor);
    localStorage.setItem('visits', String(before + 1));
  }
} catch { /* storage is blocked: every visit counts as a new visitor */ }

let events: [number, string, Data][] = [];
let points: number[][] = [];
let info: Data | undefined;
let chapter = '';
let seen = 0;
let depth = 0;
let quiet = 0;
let lastInput = 0;
const reading = new Map<string, number>();

export function track(type: string, data: Data = {}) {
  if (!replaying) events.push([now(), type, data]);
}

export function trackChapter(id: string) {
  chapter = id;
  track('chapter', { id });
}

function send() {
  for (const [id, seconds] of reading) track('read', { id, s: seconds });
  reading.clear();
  quiet = 0;
  const body = JSON.stringify({ visit, visitor, own, seen, depth, chapter, info, events, points });
  if (!navigator.sendBeacon(endpoint, body) && body.length < MAX_WAITING) return;
  info = undefined;
  events = [];
  points = [];
}

const label = (el: Element) => (el.getAttribute('aria-label') ?? (el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
const control = 'a, button, select, input, label, .layers div, .jobs li';

function throttled(run: () => void) {
  let timer = 0;
  return () => {
    timer ||= window.setTimeout(() => {
      timer = 0;
      run();
    }, SAMPLE_MS);
  };
}

function watchPointer() {
  let x = -1;
  let y = -1;
  const sample = throttled(() => {
    points.push([now(), Math.round(x), Math.round(y), Math.round(scrollY)]);
    const room = document.documentElement.scrollHeight - innerHeight;
    depth = Math.max(depth, Math.round((100 * scrollY) / Math.max(1, room)));
  });
  addEventListener('pointermove', (event) => {
    x = event.clientX;
    y = event.clientY;
    sample();
  }, { passive: true });
  addEventListener('scroll', sample, { passive: true });

  let recent: { t: number; x: number; y: number }[] = [];
  const press = (event: MouseEvent) => {
    if (event.type === 'auxclick' && event.button !== 1) return;
    const target = event.target as Element;
    const el = target.closest(control);
    const at = { t: now(), x: event.clientX, y: event.clientY };
    track('click', {
      on: el ? label(el) || label(el.closest('label') ?? el) || el.tagName.toLowerCase() : target.closest('.stage') ? '3D picture' : target.closest('.copy') ? label(target) : 'empty space',
      href: el instanceof HTMLAnchorElement ? el.href : undefined,
      dead: !el && !target.closest('.stage'),
      x: event.clientX, y: event.clientY, id: chapter,
    });
    recent = [...recent.filter((c) => at.t - c.t < 900 && Math.hypot(c.x - at.x, c.y - at.y) < 40), at];
    if (recent.length === 4) track('rage', { x: at.x, y: at.y, id: chapter });
  };
  addEventListener('click', press, { capture: true });
  addEventListener('auxclick', press, { capture: true });

  let over: Element | null = null;
  let since = 0;
  addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const el = (event.target as Element).closest(control);
    if (el === over) return;
    if (over && now() - since > HOVER_MS) track('hover', { on: label(over) || over.tagName.toLowerCase(), ms: now() - since });
    over = el;
    since = now();
  }, { passive: true });
}

function watchFields() {
  const record = (field: HTMLInputElement | HTMLSelectElement) => track('set', { field: field.tagName.toLowerCase(), value: field.value });
  let slider: HTMLInputElement | undefined;
  const slide = throttled(() => slider && record(slider));
  addEventListener('input', (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    slider = event.target;
    slide();
  });
  addEventListener('change', (event) => {
    if (event.target instanceof HTMLSelectElement) record(event.target);
  });
}

function watchPage() {
  addEventListener('copy', () => track('copy', { text: String(getSelection()).slice(0, 300) }));
  addEventListener('contextmenu', (event) => track('menu', { on: label(event.target as Element) }));
  addEventListener('beforeprint', () => track('print'));
  let width = innerWidth;
  addEventListener('resize', throttled(() => {
    if (innerWidth === width && navigator.maxTouchPoints) return;
    width = innerWidth;
    track('resize', { w: innerWidth, h: innerHeight });
  }));
  addEventListener('error', (event) => track('error', { text: String(event.message).slice(0, 300), at: `${event.filename}:${event.lineno}` }));
  addEventListener('unhandledrejection', (event) => track('error', { text: String(event.reason).slice(0, 300) }));
  document.querySelector('.stage')?.addEventListener('webglcontextlost', () => track('error', { text: '3D picture lost' }), { capture: true });
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'scroll']) {
    addEventListener(type, () => (lastInput = now()), { passive: true });
  }
}

function watchSpeed() {
  const speed = { lcp: 0, cls: 0, slowest: 0, long: 0 };
  const observe = (type: string, take: (entry: any) => void, options = {}) => {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(take)).observe({ type, buffered: true, ...options });
    } catch { /* this browser does not report it */ }
  };
  observe('largest-contentful-paint', (entry) => (speed.lcp = Math.round(entry.startTime)));
  observe('layout-shift', (entry) => entry.hadRecentInput || (speed.cls += entry.value));
  observe('event', (entry) => (speed.slowest = Math.max(speed.slowest, Math.round(entry.duration))), { durationThreshold: 40 });
  observe('longtask', () => speed.long++);

  addEventListener('scroll', () => {
    const start = performance.now();
    let last = start;
    let frames = 0;
    let worst = 0;
    requestAnimationFrame(function frame(at) {
      frames++;
      worst = Math.max(worst, at - last);
      last = at;
      if (at - start < 1500) requestAnimationFrame(frame);
      else track('frames', { fps: Math.round((frames * 1000) / (at - start)), worst: Math.round(worst) });
    });
  }, { passive: true, once: true });

  return () => {
    const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const paint = performance.getEntriesByName('first-contentful-paint')[0];
    track('speed', {
      ...speed, cls: Number(speed.cls.toFixed(3)), first: Math.round(paint?.startTime ?? 0),
      server: Math.round(page?.responseStart ?? 0), load: Math.round(page?.loadEventEnd ?? 0),
    });
  };
}

function describe(): Data {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; saveData?: boolean } };
  const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return {
    url: location.href, ref: document.referrer, before, how: page?.type,
    w: innerWidth, h: innerHeight, screen: `${screen.width}x${screen.height}`, dpr: devicePixelRatio, room: document.documentElement.scrollHeight,
    touch: nav.maxTouchPoints, languages: nav.languages?.join(', '), zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    cores: nav.hardwareConcurrency, memory: nav.deviceMemory, network: nav.connection?.effectiveType, saver: nav.connection?.saveData,
    gpu: window.gpu, flat: document.body.classList.contains('flat'), dark: matchMedia('(prefers-color-scheme: dark)').matches,
    still: matchMedia('(prefers-reduced-motion: reduce)').matches, automated: navigator.webdriver,
  };
}

export function startTracking() {
  if (replaying) return;
  info = describe();
  watchPointer();
  watchFields();
  watchPage();
  const reportSpeed = watchSpeed();
  let ticks = 0;
  setInterval(() => {
    if (document.hidden) return;
    ticks++;
    quiet++;
    if (now() - lastInput < IDLE_MS) {
      seen++;
      reading.set(chapter, (reading.get(chapter) ?? 0) + 1);
    }
    if (ticks === 1 || (ticks % SEND_EVERY === 0 && events.length + points.length + reading.size) || quiet >= BEAT_EVERY) send();
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    track(document.hidden ? 'hide' : 'show');
    if (!document.hidden) return;
    reportSpeed();
    send();
  });
}
