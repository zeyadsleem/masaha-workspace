-- Race-condition guards (2026-12-24): business data moves from Worker memory to D1.
-- Every scarce-resource invariant is enforced inside SQL: partial uniques, guarded
-- statements chained on changes(), atomic counters, idempotency keys.
ALTER TABLE `places` ADD COLUMN `version` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `products` ADD COLUMN `version` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `clients` ADD COLUMN `idempotency_key` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `clients_idempotency_unique` ON `clients` (`idempotency_key`) WHERE `idempotency_key` IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `clients_phone_unique` ON `clients` (`phone`) WHERE `phone` IS NOT NULL AND `phone` <> '';
--> statement-breakpoint
ALTER TABLE `work_sessions` ADD COLUMN `closed_at` integer;
--> statement-breakpoint
ALTER TABLE `work_sessions` ADD COLUMN `version` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `work_sessions` ADD COLUMN `idempotency_key` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `work_sessions_idempotency_unique` ON `work_sessions` (`idempotency_key`) WHERE `idempotency_key` IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `work_sessions_one_open_per_place` ON `work_sessions` (`place_id`) WHERE `status` = 'مفتوحة';
--> statement-breakpoint
CREATE UNIQUE INDEX `session_items_session_product_unique` ON `session_items` (`session_id`, `product_id`);
--> statement-breakpoint
ALTER TABLE `invoices` ADD COLUMN `client_id` text REFERENCES `clients`(`id`);
--> statement-breakpoint
ALTER TABLE `invoices` ADD COLUMN `kind` text DEFAULT 'quick' NOT NULL;
--> statement-breakpoint
ALTER TABLE `invoices` ADD COLUMN `idempotency_key` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_idempotency_unique` ON `invoices` (`idempotency_key`) WHERE `idempotency_key` IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_one_close_per_session` ON `invoices` (`session_id`) WHERE `session_id` IS NOT NULL AND `kind` = 'close';
--> statement-breakpoint
ALTER TABLE `bookings` ADD COLUMN `client_id` text REFERENCES `clients`(`id`);
--> statement-breakpoint
ALTER TABLE `bookings` ADD COLUMN `starts_at` integer;
--> statement-breakpoint
ALTER TABLE `bookings` ADD COLUMN `ends_at` integer;
--> statement-breakpoint
ALTER TABLE `bookings` ADD COLUMN `idempotency_key` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_idempotency_unique` ON `bookings` (`idempotency_key`) WHERE `idempotency_key` IS NOT NULL;
--> statement-breakpoint
CREATE INDEX `bookings_place_interval` ON `bookings` (`place_id`, `starts_at`, `ends_at`);
--> statement-breakpoint
ALTER TABLE `expenses` ADD COLUMN `idempotency_key` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `expenses_idempotency_unique` ON `expenses` (`idempotency_key`) WHERE `idempotency_key` IS NOT NULL;
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL REFERENCES `clients`(`id`),
	`plan` text NOT NULL,
	`price` real NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`invoice_id` text REFERENCES `invoices`(`id`),
	`idempotency_key` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `subscriptions_idempotency_unique` ON `subscriptions` (`idempotency_key`) WHERE `idempotency_key` IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `subscriptions_invoice_unique` ON `subscriptions` (`invoice_id`) WHERE `invoice_id` IS NOT NULL;
--> statement-breakpoint
CREATE INDEX `subscriptions_client_interval` ON `subscriptions` (`client_id`, `starts_at`, `ends_at`);
--> statement-breakpoint
CREATE TABLE `debt_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL REFERENCES `clients`(`id`),
	`invoice_id` text NOT NULL REFERENCES `invoices`(`id`),
	`amount` real NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `debt_ledger_invoice_kind_unique` ON `debt_ledger` (`invoice_id`, `kind`);
--> statement-breakpoint
CREATE TABLE `counters` (`id` integer PRIMARY KEY NOT NULL, `next_invoice` integer NOT NULL);
--> statement-breakpoint
INSERT INTO `counters` (`id`, `next_invoice`) VALUES (1, 1002);
--> statement-breakpoint
CREATE TABLE `setup_claim` (`id` integer PRIMARY KEY NOT NULL, `token` text NOT NULL, `user_id` text, `claimed_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `processed_ops` (`idempotency_key` text PRIMARY KEY NOT NULL, `kind` text NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `meta` (`key` text PRIMARY KEY NOT NULL, `value` text NOT NULL);
--> statement-breakpoint
CREATE TRIGGER `products_stock_nonnegative` BEFORE UPDATE OF `stock` ON `products`
WHEN NEW.`stock` < 0 BEGIN SELECT RAISE(ABORT, 'OUT_OF_STOCK'); END;
