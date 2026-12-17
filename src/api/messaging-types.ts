import type { ContextField } from './rules-types';
import type { Channel, Severity } from './types';

export type TargetType = 'ALL' | 'TENANT' | 'GROUP' | 'UNIT' | 'USER';
export const TARGET_TYPES: readonly TargetType[] = ['ALL', 'TENANT', 'GROUP', 'UNIT', 'USER'];

/** Selector jerárquico: conjunción de los atributos presentes (o `user` exacto). */
export interface Selector {
  tenant?: string;
  group?: string;
  unit?: string;
  user?: string;
}

export interface Target {
  type: TargetType;
  selectors: Selector[];
}

export type BroadcastStatus = 'SCHEDULED' | 'SENDING' | 'SENT' | 'FAILED';
export const BROADCAST_STATUSES: readonly BroadcastStatus[] = [
  'SCHEDULED',
  'SENDING',
  'SENT',
  'FAILED',
];

/** Campos de contenido comunes a broadcasts y anuncios. */
export interface ContentView {
  id: string;
  title: string;
  body: string;
  severity: Severity;
  link: string | null;
  actionLabel: string | null;
  actionUrl: string | null;
  imageKey: string | null;
  target: Target;
  permission: string | null;
  expireAt: string | null;
  version: number;
  createdBy: string;
  updatedBy: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  active: boolean;
}

export interface Broadcast extends ContentView {
  category: string;
  publishAt: string;
  status: BroadcastStatus;
  recipients: number;
  sentAt: string | null;
  error: string | null;
  deletedBy: string | null;
  /** Sólo en el detalle de un broadcast ya enviado (agregados, nunca notificaciones personales). */
  stats?: { delivered: number; read: number };
}

export interface Announcement extends ContentView {
  priority: number;
  dailyCap: number;
  publishAt: string | null;
}

/** Cuerpo de alta/edición de contenido segmentado. `null` borra un campo opcional en la edición. */
export interface ContentInput {
  title: string;
  body: string;
  severity?: Severity | undefined;
  link?: string | null | undefined;
  actionLabel?: string | null | undefined;
  actionUrl?: string | null | undefined;
  imageKey?: string | null | undefined;
  target?: Target | undefined;
  permission?: string | null | undefined;
  expireAt?: string | null | undefined;
}

export interface BroadcastInput extends ContentInput {
  category?: string | undefined;
  publishAt?: string | undefined;
}
export type BroadcastPatch = Partial<BroadcastInput> & { version: number };

export interface AnnouncementInput extends ContentInput {
  priority?: number | undefined;
  dailyCap?: number | undefined;
  publishAt?: string | null | undefined;
}
export type AnnouncementPatch = Partial<AnnouncementInput> & { version: number };

export interface BroadcastListQuery {
  status?: BroadcastStatus | undefined;
  active?: 'true' | 'false' | undefined;
  q?: string | undefined;
  deleted?: 'true' | undefined;
  from?: string | undefined;
  to?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface CsvInvalidRow {
  row: number;
  reason: string;
  values: Record<string, string>;
}
export interface CsvReport {
  type: TargetType;
  total: number;
  valid: number;
  duplicates: number;
  invalidCount: number;
  invalid: CsvInvalidRow[];
  selectors: Selector[];
}

export interface RecipientsPreview {
  recipients: number;
  resolver: string;
}

export interface UploadTicket {
  key: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
  maxBytes: number;
}

export interface EventDefinition {
  id: string;
  key: string;
  name: string;
  description: string;
  category: string;
  severity: Severity;
  mandatory: boolean;
  system: boolean;
  defaultChannels: Channel[];
  templates: Partial<Record<Channel, string>>;
  /** Servicio productor dueño del evento (`null` = sistema). Ausente en servidores anteriores al motor de reglas. */
  source?: string | null;
  /** Campos de contexto que el productor declara (alimenta el editor de reglas). */
  contextSchema?: ContextField[];
  resourceType?: string | null;
  /** Reglas del evento: total y activas. */
  rules?: { total: number; active: number };
  active: boolean;
  version: number;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}
export interface EventInput {
  key: string;
  name: string;
  description?: string | undefined;
  category?: string | undefined;
  severity?: Severity | undefined;
  mandatory?: boolean | undefined;
  defaultChannels: Channel[];
  templates?: Partial<Record<Channel, string>> | undefined;
  active?: boolean | undefined;
}
export type EventPatch = Partial<Omit<EventInput, 'key'>> & { version: number };

/** Notificación del inbox con los campos agregados por el BFF (acción e imagen firmada). */
export interface InboxNotification {
  id: string;
  title: string;
  body: string;
  category: string;
  severity: Severity;
  link?: string;
  actionLabel?: string;
  actionUrl?: string;
  imageUrl?: string;
  data?: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface PendingAnnouncement {
  id: string;
  title: string;
  body: string;
  severity: Severity;
  link: string | null;
  actionLabel: string | null;
  actionUrl: string | null;
  imageUrl: string | null;
  priority: number;
  dailyCap: number;
  shownToday: number;
}

export interface ShownResult {
  shownToday: number;
  dailyCap: number;
  remaining: number;
  capped: boolean;
}

export interface PreferenceItem {
  eventKey: string;
  name: string;
  description: string;
  category: string;
  mandatory: boolean;
  channels: { channel: Channel; enabled: boolean; locked: boolean }[];
}
export interface PreferenceChange {
  eventKey: string;
  channel: Channel;
  enabled: boolean;
}

export type UnsubscribeScope = 'session' | 'device' | 'all';
