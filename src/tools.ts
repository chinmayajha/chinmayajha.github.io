interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations: object;
  execute(input: Record<string, string>): Promise<string>;
}
interface Registry { registerTool(tool: object): unknown }

const text = (path: string) => fetch(path, { headers: { accept: 'text/markdown' } }).then((response) => response.text());
const input = (name: string, description: string) => ({ type: 'object', properties: { [name]: { type: 'string', description } }, required: [name] });
const annotations = { readOnlyHint: true };

const tools: Tool[] = [
  {
    name: 'search', title: 'Search', annotations,
    description: 'Find facts about Chinmay Jha: work, projects, skills, education, articles, contact and merged pull requests.',
    inputSchema: input('query', 'Words to look for'),
    execute: ({ query }) => text(`/.well-known/search?q=${encodeURIComponent(query)}`),
  },
  {
    name: 'read_page', title: 'Read a page', annotations,
    description: 'Get a page about Chinmay Jha in Markdown.',
    inputSchema: { type: 'object', properties: { page: { type: 'string', enum: ['about', 'projects', 'open-source', 'contact'] } }, required: ['page'] },
    execute: ({ page }) => text(`/${encodeURIComponent(page)}.md`),
  },
];

export async function offerTools() {
  if (location.hostname.endsWith('.github.io')) return;
  const { toolManager } = window as { toolManager?: Registry };
  const { modelContext } = document as { modelContext?: Registry };
  for (const { description, inputSchema, ...tool } of tools) {
    try {
      if (toolManager) await toolManager.registerTool({ ...tool, naturalLanguageProperties: { description, inputSchema, outputSchema: { type: 'string' } } });
      else await modelContext?.registerTool({ ...tool, description, inputSchema });
    } catch { /* browsers differ in this new API, and the page works without it */ }
  }
}
