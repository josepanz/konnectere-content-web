import {
  CSRF_COOKIE,
  CSRF_HEADER,
  ProblemError,
  problemFromResponse,
  type HttpClient,
} from '@konnectere/contracts';
import type {
  Announcement,
  AnnouncementInput,
  AnnouncementPatch,
  Broadcast,
  BroadcastInput,
  BroadcastListQuery,
  BroadcastPatch,
  CsvReport,
  EventDefinition,
  EventInput,
  EventPatch,
  InboxNotification,
  Page,
  PendingAnnouncement,
  PreferenceChange,
  PreferenceItem,
  RecipientsPreview,
  ShownResult,
  Target,
  TargetType,
  UnsubscribeScope,
  UploadTicket,
} from './messaging-types';

function clean(query: object | undefined): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query ?? {}) as [string, unknown][]) {
    if ((typeof value === 'string' && value !== '') || typeof value === 'number') out[key] = value;
  }
  return out;
}

const ifMatch = (version: number) => ({ headers: { 'If-Match': `"${String(version)}"` } });

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

/** Lanza un `ProblemError` con el problem+json de una respuesta no 2xx hecha con `fetch` directo. */
async function failWith(response: Response): Promise<never> {
  throw new ProblemError(await problemFromResponse(response));
}

export interface MessagingClient {
  broadcasts: {
    list(query?: BroadcastListQuery): Promise<Page<Broadcast>>;
    get(id: string): Promise<Broadcast>;
    create(input: BroadcastInput): Promise<Broadcast>;
    update(id: string, patch: BroadcastPatch): Promise<Broadcast>;
    activate(id: string, version: number): Promise<Broadcast>;
    deactivate(id: string, version: number): Promise<Broadcast>;
    remove(id: string): Promise<void>;
    previewRecipients(input: {
      target?: Target | undefined;
      permission?: string | undefined;
    }): Promise<RecipientsPreview>;
    /** Valida un CSV de destinatarios (se envía como `text/csv`). */
    validateCsv(type: Exclude<TargetType, 'ALL'>, csv: string): Promise<CsvReport>;
  };
  images: {
    uploadUrl(input: { contentType: string; size: number }): Promise<UploadTicket>;
    /** Sube el archivo directo al storage con la URL prefirmada y sus cabeceras. */
    upload(ticket: UploadTicket, file: Blob): Promise<void>;
  };
  announcements: {
    list(query?: { active?: 'true' | 'false'; cursor?: string }): Promise<Page<Announcement>>;
    get(id: string): Promise<Announcement>;
    create(input: AnnouncementInput): Promise<Announcement>;
    update(id: string, patch: AnnouncementPatch): Promise<Announcement>;
    activate(id: string, version: number): Promise<Announcement>;
    deactivate(id: string, version: number): Promise<Announcement>;
    remove(id: string): Promise<void>;
  };
  events: {
    list(): Promise<EventDefinition[]>;
    create(input: EventInput): Promise<EventDefinition>;
    update(id: string, patch: EventPatch): Promise<EventDefinition>;
    remove(id: string): Promise<void>;
  };
  inbox: {
    list(query?: {
      cursor?: string;
      limit?: number;
      unread?: boolean;
    }): Promise<Page<InboxNotification>>;
    unreadCount(): Promise<{ count: number }>;
    markRead(id: string): Promise<void>;
    markAllRead(): Promise<void>;
    remove(id: string): Promise<void>;
    /** URL del stream SSE (`EventSource`). */
    streamUrl(): string;
    pendingAnnouncements(): Promise<{ items: PendingAnnouncement[] }>;
    announcementShown(id: string): Promise<ShownResult>;
    preferences(): Promise<{ items: PreferenceItem[] }>;
    savePreferences(preferences: PreferenceChange[]): Promise<{ items: PreferenceItem[] }>;
    unsubscribePush(scope: UnsubscribeScope, deviceId?: string): Promise<{ removed: number }>;
  };
}

const enc = encodeURIComponent;
const adminPath = (base: string, id: string) => `/admin/${base}/${enc(id)}`;

function csrfHeaders(): Record<string, string> {
  const token = readCookie(CSRF_COOKIE);
  return token ? { [CSRF_HEADER]: token } : {};
}

function broadcastsClient(http: HttpClient): MessagingClient['broadcasts'] {
  return {
    list: (query) => http.get('/admin/broadcasts', { query: clean(query) }),
    get: (id) => http.get(adminPath('broadcasts', id)),
    create: (input) => http.post('/admin/broadcasts', input),
    update: (id, patch) => http.put(adminPath('broadcasts', id), patch, ifMatch(patch.version)),
    activate: (id, version) =>
      http.post(`${adminPath('broadcasts', id)}/activate`, {}, ifMatch(version)),
    deactivate: (id, version) =>
      http.post(`${adminPath('broadcasts', id)}/deactivate`, {}, ifMatch(version)),
    remove: async (id) => {
      await http.delete(adminPath('broadcasts', id));
    },
    previewRecipients: (input) => http.post('/admin/broadcasts/recipients/preview', input),
    validateCsv: async (type, csv) => {
      const url = `${http.baseUrl}/admin/broadcasts/recipients/csv?type=${type}`;
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'text/csv', ...csrfHeaders() },
        body: csv,
      });
      if (!response.ok) return failWith(response);
      return (await response.json()) as CsvReport;
    },
  };
}

function imagesClient(http: HttpClient): MessagingClient['images'] {
  return {
    uploadUrl: (input) => http.post('/admin/images/upload-url', input),
    upload: async (ticket, file) => {
      // Va directo al storage: sin cookies de sesión ni CSRF (la firma de la URL es la autorización).
      const response = await fetch(ticket.uploadUrl, {
        method: ticket.method,
        headers: ticket.headers,
        body: file,
      });
      if (!response.ok) return failWith(response);
    },
  };
}

function announcementsClient(http: HttpClient): MessagingClient['announcements'] {
  return {
    list: (query) => http.get('/admin/announcements', { query: clean(query) }),
    get: (id) => http.get(adminPath('announcements', id)),
    create: (input) => http.post('/admin/announcements', input),
    update: (id, patch) => http.put(adminPath('announcements', id), patch, ifMatch(patch.version)),
    activate: (id, version) =>
      http.post(`${adminPath('announcements', id)}/activate`, {}, ifMatch(version)),
    deactivate: (id, version) =>
      http.post(`${adminPath('announcements', id)}/deactivate`, {}, ifMatch(version)),
    remove: async (id) => {
      await http.delete(adminPath('announcements', id));
    },
  };
}

function eventsClient(http: HttpClient): MessagingClient['events'] {
  return {
    list: () => http.get('/admin/events'),
    create: (input) => http.post('/admin/events', input),
    update: (id, patch) => http.put(adminPath('events', id), patch, ifMatch(patch.version)),
    remove: async (id) => {
      await http.delete(adminPath('events', id));
    },
  };
}

function inboxClient(http: HttpClient): MessagingClient['inbox'] {
  const unit = async (promise: Promise<unknown>) => {
    await promise;
  };
  return {
    list: (query) =>
      http.get('/notifications/me', {
        query: {
          ...clean({ cursor: query?.cursor, limit: query?.limit }),
          ...(query?.unread ? { unread: 'true' } : {}),
        },
      }),
    unreadCount: () => http.get('/notifications/me/unread-count'),
    markRead: (id) => unit(http.post(`/notifications/me/${enc(id)}/read`)),
    markAllRead: () => unit(http.post('/notifications/me/read-all')),
    remove: (id) => unit(http.delete(`/notifications/me/${enc(id)}`)),
    streamUrl: () => `${http.baseUrl}/notifications/me/stream`,
    pendingAnnouncements: () => http.get('/notifications/me/announcements/pending'),
    announcementShown: (id) => http.post(`/notifications/me/announcements/${enc(id)}/shown`),
    preferences: () => http.get('/notifications/me/preferences'),
    savePreferences: (preferences) => http.put('/notifications/me/preferences', { preferences }),
    unsubscribePush: (scope, deviceId) =>
      http.post('/push/subscriptions/unsubscribe', { scope, ...(deviceId ? { deviceId } : {}) }),
  };
}

/** Cliente de mensajería avanzada: broadcasts, anuncios, eventos, imágenes e inbox del usuario. */
export function createMessagingClient(http: HttpClient): MessagingClient {
  return {
    broadcasts: broadcastsClient(http),
    images: imagesClient(http),
    announcements: announcementsClient(http),
    events: eventsClient(http),
    inbox: inboxClient(http),
  };
}
