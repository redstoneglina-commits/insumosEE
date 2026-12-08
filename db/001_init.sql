CREATE TABLE IF NOT EXISTS technicians (
  id text PRIMARY KEY,
  name text NOT NULL,
  registration text NOT NULL UNIQUE,
  shift text NOT NULL CHECK (shift IN ('MORNING','NIGHT')),
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  technician_id text REFERENCES technicians(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('TECHNICIAN','MANAGEMENT')),
  display_name text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_exp_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS supply_categories (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS supplies (
  id text PRIMARY KEY,
  name text NOT NULL,
  technical_name text,
  description text,
  unit text NOT NULL DEFAULT 'unidade',
  category_id text REFERENCES supply_categories(id) ON DELETE SET NULL,
  standard text,
  clause text,
  reference_status text NOT NULL DEFAULT 'A VALIDAR',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplies_name_idx ON supplies(name);
CREATE TABLE IF NOT EXISTS supply_requests (
  id text PRIMARY KEY,
  protocol text NOT NULL UNIQUE,
  technician_id text NOT NULL REFERENCES technicians(id),
  status text NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED','IN_PROGRESS','WAITING_PURCHASE','PURCHASED','READY_FOR_PICKUP','DELIVERED','REJECTED')),
  priority text NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW','NORMAL','HIGH','URGENT')),
  justification text NOT NULL,
  needed_by date,
  management_note text,
  estimated_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS requests_status_created_idx ON supply_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS requests_technician_created_idx ON supply_requests(technician_id,created_at DESC);
CREATE TABLE IF NOT EXISTS request_items (
  id text PRIMARY KEY,
  request_id text NOT NULL REFERENCES supply_requests(id) ON DELETE CASCADE,
  supply_id text REFERENCES supplies(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  specification text,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL,
  is_custom boolean NOT NULL DEFAULT false,
  add_to_catalog boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS request_history (
  id text PRIMARY KEY,
  request_id text NOT NULL REFERENCES supply_requests(id) ON DELETE CASCADE,
  status text NOT NULL,
  note text,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS request_history_request_created_idx ON request_history(request_id,created_at);
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
