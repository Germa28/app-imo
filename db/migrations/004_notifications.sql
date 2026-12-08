-- Phase 4 : notifications (comme RILS) — cloche dans l'interface + e-mails + WhatsApp/SMS.

-- Notifications affichées dans l'interface. Chaque ligne appartient à UNE personne :
-- un client OU un membre de l'équipe (jamais partagée → aucune fuite entre comptes).
CREATE TABLE IF NOT EXISTS notifications (
  id         BIGSERIAL PRIMARY KEY,
  client_id  INT REFERENCES clients(id) ON DELETE CASCADE,
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  booking_id INT REFERENCES bookings(id) ON DELETE SET NULL,
  urgent     BOOLEAN NOT NULL DEFAULT false,
  dedupe_key TEXT,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((client_id IS NULL) <> (user_id IS NULL))
);
CREATE INDEX IF NOT EXISTS notifications_client ON notifications (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications (user_id, created_at DESC);
-- un même rappel n'est jamais créé deux fois pour la même personne
CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedupe
  ON notifications (dedupe_key, (COALESCE(client_id, 0)), (COALESCE(user_id, 0))) WHERE dedupe_key IS NOT NULL;

-- File d'envoi (e-mail, WhatsApp) : envoi asynchrone, reprises automatiques, aucun doublon.
CREATE TABLE IF NOT EXISTS outbox (
  id              BIGSERIAL PRIMARY KEY,
  channel         TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  to_address      TEXT NOT NULL,
  subject         TEXT,
  body_text       TEXT NOT NULL,
  body_html       TEXT,
  kind            TEXT NOT NULL,
  booking_id      INT REFERENCES bookings(id) ON DELETE SET NULL,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts        INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error      TEXT,
  provider_id     TEXT,
  dedupe_key      TEXT UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS outbox_pending ON outbox (next_attempt_at) WHERE status = 'pending';

-- Préférences
ALTER TABLE clients ADD COLUMN IF NOT EXISTS notify_email BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS notify_whatsapp BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_email BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS alert_whatsapp TEXT;      -- numéro qui reçoit les alertes urgentes
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS notify_clients BOOLEAN NOT NULL DEFAULT true;

-- Une réservation expirée peut encore être validée si le client a payé en retard
-- (le statut EXPIREE est désormais posé par le planificateur).
