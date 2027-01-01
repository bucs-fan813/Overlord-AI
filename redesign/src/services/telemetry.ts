export type RunMetrics = {
  total_s?: number; load_s?: number; ttft_s?: number; prompt_tps?: number;
  generation_tps?: number; input_tokens?: number; output_tokens?: number;
  bytes?: number; warm?: boolean; peakMiB?: number; rssMiB?: number;
};
export type Reading = { at: number; cpu_pct: number | null; cpu_scope: string | null;
  ram_pct: number | null; ram_total_mib: number | null; ram_available_mib: number | null;
  disk_free_mib: number; gpu_pct: number | null; vram_pct: number | null };
export type Run = {
  id: string; job: string; step: number | null; created: number; started: number | null;
  ended: number | null; status: string; task: string; model: string;
  digest: string | null; revision: string | null; engine: string | null; worker: string | null;
  version: string | null; metrics: RunMetrics; queue_s: number | null; elapsed_s: number | null;
  resource: { latest?: Reading; samples?: number; peak_cpu_pct?: number; peak_ram_pct?: number };
  events: { stage: string; at: number }[]; warnings: string[]; legacy: boolean;
};
export type ModelRollup = {
  model: string; digest: string | null; revision: string | null; engine: string | null;
  runs: number; completed: number; failed: number; cancelled: number; interrupted: number; active: number;
  seconds: number; measured_duration: number; input_tokens: number; output_tokens: number;
  measured_input: number; measured_output: number; images: number; avg_tps: number | null;
  measured_tps: number; median_s: number | null; p95_s: number | null;
};
export type Summary = { schema: number; jobs: Record<string, number>; models: ModelRollup[] };
export type RunPage = { runs: Run[]; total: number };
export type Diagnostics = { at: number; worker: string; active: Run | null; capacity: Reading | null;
  engines: { id: string; healthy: boolean }[] };
