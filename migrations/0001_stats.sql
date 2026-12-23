CREATE TABLE visits (
  id TEXT PRIMARY KEY,
  visitor TEXT NOT NULL,
  start INTEGER NOT NULL,
  last INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  depth INTEGER NOT NULL DEFAULT 0,
  chapter TEXT,
  own INTEGER NOT NULL DEFAULT 0,
  bot INTEGER NOT NULL DEFAULT 0,
  source TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  org TEXT,
  device TEXT,
  browser TEXT,
  os TEXT,
  info TEXT
);
CREATE INDEX visits_start ON visits (start);

CREATE TABLE events (
  visit TEXT NOT NULL,
  t INTEGER NOT NULL,
  type TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX events_visit ON events (visit);

CREATE TABLE moves (
  visit TEXT NOT NULL,
  t INTEGER NOT NULL,
  points TEXT NOT NULL
);
CREATE INDEX moves_visit ON moves (visit);

CREATE TABLE hits (
  at INTEGER NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  ref TEXT,
  agent TEXT,
  bot TEXT,
  country TEXT,
  city TEXT,
  org TEXT
);
CREATE INDEX hits_at ON hits (at);
