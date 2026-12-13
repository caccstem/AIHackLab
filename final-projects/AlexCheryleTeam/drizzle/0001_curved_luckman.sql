CREATE TABLE `friendships` (
	`pair_key` text PRIMARY KEY NOT NULL,
	`low_hash` text NOT NULL,
	`high_hash` text NOT NULL,
	`sender_hash` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`low_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`high_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`account_hash` text PRIMARY KEY NOT NULL,
	`friend_code` text NOT NULL,
	`nickname` text NOT NULL,
	FOREIGN KEY (`account_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_friend_code_unique` ON `profiles` (`friend_code`);