-- Draft only. events, visitors, consents and attendance now live in migrations/0003_connection.sql; copy the rest into later migrations once reviewed.
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  qr_expires_at TEXT NOT NULL
);

CREATE TABLE visitors (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT,
  phone_e164 TEXT,
  email TEXT,
  area TEXT,
  life_stage TEXT,
  hoping_to_find TEXT,
  source TEXT NOT NULL CHECK (source IN ('qr_connect', 'volunteer_scan', 'manual')),
  first_event_id TEXT REFERENCES events(id),
  vcard TEXT NOT NULL,
  crm_id TEXT,
  crm_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (crm_sync_status IN ('pending', 'synced', 'failed', 'skipped')),
  crm_sync_attempts INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX visitors_phone ON visitors(phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE UNIQUE INDEX visitors_email ON visitors(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE consents (
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('store', 'contact', 'push')),
  granted INTEGER NOT NULL CHECK (granted IN (0, 1)),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (visitor_id, kind)
);

CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  area TEXT,
  life_stage TEXT,
  meets TEXT
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES groups(id),
  reasons_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'rejected')),
  decided_by TEXT,
  decided_at TEXT
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email', 'push')),
  ai_draft TEXT NOT NULL,
  final_text TEXT,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'rejected', 'sent')),
  decided_by TEXT,
  sent_at TEXT
);

CREATE TABLE follow_ups (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  assignee TEXT NOT NULL,
  due_at TEXT NOT NULL,
  done_at TEXT
);

CREATE TABLE attendance (
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES events(id),
  PRIMARY KEY (visitor_id, event_id)
);

CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('visitor', 'volunteer')),
  owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
