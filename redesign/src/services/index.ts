import type { StudioAdapter } from "./adapter";
import { createHttpAdapter } from "./http/http-adapter";

export const studio: StudioAdapter = createHttpAdapter({baseUrl:"/api"});

export type { StudioAdapter } from "./adapter";
export * from "./types";
