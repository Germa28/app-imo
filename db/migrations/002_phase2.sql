-- Phase 2 : disponibilités, sécurité, employés, maintenance, paiement en ligne.

-- ---------- Garantie anti-chevauchement au niveau de la base ----------
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Deux réservations confirmées ne peuvent JAMAIS se chevaucher sur un même appartement,
-- même en cas de bug applicatif ou de double clic.
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_no_overlap;
ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (apartment_id WITH =, daterange(start_date, end_date) WITH &&)
  WHERE (status = 'CONFIRMEE');

-- Dates bloquées par le propriétaire (travaux, usage personnel, entretien…)
CREATE TABLE IF NOT EXISTS availability_blocks (
  id           SERIAL PRIMARY KEY,
  apartment_id INT NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,                 -- non compris
  reason       TEXT NOT NULL DEFAULT 'AUTRE' CHECK (reason IN ('TRAVAUX','ENTRETIEN','USAGE_PERSONNEL','AUTRE')),
  note         TEXT,
  created_by   INT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date),
  EXCLUDE USING gist (apartment_id WITH =, daterange(start_date, end_date) WITH &&)
);

-- ---------- Biens ----------
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS checkin_time TEXT DEFAULT '14:00';
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS checkout_time TEXT DEFAULT '11:00';
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS house_rules TEXT;

ALTER TABLE maintenance_tasks ADD COLUMN IF NOT EXISTS planned_date DATE;
ALTER TABLE maintenance_tasks ADD COLUMN IF NOT EXISTS done_at TIMESTAMPTZ;
ALTER TABLE maintenance_tasks ADD COLUMN IF NOT EXISTS block_id INT REFERENCES availability_blocks(id) ON DELETE SET NULL;

-- ---------- Sécurité ----------
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INT NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS login_attempts (
  id         BIGSERIAL PRIMARY KEY,
  email      TEXT NOT NULL,
  ip         TEXT,
  success    BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_email ON login_attempts (lower(email), created_at);
CREATE INDEX IF NOT EXISTS login_attempts_ip ON login_attempts (ip, created_at);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS client_ip TEXT;
CREATE INDEX IF NOT EXISTS bookings_client_ip ON bookings (client_ip, created_at);

-- ---------- Paiement en ligne (désactivé par défaut) ----------
CREATE TABLE IF NOT EXISTS payment_gateway (
  id                 INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  provider           TEXT NOT NULL DEFAULT 'FEDAPAY' CHECK (provider IN ('FEDAPAY')),
  environment        TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','live')),
  enabled            BOOLEAN NOT NULL DEFAULT false,
  secret_key_enc     TEXT,      -- chiffré (AES-256-GCM) avec PAYMENT_ENC_KEY
  webhook_secret_enc TEXT,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO payment_gateway (id) VALUES (1) ON CONFLICT DO NOTHING;

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_tx_id TEXT;
CREATE INDEX IF NOT EXISTS bookings_provider_tx ON bookings (provider_tx_id);

-- Un même paiement du prestataire n'est jamais enregistré deux fois
ALTER TABLE payments ADD COLUMN IF NOT EXISTS provider_tx_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_tx_unique ON payments (provider_tx_id) WHERE provider_tx_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS gateway_events (
  id          BIGSERIAL PRIMARY KEY,
  provider    TEXT NOT NULL,
  event_name  TEXT,
  tx_id       TEXT,
  verified    BOOLEAN NOT NULL,
  outcome     TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Nouvelles permissions ----------
INSERT INTO permissions (code, label) VALUES
  ('availability.manage', 'Bloquer et débloquer des dates'),
  ('maintenance.manage', 'Gérer la maintenance'),
  ('logs.view', 'Voir le journal d''activité')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Gestionnaire' AND p.code IN ('availability.manage', 'maintenance.manage')
ON CONFLICT DO NOTHING;

INSERT INTO categories (name, direction) VALUES ('Entretien et réparations', 'DEPENSE') ON CONFLICT (name) DO NOTHING;
