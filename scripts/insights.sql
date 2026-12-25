-- Private operator views. Timestamps are UTC. No reader route exists on the site.
CREATE TABLE IF NOT EXISTS analytics_daily (
  day TEXT NOT NULL, event TEXT NOT NULL, reason TEXT NOT NULL, count INTEGER NOT NULL,
  PRIMARY KEY(day,event,reason)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('contact','bug','feedback')),
  message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 3000),
  email TEXT CHECK(length(email) <= 254)
);
CREATE INDEX IF NOT EXISTS feedback_time ON feedback(ts);
CREATE TABLE IF NOT EXISTS feedback_limits (
  bucket TEXT PRIMARY KEY, expires INTEGER NOT NULL, count INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS feedback_expiry ON feedback_limits(expires);
CREATE TABLE IF NOT EXISTS visitors (
  id TEXT PRIMARY KEY, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS recent ON visitors(last_seen);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, visitor TEXT NOT NULL,
  release TEXT NOT NULL, event TEXT NOT NULL, reason TEXT NOT NULL,
  detail TEXT NOT NULL CHECK(json_valid(detail))
);
CREATE INDEX IF NOT EXISTS timeline ON events(ts);
CREATE INDEX IF NOT EXISTS by_visitor ON events(visitor);
CREATE VIEW IF NOT EXISTS overview AS
SELECT count(*) AS browsers_30d,
  count(*) FILTER (WHERE last_seen > unixepoch()-300) AS active_5m,
  count(*) FILTER (WHERE last_seen > unixepoch()-86400) AS browsers_24h,
  count(*) FILTER (WHERE first_seen > unixepoch()-86400) AS new_24h
FROM visitors WHERE last_seen > unixepoch()-2592000;
CREATE VIEW IF NOT EXISTS daily AS
SELECT date(ts,'unixepoch') AS day, count(DISTINCT visitor) AS browsers,
  sum(event='visit') AS opens, sum(event='project') AS projects,
  sum(event='built') AS builds, sum(event='build') AS failures,
  round(avg(CASE WHEN event='built' THEN json_extract(detail,'$.ms') END)) AS avg_build_ms,
  sum(reason!='ok') AS errors
FROM events WHERE ts > unixepoch()-2592000 GROUP BY day ORDER BY day DESC;
CREATE VIEW IF NOT EXISTS issues AS
SELECT datetime(ts,'unixepoch') AS time, release, event, reason,
  json_extract(detail,'$.browser') AS browser, json_extract(detail,'$.os') AS os,
  json_extract(detail,'$.engine') AS engine, json_extract(detail,'$.count') AS files,
  json_extract(detail,'$.bytes') AS bytes, detail
FROM events WHERE reason!='ok' AND ts > unixepoch()-2592000 ORDER BY ts DESC;
-- Aggregates have no identifiers. Re-enrollment after expiry counts as a new opt-in.
CREATE TABLE IF NOT EXISTS totals (
  id INTEGER PRIMARY KEY CHECK(id=1), enrollments INTEGER NOT NULL, visits INTEGER NOT NULL,
  builds INTEGER NOT NULL, errors INTEGER NOT NULL
);
INSERT OR IGNORE INTO totals VALUES(1,0,0,0,0);
CREATE TRIGGER IF NOT EXISTS tally_enrollments AFTER INSERT ON visitors BEGIN
  UPDATE totals SET enrollments=enrollments+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tally_events AFTER INSERT ON events WHEN NEW.event IN ('built','visit') OR (NEW.reason!='ok' AND NEW.event!='report') BEGIN
  UPDATE totals SET visits=visits+(NEW.event='visit'), builds=builds+(NEW.event='built'),
    errors=errors+(NEW.reason!='ok') WHERE id=1;
END;
