import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { createContentClient } from './client';
import { BASE, callsTo, server } from '../test/bff';
import { makeBroadcast, mx, STORAGE } from '../test/bff-mx-data';
import { setupBffServer } from '../test/setup-msw';

setupBffServer();
const client = () => createContentClient({ baseUrl: BASE });

describe('cliente de mensajería', () => {
  it('lista broadcasts con filtros limpios y cursor', async () => {
    mx.broadcasts = [makeBroadcast(1)];
    const page = await client().broadcasts.list({ status: 'SENT', q: '', limit: 10 });
    expect(page.items).toHaveLength(1);
    const call = callsTo('GET', '/admin/broadcasts')[0];
    expect(call?.search.get('status')).toBe('SENT');
    expect(call?.search.has('q')).toBe(false);
    expect(call?.search.get('limit')).toBe('10');
  });

  it('envía If-Match en ediciones, activar y desactivar', async () => {
    mx.broadcasts = [makeBroadcast(1, { version: 3 })];
    const seen: (string | null)[] = [];
    server.events.on('request:start', ({ request }) => seen.push(request.headers.get('If-Match')));
    await client().broadcasts.update('b-1', { title: 'N', version: 3 });
    await client().broadcasts.deactivate('b-1', 4);
    await client().broadcasts.activate('b-1', 5);
    server.events.removeAllListeners();
    expect(seen).toEqual(['"3"', '"4"', '"5"']);
  });

  it('valida el CSV como text/csv con el tipo en la query', async () => {
    mx.csv = {
      type: 'UNIT',
      total: 1,
      valid: 1,
      duplicates: 0,
      invalidCount: 0,
      invalid: [],
      selectors: [{ unit: 'a' }],
    };
    const report = await client().broadcasts.validateCsv('UNIT', 'unit\na');
    expect(report.valid).toBe(1);
    expect(mx.csvBodies[0]).toEqual({ contentType: 'text/csv', text: 'unit\na', type: 'UNIT' });
  });

  it('el CSV manda el token CSRF __Host- con el prefijo de COOKIE_PREFIX', async () => {
    mx.csv = {
      type: 'UNIT',
      total: 1,
      valid: 1,
      duplicates: 0,
      invalidCount: 0,
      invalid: [],
      selectors: [{ unit: 'a' }],
    };
    const runtime = window as Window & { __KNX_ENV__?: Record<string, unknown> };
    runtime.__KNX_ENV__ = { COOKIE_PREFIX: 'acme' };
    // jsdom no acepta cookies `__Host-` (exigen Secure): se simula lo que vería el navegador.
    const cookies = vi
      .spyOn(document, 'cookie', 'get')
      .mockReturnValue('knx_csrf=otro; acme_csrf=plano; __Host-acme_csrf=tok-host');
    const spy = vi.spyOn(globalThis, 'fetch');
    try {
      await client().broadcasts.validateCsv('UNIT', 'unit\na');
      const headers = new Headers(spy.mock.calls.at(-1)?.[1]?.headers);
      expect(headers.get('X-CSRF-Token')).toBe('tok-host');
    } finally {
      delete runtime.__KNX_ENV__;
      cookies.mockRestore();
      spy.mockRestore();
    }
  });

  it('un CSV rechazado lanza ProblemError con el estado', async () => {
    mx.csvFail = { status: 413, title: 'Demasiadas filas' };
    await expect(client().broadcasts.validateCsv('USER', 'userId\na')).rejects.toMatchObject({
      status: 413,
    });
  });

  it('sube la imagen directo a la URL prefirmada con las cabeceras del ticket', async () => {
    const ticket = await client().images.uploadUrl({ contentType: 'image/png', size: 3 });
    await client().images.upload(ticket, new Blob(['abc'], { type: 'image/png' }));
    expect(mx.uploads).toEqual([{ name: 'img-1', contentType: 'image/png' }]);
    expect(ticket.uploadUrl.startsWith(STORAGE)).toBe(true);
  });

  it('falla si el storage rechaza la subida', async () => {
    mx.imageFail = true;
    const ticket = await client().images.uploadUrl({ contentType: 'image/png', size: 3 });
    await expect(client().images.upload(ticket, new Blob(['abc']))).rejects.toMatchObject({
      status: 403,
    });
  });

  it('inbox: lista, contador, leer, borrar y URL del stream', async () => {
    mx.inbox = [
      {
        id: 'n1',
        title: 'x',
        body: 'y',
        category: 'g',
        severity: 'info',
        readAt: null,
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];
    const c = client();
    expect((await c.inbox.list({ unread: true, limit: 5 })).items).toHaveLength(1);
    expect(callsTo('GET', '/notifications/me')[0]?.search.get('unread')).toBe('true');
    expect(await c.inbox.unreadCount()).toEqual({ count: 1 });
    await c.inbox.markRead('n1');
    expect(await c.inbox.unreadCount()).toEqual({ count: 0 });
    await c.inbox.markAllRead();
    await c.inbox.remove('n1');
    expect(c.inbox.streamUrl()).toBe(`${BASE}/notifications/me/stream`);
  });

  it('unsubscribePush envía el alcance', async () => {
    server.use(
      http.post(`${BASE}/push/subscriptions/unsubscribe`, () => HttpResponse.json({ removed: 2 })),
    );
    expect(await client().inbox.unsubscribePush('device', 'dev-123456')).toEqual({ removed: 2 });
  });

  it('eventos y anuncios: CRUD básico', async () => {
    const c = client();
    const ev = await c.events.create({ key: 'a.b', name: 'AB', defaultChannels: ['inbox'] });
    expect((await c.events.list()).map((e) => e.key)).toEqual(['a.b']);
    await c.events.update(ev.id, { name: 'X', version: 1 });
    await c.events.remove(ev.id);
    expect(await c.events.list()).toEqual([]);
    const ann = await c.announcements.create({
      title: 'T',
      body: 'B',
      target: { type: 'ALL', selectors: [] },
    });
    expect((await c.announcements.list()).items).toHaveLength(1);
    await c.announcements.update(ann.id, { priority: 3, version: 1 });
    await c.announcements.deactivate(ann.id, 2);
    await c.announcements.activate(ann.id, 3);
    await c.announcements.remove(ann.id);
    expect((await c.announcements.list()).items).toHaveLength(0);
  });
});
