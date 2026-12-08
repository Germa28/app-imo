-- Application de gestion immobilière — une seule entreprise, un seul propriétaire.
-- Aucune table « propriétaires » : chaque appartement appartient à l'entreprise.
-- Montants en FCFA, entiers.

BEGIN;

-- ---------- Entreprise ----------
CREATE TABLE IF NOT EXISTS company_settings (
  id             INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name           TEXT NOT NULL,
  tagline        TEXT,
  phone          TEXT,
  whatsapp       TEXT,            -- format international sans +, ex. 22901XXXXXXXX
  email          TEXT,
  address        TEXT,
  currency       TEXT NOT NULL DEFAULT 'FCFA',
  hold_hours     INT  NOT NULL DEFAULT 24,   -- blocage d'une réservation non payée
  payment_note   TEXT,
  allocation_key TEXT NOT NULL DEFAULT 'AUCUNE' CHECK (allocation_key IN ('AUCUNE','EGALE','CA','SURFACE')),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_methods (
  id           SERIAL PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('MOBILE_MONEY','VIREMENT','ESPECES','AUTRE')),
  label        TEXT NOT NULL,
  account_name TEXT,
  number       TEXT,
  instructions TEXT,
  active       BOOLEAN NOT NULL DEFAULT true,
  sort_order   INT NOT NULL DEFAULT 0
);

-- ---------- Patrimoine ----------
CREATE TABLE IF NOT EXISTS properties (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  type         TEXT NOT NULL DEFAULT 'RESIDENCE' CHECK (type IN ('RESIDENCE','IMMEUBLE','VILLA')),
  address      TEXT,
  city         TEXT NOT NULL DEFAULT 'Cotonou',
  neighborhood TEXT,
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS buildings (
  id          SERIAL PRIMARY KEY,
  property_id INT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  floors      INT
);

CREATE TABLE IF NOT EXISTS apartments (
  id               SERIAL PRIMARY KEY,
  building_id      INT NOT NULL REFERENCES buildings(id),
  slug             TEXT NOT NULL UNIQUE,
  code             TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  type             TEXT NOT NULL,          -- Studio, F2, F3…
  summary          TEXT,
  description      TEXT,
  surface          INT,
  bedrooms         INT NOT NULL DEFAULT 1,
  bathrooms        INT NOT NULL DEFAULT 1,
  capacity         INT NOT NULL DEFAULT 2,
  floor            INT,
  status           TEXT NOT NULL DEFAULT 'DISPONIBLE' CHECK (status IN ('DISPONIBLE','EN_TRAVAUX','HORS_SERVICE')),
  published        BOOLEAN NOT NULL DEFAULT true,
  nightly_price    INT,                    -- court séjour
  monthly_price    INT,                    -- moyenne et longue durée
  cleaning_fee     INT NOT NULL DEFAULT 0,
  deposit          INT NOT NULL DEFAULT 0, -- caution
  advance_months   INT NOT NULL DEFAULT 1, -- mois payés d'avance à l'entrée
  min_nights       INT NOT NULL DEFAULT 1,
  allow_short      BOOLEAN NOT NULL DEFAULT true,
  allow_monthly    BOOLEAN NOT NULL DEFAULT true,
  acquisition_cost INT,                    -- pour la rentabilité sur investissement
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS apartment_photos (
  id           SERIAL PRIMARY KEY,
  apartment_id INT NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  url          TEXT NOT NULL,
  caption      TEXT,
  sort_order   INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS amenities (
  id           SERIAL PRIMARY KEY,
  apartment_id INT NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  label        TEXT NOT NULL
);

-- ---------- Accès ----------
CREATE TABLE IF NOT EXISTS roles (
  id       SERIAL PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  is_owner BOOLEAN NOT NULL DEFAULT false   -- rôle du propriétaire, verrouillé
);

CREATE TABLE IF NOT EXISTS permissions (
  id    SERIAL PRIMARY KEY,
  code  TEXT NOT NULL UNIQUE,               -- module.action
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id       INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role_id       INT NOT NULL REFERENCES roles(id),
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Commercial ----------
CREATE TABLE IF NOT EXISTS clients (
  id          SERIAL PRIMARY KEY,
  full_name   TEXT NOT NULL,
  phone       TEXT NOT NULL,
  email       TEXT,
  id_document TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id                SERIAL PRIMARY KEY,
  reference         TEXT NOT NULL UNIQUE,
  apartment_id      INT NOT NULL REFERENCES apartments(id),
  client_id         INT NOT NULL REFERENCES clients(id),
  stay_type         TEXT NOT NULL CHECK (stay_type IN ('COURT','MOYEN','LONG')),
  start_date        DATE NOT NULL,
  end_date          DATE NOT NULL,           -- jour de départ (non compris)
  nights            INT,
  months            INT,
  guests            INT NOT NULL DEFAULT 1,
  unit_price        INT NOT NULL,
  subtotal          INT NOT NULL,
  cleaning_fee      INT NOT NULL DEFAULT 0,
  deposit           INT NOT NULL DEFAULT 0,
  total             INT NOT NULL,            -- séjour + frais + caution
  due_now           INT NOT NULL,            -- à payer pour confirmer
  status            TEXT NOT NULL DEFAULT 'EN_ATTENTE_PAIEMENT'
                    CHECK (status IN ('EN_ATTENTE_PAIEMENT','CONFIRMEE','TERMINEE','ANNULEE','EXPIREE')),
  source            TEXT NOT NULL DEFAULT 'site',
  message           TEXT,
  payment_method_id INT REFERENCES payment_methods(id),
  deposit_status    TEXT NOT NULL DEFAULT 'AUCUNE' CHECK (deposit_status IN ('AUCUNE','DETENUE','RESTITUEE')),
  proof_reference   TEXT,
  proof_sent_at     TIMESTAMPTZ,
  expires_at        TIMESTAMPTZ,
  created_by        INT REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date)
);
CREATE INDEX IF NOT EXISTS bookings_apartment_dates ON bookings (apartment_id, start_date, end_date);

CREATE TABLE IF NOT EXISTS rent_schedules (
  id         SERIAL PRIMARY KEY,
  booking_id INT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  due_date   DATE NOT NULL,
  amount     INT NOT NULL,
  label      TEXT NOT NULL,
  paid       BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS payments (
  id             SERIAL PRIMARY KEY,
  booking_id     INT NOT NULL REFERENCES bookings(id),
  schedule_id    INT REFERENCES rent_schedules(id),
  amount         INT NOT NULL,
  method         TEXT NOT NULL,
  reference      TEXT,
  paid_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by    INT REFERENCES users(id)
);

-- ---------- Finance : un seul grand livre ----------
CREATE TABLE IF NOT EXISTS categories (
  id        SERIAL PRIMARY KEY,
  name      TEXT NOT NULL UNIQUE,
  direction TEXT NOT NULL CHECK (direction IN ('REVENU','DEPENSE'))
);

CREATE TABLE IF NOT EXISTS maintenance_tasks (
  id           SERIAL PRIMARY KEY,
  apartment_id INT NOT NULL REFERENCES apartments(id),
  assigned_to  INT REFERENCES users(id),
  description  TEXT NOT NULL,
  cost         INT NOT NULL DEFAULT 0,
  done         BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transactions (
  id             SERIAL PRIMARY KEY,
  direction      TEXT NOT NULL CHECK (direction IN ('REVENU','DEPENSE')),
  category_id    INT NOT NULL REFERENCES categories(id),
  amount         INT NOT NULL CHECK (amount >= 0),
  date           DATE NOT NULL,
  label          TEXT NOT NULL,
  apartment_id   INT REFERENCES apartments(id),      -- NULL = charge générale
  payment_id     INT REFERENCES payments(id),
  maintenance_id INT UNIQUE REFERENCES maintenance_tasks(id),
  created_by     INT REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transactions_date ON transactions (date);
CREATE INDEX IF NOT EXISTS transactions_payment ON transactions (payment_id);
CREATE INDEX IF NOT EXISTS transactions_apartment_date ON transactions (apartment_id, date);

CREATE TABLE IF NOT EXISTS activity_log (
  id         SERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id),
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  INT,
  details    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;
