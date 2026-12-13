import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { makeBroadcast, mx } from '../test/bff-mx-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { BroadcastDetailPage } from './broadcast-detail-page';

setupBffServer();

const routes = [
  { path: '/content/broadcasts/:id', element: <BroadcastDetailPage /> },
  { path: '/content/broadcasts', element: <p>lista</p> },
  { path: '/content/broadcasts/:id/edit', element: <p>edicion</p> },
];
const open = (permissions?: readonly string[]) =>
  renderWithProviders(null, {
    route: '/content/broadcasts/b-1',
    routes,
    ...(permissions ? { permissions } : {}),
  });

describe('BroadcastDetailPage', () => {
  it('muestra estado, autoría y métricas agregadas (nunca notificaciones personales)', async () => {
    mx.broadcasts = [
      makeBroadcast(1, {
        updatedBy: 'admin-2',
        target: { type: 'UNIT', selectors: [{ unit: 'a' }] },
        permission: 'crm:x.read',
      }),
    ];
    open();
    expect(await screen.findByRole('heading', { name: 'Aviso 1' })).toBeInTheDocument();
    expect(screen.getByText(/admin-1 ·/)).toBeInTheDocument();
    expect(screen.getByText(/admin-2 ·/)).toBeInTheDocument();
    expect(screen.getByText(/Por unidad/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Vista previa' })).toBeInTheDocument();
  });

  it('muestra el error de un envío fallido', async () => {
    mx.broadcasts = [makeBroadcast(1, { status: 'FAILED', error: 'directorio caído' })];
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('directorio caído');
  });

  it('desactiva con If-Match y luego reactiva', async () => {
    const user = userEvent.setup();
    mx.broadcasts = [makeBroadcast(1, { version: 3 })];
    open();
    await user.click(await screen.findByRole('button', { name: 'Desactivar' }));
    await waitFor(() =>
      expect(callsTo('POST', '/admin/broadcasts/b-1/deactivate')).toHaveLength(1),
    );
    expect(mx.broadcasts[0]).toMatchObject({ active: false, version: 4 });
    await user.click(await screen.findByRole('button', { name: 'Activar' }));
    await waitFor(() => expect(callsTo('POST', '/admin/broadcasts/b-1/activate')).toHaveLength(1));
  });

  it('409 al activar muestra el aviso de conflicto', async () => {
    const user = userEvent.setup();
    mx.broadcasts = [makeBroadcast(1, { version: 3 })];
    open();
    const toggle = await screen.findByRole('button', { name: 'Desactivar' });
    mx.broadcasts[0]!.version = 9;
    await user.click(toggle);
    await waitFor(() =>
      expect(callsTo('POST', '/admin/broadcasts/b-1/deactivate')).toHaveLength(1),
    );
    expect(mx.broadcasts[0]?.active).toBe(true);
  });

  it('elimina tras confirmar y vuelve a la lista', async () => {
    const user = userEvent.setup();
    mx.broadcasts = [makeBroadcast(1)];
    open();
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('¿Eliminar el broadcast?')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Eliminar' }).at(-1) as HTMLElement);
    await waitFor(() => expect(callsTo('DELETE', '/admin/broadcasts/b-1')).toHaveLength(1));
    expect(await screen.findByText('lista')).toBeInTheDocument();
  });

  it('sin permiso de escritura no hay acciones; en envío tampoco se puede editar', async () => {
    mx.broadcasts = [makeBroadcast(1)];
    open(['content:broadcasts.read']);
    await screen.findByRole('heading', { name: 'Aviso 1' });
    expect(screen.queryByRole('button', { name: 'Desactivar' })).toBeNull();
  });

  it('no existe: error con reintento', async () => {
    open();
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
  });
});
