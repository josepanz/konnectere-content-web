import { createFetchHttpClient, type HttpClient } from '@konnectere/contracts';
import type {
  BroadcastInput,
  BroadcastResult,
  DraftPreviewRequest,
  Layout,
  LayoutInput,
  LayoutPatch,
  MessageDetail,
  MessagePage,
  MessageQuery,
  PreviewRequest,
  RenderedContent,
  Template,
  TemplateInput,
  TemplateListQuery,
  TemplatePatch,
} from './types';
import { createMessagingClient, type MessagingClient } from './messaging-client';
import { createRulesClient, type RulesClient } from './rules-client';

export const DEFAULT_CONTENT_BASE_URL = '/api/content/v1';

export interface ContentClient extends MessagingClient, RulesClient {
  readonly baseUrl: string;
  templates: {
    list(query?: TemplateListQuery): Promise<Template[]>;
    get(id: string): Promise<Template>;
    create(input: TemplateInput): Promise<Template>;
    update(id: string, patch: TemplatePatch): Promise<Template>;
    remove(id: string): Promise<void>;
    preview(key: string, request: PreviewRequest): Promise<RenderedContent>;
    /** Renderiza un borrador sin persistirlo (mismo escape que el envío real). */
    previewDraft(request: DraftPreviewRequest): Promise<RenderedContent>;
  };
  layouts: {
    list(): Promise<Layout[]>;
    create(input: LayoutInput): Promise<Layout>;
    update(id: string, patch: LayoutPatch): Promise<Layout>;
    remove(id: string): Promise<void>;
  };
  messages: {
    list(query?: MessageQuery): Promise<MessagePage>;
    get(id: string): Promise<MessageDetail>;
  };
  notifications: {
    broadcast(input: BroadcastInput): Promise<BroadcastResult>;
  };
}

export interface CreateContentClientOptions {
  /** Por defecto `/api/content/v1`. Se ignora si se pasa `http`. */
  baseUrl?: string;
  /** Cliente HTTP (ej. `ctx.http` del `ModuleContext`). */
  http?: HttpClient;
}

function clean(query: object | undefined): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query ?? {}) as [string, unknown][]) {
    if (typeof value === 'string') {
      if (value !== '') out[key] = value;
    } else if (typeof value === 'number') out[key] = value;
  }
  return out;
}

/** Cliente tipado del servicio de contenido (rutas `admin/*`). */
export function createContentClient(options: CreateContentClientOptions = {}): ContentClient {
  const http =
    options.http ?? createFetchHttpClient({ baseUrl: options.baseUrl ?? DEFAULT_CONTENT_BASE_URL });
  const id = encodeURIComponent;
  return {
    ...createMessagingClient(http),
    ...createRulesClient(http),
    baseUrl: http.baseUrl,
    templates: {
      list: (query) => http.get<Template[]>('/admin/templates', { query: clean(query) }),
      get: (templateId) => http.get<Template>(`/admin/templates/${id(templateId)}`),
      create: (input) => http.post<Template>('/admin/templates', input),
      update: (templateId, patch) =>
        http.put<Template>(`/admin/templates/${id(templateId)}`, patch),
      remove: async (templateId) => {
        await http.delete(`/admin/templates/${id(templateId)}`);
      },
      preview: (key, request) =>
        http.post<RenderedContent>(`/admin/templates/${id(key)}/preview`, request),
      previewDraft: (request) => http.post<RenderedContent>('/admin/templates/preview', request),
    },
    layouts: {
      list: () => http.get<Layout[]>('/admin/layouts'),
      create: (input) => http.post<Layout>('/admin/layouts', input),
      update: (layoutId, patch) => http.put<Layout>(`/admin/layouts/${id(layoutId)}`, patch),
      remove: async (layoutId) => {
        await http.delete(`/admin/layouts/${id(layoutId)}`);
      },
    },
    messages: {
      list: (query) => http.get<MessagePage>('/admin/messages', { query: clean(query) }),
      get: (messageId) => http.get<MessageDetail>(`/admin/messages/${id(messageId)}`),
    },
    notifications: {
      broadcast: (input) => http.post<BroadcastResult>('/admin/notifications/broadcast', input),
    },
  };
}
