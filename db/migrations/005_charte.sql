-- Charte de couleurs réglable (en attendant les couleurs officielles de l'entreprise)
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS brand_color TEXT NOT NULL DEFAULT '#3B3FB5'
  CHECK (brand_color ~ '^#[0-9a-fA-F]{6}$');
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT '#EE7B45'
  CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$');
