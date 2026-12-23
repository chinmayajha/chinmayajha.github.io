import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { pullCount, projects } = JSON.parse(
  readFileSync(new URL('./src/data/github.json', import.meta.url), 'utf8'),
);
const facts: Record<string, number> = { pullCount, projectCount: projects.length };

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
  plugins: [{
    name: 'github-facts',
    transformIndexHtml: (html) => html.replace(/\{\{(\w+)\}\}/g, (_, key) => String(facts[key])),
  }],
});
