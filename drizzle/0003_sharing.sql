CREATE TABLE `invites` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`vehicle_id` text NOT NULL,
	`invited_by` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invited_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invites_token_hash_unique` ON `invites` (`token_hash`);--> statement-breakpoint
CREATE INDEX `invite_vehicle_idx` ON `invites` (`vehicle_id`);--> statement-breakpoint
ALTER TABLE `events` ADD `created_by` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
-- Until now every car had one person, so that's who logged everything.
UPDATE `events` SET `created_by` = (SELECT `user_id` FROM `vehicle_members` WHERE `vehicle_members`.`vehicle_id` = `events`.`vehicle_id` AND `role` = 'owner');