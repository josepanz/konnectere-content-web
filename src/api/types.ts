export type Channel = 'email' | 'sms' | 'push' | 'inbox';
export const CHANNELS: readonly Channel[] = ['email', 'sms', 'push', 'inbox'];

export type MessageStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'UNAVAILABLE';
export const MESSAGE_STATUSES: readonly MessageStatus[] = [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'UNAVAILABLE',
];

export type Severity = 'info' | 'success' | 'warning' | 'error';
export const SEVERITIES: readonly Severity[] = ['info', 'success', 'warning', 'error'];

export type ContentPolicy = 'NONE' | 'AUDIT';

/** Una versión de plantilla (`GET /admin/templates[/:id]`). */
export interface Template {
  id: string;
  key: string;
  channel: Channel;
  locale: string;
  subject: string | null;
  bodyHtml: string | null;
  bodyText: string;
  version: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateInput {
  key: string;
  channel: Channel;
  locale: string;
  subject?: string | null | undefined;
  bodyHtml?: string | null | undefined;
  bodyText: string;
  active?: boolean | undefined;
}

export type TemplatePatch = Partial<
  Pick<TemplateInput, 'subject' | 'bodyHtml' | 'bodyText' | 'active'>
>;

export interface TemplateListQuery {
  key?: string | undefined;
  channel?: Channel | undefined;
}

export interface PreviewRequest {
  channel: Channel;
  locale?: string | undefined;
  brandId?: string | undefined;
  data: Record<string, unknown>;
}

/** Borrador de plantilla que se renderiza sin persistir (`POST /admin/templates/preview`). */
export interface DraftPreviewRequest {
  channel: Channel;
  locale?: string | undefined;
  brandId?: string | undefined;
  subject?: string | undefined;
  html?: string | undefined;
  text?: string | undefined;
  templateData: Record<string, unknown>;
}

export interface RenderedContent {
  subject?: string;
  html?: string;
  text: string;
  templateKey: string;
  templateVersion: number;
  locale: string;
}

export interface Layout {
  id: string;
  brandId: string;
  name: string;
  headerHtml: string;
  footerHtml: string;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  /** Concurrencia optimista: el servidor exige la versión leída para reemplazar o editar (428 sin ella, 409 si cambió). */
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** `version` sólo se envía al reemplazar el layout existente de la marca. */
export type LayoutInput = Omit<Layout, 'id' | 'version' | 'createdAt' | 'updatedAt'> & {
  version?: number;
};
export type LayoutPatch = Partial<Omit<LayoutInput, 'brandId'>> & { version: number };

export interface MessageSummary {
  id: string;
  channel: Channel;
  provider: string | null;
  status: MessageStatus;
  sourceService: string;
  userReference: string | null;
  requestId: string | null;
  recipient: string | null;
  templateKey: string | null;
  contentPolicy: ContentPolicy;
  hasContent: boolean;
  contentExpiresAt: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Detalle: `content` sólo llega con `content:messages.read-content` y política AUDIT vigente. */
export interface MessageDetail extends MessageSummary {
  content?: unknown;
}

export interface MessagePage {
  items: MessageSummary[];
  nextCursor: string | null;
}

export interface MessageQuery {
  status?: MessageStatus | undefined;
  channel?: Channel | undefined;
  sourceService?: string | undefined;
  /** Usuario que originó el mensaje (`userReference`); coincidencia exacta en el servidor. */
  reference?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
}

export interface BroadcastInput {
  title: string;
  body: string;
  severity?: Severity | undefined;
  category?: string | undefined;
  link?: string | undefined;
  userIds?: string[] | undefined;
  permission?: string | undefined;
  contentPolicy?: ContentPolicy | undefined;
}

export interface MessageResult {
  id: string;
  channel: Channel;
  status: MessageStatus;
  provider: string | null;
  idempotencyKey: string;
  error: string | null;
  replayed: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Respuesta de un broadcast: el mensaje del ledger más la cantidad de destinatarios resueltos. */
export interface BroadcastResult extends MessageResult {
  recipients: number;
}
