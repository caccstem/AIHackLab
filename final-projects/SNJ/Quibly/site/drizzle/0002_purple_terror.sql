CREATE TABLE `devices` (
	`room` text PRIMARY KEY NOT NULL,
	`digest` text NOT NULL,
	`model` text NOT NULL,
	`seen` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `devices_digest_unique` ON `devices` (`digest`);--> statement-breakpoint
ALTER TABLE `questions` ADD `reviewRevision` integer;