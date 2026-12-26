ALTER TABLE shop_profiles ADD COLUMN language TEXT CHECK(language IN ('hi','en'));
--> statement-breakpoint
CREATE TABLE customer_alerts (
 session_digest TEXT PRIMARY KEY REFERENCES shop_sessions(digest) ON DELETE CASCADE,
 endpoint TEXT NOT NULL UNIQUE
);
