# Overwatch Lab and performance diagnostics

Lab is a local, read-only analytics workspace. It uses the same authenticated API and SQLite data directory as Studio. Run summaries are retained across restarts, model removal and browser-history hiding. No network telemetry service is required.

- **Lab**: job totals, per-model/revision/engine run counts, measured duration, token coverage, throughput, median/p95 execution latency, paginated historical records and JSON summary export.
- **Performance**: expandable run inspector in Chat, Jobs and image details. Settings controls default visibility independently of recording. Retries create new jobs and workflow steps get individual run IDs.
- **Diagnostics**: global toolbar drawer, refreshes while open; pause/close does not affect inference. Shows local worker capacity, connected healthy worker capacity, engine readiness, active execution, recorded stages and possible resource pressure.
- Historical assets are imported once, without inventing queue or start times. Missing measurements are unavailable; older RSS fields may be end readings. Cancelled-before-start and interrupted jobs are distinguished where recorded.

## Measurement limits

Local sampling uses approximately two-second intervals during inference, storing latest and sampled peaks (not a sample-by-sample timeline). CPU uses cgroup quota/usage where available or host counters; memory is scheduler-reported capacity use, not a precise per-process measurement. Three successive samples above 95% CPU or 90% memory flag *possible* pressure, not confirmed bottlenecks. Decode speed below 1 token/sec is flagged only when measured. Engine timings may be missing (Magnitude is non-streaming). Actual remote worker CPU/GPU/VRAM samples, GPU monitoring, cross-provider benchmarks, configurable thresholds and automatic remediation are future work. The existing installer --detect capacity score is independent from observed run telemetry; the drawer does not run installers or download models.

The run store deliberately excludes prompts, output content, credentials and endpoints. Export contains model/engine identity and numeric usage summaries; review before sharing. The service is single-admin; do not expose it publicly.

## Validate

Run the repository's normal Python and frontend tests, including tests/test_telemetry.py. Test on a dedicated preview data directory and port. Confirm successful, failed, cancelled and multi-step inference, old database migration, restart persistence, and no content/secret leakage. Verify the drawer's performance on actual Linux/Windows/WSL hardware; measurement coverage varies by provider.
