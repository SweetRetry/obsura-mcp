-- void:allow-destructive
UPDATE `generation_task` SET `model` = 'niji-8' WHERE `model` = 'mj-imagine' AND `prompt` LIKE '%--niji%';--> statement-breakpoint
UPDATE `generation_task` SET `model` = 'midjourney-9' WHERE `model` = 'mj-imagine';--> statement-breakpoint
UPDATE `switched_off` SET `id` = 'midjourney-9' WHERE `kind` = 'model' AND `id` = 'mj-imagine';
