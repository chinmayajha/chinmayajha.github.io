import { answerMcp, answerSearch, readFile, tooMany } from './agents';
import { readClicks, readOverview, readVisit } from './read';
import { botName, isMachine } from './visitors';

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  LIMIT: RateLimit;
  STATS_KEY: string;
}

interface Batch {
  visit: string;
  visitor: string;
  own: boolean;
  seen: number;
  depth: number;
  chapter: string;
  info?: Record<string, unknown>;
  events: [number, string, Record<string, unknown>][];
  points: number[][];
}

const OLD_SITE = 'https://chinmayajha.github.io';
const BOOKMARKS_UPSTREAM = 'https://chinmayajha.github.io/bookmarks-vault/';
const BOOKMARKS_PREFIX = '/bookmarks';
const MAX_BODY = 65_536;
const MAX_EVENTS = 300;
const MAX_DATA = 1500;
const YEAR = 31_536_000;

const browsers: [RegExp, string][] = [
  [/edg/i, 'Edge'], [/opr\//i, 'Opera'], [/samsungbrowser/i, 'Samsung Internet'], [/firefox|fxios/i, 'Firefox'],
  [/linkedinapp/i, 'LinkedIn app'], [/instagram/i, 'Instagram app'], [/chrome|crios/i, 'Chrome'], [/safari/i, 'Safari'],
];
const systems: [RegExp, string][] = [
  [/iphone|ipad/i, 'iOS'], [/android/i, 'Android'], [/mac os/i, 'macOS'], [/windows/i, 'Windows'], [/cros/i, 'ChromeOS'], [/linux/i, 'Linux'],
];
const match = (list: [RegExp, string][], agent: string) => list.find(([pattern]) => pattern.test(agent))?.[1] ?? 'Other';

const text = (value: unknown, length = 200) => (value === undefined || value === null ? null : String(value).slice(0, length));
const whole = (value: unknown, most: number) => Math.min(most, Math.max(0, Math.round(Number(value)) || 0));

function sourceOf(info: Record<string, unknown>) {
  try {
    const { searchParams, origin } = new URL(String(info.url));
    const named = searchParams.get('from') ?? searchParams.get('utm_source');
    if (named) return named.slice(0, 80);
    const ref = info.ref ? new URL(String(info.ref)) : undefined;
    return ref && ref.origin !== origin ? ref.hostname.replace(/^www\./, '') : 'Direct';
  } catch {
    return 'Direct';
  }
}

async function collect(request: Request, env: Env) {
  if (![new URL(request.url).origin, OLD_SITE].includes(request.headers.get('origin') ?? '')) return new Response(null, { status: 403 });
  const caller = request.headers.get('cf-connecting-ip') ?? '';
  if (!(await env.LIMIT.limit({ key: caller })).success) return new Response(null, { status: 429 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response(null, { status: 413 });
  let batch: Batch;
  try {
    batch = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const isId = (id: unknown) => typeof id === 'string' && /^[0-9a-f]{24}$/.test(id);
  if (!isId(batch.visit) || !isId(batch.visitor) || !Array.isArray(batch.events) || !Array.isArray(batch.points)) {
    return new Response(null, { status: 400 });
  }

  const agent = request.headers.get('user-agent') ?? '';
  const { country, region, city, asOrganization } = (request.cf ?? {}) as IncomingRequestCfProperties;
  const { info } = batch;
  const width = Number(info?.w ?? 0);
  const at = Date.now();
  const statements = [env.DB.prepare(`
    INSERT INTO visits (id, visitor, start, last, seen, depth, chapter, own, bot, source, country, region, city, org, device, browser, os, info)
    VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
    ON CONFLICT (id) DO UPDATE SET last = ?3, seen = max(seen, ?4), depth = max(depth, ?5), chapter = ?6,
      source = coalesce(source, ?9), device = coalesce(device, ?14), info = coalesce(info, ?17)
  `).bind(
    batch.visit, batch.visitor, at, whole(batch.seen, 86_400), whole(batch.depth, 100), text(batch.chapter, 40),
    Number(Boolean(batch.own)), Number(isMachine(agent, info)), info ? sourceOf(info) : null,
    text(country), text(region), text(city), text(asOrganization),
    info ? (width < 600 ? 'Phone' : Number(info.touch) > 1 && width < 1100 ? 'Tablet' : 'Laptop') : null,
    match(browsers, agent), match(systems, agent), info ? text(JSON.stringify({ ...info, agent }), 4000) : null,
  )];
  const addEvent = env.DB.prepare('INSERT INTO events (visit, t, type, data) VALUES (?, ?, ?, ?)');
  for (const [t, type, data] of batch.events.slice(0, MAX_EVENTS)) {
    const json = JSON.stringify(data ?? {});
    if (json.length <= MAX_DATA) statements.push(addEvent.bind(batch.visit, whole(t, 1e9), String(type).slice(0, 24), json));
  }
  if (batch.points.length) {
    const points = batch.points.slice(0, 1000).map((point) => point.slice(0, 4).map((n) => Math.round(Number(n)) || 0));
    statements.push(env.DB.prepare('INSERT INTO moves (visit, t, points) VALUES (?, ?, ?)').bind(batch.visit, points[0][0], JSON.stringify(points)));
  }
  await env.DB.batch(statements);
  return new Response(null, { status: 204 });
}

function logHit(request: Request, env: Env, path: string, status: number) {
  const agent = request.headers.get('user-agent') ?? '';
  const { country, city, asOrganization } = (request.cf ?? {}) as IncomingRequestCfProperties;
  return env.DB.prepare('INSERT INTO hits (at, path, status, ref, agent, bot, country, city, org) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(Date.now(), path.slice(0, 200), status, text(request.headers.get('referer')), agent.slice(0, 300), botName(agent) ?? null, text(country), text(city), text(asOrganization))
    .run();
}

async function sign(key: string) {
  const bytes = new TextEncoder();
  const secret = await crypto.subtle.importKey('raw', bytes.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', secret, bytes.encode('stats'));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const equal = (a: string, b: string) => {
  const [x, y] = [a, b].map((value) => new TextEncoder().encode(value));
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
};

async function stats(request: Request, env: Env, url: URL) {
  const token = await sign(env.STATS_KEY);
  if (url.pathname === '/stats/key' && request.method === 'POST') {
    const caller = request.headers.get('cf-connecting-ip') ?? '';
    if (!(await env.LIMIT.limit({ key: `key ${caller}` })).success) return new Response(null, { status: 429 });
    const given = await sign((await request.text()).trim().slice(0, 200) || ' ');
    if (!equal(given, token)) return new Response(null, { status: 401 });
    return new Response(null, { status: 204, headers: { 'set-cookie': `stats=${token}; Path=/stats; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Strict` } });
  }
  const cookie = request.headers.get('cookie')?.match(/(?:^|; )stats=([0-9a-f]+)/)?.[1] ?? '';
  if (!equal(cookie, token)) return new Response(null, { status: 401 });
  const everyone = url.searchParams.get('who') === 'everyone';
  const since = Date.now() - whole(url.searchParams.get('days') ?? 30, 3650) * 86_400_000;
  const [, , view, id] = url.pathname.split('/');
  const body = view === 'data' ? await readOverview(env.DB, since, everyone)
    : view === 'clicks' ? await readClicks(env.DB, since, everyone)
    : view === 'visit' ? await readVisit(env.DB, id) : undefined;
  return body ? Response.json(body, { headers: { 'cache-control': 'no-store' } }) : new Response(null, { status: 404 });
}

async function asked(request: Request) {
  if (request.method !== 'POST') return '';
  const { method, params } = await request.clone().json<{ method?: string; params?: { name?: string; arguments?: object } }>().catch(() => ({ method: '', params: undefined }));
  return method === 'tools/call' ? `${params?.name} ${JSON.stringify(params?.arguments ?? {})}` : method ?? '';
}

async function answer(request: Request, env: Env, url: URL) {
  if (url.pathname !== '/mcp' && url.pathname !== '/.well-known/search') return { response: await readFile(request, env, url), path: url.pathname };
  const path = url.pathname === '/mcp' ? `/mcp ${await asked(request)}`.trim() : `${url.pathname}?q=${url.searchParams.get('q') ?? ''}`;
  const caller = request.headers.get('cf-connecting-ip') ?? '';
  if (!(await env.LIMIT.limit({ key: `agent ${caller}` })).success) return { response: tooMany(), path };
  return { response: url.pathname === '/mcp' ? await answerMcp(request, env) : await answerSearch(request, env, url), path };
}

async function proxyBookmarks(request: Request, url: URL) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  if (url.pathname === BOOKMARKS_PREFIX) {
    const dest = new URL(url.href);
    dest.pathname = `${BOOKMARKS_PREFIX}/`;
    return Response.redirect(dest.href, 308);
  }
  const rest = url.pathname.slice(`${BOOKMARKS_PREFIX}/`.length);
  const target = new URL(rest + url.search, BOOKMARKS_UPSTREAM);
  if (!target.href.startsWith(BOOKMARKS_UPSTREAM)) {
    return new Response(null, { status: 400 });
  }
  const upstream = await fetch(target.href, {
    method: request.method,
    headers: {
      accept: request.headers.get('accept') ?? '*/*',
      'user-agent': request.headers.get('user-agent') ?? 'chinmayjha-bookmarks-proxy',
    },
    redirect: 'manual',
    cf: { cacheTtl: 300, cacheEverything: true },
  });
  const headers = new Headers();
  for (const name of ['content-type', 'etag', 'last-modified', 'cache-control']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  const location = upstream.headers.get('location');
  if (location) {
    headers.set('location', location.startsWith(BOOKMARKS_UPSTREAM)
      ? `${BOOKMARKS_PREFIX}/${location.slice(BOOKMARKS_UPSTREAM.length)}`
      : location);
  }
  if (/\.(json|md)$/.test(url.pathname)) headers.set('access-control-allow-origin', '*');
  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    if (url.pathname === '/e') {
      if (request.method !== 'POST') return new Response(null, { status: 405 });
      return collect(request, env).catch((error) => {
        console.error(error);
        return new Response(null, { status: 503 });
      });
    }
    if (url.hostname === 'www.chinmayjha.com' || (url.hostname === 'chinmayjha.com' && url.protocol === 'http:')) {
      url.protocol = 'https:';
      url.hostname = 'chinmayjha.com';
      return Response.redirect(url.href, 308);
    }
    if (url.pathname === BOOKMARKS_PREFIX || url.pathname.startsWith(`${BOOKMARKS_PREFIX}/`)) {
      const response = await proxyBookmarks(request, url);
      if (url.pathname === BOOKMARKS_PREFIX || url.pathname === `${BOOKMARKS_PREFIX}/` || url.pathname.endsWith('.html')) {
        context.waitUntil(logHit(request, env, url.pathname, response.status).catch((error) => console.error(error)));
      }
      return response;
    }
    if (url.pathname.startsWith('/stats/')) return stats(request, env, url);
    const { response, path } = await answer(request, env, url);
    if (url.pathname !== '/stats') {
      context.waitUntil(logHit(request, env, path, response.status).catch((error) => console.error(error)));
    }
    return response;
  },
} satisfies ExportedHandler<Env>;
