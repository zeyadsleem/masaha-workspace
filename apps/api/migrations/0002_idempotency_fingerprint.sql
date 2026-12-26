-- Extended concurrency fixes (2026-12-25): idempotency keys are bound to a
-- payload fingerprint. processed_ops becomes the claim registry for every
-- mutation: the claim row is inserted in the same atomic batch as the effect,
-- conditional on success preconditions, so failures never burn a key and a
-- replay with a different payload is a 409. Additive only; existing rows
-- (legacy addItem claims, fingerprint NULL) keep working as replays.
ALTER TABLE `processed_ops` ADD COLUMN `fingerprint` text;
--> statement-breakpoint
ALTER TABLE `processed_ops` ADD COLUMN `result_id` text;
--> statement-breakpoint
CREATE INDEX `processed_ops_created_at` ON `processed_ops` (`created_at`);
