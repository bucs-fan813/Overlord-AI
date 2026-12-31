# Architecture and portability

See [the orchestration design and roadmap](ORCHESTRATION.md) for provider selection and workflow boundaries.

Browser Studio -> same-origin control plane/API -> scheduler -> registered workers -> engine adapters -> model files and output storage.

Keep host knowledge at the deployment and worker boundary. UI consumes capabilities and status, not filesystem paths, shell commands, hostnames or infrastructure types. Preserve existing API operations and response semantics. The current integration uses POST /api, JSON, bearer authentication held in memory only, and same-origin static assets. Keep lock clearing credentials, CSP and authenticated asset access. Do not replace working backend with the earlier Lovable mock adapter.

Configuration must be instance-local: bind/interface/port, data and model directories, worker URLs and IDs, credentials via environment or protected secret file, concurrency limits and engine binary/device selection. Validate paths on startup, resolve relative paths predictably under explicit data root, and isolate runtime files from source. Keep deployment-specific paths outside core. Input validation, errors, cancellation and lifecycle must be preserved.

A single-node install remains simplest. Separate worker deployment is optional. Containerize the control plane and a baseline CPU worker if feasible with existing engines; use OS/architecture-specific engine packages only where necessary. GPU workers are optional and use their engine-specific device mapping. Avoid arbitrary host shell execution from UI, privileged containers, root mounts or hypervisor credentials.

## Model independence
Expose engine capabilities and parameter bounds via existing discovery/state. Use registered model identity and compatible worker/engine matching; configurable artifact locations and provenance. Never assume all engines support all tasks. Provide actionable error when unavailable.

## Next release: learning and measurement
Use a versioned job metrics envelope with units and provenance. Track timestamps, queue/start/end, load/prefill/decode, first token, input/output token counts, decode tokens/sec, end-to-end latency; host/worker and process/cgroup CPU usage/quota, memory peak/limit, swap, GPU utilization/VRAM if available, and failure/cancellation causes. Clearly separate host, container and process resource limits; never infer saturation from a single sample. Use null for unsupported metrics. Compare local and commercial models using identical prompts, controlled parameters, exact model versions, context, quantization, warm/cold runs and quality rubrics. External API calls require explicit opt-in and are not part of v0.1.
