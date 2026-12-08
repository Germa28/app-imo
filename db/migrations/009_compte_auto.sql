-- Compte client créé automatiquement quand un paiement est validé : lien d'activation (choix du mot de passe).
ALTER TABLE clients ADD COLUMN IF NOT EXISTS setup_token_hash TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS setup_expires_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS clients_setup_token ON clients (setup_token_hash) WHERE setup_token_hash IS NOT NULL;
