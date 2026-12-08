-- Version anglaise (facultative) des textes de l'appartement ; à défaut, le texte français est affiché.
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS summary_en TEXT;
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS description_en TEXT;
ALTER TABLE apartments ADD COLUMN IF NOT EXISTS house_rules_en TEXT;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS tagline_en TEXT;
