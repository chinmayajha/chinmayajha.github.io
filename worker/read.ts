const MAX_ROWS = 25;

export async function readOverview(db: D1Database, since: number, everyone: boolean) {
  const people = everyone ? '' : 'AND v.own = 0 AND v.bot = 0';
  const visits = `FROM visits v WHERE v.start >= ?1 ${people}`;
  const events = `FROM events e JOIN visits v ON v.id = e.visit WHERE v.start >= ?1 ${people}`;
  const count = 'count(DISTINCT v.id)';
  const top = (name: string) => `SELECT ${name} AS name, count(*) AS n ${visits} GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`;
  const field = (name: string) => `json_extract(e.data, '$.${name}')`;

  const caller = `agent || coalesce(org, '')`;
  const scanner = `${caller} IN (SELECT ${caller} FROM hits WHERE at >= ?1 AND status = 404 GROUP BY 1 HAVING count(DISTINCT path) > 2)`;

  const queries = {
    totals: `SELECT count(*) AS visits, count(DISTINCT visitor) AS visitors, avg(seen) AS seen, avg(depth) AS depth,
      sum(last > ?1 AND last > unixepoch() * 1000 - 60000) AS live,
      count(DISTINCT CASE WHEN json_extract(info, '$.before') > 0 THEN visitor END) AS again ${visits}`,
    days: `SELECT date(start / 1000, 'unixepoch', '+330 minutes') AS name, count(*) AS n ${visits} GROUP BY 1 ORDER BY 1`,
    hours: `SELECT CAST(strftime('%H', start / 1000, 'unixepoch', '+330 minutes') AS INTEGER) AS name, count(*) AS n ${visits} GROUP BY 1 ORDER BY 1`,
    sources: top('source'),
    orgs: top('org'),
    places: top(`concat_ws(', ', city, country)`),
    devices: top(`concat_ws(', ', device, os, browser)`),
    screens: top(`json_extract(info, '$.w') || ' x ' || json_extract(info, '$.h')`),
    graphics: top(`json_extract(info, '$.gpu')`),
    languages: top(`json_extract(info, '$.languages')`),
    reached: `SELECT ${field('id')} AS name, ${count} AS n ${events} AND e.type = 'chapter' GROUP BY 1`,
    reading: `SELECT ${field('id')} AS name, sum(${field('s')}) AS n, ${count} AS visits ${events} AND e.type = 'read' GROUP BY 1`,
    left: `SELECT chapter AS name, count(*) AS n ${visits} GROUP BY 1`,
    clicks: `SELECT coalesce(${field('on')}, '') AS name, count(*) AS n ${events} AND e.type = 'click' AND NOT ${field('dead')} GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    links: `SELECT ${field('href')} AS name, count(*) AS n ${events} AND e.type = 'click' AND ${field('href')} IS NOT NULL GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    dead: `SELECT ${field('on')} AS name, count(*) AS n ${events} AND e.type = 'click' AND ${field('dead')} GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    hovers: `SELECT ${field('on')} AS name, round(sum(${field('ms')}) / 1000.0) AS n ${events} AND e.type = 'hover' GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    tiles: `SELECT ${field('part')} AS name, count(*) AS n ${events} AND e.type = 'tile' GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    copied: `SELECT ${field('text')} AS name, count(*) AS n ${events} AND e.type IN ('copy', 'email') GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    typed: `SELECT group_concat(k, '') AS name, count(*) AS n FROM (SELECT v.id, ${field('k')} AS k ${events} AND e.type = 'key' ORDER BY v.start DESC, e.t) GROUP BY id LIMIT ${MAX_ROWS}`,
    errors: `SELECT ${field('text')} AS name, count(*) AS n ${events} AND e.type = 'error' GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    speed: `SELECT ${field('server')} AS server, ${field('first')} AS first, ${field('lcp')} AS lcp, ${field('slowest')} AS slowest, max(e.t)
      ${events} AND e.type = 'speed' GROUP BY v.id`,
    frames: `SELECT ${field('fps')} AS fps ${events} AND e.type = 'frames'`,
    actions: `SELECT sum(e.type = 'click' AND ${field('href')} LIKE '%.pdf') AS resume,
      sum(e.type = 'email' OR (e.type = 'click' AND ${field('href')} LIKE 'mailto:%')) AS email, sum(e.type = 'rage') AS rage ${events}`,
    files: `SELECT path AS name, count(*) AS n FROM hits WHERE at >= ?1 AND bot IS NULL AND status < 400 AND NOT ${scanner} GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    missing: `SELECT path AS name, count(*) AS n FROM hits WHERE at >= ?1 AND status = 404 AND coalesce(bot, '') != 'Other bot' AND NOT ${scanner}
      AND path NOT LIKE '%.php%' AND path NOT LIKE '%wp-%' AND path NOT LIKE '/.%'
      AND path NOT IN (SELECT path FROM hits WHERE at >= ?1 AND status < 400) GROUP BY 1 ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    bots: `SELECT CASE WHEN ${scanner} THEN 'Scanner' WHEN org LIKE 'Cloudflare%' THEN 'Other bot' ELSE bot END AS name, count(*) AS n
      FROM hits WHERE at >= ?1 GROUP BY 1 HAVING name IS NOT NULL ORDER BY n DESC LIMIT ${MAX_ROWS}`,
    recent: `SELECT id, visitor, start, last, seen, depth, chapter, own, bot, source, country, city, org, device, os, browser,
      json_extract(info, '$.before') AS before, (SELECT count(*) FROM events WHERE visit = v.id AND type IN ('click', 'tile', 'key', 'set')) AS actions
      ${visits} ORDER BY start DESC LIMIT 200`,
  };
  const names = Object.keys(queries) as (keyof typeof queries)[];
  const results = await db.batch(names.map((name) => db.prepare(queries[name]).bind(since)));
  return Object.fromEntries(names.map((name, i) => [name, results[i].results]));
}

export async function readClicks(db: D1Database, since: number, everyone: boolean) {
  const { results } = await db.prepare(`
    SELECT json_extract(e.data, '$.x') AS x, json_extract(e.data, '$.y') AS y, json_extract(e.data, '$.id') AS id,
      json_extract(v.info, '$.w') AS w, json_extract(v.info, '$.h') AS h
    FROM events e JOIN visits v ON v.id = e.visit
    WHERE v.start >= ?1 ${everyone ? '' : 'AND v.own = 0 AND v.bot = 0'} AND e.type = 'click' ORDER BY v.start DESC LIMIT 5000
  `).bind(since).all();
  return results;
}

export async function readVisit(db: D1Database, id: string) {
  const [visit, events, moves, others] = await db.batch<any>([
    db.prepare('SELECT * FROM visits WHERE id = ?').bind(id),
    db.prepare('SELECT t, type, data FROM events WHERE visit = ? ORDER BY t, rowid').bind(id),
    db.prepare('SELECT points FROM moves WHERE visit = ? ORDER BY t').bind(id),
    db.prepare('SELECT id, start FROM visits WHERE visitor = (SELECT visitor FROM visits WHERE id = ?1) AND id != ?1 ORDER BY start DESC LIMIT 20').bind(id),
  ]);
  if (!visit.results.length) return undefined;
  return {
    visit: { ...visit.results[0], info: JSON.parse(visit.results[0].info ?? '{}') },
    events: events.results.map((row) => ({ ...row, data: JSON.parse(row.data) })),
    points: moves.results.flatMap((row) => JSON.parse(row.points)),
    others: others.results,
  };
}
