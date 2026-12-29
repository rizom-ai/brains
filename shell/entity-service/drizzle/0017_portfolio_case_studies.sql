-- Only the old portfolio shape, never an unrelated custom project type.
-- Keep the ID set until the separate search indexes are attached at boot.
CREATE TABLE `portfolio_type_move` (`id` text PRIMARY KEY NOT NULL, `hash` text NOT NULL);
--> statement-breakpoint
INSERT INTO `portfolio_type_move` (`id`, `hash`)
SELECT `id`, `contentHash` FROM `entities`
WHERE `entityType` = 'project'
  AND json_valid(`metadata`)
  AND json_type(`metadata`, '$.title') = 'text'
  AND json_type(`metadata`, '$.slug') = 'text'
  AND json_type(`metadata`, '$.year') IN ('integer', 'real')
  AND json_extract(`metadata`, '$.status') IN ('generating', 'draft', 'published', 'failed');
--> statement-breakpoint
-- All updates use the default conflict policy: never replace another record.
UPDATE `entities` SET `entityType` = 'case-study'
WHERE `entityType` = 'project' AND `id` IN (SELECT `id` FROM `portfolio_type_move`);
--> statement-breakpoint
UPDATE `embeddings` SET `entity_type` = 'case-study'
WHERE `entity_type` = 'project' AND `entity_id` IN (SELECT `id` FROM `portfolio_type_move`);
--> statement-breakpoint
UPDATE `entity_export_intents` SET `entity_type` = 'case-study'
WHERE `entity_type` = 'project' AND `entity_id` IN (SELECT `id` FROM `portfolio_type_move`);
--> statement-breakpoint
UPDATE `projection_entity_owners` SET `entity_type` = 'case-study'
WHERE `entity_type` = 'project' AND `entity_id` IN (SELECT `id` FROM `portfolio_type_move`);
--> statement-breakpoint
UPDATE `projection_dirty_inputs` SET `source_type` = 'case-study'
WHERE `source_type` = 'project' AND `source_id` IN (SELECT `id` FROM `portfolio_type_move`);
--> statement-breakpoint
UPDATE `projection_wave_inputs` SET `source_type` = 'case-study'
WHERE `source_type` = 'project' AND `source_id` IN (SELECT `id` FROM `portfolio_type_move`);
