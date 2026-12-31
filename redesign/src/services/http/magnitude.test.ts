import { expect, it } from "vitest";
import { connect, connectMagnitude, createHttpAdapter, testMagnitude } from "./http-adapter";

it("prefers Magnitude for Auto and retains manual chat defaults and llama fallback", async () => {
  let enabled = false;
  let submitted = "";
  const fixture = (engine: string) => ({
    id: engine, sha256: engine, engines: [engine], tasks: ["language"], size: 1,
    choices: [["cpu", engine, "language"]], active: true, installed: true,
  });
  const studio = createHttpAdapter({ baseUrl: "/api", fetch: async (_, init) => {
    const { op, request, enabled: next } = JSON.parse(String(init?.body));
    if (op === "magnitude") enabled = next;
    if (op === "submit") {
      submitted = request.model;
      return Response.json({ id: "job", request: [request], status: "queued" });
    }
    return Response.json({
      models: [...(enabled ? [fixture("magnitude")] : []), fixture("llama")],
      workers: [{id: "cpu", healthy: true, available: ["llama", "magnitude"]}],
      jobs: [], assets: [],
    });
  }});
  await connect("test");
  expect((await studio.models.getDefaults()).chat).toBe("llama");
  await connectMagnitude(true);
  expect((await studio.models.getDefaults()).chat).toBe("magnitude");
  await studio.models.setDefault("chat", "llama");
  expect((await studio.models.getDefaults()).chat).toBe("llama");
  await testMagnitude("magnitude");
  expect(submitted).toBe("magnitude");
  await studio.models.setDefault("chat", "auto");
  await testMagnitude("auto");
  expect(submitted).toBe("magnitude");
  await connectMagnitude(false);
  await testMagnitude("auto");
  expect(submitted).toBe("llama");
});
