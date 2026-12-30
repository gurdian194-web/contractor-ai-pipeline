export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  source TEXT NOT NULL,
  stage TEXT NOT NULL,
  score TEXT,
  score_points INTEGER,
  score_rationale TEXT,
  project_type TEXT,
  scope TEXT,
  budget_range TEXT,
  timeline TEXT,
  city TEXT,
  zip TEXT,
  homeowner INTEGER,
  estimated_value_cents INTEGER NOT NULL DEFAULT 0,
  booking_url TEXT,
  last_inbound_at TEXT,
  last_outbound_at TEXT,
  followup_stopped INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  chat_token TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  direction TEXT NOT NULL,
  channel TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS estimates (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  number TEXT NOT NULL,
  payload TEXT NOT NULL,
  total_cents INTEGER NOT NULL,
  pdf_base64 TEXT,
  emailed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS followups (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  step INTEGER NOT NULL,
  due_at TEXT NOT NULL,
  sent_at TEXT,
  status TEXT NOT NULL,
  body TEXT
);

CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY,
  lead_id TEXT,
  kind TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_log (
  id TEXT PRIMARY KEY,
  to_addr TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  provider TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS price_items (
  id TEXT PRIMARY KEY,
  project_type TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  waste_pct REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id, created_at);
CREATE INDEX IF NOT EXISTS idx_followups_due ON followups(status, due_at);
CREATE INDEX IF NOT EXISTS idx_estimates_lead ON estimates(lead_id);
`;
