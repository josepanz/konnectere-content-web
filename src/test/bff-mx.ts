import { http, HttpResponse } from 'msw';
import type { Announcement, Broadcast, EventDefinition } from '../api/messaging-types';
import { BASE, problem, record } from './bff';
import { iso, makeAnnouncement, makeBroadcast, makeEvent, mx, STORAGE } from './bff-mx-data';

/** `If-Match` contra la versión: 428 si falta, 409 si no coincide, `undefined` si está bien. */
function versionProblem(request: Request, version: number) {
  const raw = request.headers.get('If-Match');
  if (!raw) return problem(428, 'Precondition Required');
  if (raw.replace(/\D/g, '') !== String(version)) return problem(409, 'Conflict');
  return undefined;
}

type Versioned = { id: string; version: number; active: boolean; updatedBy: string };

function crud<T extends Versioned>(
  path: string,
  list: () => T[],
  make: (input: Record<string, unknown>) => T,
) {
  const find = (id: unknown) => list().find((x) => x.id === id);
  return [
    http.get(`${BASE}/admin/${path}/:id`, async ({ request, params }) => {
      await record(request);
      const found = find(params['id']);
      return found ? HttpResponse.json(found) : problem(404, 'Not Found');
    }),
    http.post(`${BASE}/admin/${path}`, async ({ request }) => {
      const call = await record(request);
      return HttpResponse.json(make(call.body as Record<string, unknown>), { status: 201 });
    }),
    http.put(`${BASE}/admin/${path}/:id`, async ({ request, params }) => {
      const call = await record(request);
      const found = find(params['id']);
      if (!found) return problem(404, 'Not Found');
      const bad = versionProblem(request, found.version);
      if (bad) return bad;
      const { version: _v, ...patch } = call.body as Record<string, unknown>;
      Object.assign(found, patch, { version: found.version + 1, updatedBy: 'ana' });
      return HttpResponse.json(found);
    }),
    ...(['activate', 'deactivate'] as const).map((action) =>
      http.post(`${BASE}/admin/${path}/:id/${action}`, async ({ request, params }) => {
        await record(request);
        const found = find(params['id']);
        if (!found) return problem(404, 'Not Found');
        const bad = versionProblem(request, found.version);
        if (bad) return bad;
        Object.assign(found, { active: action === 'activate', version: found.version + 1 });
        return HttpResponse.json(found);
      }),
    ),
    http.delete(`${BASE}/admin/${path}/:id`, async ({ request, params }) => {
      await record(request);
      const found = find(params['id']);
      if (!found) return problem(404, 'Not Found');
      Object.assign(found, { deletedAt: iso(9) });
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}

const broadcastHandlers = () => [
  http.get(`${BASE}/admin/broadcasts`, async ({ request }) => {
    const call = await record(request);
    if (mx.failList) return problem(500, 'boom');
    const s = call.search;
    const rows = mx.broadcasts.filter(
      (b) =>
        (s.get('deleted') === 'true' || !b.deletedAt) &&
        (!s.get('status') || b.status === s.get('status')) &&
        (!s.get('active') || String(b.active) === s.get('active')) &&
        (!s.get('q') || b.title.toLowerCase().includes((s.get('q') ?? '').toLowerCase())),
    );
    const size = Number(s.get('limit') ?? 25);
    const start = s.get('cursor') === 'p2' ? size : 0;
    const items = rows.slice(start, start + size);
    return HttpResponse.json({ items, nextCursor: start + size < rows.length ? 'p2' : null });
  }),
  ...crud<Broadcast>(
    'broadcasts',
    () => mx.broadcasts,
    (input) => {
      const future =
        typeof input['publishAt'] === 'string' &&
        new Date(input['publishAt']).getTime() > Date.now();
      const created = makeBroadcast(100 + mx.next++, {
        ...(input as Partial<Broadcast>),
        status: future ? 'SCHEDULED' : 'SENT',
        publishAt: (input['publishAt'] as string | undefined) ?? iso(8),
        createdBy: 'ana',
        updatedBy: 'ana',
      });
      mx.broadcasts.push(created);
      return created;
    },
  ),
  http.post(`${BASE}/admin/broadcasts/recipients/preview`, async ({ request }) => {
    await record(request);
    return HttpResponse.json({ recipients: 7, resolver: 'claims' });
  }),
  http.post(`${BASE}/admin/broadcasts/recipients/csv`, async ({ request }) => {
    mx.csvBodies.push({
      contentType: request.headers.get('Content-Type'),
      text: await request.clone().text(),
      type: new URL(request.url).searchParams.get('type'),
    });
    await record(request);
    if (mx.csvFail)
      return problem(mx.csvFail.status, mx.csvFail.title, { detail: mx.csvFail.title });
    return HttpResponse.json(mx.csv);
  }),
  http.post(`${BASE}/admin/images/upload-url`, async ({ request }) => {
    const call = await record(request);
    const input = call.body as { contentType: string };
    return HttpResponse.json({
      key: 'images/00000000-0000-4000-8000-000000000001.png',
      uploadUrl: `${STORAGE}/upload/img-1?sig=x`,
      method: 'PUT',
      headers: { 'Content-Type': input.contentType },
      expiresAt: iso(9),
      maxBytes: 2_097_152,
    });
  }),
  http.put(`${STORAGE}/upload/:name`, async ({ request, params }) => {
    mx.uploads.push({
      name: String(params['name']),
      contentType: request.headers.get('Content-Type'),
    });
    return mx.imageFail
      ? new HttpResponse(null, { status: 403 })
      : new HttpResponse(null, { status: 204 });
  }),
];

const announcementHandlers = () => [
  http.get(`${BASE}/admin/announcements`, async ({ request }) => {
    await record(request);
    return HttpResponse.json({
      items: mx.announcements.filter((a) => !a.deletedAt),
      nextCursor: null,
    });
  }),
  ...crud<Announcement>(
    'announcements',
    () => mx.announcements,
    (input) => {
      const created = makeAnnouncement(100 + mx.next++, {
        ...(input as Partial<Announcement>),
        createdBy: 'ana',
      });
      mx.announcements.push(created);
      return created;
    },
  ),
];

const eventHandlers = () => [
  http.get(`${BASE}/admin/events`, async ({ request }) => {
    await record(request);
    return HttpResponse.json(mx.events);
  }),
  http.post(`${BASE}/admin/events`, async ({ request }) => {
    const call = await record(request);
    const input = call.body as { key: string };
    if (mx.events.some((e) => e.key === input.key))
      return problem(409, 'Conflict', { detail: 'Ya existe un evento con esa clave' });
    const created = makeEvent(input.key, call.body as Partial<EventDefinition>);
    mx.events.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  http.put(`${BASE}/admin/events/:id`, async ({ request, params }) => {
    const call = await record(request);
    const found = mx.events.find((e) => e.id === params['id']);
    if (!found) return problem(404, 'Not Found');
    const bad = versionProblem(request, found.version);
    if (bad) return bad;
    const { version: _v, ...patch } = call.body as Record<string, unknown>;
    Object.assign(found, patch, { version: found.version + 1 });
    return HttpResponse.json(found);
  }),
  http.delete(`${BASE}/admin/events/:id`, async ({ request, params }) => {
    await record(request);
    mx.events = mx.events.filter((e) => e.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
];

const inboxHandlers = () => [
  http.get(`${BASE}/notifications/me`, async ({ request }) => {
    await record(request);
    return HttpResponse.json({ items: mx.inbox, nextCursor: null });
  }),
  http.get(`${BASE}/notifications/me/unread-count`, async ({ request }) => {
    await record(request);
    return HttpResponse.json({ count: mx.inbox.filter((n) => !n.readAt).length });
  }),
  http.post(`${BASE}/notifications/me/read-all`, async ({ request }) => {
    await record(request);
    for (const n of mx.inbox) n.readAt = iso(9);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${BASE}/notifications/me/:id/read`, async ({ request, params }) => {
    await record(request);
    const found = mx.inbox.find((n) => n.id === params['id']);
    if (found) found.readAt = iso(9);
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete(`${BASE}/notifications/me/:id`, async ({ request, params }) => {
    await record(request);
    mx.inbox = mx.inbox.filter((n) => n.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${BASE}/notifications/me/announcements/pending`, async ({ request }) => {
    await record(request);
    return HttpResponse.json({ items: mx.pending });
  }),
  http.post(`${BASE}/notifications/me/announcements/:id/shown`, async ({ request, params }) => {
    await record(request);
    mx.shown.push(String(params['id']));
    return HttpResponse.json({ shownToday: 1, dailyCap: 1, remaining: 0, capped: false });
  }),
  http.get(`${BASE}/notifications/me/preferences`, async ({ request }) => {
    await record(request);
    return HttpResponse.json({ items: mx.prefs });
  }),
  http.put(`${BASE}/notifications/me/preferences`, async ({ request }) => {
    const call = await record(request);
    const changes = (
      call.body as { preferences: { eventKey: string; channel: string; enabled: boolean }[] }
    ).preferences;
    for (const change of changes) {
      const item = mx.prefs.find((p) => p.eventKey === change.eventKey);
      const channel = item?.channels.find((c) => c.channel === change.channel);
      if (channel) channel.enabled = change.enabled;
    }
    return HttpResponse.json({ items: mx.prefs });
  }),
];

/** Se evalúa al crear el servidor (después de cargar `bff.ts`: evita el ciclo de imports). */
export const mxHandlers = () => [
  ...broadcastHandlers(),
  ...announcementHandlers(),
  ...eventHandlers(),
  ...inboxHandlers(),
];
