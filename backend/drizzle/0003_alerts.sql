CREATE TABLE alert_key (id INTEGER PRIMARY KEY, jwk TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE alert_devices (endpoint TEXT PRIMARY KEY, manager TEXT NOT NULL, registered INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX orders_active ON shop_orders(id) WHERE state NOT IN (2,3);
