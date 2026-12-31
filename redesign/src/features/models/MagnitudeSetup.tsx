import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useJobs, useModels, useModelDefaults } from "@/services/queries";
import { connectMagnitude, localSetup, recommendMagnitude, testMagnitude } from "@/services/http/http-adapter";

export function MagnitudeSetup({ firstRun = false }: { firstRun?: boolean }) {
  const { data: models } = useModels();
  const { data: jobs } = useJobs();
  const { data: setup } = useQuery({ queryKey: ["studio", "local-setup"], queryFn: localSetup });
  const [recommendations, setRecommendations] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [test, setTest] = useState("");
  const { data: defaults } = useModelDefaults();
  if (!setup || !models || (firstRun && models.some(m => m.availability === "ready" && m.capabilities.includes("chat")))) return null;


  const model = setup.models.find(m => m.id === defaults?.chat) ?? (defaults?.chat === "auto" ? setup.models[0] : undefined);
  const job = jobs?.find(j => j.id === test);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setTest("");
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : "Setup failed"); }
    finally { setBusy(false); }
  }

  const connected = setup.enabled && !setup.error;
  return (
    <section className={firstRun ? "mt-6 rounded-xl border bg-surface p-5" : "border-t pt-4"} aria-label="Magnitude connection">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-medium">
          <span className={connected ? "size-2 rounded-full bg-success" : "size-2 rounded-full bg-warning"} />
          {connected ? "Magnitude connected" : setup.enabled ? "Magnitude offline" : "Connect Magnitude for local chat"}
        </h3>
        {connected && <Button asChild size="sm" variant="outline">
          <a href="http://127.0.0.1:10100/" target="_blank" rel="noreferrer">Manage models in Magnitude ↗</a>
        </Button>}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {connected ? setup.models.length
          ? "Find and download chat models in Magnitude. Choose your default and start conversations here in Studio."
          : "Download a chat model in Magnitude. It will appear here automatically."
          : <>Open Magnitude Desktop or run <code>magnitude serve</code> in the same environment as Studio. <a className="underline" href="https://github.com/magnitudedev/magnitude#get-started" target="_blank" rel="noreferrer">Get Magnitude ↗</a></>}
      </p>
      {!connected && <div className="mt-3 flex flex-wrap gap-2">
        {setup.cli && <Button size="sm" disabled={busy} onClick={() => run(() => connectMagnitude(true, true))}>Start and connect</Button>}
        <Button size="sm" variant={setup.cli ? "outline" : "default"} disabled={busy} onClick={() => run(() => connectMagnitude(true))}>Connect Magnitude</Button>
      </div>}
      {setup.enabled && <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Connection settings and diagnostics</summary>
        <p className="mt-3 text-xs">127.0.0.1:10100 · {setup.cpu} logical CPUs · {((setup.ram ?? 0)/1024).toFixed(1)} GiB RAM</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {model && <Button size="sm" variant="outline" disabled={busy || job?.status === "queued" || job?.status === "running"} onClick={() => run(async () => setTest((await testMagnitude(model.id)).id))}>Test {model.name}</Button>}
          {setup.cli && connected && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => setRecommendations(await recommendMagnitude()))}>Recommend models</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => connectMagnitude(true))}>Refresh</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => connectMagnitude(false))}>Disconnect</Button>
        </div>
        {recommendations && <pre className="mt-2 max-h-60 overflow-auto text-xs">{recommendations}</pre>}
        {job && <p role="status">{job.status === "completed" ? "Chat verified. Open the greeting in Recent." : job.note || job.status}</p>}
      </details>}
      {busy && <p role="status">Checking Magnitude…</p>}
      {(error || setup.error) && <p role="alert" className="mt-2 text-sm text-destructive">{error || setup.error}</p>}
    </section>
  );
}
