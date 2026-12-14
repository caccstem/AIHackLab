CREATE TABLE `competition_runs` (
	`run_key` text PRIMARY KEY NOT NULL,
	`competition_id` text NOT NULL,
	`player_hash` text NOT NULL,
	`next_index` integer DEFAULT 0 NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`correct` integer DEFAULT 0 NOT NULL,
	`elapsed_ms` integer DEFAULT 0 NOT NULL,
	`current_started_at` integer,
	`finished_at` integer,
	`answers` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`competition_id`) REFERENCES `competitions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`player_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `competition_runs_match` ON `competition_runs` (`competition_id`);--> statement-breakpoint
CREATE TABLE `competitions` (
	`id` text PRIMARY KEY NOT NULL,
	`pair_key` text NOT NULL,
	`challenger_hash` text NOT NULL,
	`opponent_hash` text NOT NULL,
	`client_id` text NOT NULL,
	`lesson` integer NOT NULL,
	`questions` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`challenger_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`opponent_hash`) REFERENCES `accounts`(`code_hash`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `competitions_client_unique` ON `competitions` (`challenger_hash`,`client_id`);--> statement-breakpoint
CREATE INDEX `competitions_challenger` ON `competitions` (`challenger_hash`,`created_at`);--> statement-breakpoint
CREATE INDEX `competitions_opponent` ON `competitions` (`opponent_hash`,`created_at`);