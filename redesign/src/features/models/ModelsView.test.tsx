import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ModelsView } from "./ModelsView";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/services/queries", () => ({
  useJobs: () => ({ data: [] }),
  useModels: () => ({ data: [{ id: "magnitude:abc", name: "Liquid LFM3 1.7B (Q4 QAT)", capabilities: ["chat"], availability: "ready" }] }),
  useModelDefaults: () => ({ data: { chat: "magnitude:abc", image: "auto", video: "auto" } }),
}));
vi.mock("@/services/http/http-adapter", () => ({
  createHttpAdapter: () => ({}),
  localSetup: () => ({ enabled: true, models: [{id: "magnitude:abc", name: "Liquid LFM3 1.7B (Q4 QAT)"}] }),
}));

it("separates chat, downloads and image setup for a chat-only installation", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  const client = new QueryClient();
  try {
    await act(async () => {
      root.render(<QueryClientProvider client={client}><ModelsView /></QueryClientProvider>);
    });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(container.querySelector('a[href="http://127.0.0.1:10100/"]')).toHaveTextContent("Manage models in Magnitude");
    expect(container.querySelector('a[href="/"]')).toHaveTextContent("Open Chat");
    expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
    expect(container.querySelector('[role="combobox"]')).toHaveTextContent("Liquid LFM3 1.7B (Q4 QAT)");
    expect(container.querySelector('a[href="/#control/engines"]')).toHaveTextContent("Check engines");
    expect(container).not.toHaveTextContent("No ready models");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});
