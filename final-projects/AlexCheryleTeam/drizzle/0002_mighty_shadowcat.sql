CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pair_key` text NOT NULL,
	`sender_hash` text NOT NULL,
	`client_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`sender_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `messages_pair_id` ON `messages` (`pair_key`,`id`);--> statement-breakpoint
CREATE INDEX `messages_sender_time` ON `messages` (`sender_hash`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `messages_client_unique` ON `messages` (`pair_key`,`sender_hash`,`client_id`);