-- Migration 008: homestays and hotels. A new 'stay' booking model where a
-- listing is a property with one or more room types, each with its own
-- nightly price and room count (same idea as bike_models: several priced
-- options under one listing). Capacity is derived from listing_bookings the
-- same way as every other model, but nights use checkout-exclusive semantics
-- ([start_date, end_date) ) so a room freed at checkout can be re-booked the
-- same night, unlike a rental day which blocks its whole end_date.
--
-- Idempotent, and already reflected in db/init/01-schema.sql so it is a
-- harmless no-op on a fresh install. No PG enums (TEXT + CHECK) so values
-- can change in a plain transactional migration.

ALTER TABLE adventure_categories DROP CONSTRAINT IF EXISTS adventure_categories_booking_model_check;
ALTER TABLE adventure_categories ADD CONSTRAINT adventure_categories_booking_model_check
  CHECK (booking_model IN ('rental_day', 'session', 'departure', 'route_trip', 'stay', 'enquiry'));

INSERT INTO adventure_categories (slug, name, icon, sort_order, booking_model) VALUES
  ('homestay', 'Homestays', 'bed',   7, 'stay'),
  ('hotel',    'Hotels',    'hotel', 8, 'stay')
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE adventure_listings DROP CONSTRAINT IF EXISTS adventure_listings_pricing_type_check;
ALTER TABLE adventure_listings ADD CONSTRAINT adventure_listings_pricing_type_check
  CHECK (pricing_type IN ('per_person', 'per_group', 'per_vehicle', 'per_unit_day', 'per_night'));

-- ---------------------------------------------------------------------------
-- Property-level stay details. unitPrice on adventure_listings holds the
-- "from" price (lowest room type), computed at save time, same as every
-- other model's single price column.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS listing_stay_details (
  listing_id         INTEGER  PRIMARY KEY REFERENCES adventure_listings(id) ON DELETE CASCADE,
  star_rating        SMALLINT CHECK (star_rating BETWEEN 1 AND 5),
  check_in_time      TIME     NOT NULL DEFAULT '12:00',
  check_out_time     TIME     NOT NULL DEFAULT '11:00',
  min_nights         INTEGER  NOT NULL DEFAULT 1 CHECK (min_nights >= 1),
  meal_plan          TEXT     NOT NULL DEFAULT 'none'
                     CHECK (meal_plan IN ('none', 'breakfast', 'breakfast_dinner', 'all_meals')),
  extra_person_charge INTEGER CHECK (extra_person_charge IS NULL OR extra_person_charge >= 0),
  pet_friendly       BOOLEAN  NOT NULL DEFAULT FALSE,
  parking_available  BOOLEAN  NOT NULL DEFAULT FALSE,
  amenities          TEXT[]   NOT NULL DEFAULT '{}'
);

-- Room types: the real inventory. Several per listing, each independently
-- priced and counted — identified by name within a listing (like bike_models'
-- "name" per company, but scoped to one property).
CREATE TABLE IF NOT EXISTS listing_room_types (
  id               SERIAL      PRIMARY KEY,
  listing_id       INTEGER     NOT NULL REFERENCES adventure_listings(id) ON DELETE CASCADE,
  name             TEXT        NOT NULL,
  bed_type         TEXT,
  max_occupancy    INTEGER     NOT NULL CHECK (max_occupancy >= 1),
  price_per_night  INTEGER     NOT NULL CHECK (price_per_night >= 1),
  rooms_total      INTEGER     NOT NULL CHECK (rooms_total >= 1),
  extra_bed_price  INTEGER     CHECK (extra_bed_price IS NULL OR extra_bed_price >= 0),
  size_sqft        INTEGER     CHECK (size_sqft IS NULL OR size_sqft >= 1),
  amenities        TEXT[]      NOT NULL DEFAULT '{}',
  sort_order       INTEGER     NOT NULL DEFAULT 0,
  is_active        BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, name)
);
CREATE INDEX IF NOT EXISTS idx_listing_room_types_listing ON listing_room_types(listing_id);

-- ---------------------------------------------------------------------------
-- Bookings: which room type, and how many guests (quantity is rooms, same
-- column other models use for units/seats). start_date/end_date are already
-- generic DATE columns — here they're check-in/check-out.
-- ---------------------------------------------------------------------------
ALTER TABLE listing_bookings ADD COLUMN IF NOT EXISTS room_type_id INTEGER REFERENCES listing_room_types(id) ON DELETE RESTRICT;
ALTER TABLE listing_bookings ADD COLUMN IF NOT EXISTS guests_count INTEGER CHECK (guests_count IS NULL OR guests_count >= 1);
CREATE INDEX IF NOT EXISTS idx_listing_bookings_room_type ON listing_bookings(room_type_id, start_date, end_date) WHERE room_type_id IS NOT NULL;

-- Blackouts already close a whole listing for any booking model (maintenance,
-- off-season); a stay listing only supports full closure, not a partial
-- per-room block, so the app layer refuses units_blocked for 'stay' — no
-- schema change needed here.
