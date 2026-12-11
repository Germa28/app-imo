-- Ménage demandé pendant le séjour (plusieurs possibles pour un même séjour).
ALTER TABLE housekeeping_tasks ADD COLUMN IF NOT EXISTS extra_booking_id INT REFERENCES bookings(id) ON DELETE SET NULL;
ALTER TABLE housekeeping_tasks ADD COLUMN IF NOT EXISTS booking_service_id INT REFERENCES booking_services(id) ON DELETE SET NULL;
-- service livré pendant le séjour : ménage, départ tardif…
ALTER TABLE services ADD COLUMN IF NOT EXISTS is_cleaning BOOLEAN NOT NULL DEFAULT false;
UPDATE services SET is_cleaning = true WHERE icon = 'sparkles';
