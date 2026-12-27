import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import github from '../src/data/github.json';
import type { Env } from './index';

interface Page { id: string; title: string; description: string; url: string; markdown: string }
interface Section { id: string; title: string; url: string; text: string }

const SITE = 'https://chinmayjha.com';
const MAX_RESULTS = 6;
const TITLE_WEIGHT = 3;
const common = new Set('a an and are as at by can did do does for from has have he her him his how i in is it me of on or s she tell that the their them they this to was what when where which who whom why with you your about chinmay jha'.split(' '));

let loading: Promise<{ pages: Page[]; sections: Section[] }> | undefined;

const slug = (text: string) => text.toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const plain = (text: string) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
const words = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => (word.length > 3 ? word.replace(/(ies|s)$/, (end) => (end === 'ies' ? 'y' : '')) : word));

function load(env: Env) {
  loading ??= env.ASSETS.fetch(`${SITE}/pages.json`).then((response) => response.json<Page[]>()).then((pages) => ({
    pages,
    sections: pages.filter(({ id }) => id !== 'index').flatMap(({ id, title, url, markdown }) => markdown.split(/^(?=##? )/m).map((text) => {
      const heading = plain(text.match(/^##? (.*)/)?.[1] ?? '');
      return { id, title: heading === title ? title : `${heading} (${title})`, url: text.startsWith('## ') ? `${url}#${slug(heading)}` : url, text: text.trim() };
    })),
  }));
  loading.catch(() => (loading = undefined));
  return loading;
}

export async function search(env: Env, query: string): Promise<Section[]> {
  const { sections } = await load(env);
  const asked = [...new Set(words(query))].filter((word) => !common.has(word));
  if (!asked.length) return sections.filter(({ url }) => url === `${SITE}/about` || url === `${SITE}/about#facts`);
  const counted = sections.map((section) => ({ section, title: words(section.title), text: words(plain(section.text)) }));
  const weight = new Map(asked.map((word) => {
    const uses = counted.filter(({ text }) => text.includes(word)).length;
    return [word, Math.log(1 + sections.length / (1 + uses))];
  }));
  const found = counted.map(({ section, title, text }) => {
    const score = asked.reduce((sum, word) => {
      const n = text.filter((other) => other === word).length;
      return sum + weight.get(word)! * ((title.includes(word) ? TITLE_WEIGHT : 0) + n / (n + 1 + text.length / 200));
    }, 0);
    return { section, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).map(({ section }) => section);
  const aboutPerson = found.filter(({ id }) => id !== 'agents' && id !== 'privacy');
  return (aboutPerson.length ? aboutPerson : found).slice(0, MAX_RESULTS);
}

const problem = (status: number, code: string, message: string, headers = {}) => Response.json(
  { error: { code, message, help: `${SITE}/agents` } },
  { status, headers: { 'access-control-allow-origin': '*', ...headers } },
);

export const tooMany = () => problem(429, 'too_many_requests', 'The limit is 120 requests each minute. Try again in one minute.', { 'retry-after': '60' });

export async function answerSearch(request: Request, env: Env, url: URL) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return problem(405, 'method_not_allowed', 'Use GET.', { allow: 'GET, HEAD' });
  const query = url.searchParams.get('q')?.trim().slice(0, 200);
  if (!query) return problem(400, 'missing_query', 'Add the words to look for, for example ?q=mcp+server');
  const results = await search(env, query);
  const headers = { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=300', vary: 'Accept', 'accept-query': 'text/markdown, application/json', 'x-robots-tag': 'noindex' };
  if (request.headers.get('accept')?.includes('application/json')) return Response.json({ results }, { headers });
  const body = results.map(({ title, url, text }) => `## [${title}](${url})\n\n${text.replace(/^##? .*\n+/, '')}`).join('\n\n') || `Nothing matches. All pages: ${SITE}/llms.txt`;
  return new Response(`# Search results\n\n${body}\n`, { headers: { ...headers, 'content-type': 'text/markdown; charset=utf-8' } });
}

const mcp = (env: Env) => createMcpHandler(() => {
  const server = new McpServer({ name: 'com.chinmayjha/profile', title: 'Chinmay Jha', version: '1.0.0', websiteUrl: `${SITE}/agents` }, {
    instructions: 'The official source about Chinmay Jha, product engineer and maintainer of Optics Framework. Search for a fact, or fetch the "about" page for an overview. Cite the url of each result.',
  });
  const annotations = { readOnlyHint: true, openWorldHint: false };
  const answer = <T extends object>(data: T) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data });

  server.registerTool('search', {
    title: 'Search the website of Chinmay Jha',
    description: 'Find the sections about Chinmay Jha that match some words: work, projects, skills, education, articles, contact and merged pull requests.',
    inputSchema: z.object({ query: z.string().min(1).max(200) }),
    outputSchema: z.object({ results: z.array(z.object({ id: z.string(), title: z.string(), url: z.string(), text: z.string() })) }),
    annotations,
  }, async ({ query }) => answer({ results: await search(env, query) }));

  server.registerTool('fetch', {
    title: 'Read a page',
    description: 'Get a full page in Markdown. Pages: about, projects, open-source, contact, agents, privacy, index (the home page).',
    inputSchema: z.object({ id: z.string().describe('The id of a search result, or a page name such as "about"') }),
    outputSchema: z.object({ id: z.string(), title: z.string(), url: z.string(), text: z.string() }),
    annotations,
  }, async ({ id }) => {
    const { pages } = await load(env);
    const page = pages.find((page) => page.id === id || page.url === id.replace(/#.*$/, ''));
    if (!page) return { isError: true, content: [{ type: 'text', text: `No page "${id}". Pages: ${pages.map((page) => page.id).join(', ')}` }] };
    return answer({ id: page.id, title: page.title, url: page.url, text: page.markdown });
  });

  server.registerTool('list_pull_requests', {
    title: 'List merged pull requests',
    description: 'List the pull requests by Chinmay Jha that open-source maintainers merged, with links.',
    inputSchema: z.object({ project: z.string().optional().describe('Part of a repository name, such as "appium"') }),
    outputSchema: z.object({ pull_requests: z.array(z.object({ project: z.string(), title: z.string(), url: z.string() })) }),
    annotations,
  }, async ({ project = '' }) => answer({
    pull_requests: github.projects.filter(({ repo }) => repo.toLowerCase().includes(project.toLowerCase()))
      .flatMap(({ repo, pulls }) => pulls.map((pull) => ({ project: repo, ...pull }))),
  }));
  return server;
}, { responseMode: 'json' });

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': 'mcp-session-id, mcp-protocol-version',
};

export async function answerMcp(request: Request, env: Env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const response = await mcp(env).fetch(request);
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(cors)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}

const range = (accept: string, type: string) => {
  const found = accept.split(',').map((part) => part.trim().split(';')).find(([name]) => name.trim() === type);
  return found ? Number(found.find((part) => part.trim().startsWith('q='))?.trim().slice(2) ?? 1) : 0;
};
const wantsMarkdown = (request: Request) => {
  const accept = request.headers.get('accept')?.toLowerCase() ?? '';
  const markdown = range(accept, 'text/markdown');
  return markdown > 0 && markdown >= range(accept, 'text/html');
};

const types: Record<string, string> = {
  '/.well-known/api-catalog': 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
  '/.well-known/ai-catalog.json': 'application/ai-catalog+json',
  '/mcp/server-card': 'application/mcp-server-card+json',
  '/openapi.json': 'application/vnd.oai.openapi+json;version=3.1',
  '/manifest.json': 'application/manifest+json',
};
const discovery = [
  '</llms.txt>; rel="describedby"; type="text/plain"',
  '</.well-known/api-catalog>; rel="api-catalog"',
  '</.well-known/ai-catalog.json>; rel="ai-catalog"',
  '</openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
  '</agents>; rel="service-doc"; type="text/html"',
];

export async function readFile(request: Request, env: Env, url: URL) {
  const get = (path: string) => env.ASSETS.fetch(new Request(new URL(path, url), request));
  const page = url.pathname === '/' ? '/index' : /^\/[\w-]+$/.test(url.pathname) ? url.pathname : undefined;
  const funding = url.pathname === '/funding.json';
  const inBrowser = funding && !url.searchParams.has('raw') && request.headers.get('accept')?.includes('text/html');
  let response = await (inBrowser ? get('/fellowship') : env.ASSETS.fetch(request));
  let markdown = false;
  if (response.status === 404) {
    markdown = wantsMarkdown(request) || url.pathname.endsWith('.md');
    const { body, headers } = await env.ASSETS.fetch(new URL(markdown ? '/404.md' : '/404', url));
    response = new Response(request.method === 'HEAD' ? null : body, { status: 404, headers });
  } else if (page && page !== '/stats' && wantsMarkdown(request)) {
    const copy = await get(`${page}.md`);
    if (copy.status !== 404) {
      response = copy;
      markdown = true;
    }
  }
  const headers = new Headers(response.headers);
  const type = types[url.pathname];
  if (type && response.ok) headers.set('content-type', type);
  else if (/^text\/\w+$/.test(headers.get('content-type') ?? '')) headers.set('content-type', `${headers.get('content-type')}; charset=utf-8`);
  if (type || /\.(md|txt|json)$/.test(url.pathname) || markdown) headers.set('access-control-allow-origin', '*');
  if (page || funding || response.status === 404) headers.append('vary', 'Accept');
  if (page && response.ok && url.pathname !== '/stats') {
    headers.append('link', [`<${page}.md>; rel="alternate"; type="text/markdown"`, `<${SITE}${url.pathname}>; rel="canonical"`, ...discovery].join(', '));
  }
  const original = url.pathname.match(/^\/([\w-]+)\.md$/)?.[1];
  if (original && response.ok) headers.append('link', `<${SITE}/${original === 'index' ? '' : original}>; rel="canonical"`);
  return new Response(response.body, { status: response.status, headers });
}
