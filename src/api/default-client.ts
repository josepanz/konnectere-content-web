import type { HttpClient } from '@konnectere/contracts';
import { createContentClient, type ContentClient } from './client';

let moduleHttp: HttpClient | undefined;
let cached: ContentClient | undefined;

/** Guarda el `http` del `ModuleContext` (lo llama `init(ctx)` del manifest). */
export function setModuleHttp(http: HttpClient | undefined): void {
  moduleHttp = http;
  cached = undefined;
}

/** Cliente por defecto: usa el `http` del módulo si `init` ya corrió; si no, `/api/content/v1`. */
export function getContentClient(): ContentClient {
  cached ??= createContentClient(moduleHttp ? { http: moduleHttp } : {});
  return cached;
}
