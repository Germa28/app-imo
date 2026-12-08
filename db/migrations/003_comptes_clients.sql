-- Phase 3 : comptes clients.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS session_version INT NOT NULL DEFAULT 1;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS account_created_at TIMESTAMPTZ;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS signup_ip TEXT;

-- Un seul compte par adresse e-mail
CREATE UNIQUE INDEX IF NOT EXISTS clients_account_email ON clients (lower(email)) WHERE password_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS bookings_client ON bookings (client_id);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_by_client BOOLEAN NOT NULL DEFAULT false;

-- Photo d'accueil du site, choisie par le propriétaire
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS hero_photo_id INT REFERENCES apartment_photos(id) ON DELETE SET NULL;
