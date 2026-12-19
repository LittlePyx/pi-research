CREATE TABLE IF NOT EXISTS `public_crossref_journal_pages` (
	`issn` text NOT NULL,
	`page_offset` integer NOT NULL,
	`window_end` text NOT NULL,
	`observed_ms` integer NOT NULL,
	`page_json` text NOT NULL,
	PRIMARY KEY(`issn`, `page_offset`)
);
