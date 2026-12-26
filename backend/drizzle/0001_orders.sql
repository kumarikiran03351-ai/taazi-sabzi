CREATE TABLE shop_orders (id INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, buyer TEXT NOT NULL, request_key TEXT NOT NULL, created INTEGER NOT NULL, detail TEXT NOT NULL, state INTEGER NOT NULL DEFAULT 0, UNIQUE(buyer,request_key));
--> statement-breakpoint
CREATE INDEX orders_by_customer ON shop_orders(buyer,id);
--> statement-breakpoint
CREATE TABLE shop_sessions (digest TEXT PRIMARY KEY, subject TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL);
