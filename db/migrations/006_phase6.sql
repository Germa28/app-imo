-- Phase 6 : double authentification, synchronisation iCal, ménage, prix variables, codes promo,
-- avis vérifiés, guide d'arrivée, carte, sauvegardes.

-- ---------- Double authentification (TOTP) ----------
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret_enc TEXT;          -- chiffré avec PAYMENT_ENC_KEY
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;          -- un code ne sert qu'une fois
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_recovery TEXT[] NOT NULL DEFAULT '{}'; -- codes de secours hachés
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS require_2fa_staff BOOLEAN NOT NULL DEFAULT false;

-- ---------- Synchronisation iCal (Airbnb, Booking…) ----------
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS ical_token TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '');
CREATE UNIQUE INDEX IF NOT EXISTS apartments_ical_token ON apartments (ical_token);

CREATE TABLE IF NOT EXISTS ical_feeds (
  id            SERIAL PRIMARY KEY,
  apartment_id  INT NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,                 -- « Airbnb », « Booking »…
  url           TEXT NOT NULL,
  active        BOOLEAN NOT NULL DEFAULT true,
  last_sync_at  TIMESTAMPTZ,
  last_status   TEXT,                          -- OK / ERREUR
  last_message  TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (apartment_id, url)
);

ALTER TABLE availability_blocks DROP CONSTRAINT IF EXISTS availability_blocks_reason_check;
ALTER TABLE availability_blocks ADD CONSTRAINT availability_blocks_reason_check
  CHECK (reason IN ('TRAVAUX','ENTRETIEN','USAGE_PERSONNEL','AUTRE','EXTERNE'));
ALTER TABLE availability_blocks ADD COLUMN IF NOT EXISTS feed_id INT REFERENCES ical_feeds(id) ON DELETE CASCADE;
ALTER TABLE availability_blocks ADD COLUMN IF NOT EXISTS external_uid TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS availability_blocks_feed_uid ON availability_blocks (feed_id, external_uid) WHERE feed_id IS NOT NULL;

-- Réservations importées qui tombent sur des dates déjà prises ici : signalées à l'équipe
CREATE TABLE IF NOT EXISTS ical_conflicts (
  id            SERIAL PRIMARY KEY,
  feed_id       INT NOT NULL REFERENCES ical_feeds(id) ON DELETE CASCADE,
  external_uid  TEXT NOT NULL,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  summary       TEXT,
  resolved      BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (feed_id, external_uid, start_date, end_date)
);

-- ---------- Guide d'arrivée et carte ----------
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS wifi_name TEXT;
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS wifi_password TEXT;
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS access_instructions TEXT;   -- clés, code, gardien…
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS arrival_guide TEXT;         -- numéros utiles, commerces…
ALTER TABLE properties ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6) CHECK (latitude BETWEEN -90 AND 90);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6) CHECK (longitude BETWEEN -180 AND 180);

-- ---------- Ménage entre deux séjours ----------
CREATE TABLE IF NOT EXISTS housekeeping_tasks (
  id            SERIAL PRIMARY KEY,
  apartment_id  INT NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  booking_id    INT UNIQUE REFERENCES bookings(id) ON DELETE SET NULL,  -- séjour qui se termine
  due_date      DATE NOT NULL,
  ready_by      DATE,                    -- arrivée suivante, s'il y en a une
  status        TEXT NOT NULL DEFAULT 'A_FAIRE' CHECK (status IN ('A_FAIRE','EN_COURS','TERMINEE','VERIFIEE')),
  assigned_to   INT REFERENCES users(id) ON DELETE SET NULL,
  checklist     JSONB NOT NULL DEFAULT '[]',   -- [{ "label": "...", "done": false }]
  notes         TEXT,
  issue         TEXT,                          -- problème constaté (casse, panne…)
  started_at    TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  completed_by  INT REFERENCES users(id),
  verified_by   INT REFERENCES users(id),
  created_by    INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS housekeeping_due ON housekeeping_tasks (status, due_date);

CREATE TABLE IF NOT EXISTS housekeeping_photos (
  id          SERIAL PRIMARY KEY,
  task_id     INT NOT NULL REFERENCES housekeeping_tasks(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  uploaded_by INT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS housekeeping_checklist TEXT NOT NULL DEFAULT
'Changer les draps et les serviettes
Nettoyer la salle de bain et les toilettes
Nettoyer la cuisine et vider le réfrigérateur
Passer le balai et la serpillière
Vider les poubelles
Vérifier la climatisation, l''eau chaude et le wifi
Remettre savon, papier toilette et eau
Vérifier qu''il ne manque rien (inventaire)';

-- ---------- Prix variables et codes promo ----------
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS weekend_pct INT NOT NULL DEFAULT 0 CHECK (weekend_pct BETWEEN -50 AND 100);
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS week_discount_pct INT NOT NULL DEFAULT 0 CHECK (week_discount_pct BETWEEN 0 AND 60);
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS month_discount_pct INT NOT NULL DEFAULT 0 CHECK (month_discount_pct BETWEEN 0 AND 60);

-- Périodes (fêtes, haute saison, promotions) : +x % ou −x % sur les nuits concernées
CREATE TABLE IF NOT EXISTS price_rules (
  id            SERIAL PRIMARY KEY,
  apartment_id  INT REFERENCES apartments(id) ON DELETE CASCADE,  -- vide = tous les appartements
  name          TEXT NOT NULL,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,          -- non compris
  pct           INT NOT NULL CHECK (pct BETWEEN -80 AND 300 AND pct <> 0),
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date)
);

CREATE TABLE IF NOT EXISTS promo_codes (
  id            SERIAL PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9-]{3,20}$'),
  pct           INT CHECK (pct BETWEEN 1 AND 90),
  amount        INT CHECK (amount > 0),
  valid_from    DATE,
  valid_to      DATE,
  max_uses      INT CHECK (max_uses > 0),
  used_count    INT NOT NULL DEFAULT 0,
  min_nights    INT NOT NULL DEFAULT 1,
  stays         TEXT NOT NULL DEFAULT 'TOUS' CHECK (stays IN ('TOUS','NUIT','MOIS')),
  active        BOOLEAN NOT NULL DEFAULT true,
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((pct IS NULL) <> (amount IS NULL))
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS promo_code_id INT REFERENCES promo_codes(id);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount INT NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS price_detail JSONB;

-- ---------- Avis vérifiés ----------
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS review_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_review_token ON bookings (review_token) WHERE review_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS reviews (
  id            SERIAL PRIMARY KEY,
  booking_id    INT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,  -- un avis par séjour
  apartment_id  INT NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  rating        INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  cleanliness   INT CHECK (cleanliness BETWEEN 1 AND 5),
  location      INT CHECK (location BETWEEN 1 AND 5),
  value         INT CHECK (value BETWEEN 1 AND 5),
  comment       TEXT CHECK (length(comment) <= 1500),
  author_name   TEXT NOT NULL,           -- « Aïcha D. »
  reply         TEXT,                    -- réponse publique de l'entreprise
  hidden        BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_apartment ON reviews (apartment_id) WHERE NOT hidden;

-- ---------- Sauvegardes ----------
CREATE TABLE IF NOT EXISTS backup_runs (
  id          SERIAL PRIMARY KEY,
  file        TEXT NOT NULL,
  size_bytes  BIGINT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Permissions ----------
INSERT INTO permissions (code, label) VALUES
  ('housekeeping.view', 'Voir et faire le ménage qui lui est confié'),
  ('housekeeping.manage', 'Organiser le ménage et le confier à l''équipe'),
  ('pricing.manage', 'Gérer les prix variables et les codes promo'),
  ('reviews.manage', 'Modérer les avis et y répondre')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Gestionnaire' AND p.code IN ('housekeeping.view', 'housekeeping.manage', 'pricing.manage', 'reviews.manage')
ON CONFLICT DO NOTHING;
