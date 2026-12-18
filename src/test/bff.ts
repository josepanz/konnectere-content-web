import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { mxHandlers } from './bff-mx';
import { resetMx } from './bff-mx-data';
import { rulesHandlers } from './bff-rules';
import { resetRx } from './bff-rules-data';
import type { Layout, MessageDetail, MessageSummary, Template } from '../api/types';

export const BASE = '/api/content/v1';

export function problem(status: number, title: string, extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { type: 'about:blank', title, status, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

const iso = (day: number) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;

export function makeTemplate(overrides: Partial<Template> = {}): Template {
  return {
    id: 't-welcome-es',
    key: 'welcome',
    channel: 'email',
    locale: 'es',
    subject: 'Bienvenido {{name}}',
    bodyHtml: '<p>Hola {{name}}</p>',
    bodyText: 'Hola {{name}}',
    version: 1,
    active: true,
    createdAt: iso(1),
    updatedAt: iso(2),
    ...overrides,
  };
}

export function makeLayout(overrides: Partial<Layout> = {}): Layout {
  return {
    id: 'l-default',
    brandId: 'default',
    name: 'Konnectere',
    headerHtml: '<h1>{{brandName}}</h1>',
    footerHtml: '<small>Pie</small>',
    primaryColor: '#2563eb',
    backgroundColor: '#f4f4f5',
    textColor: '#18181b',
    version: 1,
    createdAt: iso(1),
    updatedAt: iso(2),
    ...overrides,
  };
}

export function makeMessage(
  index: number,
  overrides: Partial<MessageSummary> = {},
): MessageSummary {
  return {
    id: `m-${index}`,
    channel: 'email',
    provider: 'smtp',
    status: 'ACCEPTED',
    sourceService: 'crm-bff',
    userReference: `user-${index}`,
    requestId: `req-${index}`,
    recipient: `u${index}@e***.test`,
    templateKey: 'welcome',
    contentPolicy: 'NONE',
    hasContent: false,
    contentExpiresAt: null,
    error: null,
    createdAt: iso(3),
    updatedAt: iso(3),
    ...overrides,
  };
}

export interface RecordedCall {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

/** Estado mutable del servicio de contenido simulado. */
export const bff = {
  templates: [] as Template[],
  layouts: [] as Layout[],
  messages: [] as MessageSummary[],
  /** Contenido descifrado por id (el BFF sólo lo manda con `read-content`). */
  contents: {} as Record<string, unknown>,
  /** Simula que la sesión tiene `content:messages.read-content`. */
  includeContent: false,
  calls: [] as RecordedCall[],
  nextId: 100,
};

export function seed(): void {
  bff.templates = [
    makeTemplate(),
    makeTemplate({
      id: 't-welcome-en',
      locale: 'en',
      subject: 'Welcome {{name}}',
      bodyText: 'Hi {{name}}',
    }),
    makeTemplate({
      id: 't-notice-es',
      key: 'generic-notice',
      channel: 'inbox',
      subject: 'Aviso',
      bodyHtml: null,
      bodyText: '{{message}}',
    }),
  ];
  bff.layouts = [makeLayout()];
  bff.messages = [
    makeMessage(1),
    makeMessage(2, {
      channel: 'sms',
      status: 'REJECTED',
      sourceService: 'auth-bff',
      recipient: '+595***00',
    }),
    makeMessage(3, {
      channel: 'inbox',
      status: 'PENDING',
      recipient: '2 usuarios',
      templateKey: null,
    }),
  ];
  bff.contents = {};
  bff.includeContent = false;
  bff.calls = [];
  bff.nextId = 100;
}

export function resetBff(): void {
  seed();
  resetMx();
  resetRx();
}
seed();

export async function record(request: Request): Promise<RecordedCall> {
  const url = new URL(request.url);
  let body: unknown;
  if (request.method !== 'GET' && request.method !== 'DELETE') {
    body = await request.json().catch(() => undefined);
  }
  const call = {
    method: request.method,
    path: url.pathname.replace(BASE, ''),
    search: url.searchParams,
    body,
  };
  bff.calls.push(call);
  return call;
}

export const callsTo = (method: string, path: string): RecordedCall[] =>
  bff.calls.filter((c) => c.method === method && c.path === path);

function render(source: string | null, data: Record<string, unknown>): string | null {
  if (source === null) return null;
  const missing: string[] = [];
  const out = source.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_m, key: string) => {
    const value = data[key];
    if (typeof value !== 'string') {
      missing.push(key);
      return '';
    }
    return value;
  });
  if (missing.length > 0) throw new Error(`Faltan variables: ${missing.join(', ')}`);
  return out;
}

export const handlers = [
  http.get(`${BASE}/admin/templates`, async ({ request }) => {
    const call = await record(request);
    const channel = call.search.get('channel');
    const key = call.search.get('key');
    return HttpResponse.json(
      bff.templates.filter((t) => (!channel || t.channel === channel) && (!key || t.key === key)),
    );
  }),
  http.get(`${BASE}/admin/templates/:id`, async ({ request, params }) => {
    await record(request);
    const found = bff.templates.find((t) => t.id === params['id']);
    return found ? HttpResponse.json(found) : problem(404, 'Not Found');
  }),
  http.post(`${BASE}/admin/templates`, async ({ request }) => {
    const call = await record(request);
    const input = call.body as Partial<Template> & {
      key: string;
      channel: Template['channel'];
      locale: string;
    };
    const version =
      Math.max(
        0,
        ...bff.templates
          .filter(
            (t) => t.key === input.key && t.channel === input.channel && t.locale === input.locale,
          )
          .map((t) => t.version),
      ) + 1;
    const created = makeTemplate({ ...input, id: `t-${bff.nextId++}`, version });
    bff.templates.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  http.put(`${BASE}/admin/templates/:id`, async ({ request, params }) => {
    const call = await record(request);
    const index = bff.templates.findIndex((t) => t.id === params['id']);
    const current = bff.templates[index];
    if (!current) return problem(404, 'Not Found');
    const updated = { ...current, ...(call.body as Partial<Template>) };
    bff.templates[index] = updated;
    return HttpResponse.json(updated);
  }),
  http.delete(`${BASE}/admin/templates/:id`, async ({ request, params }) => {
    await record(request);
    bff.templates = bff.templates.filter((t) => t.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  // Borrador del editor: se renderiza sin persistir (no toca `bff.templates`).
  http.post(`${BASE}/admin/templates/preview`, async ({ request }) => {
    const call = await record(request);
    const body = call.body as {
      channel: Template['channel'];
      locale?: string;
      subject?: string;
      html?: string;
      text?: string;
      templateData: Record<string, unknown>;
    };
    if (body.channel === 'email' && !body.subject) {
      return problem(400, 'Bad Request', { detail: 'email requiere subject' });
    }
    if (!body.text && !(body.channel === 'email' && body.html)) {
      return problem(400, 'Bad Request', { detail: 'el borrador requiere `text`' });
    }
    try {
      const subject = render(body.subject ?? null, body.templateData);
      const html = render(body.html ?? null, body.templateData);
      return HttpResponse.json({
        ...(subject ? { subject } : {}),
        ...(html ? { html: `<div class="layout">${html}</div>` } : {}),
        text: render(body.text ?? '', body.templateData),
        templateKey: '',
        templateVersion: 0,
        locale: body.locale ?? 'es',
      });
    } catch (error) {
      return problem(422, 'Unprocessable Entity', { detail: (error as Error).message });
    }
  }),
  http.post(`${BASE}/admin/templates/:key/preview`, async ({ request, params }) => {
    const call = await record(request);
    const body = call.body as {
      channel: Template['channel'];
      locale?: string;
      data: Record<string, unknown>;
    };
    const template = bff.templates.find(
      (t) =>
        t.key === params['key'] &&
        t.channel === body.channel &&
        t.locale === (body.locale ?? 'es') &&
        t.active,
    );
    if (!template)
      return problem(422, 'Unprocessable Entity', { detail: 'Plantilla no encontrada o inactiva' });
    try {
      const subject = render(template.subject, body.data);
      const html = render(template.bodyHtml, body.data);
      return HttpResponse.json({
        ...(subject ? { subject } : {}),
        ...(html ? { html: `<div class="layout">${html}</div>` } : {}),
        text: render(template.bodyText, body.data),
        templateKey: template.key,
        templateVersion: template.version,
        locale: template.locale,
      });
    } catch (error) {
      return problem(422, 'Unprocessable Entity', { detail: (error as Error).message });
    }
  }),

  http.get(`${BASE}/admin/layouts`, async ({ request }) => {
    await record(request);
    return HttpResponse.json(bff.layouts);
  }),
  http.post(`${BASE}/admin/layouts`, async ({ request }) => {
    const call = await record(request);
    const { version, ...input } = call.body as Omit<Layout, 'id' | 'createdAt' | 'updatedAt'>;
    const existing = bff.layouts.findIndex((l) => l.brandId === input.brandId);
    const current = bff.layouts[existing];
    // Como content: reemplazar sin versión es 428 y con una desfasada 409.
    if (current && version === undefined) return problem(428, 'Precondition Required');
    if (current && version !== current.version) return problem(409, 'Conflict');
    const layout = makeLayout({
      ...input,
      id: current?.id ?? `l-${bff.nextId++}`,
      version: current ? current.version + 1 : 1,
    });
    if (existing >= 0) bff.layouts[existing] = layout;
    else bff.layouts.push(layout);
    return HttpResponse.json(layout, { status: 201 });
  }),
  http.put(`${BASE}/admin/layouts/:id`, async ({ request, params }) => {
    const call = await record(request);
    const index = bff.layouts.findIndex((l) => l.id === params['id']);
    const current = bff.layouts[index];
    if (!current) return problem(404, 'Not Found');
    const { version, ...patch } = call.body as Partial<Layout>;
    if (version === undefined) return problem(428, 'Precondition Required');
    if (version !== current.version) return problem(409, 'Conflict');
    const updated = { ...current, ...patch, version: current.version + 1 };
    bff.layouts[index] = updated;
    return HttpResponse.json(updated);
  }),
  http.delete(`${BASE}/admin/layouts/:id`, async ({ request, params }) => {
    await record(request);
    bff.layouts = bff.layouts.filter((l) => l.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${BASE}/admin/messages`, async ({ request }) => {
    const { search } = await record(request);
    const limit = Number(search.get('limit') ?? 20);
    const offset = Number(search.get('cursor') ?? 0);
    const from = search.get('from');
    const to = search.get('to');
    const filtered = bff.messages.filter(
      (m) =>
        (!search.get('channel') || m.channel === search.get('channel')) &&
        (!search.get('status') || m.status === search.get('status')) &&
        (!search.get('sourceService') || m.sourceService === search.get('sourceService')) &&
        (!search.get('reference') || m.userReference === search.get('reference')) &&
        (!from || m.createdAt >= from) &&
        (!to || m.createdAt <= to),
    );
    const items = filtered.slice(offset, offset + limit);
    const next = offset + limit < filtered.length ? String(offset + limit) : null;
    return HttpResponse.json({ items, nextCursor: next });
  }),
  http.get(`${BASE}/admin/messages/:id`, async ({ request, params }) => {
    await record(request);
    const found = bff.messages.find((m) => m.id === params['id']);
    if (!found) return problem(404, 'Not Found');
    const detail: MessageDetail = { ...found };
    const content = bff.contents[found.id];
    if (bff.includeContent && found.hasContent && content !== undefined) detail.content = content;
    return HttpResponse.json(detail);
  }),

  http.post(`${BASE}/admin/notifications/broadcast`, async ({ request }) => {
    const call = await record(request);
    const userIds = (call.body as { userIds?: string[] } | undefined)?.userIds;
    return HttpResponse.json(
      {
        recipients: userIds?.length ?? 7,
        id: 'm-broadcast-1',
        channel: 'inbox',
        status: 'ACCEPTED',
        provider: 'inbox',
        idempotencyKey: 'admin-1',
        error: null,
        replayed: false,
        createdAt: iso(4),
        updatedAt: iso(4),
      },
      { status: 201 },
    );
  }),
];

export const server = setupServer(...handlers, ...mxHandlers(), ...rulesHandlers());
