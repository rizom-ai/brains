ALTER TABLE `entities` ADD `generation_stub` text;--> statement-breakpoint
CREATE INDEX `entities_generation_stub_idx` ON `entities` (`generation_stub`) WHERE "entities"."generation_stub" IS NOT NULL;