-- Charte « Horizon » noir & or (déc. 2026) : le vert forêt est retiré de la palette.
-- Aucune colonne ajoutée : seules les valeurs de la charte changent. Elles restent modifiables dans Paramètres → Identité visuelle.
ALTER TABLE company_settings ALTER COLUMN brand_color SET DEFAULT '#0B0D0C';
ALTER TABLE company_settings ALTER COLUMN accent_color SET DEFAULT '#C9A45C';
UPDATE company_settings SET brand_color = '#0B0D0C', accent_color = '#C9A45C' WHERE id = 1;
