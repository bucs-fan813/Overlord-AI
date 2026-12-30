import { expect, it, vi } from "vitest"
import { connect, createHttpAdapter, lockStudio } from "@/services/http/http-adapter"

it("unlocks through same-origin state and reloads on lock without storing the key", async () => {
  const reload = vi.fn()
  const send = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify({models:[], workers:[], assets:[], jobs:[]})))
  createHttpAdapter({baseUrl:"/api",fetch:send})
  await connect("session-fixture")
  expect(send).toHaveBeenCalledWith("/api", expect.objectContaining({
    body: JSON.stringify({op:"state"}),
    headers: expect.objectContaining({Authorization:"Bearer session-fixture"})
  }))
  expect(JSON.stringify([localStorage,sessionStorage])).not.toContain("session-fixture")
  vi.stubGlobal("location", {reload})
  try {
    lockStudio()
    expect(reload).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})
