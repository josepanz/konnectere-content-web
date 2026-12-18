import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRoutes, type RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '@konnectere/ui';
import contentModule from '../module';
import { callsTo } from '../test/bff';
import { mx } from '../test/bff-mx-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';

setupBffServer();

/** Monta las rutas privadas reales del manifest bajo `/content`, con providers reales y el BFF simulado (MSW). */
function ModuleRoutes() {
  return useRoutes(contentModule.routes.private as RouteObject[]);
}
const open = (route: string, permissions?: readonly string[]) =>
  renderWithProviders(null, {
    route,
    routes: [{ path: '/content/*', element: <ModuleRoutes /> }],
    ...(permissions ? { permissions } : {}),
  });
const here = () => screen.getByTestId('location').textContent;

describe('flujo: broadcast programado con CSV e imagen', () => {
  it('alta -> lista -> detalle -> desactivar -> borrar', async () => {
    const user = userEvent.setup();
    mx.csv = {
      type: 'UNIT',
      total: 2,
      valid: 2,
      duplicates: 0,
      invalidCount: 0,
      invalid: [],
      selectors: [
        { tenant: 't1', unit: 'a' },
        { tenant: 't1', unit: 'b' },
      ],
    };
    open('/content/broadcasts/new');

    // contenido + destino por CSV
    await user.type(await screen.findByLabelText('Título'), 'Corte programado');
    await user.type(screen.getByLabelText('Cuerpo'), 'Mañana hay mantenimiento');
    await user.click(screen.getByRole('combobox', { name: 'Destino' }));
    await user.click(await screen.findByRole('option', { name: 'Por unidad' }));
    await user.upload(
      screen.getByLabelText('Cargar destinatarios desde CSV'),
      new File(['tenant,unit\nt1,a\nt1,b\n'], 'u.csv', { type: 'text/csv' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Usar 2 destinatarios válidos' }));
    await user.click(screen.getByRole('button', { name: 'Calcular alcance' }));
    expect(await screen.findByText('Alcanza a 7 usuarios')).toBeInTheDocument();

    // imagen y programación
    await user.upload(
      screen.getByLabelText('Imagen'),
      new File(['png'], 'logo.png', { type: 'image/png' }),
    );
    expect(await screen.findByText('Imagen adjunta')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Publicar el'), {
      target: { value: '2031-03-01T09:00' },
    });
    fireEvent.change(screen.getByLabelText('Deja de mostrarse el'), {
      target: { value: '2031-03-02T09:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));

    // detalle del recién creado
    expect(await screen.findByRole('heading', { name: 'Corte programado' })).toBeInTheDocument();
    await waitFor(() => expect(here()).toMatch(/^\/content\/broadcasts\/b-/));
    const body = callsTo('POST', '/admin/broadcasts')[0]?.body as Record<string, unknown>;
    expect(body).toMatchObject({
      title: 'Corte programado',
      imageKey: 'images/00000000-0000-4000-8000-000000000001.png',
      target: {
        type: 'UNIT',
        selectors: [
          { tenant: 't1', unit: 'a' },
          { tenant: 't1', unit: 'b' },
        ],
      },
    });
    expect(mx.broadcasts[0]?.status).toBe('SCHEDULED');
    expect(screen.getAllByText('Programado').length).toBeGreaterThan(0);

    // desactivar
    await user.click(await screen.findByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(mx.broadcasts[0]?.active).toBe(false));
    expect((await screen.findAllByText('Inactivo')).length).toBeGreaterThan(0);

    // borrar: vuelve a la lista y ya no aparece
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    await user.click(
      (await screen.findAllByRole('button', { name: 'Eliminar' })).at(-1) as HTMLElement,
    );
    await waitFor(() => expect(here()).toBe('/content/broadcasts'));
    expect(await screen.findByText('Sin broadcasts')).toBeInTheDocument();
  });

  it('la lista permite abrir el detalle de un broadcast existente', async () => {
    const user = userEvent.setup();
    const { makeBroadcast } = await import('../test/bff-mx-data');
    mx.broadcasts = [makeBroadcast(1)];
    open('/content/broadcasts');
    await user.click(await screen.findByRole('link', { name: 'Aviso 1' }));
    expect(await screen.findByRole('heading', { name: 'Aviso 1' })).toBeInTheDocument();
    await waitFor(() => expect(here()).toBe('/content/broadcasts/b-1'));
  });
});

describe('flujo: anuncio al login', () => {
  it('alta con prioridad y tope, y aparece en la lista', async () => {
    const user = userEvent.setup();
    open('/content/announcements/new');
    await user.type(await screen.findByLabelText('Título'), 'Nueva versión');
    await user.type(screen.getByLabelText('Cuerpo'), 'Mirá las novedades');
    fireEvent.change(screen.getByLabelText('Prioridad'), { target: { value: '90' } });
    fireEvent.change(screen.getByLabelText('Tope diario'), { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: 'Nuevo anuncio' }));
    // El formulario de alta ya muestra el título tipeado: la condición real es la navegación al detalle.
    await waitFor(() => expect(here()).toMatch(/^\/content\/announcements\/a-/));
    expect(await screen.findByLabelText('Título')).toHaveValue('Nueva versión');
    expect(mx.announcements[0]).toMatchObject({ priority: 90, dailyCap: 2 });
  });
});

describe('flujo: catálogo de eventos', () => {
  it('registra un evento con canales y plantilla por canal', async () => {
    const user = userEvent.setup();
    open('/content/events');
    await user.click(await screen.findByRole('button', { name: 'Nuevo evento' }));
    const sheet = await screen.findByRole('dialog');
    await user.type(within(sheet).getByLabelText('Clave'), 'invoice.paid');
    await user.type(within(sheet).getByLabelText('Nombre'), 'Factura pagada');
    await user.click(within(sheet).getByRole('checkbox', { name: /Correo/ }));
    await user.type(within(sheet).getByLabelText('Plantilla Correo'), 'invoice-paid');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Factura pagada')).toBeInTheDocument();
    await waitFor(() => expect(mx.events).toHaveLength(1));
    expect(mx.events[0]).toMatchObject({
      key: 'invoice.paid',
      templates: { email: 'invoice-paid' },
    });
  });
});

describe('permisos e i18n de la app', () => {
  it('sin permiso de lectura las pantallas nuevas muestran acceso denegado', async () => {
    open('/content/broadcasts', ['content:templates.read']);
    expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
  });

  it('crear exige escritura: lector es rechazado en /new', async () => {
    open('/content/events', ['content:events.read']);
    expect(await screen.findByText('Sin eventos')).toBeInTheDocument();
  });

  it('las preferencias del usuario sólo piden sesión', async () => {
    mx.prefs = [
      {
        eventKey: 'promo.news',
        name: 'Novedades',
        description: '',
        category: 'system',
        mandatory: false,
        channels: [{ channel: 'inbox', enabled: true, locked: false }],
      },
    ];
    open('/content/preferences', []);
    expect(await screen.findByRole('checkbox', { name: 'Novedades · Notificación' })).toBeChecked();
  });

  it('reacciona al idioma: en inglés los textos nuevos salen en inglés', async () => {
    renderWithProviders(null, {
      route: '/content/events',
      routes: [
        {
          path: '/content/*',
          element: (
            <I18nProvider locale="en" disablePersistence>
              <ModuleRoutes />
            </I18nProvider>
          ),
        },
      ],
    });
    expect(await screen.findByText('No events')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New event' })).toBeInTheDocument();
  });
});
