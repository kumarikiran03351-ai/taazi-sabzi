CREATE TABLE shop_profiles (
  subject TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  verified_phone TEXT NOT NULL DEFAULT ''
);
