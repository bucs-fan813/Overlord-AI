/**
 * Domain types for Overwatch Studio. These describe what the interface needs, not how any
 * particular backend names things. Adapters translate between a backend and these shapes.
 */

// ── Models ────────────────────────────────────────────────────────────────────

/** What a model can do. Independent of which engine runs it. */
export type Capability =
  | "chat"
  | "vision"
  | "reasoning"
  | "text-to-image"
  | "image-to-image"
  | "inpainting"
  | "text-to-video"
  | "image-to-video";

export type Modality = "text" | "image" | "video";
export type Availability = "ready" | "standby" | "offline" | "unsupported";
export type TaskKind = "chat" | "image" | "video";

/** The id used when the studio should pick a model itself. */
export const AUTO_MODEL = "auto";

export interface ModelDescriptor {
  id: string;
  name: string;
  summary: string;
  engineId: string;
  capabilities: Capability[];
  input: Modality[];
  output: Modality[];
  availability: Availability;
  /** Human-readable size, e.g. "8B · 5.2 GB". Display only. */
  footprint: string;
}

export type EngineHealth = "healthy" | "idle" | "not-connected";

export interface EngineDescriptor {
  planned?: boolean;
  id: string;
  name: string;
  kind: TaskKind;
  health: EngineHealth;
  note: string;
}

export type ModelDefaults = Record<TaskKind, string>;

export const CAPABILITY_LABEL: Record<Capability, string> = {
  chat: "Chat",
  vision: "Vision",
  reasoning: "Reasoning",
  "text-to-image": "Text to image",
  "image-to-image": "Image to image",
  inpainting: "Inpainting",
  "text-to-video": "Text to video",
  "image-to-video": "Image to video",
};

export const TASK_CAPABILITIES: Record<TaskKind, Capability[]> = {
  chat: ["chat"],
  image: ["text-to-image", "image-to-image"],
  video: ["text-to-video", "image-to-video"],
};

export function modelSupportsTask(model: ModelDescriptor, task: TaskKind): boolean {
  return TASK_CAPABILITIES[task].some((c) => model.capabilities.includes(c));
}

// ── Projects and assets ───────────────────────────────────────────────────────

export interface Project {
  id: string;
  name: string;
  createdAt: number;
}

export const ASPECT_RATIOS = ["1:1", "4:5", "3:4", "3:2", "16:9", "9:16"] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];
export type AssetKind = "image" | "video";
export const COLLECTIONS = ["Generated", "References", "Storyboards"] as const;
export type Collection = (typeof COLLECTIONS)[number];

export interface Asset {
  id: string;
  kind: AssetKind;
  title: string;
  url: string;
  prompt: string;
  modelId: string;
  aspectRatio: AspectRatio;
  seed: number;
  createdAt: number;
  favorite: boolean;
  /** Saved assets appear in the Library. */
  saved: boolean;
  projectId: string | null;
  collection: Collection;
  durationSec: number | null;
  jobId?: string;
  /** Set when this asset is a variation of another. */
  parentId: string | null;
}

export interface AssetPatch {
  favorite?: boolean;
  saved?: boolean;
  projectId?: string | null;
}

// ── Chat ──────────────────────────────────────────────────────────────────────

export type ToolMode = "converse" | "image" | "analyze";
export interface Attachment {
  name: string;
  kind: "image" | "file";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  status: "pending" | "complete" | "error";
  modelId: string;
  toolMode: ToolMode;
  attachments: Attachment[];
  assets: Asset[];
  error: string | null;
  durationSec?: number | null;
  generationTps?: number | null;
}

export interface ConversationSummary {
  id: string;
  title: string;
  projectId: string | null;
  updatedAt: number;
  preview: string;
  thumbnailUrl: string | null;
}

export interface Conversation extends ConversationSummary {
  messages: ChatMessage[];
}

export interface SendMessageInput {
  text: string;
  modelId: string;
  toolMode: ToolMode;
  attachments: Attachment[];
}

// ── Generation and jobs ───────────────────────────────────────────────────────

export interface ImageRequest {
  prompt: string;
  modelId: string;
  aspectRatio: AspectRatio;
  count: number;
  seed: number | null;
  steps: number;
  guidance: number;
  negativePrompt: string;
  referenceAssetId: string | null;
  projectId: string | null;
}

export type VideoMode = "text-to-video" | "image-to-video";

export interface VideoRequest {
  prompt: string;
  mode: VideoMode;
  modelId: string;
  durationSec: number;
  aspectRatio: AspectRatio;
  sourceAssetId: string | null;
  projectId: string | null;
}

export type JobKind = "chat" | "image" | "variation" | "video";
export type JobStatus = "queued" | "running" | "completed" | "cancelled" | "failed";

export interface Job {
  id: string;
  kind: JobKind;
  title: string;
  prompt: string;
  modelId: string;
  status: JobStatus;
  /** 0–100. */
  progress: number;
  count: number;
  aspectRatio: AspectRatio;
  createdAt: number;
  finishedAt: number | null;
  durationSec?: number | null;
  generationTps?: number | null;
  projectId: string | null;
  resultAssetIds: string[];
  note: string | null;
}

export function isJobActive(job: Job): boolean {
  return job.status === "queued" || job.status === "running";
}

// ── Status ────────────────────────────────────────────────────────────────────

export interface ResourceReading {
  id: string;
  label: string;
  detail: string;
  used: number;
  total: number;
  unit: string;
}

export interface SystemStatus {
  mode: "mock" | "live";
  hostLabel: string;
  resources: ResourceReading[];
  updatedAt: number;
}
