import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { studio } from "./index";

/**
 * React Query bindings for the studio adapter. Reads start in the browser (mock data
 * lives in localStorage), so the first render shows each view's loading state.
 */
const ROOT = "studio";

/** Refetch every studio query when the adapter reports a change. Mount once. */
export function useStudioSync() {
  const queryClient = useQueryClient();
  useEffect(
    () => studio.subscribe(() => void queryClient.invalidateQueries({ queryKey: [ROOT] })),
    [queryClient],
  );
}

export const useConversations = () =>
  useQuery({ queryKey: [ROOT, "conversations"], queryFn: () => studio.chat.listConversations() });

export const useConversation = (id: string) =>
  useQuery({ queryKey: [ROOT, "conversation", id], queryFn: () => studio.chat.getConversation(id) });

export const useAssets = () =>
  useQuery({ queryKey: [ROOT, "assets"], queryFn: () => studio.library.listAssets() });

export const useProjects = () =>
  useQuery({ queryKey: [ROOT, "projects"], queryFn: () => studio.projects.list() });

export const useJobs = () => useQuery({ queryKey: [ROOT, "jobs"], queryFn: () => studio.jobs.list() });

export const useModels = () =>
  useQuery({ queryKey: [ROOT, "models"], queryFn: () => studio.models.list() });

export const useEngines = () =>
  useQuery({ queryKey: [ROOT, "engines"], queryFn: () => studio.models.listEngines() });

export const useModelDefaults = () =>
  useQuery({ queryKey: [ROOT, "model-defaults"], queryFn: () => studio.models.getDefaults() });

export const useSystemStatus = () =>
  useQuery({ queryKey: [ROOT, "status"], queryFn: () => studio.status.get(), refetchInterval: 3000 });
