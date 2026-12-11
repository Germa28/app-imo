-- Expérience « hors du commun » : photos et vidéos, services en plus, séjour en poche,
-- paiements après réservation (services, prolongation, loyers), check-in en ligne,
-- signalements, états des lieux, quartier, assistant WhatsApp.

-- ---------- Photos et vidéos ----------
ALTER TABLE apartment_photos ADD COLUMN IF NOT EXISTS room TEXT;            -- salon, chambre, cuisine…
ALTER TABLE apartment_photos ADD COLUMN IF NOT EXISTS thumb_url TEXT;       -- miniature légère pour les cartes
ALTER TABLE apartment_photos ADD COLUMN IF NOT EXISTS showcase BOOLEAN NOT NULL DEFAULT false; -- en vitrine sur l'accueil
ALTER TABLE apartment_photos ADD COLUMN IF NOT EXISTS width INT;
ALTER TABLE apartment_photos ADD COLUMN IF NOT EXISTS height INT;
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS video_poster TEXT;

-- ---------- Services en plus ----------
CREATE TABLE IF NOT EXISTS services (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  name_en     TEXT,
  description TEXT,
  description_en TEXT,
  icon        TEXT NOT NULL DEFAULT 'sparkles',
  price       INT NOT NULL CHECK (price >= 0),
  unit        TEXT NOT NULL DEFAULT 'SEJOUR' CHECK (unit IN ('SEJOUR','NUIT','PERSONNE','UNITE')),
  max_qty     INT NOT NULL DEFAULT 1,
  notice_hours INT NOT NULL DEFAULT 24,    -- délai minimum avant l'arrivée
  bookable    BOOLEAN NOT NULL DEFAULT true,  -- proposé au moment de réserver
  during_stay BOOLEAN NOT NULL DEFAULT false, -- demandable pendant le séjour (ex. ménage en plus)
  active      BOOLEAN NOT NULL DEFAULT true,
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS booking_services (
  id         SERIAL PRIMARY KEY,
  booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  service_id INT REFERENCES services(id) ON DELETE SET NULL,
  label      TEXT NOT NULL,
  qty        INT NOT NULL DEFAULT 1,
  unit_price INT NOT NULL,
  total      INT NOT NULL,
  for_date   DATE,
  done       BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS services_total INT NOT NULL DEFAULT 0;
INSERT INTO categories (name, direction) VALUES ('Services', 'REVENU') ON CONFLICT (name) DO NOTHING;

-- ---------- Paiements après la réservation (services, prolongation, loyers) ----------
CREATE TABLE IF NOT EXISTS charges (
  id             SERIAL PRIMARY KEY,
  booking_id     INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('SERVICE','PROLONGATION','LOYER')),
  label          TEXT NOT NULL,
  amount         INT NOT NULL CHECK (amount > 0),
  status         TEXT NOT NULL DEFAULT 'A_PAYER' CHECK (status IN ('A_PAYER','DECLAREE','PAYEE','ANNULEE')),
  schedule_id    INT REFERENCES rent_schedules(id) ON DELETE CASCADE,
  booking_service_id INT REFERENCES booking_services(id) ON DELETE SET NULL,
  new_end_date   DATE,                     -- prolongation : nouvelle date de départ
  due_date       DATE,
  method_id      INT REFERENCES payment_methods(id),
  proof_reference TEXT,
  proof_sent_at  TIMESTAMPTZ,
  provider_tx_id TEXT,
  payment_id     INT REFERENCES payments(id),
  paid_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS charges_one_per_schedule ON charges (schedule_id) WHERE schedule_id IS NOT NULL AND status <> 'ANNULEE';
CREATE INDEX IF NOT EXISTS charges_booking ON charges (booking_id, status);
CREATE INDEX IF NOT EXISTS charges_tx ON charges (provider_tx_id) WHERE provider_tx_id IS NOT NULL;

-- ---------- Check-in en ligne ----------
CREATE TABLE IF NOT EXISTS booking_checkins (
  booking_id      INT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
  arrival_time    TEXT,
  id_type         TEXT,
  id_doc_path     TEXT,                    -- fichier privé (jamais servi publiquement)
  guests_names    TEXT,
  contract_accepted_at TIMESTAMPTZ,
  signature_name  TEXT,
  signer_ip       TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Signalements du client → Maintenance ----------
ALTER TABLE maintenance_tasks ADD COLUMN IF NOT EXISTS booking_id INT REFERENCES bookings(id) ON DELETE SET NULL;
ALTER TABLE maintenance_tasks ADD COLUMN IF NOT EXISTS from_client BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE maintenance_tasks ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE maintenance_tasks ADD COLUMN IF NOT EXISTS urgency TEXT NOT NULL DEFAULT 'NORMALE';

-- ---------- États des lieux ----------
CREATE TABLE IF NOT EXISTS inspections (
  id          SERIAL PRIMARY KEY,
  booking_id  INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('ENTREE','SORTIE')),
  notes       TEXT,
  meters      TEXT,                        -- relevés compteurs
  keys_count  INT,
  done_by     INT REFERENCES users(id),
  done_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  client_signed_at TIMESTAMPTZ,
  client_signature TEXT,
  client_comment TEXT,
  UNIQUE (booking_id, kind)
);
CREATE TABLE IF NOT EXISTS inspection_photos (
  id            SERIAL PRIMARY KEY,
  inspection_id INT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
  url           TEXT NOT NULL,
  room          TEXT,
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Quartier ----------
CREATE TABLE IF NOT EXISTS places (
  id           SERIAL PRIMARY KEY,
  property_id  INT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'AUTRE',
  walk_minutes INT,
  drive_minutes INT,
  note         TEXT,
  note_en      TEXT,
  sort_order   INT NOT NULL DEFAULT 0
);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS airport_minutes INT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS area_intro TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS area_intro_en TEXT;

-- ---------- Séjour en poche ----------
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS useful_numbers TEXT;   -- « Gardien : +229… » une ligne par numéro
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS emergency_numbers TEXT;

-- ---------- Assistant WhatsApp (n8n) ----------
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS assistant_token_hash TEXT;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS assistant_token_hint TEXT;

-- permissions
INSERT INTO permissions (code, label) VALUES
  ('media.manage', 'Gérer les photos et vidéos'),
  ('services.manage', 'Gérer les services en plus')
ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r, permissions p
  WHERE r.name = 'Gestionnaire' AND p.code IN ('media.manage','services.manage')
ON CONFLICT DO NOTHING;
