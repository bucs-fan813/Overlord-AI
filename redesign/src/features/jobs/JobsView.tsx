import { PerformanceInspector } from "@/features/telemetry/PerformanceInspector";
import { ListChecks } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/studio/EmptyState";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";
import { inspectedAsset } from "@/lib/studio-ui";
import { cn } from "@/lib/utils";
import { studio } from "@/services";
import { useJobs, useModels } from "@/services/queries";
import { isJobActive, type Job, type JobStatus } from "@/services/types";

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
const STATUS: Record<JobStatus, [label: string, dot: string]> = {
  queued: ["Queued", "bg-muted-foreground/60"],
  running: ["Running", "bg-primary"],
  completed: ["Completed", "bg-success"],
  cancelled: ["Cancelled", "bg-warning"],
  failed: ["Failed", "bg-destructive"],
};

function JobRow({ job }: { job: Job }) {
  const { data: models } = useModels();
  const [label, dot] = STATUS[job.status];
  const result = job.resultAssetIds[0];
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 p-3.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{job.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 text-foreground">
            <span className={cn("size-1.5 rounded-full", dot)} />
            {label}
          </span>
          <span className="capitalize">{job.kind}</span>
          <span>{models?.find(m => m.id === job.modelId)?.name ?? (job.modelId.startsWith("magnitude:") ? "Magnitude" : job.modelId)}</span>
          <span>{timeAgo(job.createdAt)}</span>
        </p>
        {job.note ? <p className="mt-1 truncate text-xs text-muted-foreground">{job.note}</p> : null}
        <PerformanceInspector jobId={job.id} duration={job.durationSec} tps={job.generationTps} active={isJobActive(job)}/>

      </div>
      {isJobActive(job) ? (
        <Button variant="outline" size="sm" onClick={() => studio.jobs.cancel(job.id).catch(fail)}>
          Cancel
        </Button>
      ) : result ? (
        <Button variant="ghost" size="sm" onClick={() => inspectedAsset.set(result)}>
          View result
        </Button>
      ) : null}
    </li>
  );
}

export function JobsView() {
  const { data: jobs, isPending } = useJobs();
  const active = (jobs ?? []).filter(isJobActive);
  const history = (jobs ?? []).filter((j) => !isJobActive(j));

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Jobs"
          description="Live work and recent results. Clearing history only hides completed entries in this browser." actions={<> <Button variant="ghost" size="sm" disabled={history.length === 0} onClick={() => studio.jobs.clearFinished().catch(fail)}>
                Hide finished
              </Button>
            </>
          }
        />
        {isPending ? (
          <div className="mt-8 space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        ) : (jobs ?? []).length === 0 ? (
          <EmptyState icon={ListChecks} title="No jobs yet" description="Submit a chat or image prompt and they will be tracked here." />
        ) : (
          <>
            <h3 className="label-caps mt-8">Active</h3>
            {active.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Nothing is queued or running.</p>
            ) : (
              <ul className="mt-2 divide-y rounded-lg border">{active.map((j) => <JobRow key={j.id} job={j} />)}</ul>
            )}
            <h3 className="label-caps mt-8">History</h3>
            {history.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No finished jobs.</p>
            ) : (
              <ul className="mt-2 divide-y rounded-lg border">{history.map((j) => <JobRow key={j.id} job={j} />)}</ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
