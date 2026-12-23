import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const gh = (...args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }));

const user = 'chinmayajha';
const search = gh(
  `search/issues?q=author:${user}+type:pr+is:merged+-user:mozarkai+-user:${user}&per_page=100`,
);
if (search.total_count > search.items.length) throw new Error('More than 100 pull requests: add paging');

const pulls = search.items
  .map((item) => ({
    repo: item.repository_url.replace('https://api.github.com/repos/', ''),
    title: item.title.replace(/\s*\[CLAUDE\]\s*$/, '').trim(),
    url: item.html_url,
    date: item.closed_at.slice(0, 10),
  }))
  .filter((pull) => !/awesome/i.test(pull.repo) && pull.title.length > 2);

const byRepo = Object.groupBy(pulls, (pull) => pull.repo);
const projects = Object.entries(byRepo)
  .map(([repo, items]) => ({ repo, pulls: items.sort((a, b) => b.date.localeCompare(a.date)) }))
  .sort((a, b) => b.pulls.length - a.pulls.length || a.repo.localeCompare(b.repo));

const optics = gh('repos/mozarkai/optics-framework');
const opticsPulls = gh(
  `search/issues?q=repo:mozarkai/optics-framework+author:${user}+type:pr+is:merged&per_page=1`,
).total_count;

const data = { stars: optics.stargazers_count, opticsPulls, pullCount: pulls.length, projects };
writeFileSync(new URL('../src/data/github.json', import.meta.url), JSON.stringify(data, null, 2) + '\n');
console.log(`${data.stars} stars, ${opticsPulls} Optics pulls, ${pulls.length} upstream pulls in ${projects.length} projects`);
