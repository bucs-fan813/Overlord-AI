import type {
  Asset,
  AssetPatch,
  Conversation,
  ConversationSummary,
  EngineDescriptor,
  ImageRequest,
  Job,
  ModelDefaults,
  ModelDescriptor,
  Project,
  SendMessageInput,
  SystemStatus,
  TaskKind,
  VideoRequest,
} from "./types";

/**
 * The only surface the interface talks to. The mock adapter implements it with local
 * sample data; a real adapter would implement the same methods against a verified backend.
 * Nothing in src/features or src/components may reach past this interface.
 */
export interface ChatService {
  listConversations(): Promise<ConversationSummary[]>;
  getConversation(id: string): Promise<Conversation | null>;
  createConversation(input: { projectId: string | null }): Promise<ConversationSummary>;
  /** Appends the user's turn and starts an assistant turn; resolves once both are recorded. */
  sendMessage(conversationId: string, input: SendMessageInput): Promise<void>;
  /** Re-runs a failed or finished assistant turn, optionally with another model. */
  retryMessage(conversationId: string, messageId: string, modelId?: string): Promise<void>;
  deleteConversation(id: string): Promise<void>;
}

export interface ImageService {
  generate(request: ImageRequest): Promise<Job>;
  createVariations(assetId: string): Promise<Job>;
}

export interface VideoService {
  queue(request: VideoRequest): Promise<Job>;
}

export interface LibraryService {
  listAssets(): Promise<Asset[]>;
  updateAsset(id: string, patch: AssetPatch): Promise<void>;
  removeAsset(id: string): Promise<void>;
}

export interface ProjectService {
  list(): Promise<Project[]>;
  create(name: string): Promise<Project>;
  rename(id: string, name: string): Promise<void>;
}

export interface JobService {
  list(): Promise<Job[]>;
  cancel(id: string): Promise<void>;
  clearFinished(): Promise<void>;
}

export interface ModelService {
  list(): Promise<ModelDescriptor[]>;
  listEngines(): Promise<EngineDescriptor[]>;
  getDefaults(): Promise<ModelDefaults>;
  setDefault(task: TaskKind, modelId: string): Promise<void>;
}

export interface StatusService {
  get(): Promise<SystemStatus>;
}

export interface StudioAdapter {
  readonly mode: "mock" | "http";
  /**
   * Called whenever data behind any service changed, so views can refetch. A network
   * adapter can drive this from polling or a push channel.
   */
  subscribe(listener: () => void): () => void;
  /** Mock mode only: discard local sample data and start again. */
  reset?(): Promise<void>;
  chat: ChatService;
  images: ImageService;
  video: VideoService;
  library: LibraryService;
  projects: ProjectService;
  jobs: JobService;
  models: ModelService;
  status: StatusService;
}
