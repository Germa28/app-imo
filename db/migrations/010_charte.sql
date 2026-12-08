-- Charte v2 : nouvelle police par défaut (Plus Jakarta Sans) et une « ambiance » (fond du site).
ALTER TABLE company_settings ALTER COLUMN font_pair SET DEFAULT 'jakarta';
UPDATE company_settings SET font_pair = 'jakarta' WHERE font_pair = 'couture';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS ambiance TEXT NOT NULL DEFAULT 'lumiere';
