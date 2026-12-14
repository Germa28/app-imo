-- Charte « Horizon » (refonte éditoriale, déc. 2026) : vert forêt, bronze champagne, fond ivoire, Cormorant Garamond + Manrope.
-- Aucune colonne ajoutée : seules les valeurs de la charte changent. Elles restent modifiables dans Paramètres → Identité visuelle.
ALTER TABLE company_settings ALTER COLUMN brand_color SET DEFAULT '#172B26';
ALTER TABLE company_settings ALTER COLUMN accent_color SET DEFAULT '#B99A70';
ALTER TABLE company_settings ALTER COLUMN font_pair SET DEFAULT 'horizon';
ALTER TABLE company_settings ALTER COLUMN ambiance SET DEFAULT 'ivoire';
UPDATE company_settings SET brand_color = '#172B26', accent_color = '#B99A70', font_pair = 'horizon', ambiance = 'ivoire' WHERE id = 1;
