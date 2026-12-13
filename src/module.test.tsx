import { createEventBus, moduleSchema, type HttpClient } from '@konnectere/contracts';
import { act, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createContentClient, DEFAULT_CONTENT_BASE_URL } from './api/client';
import { getContentClient, setModuleHttp } from './api/default-client';
import { I18nProvider, messagesFor, setLocale, useT } from './i18n/i18n';
import { en, es } from './i18n/messages';
import contentModule, { contentModule as named } from './index';
import { ALL_PERMISSIONS } from './lib/permissions';
import { ContentHome } from './pages/content-home';
import { bff } from './test/bff';
import { renderWithProviders } from './test/render';
import { setupBffServer } from './test/setup-msw';

setupBffServer();

function fakeHttp() {
  const get = vi.fn().mockResolvedValue([]);
  const http = {
    baseUrl: '/api/content/v1',
    get,
    post: vi.fn().mockResolvedValue({}),
    put: vi.fn().mockResolvedValue({}),
    patch: vi.fn(),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  return { http: http as unknown as HttpClient, mocks: http };
}

describe('contentModule', () => {
  it('es el default export y el named export', () => {
    expect(contentModule).toBe(named);
  });

  it('cumple el esquema del contrato', () => {
    expect(() => moduleSchema.parse(contentModule)).not.toThrow();
    expect(contentModule.id).toBe('content');
    expect(contentModule.basePath).toBe('/content');
    expect(contentModule.permissions).toEqual(ALL_PERMISSIONS);
  });

  it('declara rutas privadas relativas al basePath', () => {
    expect(contentModule.routes.public).toBeUndefined();
    expect(contentModule.routes.private.map((r) => r.path ?? '(index)')).toEqual([
      '(index)',
      'templates',
      'templates/new',
      'templates/:id',
      'layouts',
      'messages',
      'broadcast',
      'broadcasts',
      'broadcasts/new',
      'broadcasts/:id',
      'broadcasts/:id/edit',
      'announcements',
      'announcements/new',
      'announcements/:id',
      'events',
      'preferences',
    ]);
    for (const route of contentModule.routes.private)
      expect(route.path?.startsWith('/')).not.toBe(true);
  });

  it('la navegación exige un permiso por ítem', () => {
    const [group] = contentModule.navigation;
    expect(group?.label).toBe('Contenido');
    expect(group?.children?.map((c) => [c.path, c.permission])).toEqual([
      ['/content/templates', 'content:templates.read'],
      ['/content/layouts', 'content:templates.read'],
      ['/content/messages', 'content:messages.read'],
      ['/content/broadcast', 'content:notifications.send'],
      ['/content/broadcasts', 'content:broadcasts.read'],
      ['/content/announcements', 'content:announcements.read'],
      ['/content/events', 'content:events.read'],
    ]);
    for (const child of group?.children ?? []) expect(child.icon).toBeTruthy();
  });

  it('init guarda el http del contexto y el locale', async () => {
    const { http, mocks } = fakeHttp();
    await contentModule.init?.({
      http,
      env: {},
      events: createEventBus(),
      session: { current: () => null, can: () => false, subscribe: () => () => {} },
      i18n: { locale: 'en' },
    });
    await getContentClient().templates.list();
    expect(mocks.get).toHaveBeenCalledWith('/admin/templates', { query: {} });
    expect(messagesFor('en').nav.content).toBe('Content');
    setModuleHttp(undefined);
    setLocale(undefined);
    expect(getContentClient().baseUrl).toBe(DEFAULT_CONTENT_BASE_URL);
  });

  it('init reconstruye la navegación según ctx.i18n.locale', async () => {
    const { http } = fakeHttp();
    const ctx = {
      http,
      env: {},
      events: createEventBus(),
      session: { current: () => null, can: () => false, subscribe: () => () => {} },
    };
    await contentModule.init?.({ ...ctx, i18n: { locale: 'en' } });
    expect(contentModule.navigation[0]?.label).toBe('Content');
    expect(contentModule.navigation[0]?.children?.[0]?.label).toBe(messagesFor('en').nav.templates);
    await contentModule.init?.(ctx);
    expect(contentModule.navigation[0]?.label).toBe(messagesFor('es').nav.content);
    setModuleHttp(undefined);
    setLocale(undefined);
  });

  it('cada ruta protegida niega el acceso sin el permiso (y exige escritura para crear)', async () => {
    for (const [path, perms] of [
      ['templates', ['content:messages.read']],
      ['templates/new', ['content:templates.read']],
      ['messages', ['content:templates.read']],
      ['broadcast', ['content:messages.read']],
    ] as const) {
      const route = contentModule.routes.private.find((r) => r.path === path);
      const view = renderWithProviders(null, {
        permissions: perms,
        routes: [{ path: '*', element: route?.element as ReactElement }],
      });
      expect(await screen.findByRole('alert')).toHaveTextContent('Acceso denegado');
      view.unmount();
    }
  });
});

describe('ContentHome', () => {
  const home = (permissions: string[]) =>
    renderWithProviders(null, {
      route: '/content',
      permissions,
      routes: [
        { path: '/content', element: <ContentHome /> },
        { path: '/content/templates', element: <p>vista plantillas</p> },
        { path: '/content/messages', element: <p>vista mensajes</p> },
        { path: '/content/broadcast', element: <p>vista difusión</p> },
      ],
    });

  it('redirige a la primera sección permitida', async () => {
    home(['content:messages.read']).unmount();
    home(['content:templates.read']);
    expect(await screen.findByText('vista plantillas')).toBeInTheDocument();
  });
  it('mensajes si no hay plantillas', async () => {
    home(['content:messages.read']);
    expect(await screen.findByText('vista mensajes')).toBeInTheDocument();
  });
  it('difusión si sólo puede enviar', async () => {
    home(['content:notifications.send']);
    expect(await screen.findByText('vista difusión')).toBeInTheDocument();
  });
  it('platform:admin ve plantillas', async () => {
    home(['platform:admin']);
    expect(await screen.findByText('vista plantillas')).toBeInTheDocument();
  });
  it('sin permisos de contenido muestra acceso denegado', async () => {
    home(['crm:contacts.read']);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'no tiene permisos sobre ningún apartado',
    );
  });
});

describe('i18n', () => {
  it('es y en tienen las mismas claves', () => {
    const shape = (value: unknown): unknown =>
      typeof value === 'object' && value !== null
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]))
        : typeof value;
    expect(shape(en)).toEqual(shape(es));
  });
  it('messagesFor resuelve regiones y cae en es', () => {
    expect(messagesFor('en-US')).toBe(en);
    expect(messagesFor('fr')).toBe(es);
  });
  it('I18nProvider tiene prioridad sobre el locale global', () => {
    function Probe() {
      return <p>{useT().nav.messages}</p>;
    }
    setLocale('es');
    const view = renderWithProviders(
      <I18nProvider locale="en">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByText('Messages')).toBeInTheDocument();
    view.unmount();
    renderWithProviders(<Probe />);
    expect(screen.getByText('Mensajes')).toBeInTheDocument();
  });
  it('useT es reactivo: setLocale re-renderiza a los componentes montados', () => {
    function Probe() {
      return <p>{useT().nav.messages}</p>;
    }
    setLocale('es');
    renderWithProviders(<Probe />);
    expect(screen.getByText('Mensajes')).toBeInTheDocument();
    act(() => setLocale('en'));
    expect(screen.getByText('Messages')).toBeInTheDocument();
    act(() => setLocale(undefined));
    expect(screen.getByText('Mensajes')).toBeInTheDocument();
  });
  it('los mensajes con funciones se formatean', () => {
    expect(es.editor.title('welcome', 2)).toBe('welcome · v2');
    expect(en.broadcast.confirm.toUsers(3)).toContain('3');
    for (const kind of ['unclosed', 'strayClose', 'invalidKey', 'empty'] as const) {
      expect(en.editor.errors[kind]('x')).toContain('x');
    }
    expect(en.editor.preview.meta('en')).toContain('en');
    expect(en.broadcast.result.recipientsCount(1)).toContain('1');
    expect(es.broadcast.result.recipientsCount(5)).toContain('5');
    expect(en.editor.savedNewVersion(2)).toContain('2');
    expect(en.templates.open('k')).toContain('k');
    expect(en.ledger.open('m')).toContain('m');
    expect(en.layouts.editTitle('b')).toContain('b');
    expect(en.broadcast.confirm.toPermission('p')).toContain('p');
    expect(bff.messages.length).toBeGreaterThan(0);
  });
});

describe('createContentClient', () => {
  it('arma rutas y limpia parámetros vacíos', async () => {
    const { http, mocks } = fakeHttp();
    const client = createContentClient({ http });
    expect(client.baseUrl).toBe('/api/content/v1');
    await client.templates.list({ channel: 'email', key: '' });
    expect(mocks.get).toHaveBeenLastCalledWith('/admin/templates', { query: { channel: 'email' } });
    await client.messages.list({ limit: 25, status: undefined, sourceService: 'crm-bff' });
    expect(mocks.get).toHaveBeenLastCalledWith('/admin/messages', {
      query: { limit: 25, sourceService: 'crm-bff' },
    });
    await client.templates.get('a/b');
    expect(mocks.get).toHaveBeenLastCalledWith('/admin/templates/a%2Fb');
    await client.templates.preview('welcome', { channel: 'email', data: {} });
    expect(mocks.post).toHaveBeenLastCalledWith('/admin/templates/welcome/preview', {
      channel: 'email',
      data: {},
    });
    await client.templates.previewDraft({ channel: 'sms', text: 'x', templateData: {} });
    expect(mocks.post).toHaveBeenLastCalledWith('/admin/templates/preview', {
      channel: 'sms',
      text: 'x',
      templateData: {},
    });
    await client.messages.list({ reference: 'user-1' });
    expect(mocks.get).toHaveBeenLastCalledWith('/admin/messages', {
      query: { reference: 'user-1' },
    });
    await client.templates.update('t', { bodyText: 'x' });
    expect(mocks.put).toHaveBeenLastCalledWith('/admin/templates/t', { bodyText: 'x' });
    await client.templates.remove('t');
    await client.layouts.remove('l');
    expect(mocks.delete).toHaveBeenCalledTimes(2);
    await client.layouts.update('l', { name: 'x', version: 3 });
    expect(mocks.put).toHaveBeenLastCalledWith('/admin/layouts/l', { name: 'x', version: 3 });
  });
  it('por defecto usa /api/content/v1', () => {
    expect(createContentClient().baseUrl).toBe('/api/content/v1');
    expect(createContentClient({ baseUrl: '/x/v1' }).baseUrl).toBe('/x/v1');
  });
});
