# Context

- **Task.** One generation request: a prompt, params and references sent to one model `runs` times. Stored in `generation_task`. _Avoid_: job, generation (ambiguous).
- **Batch.** The 1 to 6 tasks one `generate` call submits. They are checked together, so one invalid task records none, and confirmed together with one prompt; each stays its own task. Not stored.
- **MCP task.** A batch as a task of the MCP tasks extension (`io.modelcontextprotocol/tasks`), returned by `generate` to a client that declares the extension; its id is the batch's task ids joined with commas. The client polls it with `tasks/get`. Not a task in the sense above. _Avoid_: job.
- **Run.** One provider call inside a task. A task is billed per run; a Midjourney run delivers four outputs.
- **Output.** A file a run delivered, copied to R2 under `o/<id>` and served at `<OUTPUTS_URL>/<id>.<ext>` (`https://files.obsura.sweetretry.dev` in production). The app's `/f/<id>.<ext>` serves the same file for older links and local dev.
- **Quote.** The list price of all of a task's runs, computed at submit (`quote_usd`).
- **Cost.** The list price of the runs that delivered, or the tokens or seconds the provider reported times their price (`cost_usd`). Not an invoice.
- **Lost run.** A run whose outcome is unknown (timeout, 5xx, worker died). The provider may have billed it; the audit counts it as possibly billed.
- **Confirming.** A task with a lost run whose provider task may still deliver; it keeps polling for 24 hours.
- **Admin.** An account signed in with a Google address listed in `ADMIN_EMAILS`. Each admin has its own tasks, costs and MCP clients; the Models switches are shared. MCP clients act for an admin after it consents.
- **Mode.** One way of calling a provider model that takes its own inputs, controls or price, listed as its own catalog entry with its own id (Seedream 5.5 Layers, Seedance 2.5 Edit). Its controls keep the shared param keys. _Avoid_: variant.
- **Off.** A model or provider the admin switched off on the Models page. `list_models` hides it and `generate` refuses it; tasks already running finish. A model whose provider is off is off. _Avoid_: disabled (that is a revoked OAuth client).
