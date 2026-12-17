CREATE TABLE `members` (
	`room` text NOT NULL,
	`uid` text NOT NULL,
	PRIMARY KEY(`room`, `uid`)
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`room` text NOT NULL,
	`uid` text NOT NULL,
	`author` text NOT NULL,
	`createdAt` text NOT NULL,
	`text` text NOT NULL,
	`answer` text,
	`ai` integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rooms_code_unique` ON `rooms` (`code`);