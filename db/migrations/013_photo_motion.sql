-- Défilement automatique des photos sur le site (accueil, cartes, fiche). Désactivable dans la charte.
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS photo_motion BOOLEAN NOT NULL DEFAULT TRUE;
