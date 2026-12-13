import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type {
  InboxNotification,
  PendingAnnouncement,
  PreferenceItem,
} from '../api/messaging-types';
import { BASE, callsTo, server } from '../test/bff';
import { mx } from '../test/bff-mx-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { LoginAnnouncements } from './login-announcements';
import { NotificationBell } from './notification-bell';
import { NotificationPreferences } from './notification-preferences';
import { ContentInboxProvider } from './inbox-context';
import type { StreamSource } from './use-inbox';

setupBffServer();

class FakeStream implements StreamSource {
  static all: FakeStream[] = [];
  listeners = new Map<string, (e: MessageEvent<string>) => void>();
  onerror: ((e: Event) => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeStream.all.push(this);
  }
  addEventListener(type: string, l: (e: MessageEvent<string>) => void) {
    this.listeners.set(type, l);
  }
  close() {
    this.closed = true;
  }
  emit(type: string, data: unknown) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }
}
const factory = (url: string) => new FakeStream(url);
const note = (id: string, over: Partial<InboxNotification> = {}): InboxNotification => ({
  id,
  title: `Título ${id}`,
  body: `Cuerpo ${id}`,
  category: 'general',
  severity: 'info',
  readAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...over,
});

describe('NotificationBell', () => {
  it('muestra el contador, lista y marca como leída', async () => {
    FakeStream.all = [];
    const user = userEvent.setup();
    mx.inbox = [note('n1'), note('n2', { readAt: '2026-12-02T10:00:00.000Z' })];
    renderWithProviders(<NotificationBell createStream={factory} />);
    const bell = await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' });
    await user.click(bell);
    expect(await screen.findByText('Título n1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Marcar como leída' }));
    await waitFor(() => expect(callsTo('POST', '/notifications/me/n1/read')).toHaveLength(1));
    expect(await screen.findByRole('button', { name: 'Notificaciones' })).toBeInTheDocument();
    expect(FakeStream.all[0]?.url).toBe(`${BASE}/notifications/me/stream`);
  });

  it('puentes del host: onUnreadChange y onReceived; un unread-count menor recarga la lista (broadcast oculto)', async () => {
    FakeStream.all = [];
    mx.inbox = [note('n1'), note('n2')];
    const onUnreadChange = vi.fn();
    const onReceived = vi.fn();
    renderWithProviders(
      <NotificationBell
        createStream={factory}
        onUnreadChange={onUnreadChange}
        onReceived={onReceived}
      />,
    );
    await screen.findByRole('button', { name: 'Notificaciones, 2 sin leer' });
    expect(onUnreadChange).toHaveBeenLastCalledWith(2);
    act(() => FakeStream.all[0]?.emit('notification.created', note('n3')));
    expect(onReceived).toHaveBeenCalledWith(expect.objectContaining({ id: 'n3' }));
    // El broadcast de n1 y n2 se desactivó: el servidor ya no los lista y emite el contador nuevo.
    mx.inbox = [];
    act(() => FakeStream.all[0]?.emit('unread-count', { count: 0 }));
    await waitFor(() => expect(onUnreadChange).toHaveBeenLastCalledWith(0));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Notificaciones' }));
    await waitFor(() => expect(screen.queryByText('Título n1')).not.toBeInTheDocument());
    expect(FakeStream.all).toHaveLength(1);
  });

  it('SSE: llega una notificación y el contador en vivo; marcar todas y eliminar', async () => {
    FakeStream.all = [];
    const user = userEvent.setup();
    renderWithProviders(<NotificationBell createStream={factory} />);
    await screen.findByRole('button', { name: 'Notificaciones' });
    act(() => {
      FakeStream.all[0]?.emit(
        'notification.created',
        note('n9', {
          actionLabel: 'Ver pedido',
          actionUrl: '/pedidos',
          imageUrl: 'https://img.example.test/a.png',
        }),
      );
      FakeStream.all[0]?.emit('unread-count', { count: 1 });
    });
    await user.click(await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' }));
    expect(await screen.findByText('Título n9')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver pedido' })).toHaveAttribute('href', '/pedidos');
    expect(screen.getByAltText('Imagen adjunta')).toHaveAttribute(
      'src',
      'https://img.example.test/a.png',
    );
    act(() => FakeStream.all[0]?.emit('notification.read', { id: 'n9' }));
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(callsTo('DELETE', '/notifications/me/n9')).toHaveLength(1));
  });

  it('no renderiza enlaces peligrosos ni mensajes SSE inválidos', async () => {
    FakeStream.all = [];
    const user = userEvent.setup();
    mx.inbox = [
      note('n1', { actionLabel: 'Hack', actionUrl: 'javascript:alert(1)', link: '//evil.test' }),
    ];
    renderWithProviders(<NotificationBell createStream={factory} />);
    await user.click(await screen.findByRole('button', { name: /Notificaciones/ }));
    await screen.findByText('Título n1');
    expect(screen.queryByRole('link', { name: 'Hack' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Abrir' })).toBeNull();
    act(() =>
      FakeStream.all[0]?.listeners.get('notification.created')?.({
        data: 'no json',
      } as MessageEvent<string>),
    );
    expect(screen.getAllByText(/Título/)).toHaveLength(1);
  });

  it('navega con onNavigate para rutas internas y marca como leída', async () => {
    FakeStream.all = [];
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    mx.inbox = [note('n1', { actionLabel: 'Ir', actionUrl: '/crm/deals' })];
    renderWithProviders(<NotificationBell createStream={factory} onNavigate={onNavigate} />);
    await user.click(await screen.findByRole('button', { name: /Notificaciones/ }));
    await user.click(await screen.findByRole('link', { name: 'Ir' }));
    expect(onNavigate).toHaveBeenCalledWith('/crm/deps'.replace('deps', 'deals'));
    await waitFor(() => expect(callsTo('POST', '/notifications/me/n1/read')).toHaveLength(1));
  });

  it('estado vacío, error con reintento y marcar todas', async () => {
    FakeStream.all = [];
    const user = userEvent.setup();
    server.use(http.get(`${BASE}/notifications/me`, () => new HttpResponse(null, { status: 500 })));
    renderWithProviders(<NotificationBell createStream={factory} />);
    await user.click(await screen.findByRole('button', { name: /Notificaciones/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los datos.');
    server.resetHandlers();
    mx.inbox = [note('n1')];
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText('Título n1');
    await user.click(screen.getByRole('button', { name: 'Marcar todas como leídas' }));
    await waitFor(() => expect(callsTo('POST', '/notifications/me/read-all')).toHaveLength(1));
  });

  it('sin notificaciones muestra el estado vacío', async () => {
    FakeStream.all = [];
    const user = userEvent.setup();
    renderWithProviders(<NotificationBell createStream={factory} />);
    await user.click(await screen.findByRole('button', { name: 'Notificaciones' }));
    expect(await screen.findByText('No tenés notificaciones.')).toBeInTheDocument();
  });

  it('reconecta con backoff y cae a polling tras agotar reintentos', async () => {
    FakeStream.all = [];
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderWithProviders(<NotificationBell createStream={factory} maxRetries={2} pollMs={1000} />);
      await screen.findByRole('button', { name: 'Notificaciones' });
      const before = callsTo('GET', '/notifications/me').length;
      act(() => FakeStream.all[0]?.onerror?.(new Event('error')));
      expect(FakeStream.all[0]?.closed).toBe(true);
      await act(() => vi.advanceTimersByTimeAsync(1100));
      expect(FakeStream.all).toHaveLength(2);
      act(() => FakeStream.all[1]?.onerror?.(new Event('error')));
      await act(() => vi.advanceTimersByTimeAsync(2100));
      expect(FakeStream.all).toHaveLength(3);
      act(() => FakeStream.all[2]?.onerror?.(new Event('error')));
      await act(() => vi.advanceTimersByTimeAsync(1100));
      expect(FakeStream.all).toHaveLength(3);
      await waitFor(() =>
        expect(callsTo('GET', '/notifications/me').length).toBeGreaterThan(before),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('en inglés con ContentInboxProvider', async () => {
    FakeStream.all = [];
    const user = userEvent.setup();
    mx.inbox = [note('n1')];
    renderWithProviders(
      <ContentInboxProvider baseUrl={BASE} locale="en">
        <NotificationBell createStream={factory} />
      </ContentInboxProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    expect(await screen.findByRole('button', { name: 'Mark all as read' })).toBeInTheDocument();
  });
});

const pending = (id: string, over: Partial<PendingAnnouncement> = {}): PendingAnnouncement => ({
  id,
  title: `Anuncio ${id}`,
  body: `Texto ${id}`,
  severity: 'info',
  link: null,
  actionLabel: null,
  actionUrl: null,
  imageUrl: null,
  priority: 1,
  dailyCap: 1,
  shownToday: 0,
  ...over,
});

describe('LoginAnnouncements', () => {
  it('muestra de a uno por prioridad, registra cada visualización y termina', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    mx.pending = [pending('a1'), pending('a2', { imageUrl: 'https://img.example.test/b.png' })];
    renderWithProviders(<LoginAnnouncements onDone={onDone} />);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Anuncio a1');
    await waitFor(() => expect(mx.shown).toEqual(['a1']));
    expect(screen.getByText('1 anuncios más')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Anuncio a2')).toBeInTheDocument();
    expect(screen.getByAltText('Imagen adjunta')).toBeInTheDocument();
    await waitFor(() => expect(mx.shown).toEqual(['a1', 'a2']));
    await user.click(screen.getAllByRole('button', { name: 'Cerrar' }).at(-1) as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(mx.shown).toEqual(['a1', 'a2']);
  });

  it('sin pendientes (tope diario alcanzado) no muestra nada', async () => {
    renderWithProviders(<LoginAnnouncements />);
    await waitFor(() =>
      expect(callsTo('GET', '/notifications/me/announcements/pending')).toHaveLength(1),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mx.shown).toEqual([]);
  });

  it('el botón de acción navega por onNavigate y un enlace inseguro no se muestra', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    mx.pending = [
      pending('a1', { actionLabel: 'Ver', actionUrl: '/novedades', link: 'javascript:1' }),
    ];
    renderWithProviders(<LoginAnnouncements onNavigate={onNavigate} />);
    await user.click(await screen.findByRole('link', { name: 'Ver' }));
    expect(onNavigate).toHaveBeenCalledWith('/novedades');
    expect(screen.queryByRole('link', { name: 'Abrir' })).toBeNull();
  });

  it('un fallo al registrar "mostrado" no bloquea al usuario', async () => {
    server.use(
      http.post(
        `${BASE}/notifications/me/announcements/:id/shown`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    mx.pending = [pending('a1')];
    renderWithProviders(<LoginAnnouncements />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

const prefs = (): PreferenceItem[] => [
  {
    eventKey: 'security.new-device',
    name: 'Nuevo dispositivo',
    description: 'Alerta de acceso',
    category: 'security',
    mandatory: true,
    channels: [{ channel: 'email', enabled: true, locked: true }],
  },
  {
    eventKey: 'promo.news',
    name: 'Novedades',
    description: '',
    category: 'system',
    mandatory: false,
    channels: [
      { channel: 'email', enabled: true, locked: false },
      { channel: 'inbox', enabled: true, locked: false },
    ],
  },
];

describe('NotificationPreferences', () => {
  it('lista, bloquea los obligatorios y guarda el cambio', async () => {
    const user = userEvent.setup();
    mx.prefs = prefs();
    renderWithProviders(<NotificationPreferences />);
    const locked = await screen.findByRole('checkbox', { name: 'Nuevo dispositivo · Correo' });
    expect(locked).toBeDisabled();
    expect(screen.getByText('Obligatorio: no se puede desactivar.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Novedades · Correo' }));
    await waitFor(() => expect(callsTo('PUT', '/notifications/me/preferences')).toHaveLength(1));
    expect(callsTo('PUT', '/notifications/me/preferences')[0]?.body).toEqual({
      preferences: [{ eventKey: 'promo.news', channel: 'email', enabled: false }],
    });
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Novedades · Correo' })).not.toBeChecked(),
    );
  });

  it('vacío y error con reintento', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        `${BASE}/notifications/me/preferences`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    renderWithProviders(<NotificationPreferences />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay eventos configurables.')).toBeInTheDocument();
  });

  it('un 422 del BFF no cambia el estado', async () => {
    const user = userEvent.setup();
    mx.prefs = prefs();
    server.use(
      http.put(`${BASE}/notifications/me/preferences`, () =>
        HttpResponse.json(
          { title: 'x', status: 422, detail: 'obligatorio' },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    renderWithProviders(<NotificationPreferences />);
    await user.click(await screen.findByRole('checkbox', { name: 'Novedades · Correo' }));
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Novedades · Correo' })).toBeChecked(),
    );
    expect(
      within(document.body).getByRole('checkbox', { name: 'Novedades · Correo' }),
    ).toBeEnabled();
  });
});
