CREATE TABLE `custom_slide_sets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `custom_slides` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`set_id` integer NOT NULL,
	`text` text NOT NULL,
	`order` integer NOT NULL,
	FOREIGN KEY (`set_id`) REFERENCES `custom_slide_sets`(`id`) ON UPDATE no action ON DELETE cascade
);
