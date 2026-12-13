ALTER TABLE `profiles` ADD `picture` text DEFAULT 'preset:cat' NOT NULL;--> statement-breakpoint
CREATE INDEX `profiles_picture_index` ON `profiles` (`picture`);