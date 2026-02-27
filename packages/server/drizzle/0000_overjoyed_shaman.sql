CREATE TABLE `themes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`background_type` text NOT NULL,
	`background_color` text,
	`background_gradient` text,
	`background_image` text,
	`font_family` text NOT NULL,
	`font_size` integer NOT NULL,
	`font_color` text NOT NULL,
	`text_align` text NOT NULL,
	`is_default` integer DEFAULT false NOT NULL
);
