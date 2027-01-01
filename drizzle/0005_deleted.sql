ALTER TABLE `events` ADD `updated_by` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `events` ADD `updated_at` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `deleted_by` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `imports` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `imports` ADD `deleted_by` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `vehicles` ADD `deleted_at` integer;