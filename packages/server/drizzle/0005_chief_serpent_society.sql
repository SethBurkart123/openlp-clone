CREATE TABLE `media_files` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`filename` text NOT NULL,
	`path` text NOT NULL,
	`mime_type` text NOT NULL,
	`duration` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
