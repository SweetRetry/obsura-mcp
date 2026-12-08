CREATE TABLE `generation_output` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `generation_task`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `generation_output_task_idx` ON `generation_output` (`task_id`);--> statement-breakpoint
CREATE INDEX `generation_task_user_cost_idx` ON `generation_task` (`user_id`,`created_at`,`model`,`state`,`quote_usd`,`cost_usd`,`lost_runs`);--> statement-breakpoint
CREATE INDEX `generation_task_user_model_idx` ON `generation_task` (`user_id`,`model`,`created_at`);--> statement-breakpoint
CREATE INDEX `generation_task_user_state_idx` ON `generation_task` (`user_id`,`state`,`created_at`);--> statement-breakpoint
CREATE INDEX `generation_task_user_client_idx` ON `generation_task` (`user_id`,`client_id`,`created_at`,`cost_usd`);--> statement-breakpoint
INSERT OR IGNORE INTO `generation_output` (`id`, `task_id`, `user_id`)
SELECT json_extract(f.value, '$.id'), t.`id`, t.`user_id`
FROM `generation_task` t,
	json_each(t.`provider_ref`) r,
	json_each(json_extract(r.value, '$.stored')) f
WHERE t.`provider_ref` IS NOT NULL
	AND json_valid(t.`provider_ref`)
	AND json_type(r.value, '$.stored') = 'array'
	AND json_extract(f.value, '$.id') IS NOT NULL;
