CREATE TABLE `reminder_entries` (
	`reminder_id` text NOT NULL,
	`event_id` text NOT NULL,
	`done` integer NOT NULL,
	PRIMARY KEY(`reminder_id`, `event_id`),
	FOREIGN KEY (`reminder_id`) REFERENCES `reminders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reminder_entry_event_idx` ON `reminder_entries` (`event_id`);--> statement-breakpoint
ALTER TABLE `preferences` ADD `time_zone` text;