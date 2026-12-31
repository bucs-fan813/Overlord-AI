import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useJobs, useModels } from "@/services/queries";
import { connectMagnitude, localSetup, recommendMagnitude, testMagnitude } from "@/services/http/http-adapter";

export function MagnitudeSetup({ firstRun = false }: { firstRun?: boolean }) {
  const { data: models } = useModels();
  const { data: jobs } = useJobs();
  const { data: setup } = useQuery({ queryKey: ["studio", "local-setup"], queryFn: localSetup });
  const [recommendations, setRecommendations] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [test, setTest] = useState("");
  const [selected, setSelected] = useState("");
  if (!setup || !models || (firstRun && models.some(m => m.availability === "ready" && m.capabilities.includes("chat")))) return null;


  const model = setup.models.find(m => m.id === selected) ?? setup.models[0];
  const job = jobs?.find(j => j.id === test);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setTest("");
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : "Setup failed"); }
    finally { setBusy(false); }
  }

  return (
    <section className="mt-6 space-y-3 rounded-lg border bg-surface p-5 text-sm" aria-label="Local chat setup">
      <h2 className="font-medium">Local chat with Magnitude</h2>
      {setup.ram && <p className="text-muted-foreground">{setup.cpu} logical CPUs · {(setup.ram / 1024).toFixed(1)} GiB RAM · {Math.floor(setup.diskMiB / 1024)} GiB free on Studio’s model drive</p>}
      {!setup.enabled || setup.error ? (
        <p><a className="underline" href="https://github.com/magnitudedev/magnitude#get-started" target="_blank" rel="noreferrer">Install Magnitude</a> and open Desktop or run <code>magnitude serve</code> in the same environment as Studio. Connect to 127.0.0.1:10100 to use its models for automatic chat selection.</p>
      ) : (
        <p><a className="underline" href="http://127.0.0.1:10100/" target="_blank" rel="noreferrer">Open Magnitude</a> to review hardware recommendations, licenses and download sizes. {model ? "Studio detects downloaded models automatically." : "Download a recommended chat model there. It will appear here automatically."}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {setup.cli && (!setup.enabled || setup.error) && <Button size="sm" disabled={busy} onClick={() => run(() => connectMagnitude(true, true))}>Start and connect</Button>}
        {setup.cli && setup.enabled && !setup.error && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => setRecommendations(await recommendMagnitude()))}>Recommend models</Button>}
        {model && <select aria-label="Chat model to test" className="max-w-full rounded border bg-background p-2" value={model.id} onChange={e => {setSelected(e.target.value); setTest("");}}>
          {setup.models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>}
        {model && <Button size="sm" disabled={busy || job?.status === "queued" || job?.status === "running"} onClick={() => run(async () => setTest((await testMagnitude(model.id)).id))}>Test chat</Button>}
        <Button size="sm" variant={setup.enabled ? "outline" : "default"} disabled={busy} onClick={() => run(() => connectMagnitude(true))}>{setup.enabled ? "Refresh" : "Connect Magnitude"}</Button>
        {setup.enabled && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => connectMagnitude(false))}>Disconnect</Button>}
      </div>
      {busy && <p role="status">Checking Magnitude…</p>}
      {setup.enabled && recommendations && <pre className="max-h-60 overflow-auto rounded border p-3 text-xs">{recommendations}</pre>}
      {job && <p role="status">{job.status === "completed" ? "Chat verified. Open the greeting in Recent." : job.note || job.status}</p>}
      {(error || setup.error) && <p role="alert" className="text-destructive">{error || setup.error}</p>}
      <p className="text-muted-foreground">For llama.cpp chat or SD Turbo images, check Engines in <a className="underline" href="/#control" target="_blank" rel="noopener">Controls</a>, then use Models to download and activate weights.</p>
    </section>
  );
}
