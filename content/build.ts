import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { Marked } from 'marked';
import TurndownService from 'turndown';
import type { Plugin } from 'vite';
import github from '../src/data/github.json' with { type: 'json' };

const SITE = 'https://chinmayjha.com';
const PERSON = `${SITE}/#person`;
const ORDER = ['about', 'projects', 'open-source', 'contact', 'fellowship', 'agents', 'privacy'];
const NAV: Record<string, string> = { about: 'About', projects: 'Projects', 'open-source': 'Open source', contact: 'Contact' };
const TYPES: Record<string, string> = { about: 'AboutPage', contact: 'ContactPage', projects: 'CollectionPage', 'open-source': 'CollectionPage' };

export const facts: Record<string, string> = {
  pullCount: String(github.pullCount),
  projectCount: String(github.projects.length),
};

interface Page { id: string; title: string; description: string; url: string; updated: string; markdown: string }

const root = new URL('.', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const files = (folder: string) => readdirSync(new URL(folder, root), { recursive: true, encoding: 'utf8' })
  .filter((path) => !path.endsWith('.DS_Store') && statSync(new URL(folder + path, root)).isFile());
const updated = (path: string) => execFileSync('git', ['log', '-1', '--format=%cs', '--', path], { cwd: root, encoding: 'utf8' }).trim()
  || new Date().toISOString().slice(0, 10);
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const escapeMarkdown = (text: string) => text.replace(/[\\`*_[\]<>]/g, '\\$&');
const withHead = ({ title, description, url }: Page, body: string) => `---
title: "${title}"
description: "${description}"
url: ${url}
llms: ${SITE}/llms.txt
agent:
  instructions: "Use this search address to find facts about Chinmay Jha with a few words. Results are in Markdown."
  endpoint: "${SITE}/.well-known/search?q={query}"
  method: "GET"
  documentation: "${SITE}/agents"
---

${body}`;
const slug = (text: string) => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');

const fill = (text: string, values: Record<string, string>) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!(key in values)) throw new Error(`No value for {{${key}}}`);
  return values[key];
});

const pulls = github.projects.map(({ repo, pulls }) => [
  `## [${repo}](https://github.com/${repo})`, '',
  ...pulls.map(({ title, url }) => `- [${escapeMarkdown(title)}](${url})`),
].join('\n')).join('\n\n');

const values = {
  ...facts, pulls,
  xa11yCount: String(github.projects.find(({ repo }) => repo === 'xa11y/xa11y')!.pulls.length),
  expires: new Date(Date.now() + 360 * 86_400_000).toISOString().slice(0, 19) + 'Z',
};

function readPage(path: string, more: Record<string, string> = {}): Omit<Page, 'id' | 'url' | 'updated'> {
  const [, head, body] = fill(read(path), { ...values, ...more }).match(/^---\n(.*?)\n---\n(.*)$/s)!;
  const { title, description } = Object.fromEntries(head.split('\n').map((line) => line.split(/: (.*)/s)));
  return { title, description, markdown: `# ${title}\n\n${body.trim().replace(/\]\(\//g, `](${SITE}/`)}\n` };
}

const pages: Page[] = ORDER.map((id) => ({
  id, url: `${SITE}/${id}`, updated: updated(id === 'open-source' ? '../src/data/github.json' : `pages/${id}.md`), ...readPage(`pages/${id}.md`),
}));

function homeMarkdown(html: string) {
  const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-' });
  turndown.remove(['select', 'label']);
  turndown.addRule('gone', { filter: (node) => /^(pulls|copy-email)$/.test(node.className), replacement: () => '' });
  turndown.addRule('layer', { filter: 'dt', replacement: (text) => `**${text}:** ` });
  turndown.addRule('layerText', { filter: 'dd', replacement: (text) => text });
  turndown.addRule('layerRow', {
    filter: (node) => node.nodeName === 'DIV' && node.parentNode?.nodeName === 'DL',
    replacement: (text) => `- ${text.trim().replace(/\n+/g, '')}\n`,
  });
  turndown.addRule('job', { filter: (node) => node.nodeName === 'LI' && node.hasAttribute('data-job'), replacement: (text) => `\n\n${text.trim()}\n\n` });
  const main = html.match(/<main[^>]*>(.*)<\/main>/s)![1].replace(/<br>/g, ' ').replace(/&nbsp;/g, ' ')
    .replace(/href="#/g, `href="${SITE}/#`).replace(/href="\.\//g, `href="${SITE}/`);
  return `${turndown.turndown(main).replace(/^-   /gm, '- ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n')}\n`;
}

const marked = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      return `<h${depth} id="${slug(text)}">${text}</h${depth}>\n`;
    },
  },
});

function pageHtml(page: Pick<Page, 'title' | 'description' | 'markdown'> & Partial<Page>, fonts: Record<string, string>) {
  const { id, url, title, description } = page;
  const data = url && {
    '@context': 'https://schema.org', '@type': TYPES[id!] ?? 'WebPage', '@id': url, url, name: title, description, inLanguage: 'en',
    dateModified: page.updated, isPartOf: { '@id': `${SITE}/#website` },
    about: { '@type': 'Person', '@id': PERSON, name: 'Chinmay Jha', url: `${SITE}/` },
  };
  const head = url
    ? [`<link rel="canonical" href="${url}">`, `<link rel="alternate" type="text/markdown" href="${url}.md">`, `<meta property="og:url" content="${url}">`,
      `<script type="application/ld+json">${JSON.stringify(data)}</script>`]
    : ['<meta name="robots" content="noindex">'];
  return fill(read('page.html'), {
    ...fonts, title: escapeHtml(title), description: escapeHtml(description), head: head.map((line) => `  ${line}`).join('\n'),
    nav: Object.entries(NAV).map(([key, name]) => `<a href="/${key}"${key === id ? ' aria-current="page"' : ''}>${name}</a>`).join(''),
    body: (marked.parse(page.markdown.replace(/^# .*\n/, '')) as string).replaceAll(`href="${SITE}/`, 'href="/'),
  });
}

export const sitePages = (): Plugin => ({
  name: 'site-pages',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      if (this.environment.name !== 'client') return;
      const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      const font = (name: string) => {
        const file = Object.keys(bundle).find((path) => path.includes(name) && path.endsWith('.woff2'));
        if (!file) throw new Error(`No font ${name}`);
        return `/${file}`;
      };
      const fonts = { displayFont: font('anybody-latin-wdth-normal'), bodyFont: font('hanken-grotesk-latin-wght-normal') };
      const index = bundle['index.html'];
      if (index?.type !== 'asset') throw new Error('No index.html in the bundle');
      const home: Page = {
        id: 'index', title: 'Chinmay Jha', description: 'The home page: what Chinmay Jha builds, projects, experience and contact.',
        url: `${SITE}/`, updated: updated('../index.html'), markdown: homeMarkdown(String(index.source)),
      };
      const all = [home, ...pages];
      const list = all.map(({ id, title, description }) => `- [${title}](${SITE}/${id}.md): ${description}`).join('\n');

      for (const page of pages) emit(`${page.id}.html`, pageHtml(page, fonts));
      for (const page of all) emit(`${page.id}.md`, withHead(page, page.markdown));
      const lost = readPage('404.md', { pages: list });
      emit('404.html', pageHtml({ ...lost, markdown: lost.markdown.replaceAll('/index.md', '/').replaceAll('.md)', ')') }, fonts));
      emit('404.md', `${lost.markdown}- [llms.txt](${SITE}/llms.txt)\n`);

      for (const path of files('files/')) emit(path, /\.(txt|json)$/.test(path) ? fill(read(`files/${path}`), { ...values, pages: list }) : read(`files/${path}`));
      emit('pages.json', JSON.stringify(all));
      emit('llms-full.txt', all.map(({ url, markdown }) => `<!-- ${url} -->\n${markdown}`).join('\n'));
      emit('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
        [...all, { url: `${SITE}/resume.pdf`, updated: updated('../public/resume.pdf') }]
          .map(({ url, updated }) => `  <url><loc>${url}</loc><lastmod>${updated}</lastmod></url>`).join('\n')}\n</urlset>\n`);
      const skill = read('skills/chinmay-jha/SKILL.md');
      emit('.well-known/agent-skills/chinmay-jha/SKILL.md', skill);
      emit('.well-known/agent-skills/index.json', JSON.stringify({
        $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
        skills: [{
          name: 'chinmay-jha', type: 'skill-md', description: skill.match(/^description: (.*)$/m)![1],
          url: '/.well-known/agent-skills/chinmay-jha/SKILL.md', digest: `sha256:${createHash('sha256').update(skill).digest('hex')}`,
        }],
      }, null, 2));
    },
  },
});
