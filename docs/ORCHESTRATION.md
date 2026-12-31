# Overlord as a local AI workspace

Overlord coordinates work across specialized tools. A user should be able to turn a brief into a visual prompt and an image, inspect the steps, and keep the results in a project. Magnitude owns language model downloads, hardware profiling and placement. Studio owns task selection, the queue, permissions, cancellation and saved results.

## First milestone

Keep the existing Studio API, authenticated worker protocol and SQLite data directory. A provider supplies models and eligible execution targets. An adapter runs a selected job. The router checks capabilities, worker and engine constraints, availability and task parameters before admission.

- Magnitude is an optional local chat provider. Only an explicit connection enables discovery. Its model IDs identify catalog entries and do not verify file contents.
- Registered models run through the existing worker scheduler, including llama.cpp and stable-diffusion.cpp. Workers retain the existing memory reserve and artifact checks.
- Omit the model in a local task to request automatic selection. Prefer connected Magnitude for language, then compatible registered models. Automatic model selection stays local unless a worker is named explicitly. A named model keeps existing worker routing.
- Pin the selected model and identity before queueing. Recheck at execution. Never silently replay a failed request on another provider. Worker delegation always requires a concrete registered model.

The Enhance workflow is the first consumer. It can use Magnitude or local llama.cpp for the rewrite, then SD Turbo for the image. Both steps must pass admission before the first runs. The browser can still pin a model or use its existing defaults.

## Later milestones

1. Add ComfyUI through a separate provider with explicit workflow inputs, output validation, cancellation and a fixture server. Keep unsupported tasks disabled.
2. Improve distributed scheduling with fresh resource reports and measured latency. Make remote prompt sharing explicit and show the chosen worker before submission.
3. Add project-scoped memory with opt-in retrieval, source attribution and deletion. Keep projects isolated.
4. Introduce agents as bounded workflow steps with tool permissions, time and cost limits, and approval for external actions.
5. Extend the workflow editor with typed inputs, reusable steps and per-step retries. Preserve a record of each input, provider, model and output.

This milestone requires no database migration. If you installed a preview, follow the [steps for moving to main](INSTALL-REFERENCE.md#move-a-preview-installation-to-main) before switching checkouts.
