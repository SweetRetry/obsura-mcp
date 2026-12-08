-- void:allow-destructive
DROP TABLE `generation_output`;--> statement-breakpoint
ALTER TABLE `generation_task` ADD `run_states` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
UPDATE `generation_task` SET `run_states` = `provider_ref` WHERE `provider_ref` IS NOT NULL AND json_valid(`provider_ref`);
