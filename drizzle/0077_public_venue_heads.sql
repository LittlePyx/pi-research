CREATE TABLE IF NOT EXISTS `public_crossref_venue_heads` (
	`issn` text PRIMARY KEY NOT NULL,
	`endpoint` text NOT NULL,
	`observed_ms` integer NOT NULL,
	`page_json` text NOT NULL
);
