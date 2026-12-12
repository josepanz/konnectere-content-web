import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BASE, bff, callsTo, makeMessage, server } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { MessagesPage } from './messages-page';

setupBffServer();

const lastQuery = () => callsTo('GET', '/admin/messages').at(-1)?.search;

describe('MessagesPage - ledger', () => {
  it('lista el ledger con canal, estado y origen', async () => {
    renderWithProviders(<MessagesPage />);
    expect(
      await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Aceptado').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rechazado').length).toBeGreaterThan(0);
    expect(screen.getAllByText('En curso').length).toBeGreaterThan(0);
    expect(screen.getByText('auth-bff')).toBeInTheDocument();
  });

  it('filtra por canal y estado (parámetros del servidor)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<MessagesPage />);
    await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' });

    await user.click(screen.getByRole('combobox', { name: 'Canal' }));
    await user.click(await screen.findByRole('option', { name: 'SMS' }));
    await waitFor(() => expect(lastQuery()?.get('channel')).toBe('sms'));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Ver detalle del mensaje m-1' })).toBeNull(),
    );
    expect(screen.getByRole('button', { name: 'Ver detalle del mensaje m-2' })).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Estado' }));
    await user.click(await screen.findByRole('option', { name: 'Aceptado' }));
    await waitFor(() => expect(lastQuery()?.get('status')).toBe('ACCEPTED'));
    expect(await screen.findByText('Sin mensajes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => expect(lastQuery()?.get('channel')).toBeNull());
    expect(lastQuery()?.get('status')).toBeNull();
    expect(
      await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' }),
    ).toBeInTheDocument();
  });

  it('filtra por servicio origen con debounce', async () => {
    const user = userEvent.setup();
    renderWithProviders(<MessagesPage />);
    await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' });
    await user.type(screen.getByLabelText('Servicio origen'), 'auth-bff');
    await waitFor(() => expect(lastQuery()?.get('sourceService')).toBe('auth-bff'));
    expect(
      await screen.findByRole('button', { name: 'Ver detalle del mensaje m-2' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver detalle del mensaje m-1' })).toBeNull();
  });

  it('filtra por rango de fechas (from al inicio y to al fin del día)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<MessagesPage />);
    await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' });

    await user.click(screen.getByLabelText('Desde'));
    const grid = await screen.findByRole('grid');
    await user.click(
      within(grid).getAllByRole('gridcell')[10]?.querySelector('button') as HTMLElement,
    );
    await waitFor(() => expect(lastQuery()?.get('from')).not.toBeNull());
    const from = new Date(lastQuery()?.get('from') ?? '');
    expect(from.getHours()).toBe(0);

    await user.keyboard('{Escape}');
    await user.click(screen.getByLabelText('Hasta'));
    const grid2 = await screen.findByRole('grid');
    await user.click(
      within(grid2).getAllByRole('gridcell')[12]?.querySelector('button') as HTMLElement,
    );
    await waitFor(() => expect(lastQuery()?.get('to')).not.toBeNull());
    const to = new Date(lastQuery()?.get('to') ?? '');
    expect(to.getHours()).toBe(23);
  });

  it('filtra por referencia en el servidor (parámetro reference) con debounce', async () => {
    const user = userEvent.setup();
    renderWithProviders(<MessagesPage />);
    await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' });
    await user.type(screen.getByLabelText('Referencia (usuario)'), 'user-2');
    await waitFor(() => expect(lastQuery()?.get('reference')).toBe('user-2'));
    expect(
      await screen.findByRole('button', { name: 'Ver detalle del mensaje m-2' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Ver detalle del mensaje m-1' })).toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => expect(lastQuery()?.get('reference')).toBeNull());
    expect(
      await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' }),
    ).toBeInTheDocument();
  });

  it('pagina por cursor', async () => {
    const user = userEvent.setup();
    bff.messages = Array.from({ length: 30 }, (_, i) => makeMessage(i + 1));
    renderWithProviders(<MessagesPage />);
    await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' });
    expect(screen.queryByRole('button', { name: 'Ver detalle del mensaje m-26' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /siguiente|next/i }));
    expect(
      await screen.findByRole('button', { name: 'Ver detalle del mensaje m-26' }),
    ).toBeInTheDocument();
    expect(lastQuery()?.get('cursor')).toBe('25');
  });

  it('estado vacío y error con reintento', async () => {
    bff.messages = [];
    const { unmount } = renderWithProviders(<MessagesPage />);
    expect(await screen.findByText('Sin mensajes')).toBeInTheDocument();
    unmount();

    let fail = true;
    server.use(
      http.get(`${BASE}/admin/messages`, () =>
        fail
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({ items: [], nextCursor: null }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<MessagesPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Sin mensajes')).toBeInTheDocument();
  });
});

describe('MessagesPage - detalle', () => {
  const audited = {
    id: 'm-9',
    hasContent: true,
    contentPolicy: 'AUDIT' as const,
    contentExpiresAt: '2027-01-01T00:00:00.000Z',
    status: 'REJECTED' as const,
    error: 'destinatario inválido',
  };
  const content = {
    to: 'ana@example.test',
    subject: 'Hola Ana',
    html: '<p>Contenido <script>window.pwned=1</script></p>',
    text: 'Contenido en texto',
  };

  it('con permiso read-content muestra metadatos, estados y el contenido (HTML aislado)', async () => {
    const user = userEvent.setup();
    bff.messages = [makeMessage(9, audited)];
    bff.contents = { 'm-9': content };
    bff.includeContent = true;
    renderWithProviders(<MessagesPage />);
    await user.click(await screen.findByRole('button', { name: 'Ver detalle del mensaje m-9' }));
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText('Metadatos')).toBeInTheDocument();
    expect(within(sheet).getByText('crm-bff')).toBeInTheDocument();
    expect(within(sheet).getByText('AUDIT')).toBeInTheDocument();
    const timeline = within(sheet).getByRole('list', { name: 'Estados' });
    expect(within(timeline).getByText('Recibido')).toBeInTheDocument();
    expect(within(timeline).getByText('destinatario inválido')).toBeInTheDocument();

    expect(await within(sheet).findByText('Hola Ana')).toBeInTheDocument();
    expect(within(sheet).getByText('ana@example.test')).toBeInTheDocument();
    expect(within(sheet).getByText('Contenido en texto')).toBeInTheDocument();
    const frame = within(sheet).getByTitle('Contenido HTML auditado');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(sheet.querySelector('script')).toBeNull();
    expect((window as unknown as { pwned?: number }).pwned).toBeUndefined();
  });

  it('sin content:messages.read-content avisa explícitamente y no muestra contenido', async () => {
    const user = userEvent.setup();
    bff.messages = [makeMessage(9, audited)];
    bff.contents = { 'm-9': content };
    bff.includeContent = false;
    renderWithProviders(<MessagesPage />, {
      permissions: ['content:messages.read'],
    });
    await user.click(await screen.findByRole('button', { name: 'Ver detalle del mensaje m-9' }));
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText(/content:messages\.read-content/)).toBeInTheDocument();
    expect(within(sheet).queryByText('Hola Ana')).toBeNull();
    expect(within(sheet).queryByTitle('Contenido HTML auditado')).toBeNull();
    expect(within(sheet).queryByText('Contenido en texto')).toBeNull();
  });

  it('con permiso pero sin contenido guardado (NONE) lo indica', async () => {
    const user = userEvent.setup();
    renderWithProviders(<MessagesPage />);
    await user.click(await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' }));
    expect(await screen.findByText(/no conserva contenido/)).toBeInTheDocument();
  });

  it('con permiso y contenido vencido/purgado lo indica', async () => {
    const user = userEvent.setup();
    bff.messages = [makeMessage(9, { ...audited, error: null })];
    bff.includeContent = true; // el BFF no manda `content` (vencido)
    renderWithProviders(<MessagesPage />);
    await user.click(await screen.findByRole('button', { name: 'Ver detalle del mensaje m-9' }));
    expect(await screen.findByText(/venció o fue purgado/)).toBeInTheDocument();
  });

  it('contenido con forma inesperada no rompe la vista', async () => {
    const user = userEvent.setup();
    bff.messages = [makeMessage(9, { ...audited, error: null })];
    bff.contents = { 'm-9': { userIds: ['u1', 'u2', 7], body: '<b>x</b>' } };
    bff.includeContent = true;
    renderWithProviders(<MessagesPage />);
    await user.click(await screen.findByRole('button', { name: 'Ver detalle del mensaje m-9' }));
    expect(await screen.findByText('u1, u2')).toBeInTheDocument();
    expect(screen.getByTitle('Contenido HTML auditado')).toBeInTheDocument();
  });

  it('error al cargar el detalle con reintento, y cierre del Sheet', async () => {
    const user = userEvent.setup();
    let fail = true;
    server.use(
      http.get(`${BASE}/admin/messages/:id`, () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(makeMessage(1)),
      ),
    );
    renderWithProviders(<MessagesPage />);
    await user.click(await screen.findByRole('button', { name: 'Ver detalle del mensaje m-1' }));
    expect(
      await screen.findByText('No pudimos cargar el detalle del mensaje.'),
    ).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Metadatos')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
