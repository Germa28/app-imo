-- Design « boutique-hôtel » : police au choix, nouvelle palette par défaut (indigo profond + or).
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS font_pair TEXT NOT NULL DEFAULT 'couture';
ALTER TABLE company_settings ALTER COLUMN brand_color SET DEFAULT '#262A7A';
ALTER TABLE company_settings ALTER COLUMN accent_color SET DEFAULT '#E2A33B';
-- une base qui avait encore l'ancienne palette par défaut passe à la nouvelle
UPDATE company_settings SET brand_color = '#262A7A', accent_color = '#E2A33B'
 WHERE brand_color = '#3B3FB5' AND accent_color = '#EE7B45';
