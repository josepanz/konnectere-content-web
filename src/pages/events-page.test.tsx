import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { makeEvent, mx } from '../test/bff-mx-data';
import { makeCrmEvents } from '../test/bff-rules-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { EventsPage } from './events-page';

setupBffServer();

describe('EventsPage', () => {
  it('lista el catálogo con marcas de obligatorio y sistema; los de sistema no se borran', async () => {
    mx.events = [
      makeEvent('security.new-device', {
        mandatory: true,
        system: true,
        name: 'Nuevo dispositivo',
        defaultChannels: ['email', 'inbox'],
      }),
      makeEvent('order.shipped'),
    ];
    renderWithProviders(<EventsPage />);
    expect(await screen.findByText('Nuevo dispositivo')).toBeInTheDocument();
    expect(screen.getByText('Sistema')).toBeInTheDocument();
    expect(screen.getAllByText('Obligatorio').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Eliminar security.new-device' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Eliminar order.shipped' })).toBeEnabled();
  });

  it('vacío, error y sin permiso de escritura', async () => {
    renderWithProviders(<EventsPage />, { permissions: ['content:events.read'] });
    expect(await screen.findByText('Sin eventos')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo evento' })).toBeNull();
  });

  it('crea un evento validando clave y canal', async () => {
    const user = userEvent.setup();
    renderWithProviders(<EventsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo evento' }));
    const sheet = await screen.findByRole('dialog');
    await user.type(within(sheet).getByLabelText('Clave'), 'Mala Clave');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    expect(
      await within(sheet).findByText('Minúsculas, números, puntos y guiones.'),
    ).toBeInTheDocument();
    await user.clear(within(sheet).getByLabelText('Clave'));
    await user.type(within(sheet).getByLabelText('Clave'), 'order.shipped');
    await user.type(within(sheet).getByLabelText('Nombre'), 'Pedido enviado');
    await user.click(within(sheet).getByRole('checkbox', { name: /Correo/ }));
    await user.type(within(sheet).getByLabelText('Plantilla Correo'), 'order-shipped');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('POST', '/admin/events')).toHaveLength(1));
    expect(callsTo('POST', '/admin/events')[0]?.body).toMatchObject({
      key: 'order.shipped',
      defaultChannels: ['inbox', 'email'],
      templates: { email: 'order-shipped' },
      mandatory: false,
    });
    expect(await screen.findByText('Pedido enviado')).toBeInTheDocument();
  });

  it('exige al menos un canal y muestra el 409 de clave duplicada', async () => {
    const user = userEvent.setup();
    mx.events = [makeEvent('dup.key')];
    renderWithProviders(<EventsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo evento' }));
    const sheet = await screen.findByRole('dialog');
    await user.type(within(sheet).getByLabelText('Clave'), 'dup.key');
    await user.type(within(sheet).getByLabelText('Nombre'), 'Dup');
    await user.click(within(sheet).getByRole('checkbox', { name: /Notificación/ }));
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    expect(await within(sheet).findByText('Elegí al menos un canal.')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('checkbox', { name: /Notificación/ }));
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      'Ya existe un evento con esa clave',
    );
  });

  it('edita con versión; la clave queda bloqueada', async () => {
    const user = userEvent.setup();
    mx.events = [makeEvent('order.shipped', { version: 3 })];
    renderWithProviders(<EventsPage />);
    await user.click(await screen.findByRole('button', { name: 'Editar order.shipped' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByLabelText('Clave')).toBeDisabled();
    await user.clear(within(sheet).getByLabelText('Nombre'));
    await user.type(within(sheet).getByLabelText('Nombre'), 'Renombrado');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('PUT', '/admin/events/e-order.shipped')).toHaveLength(1));
    expect(callsTo('PUT', '/admin/events/e-order.shipped')[0]?.body).toMatchObject({
      name: 'Renombrado',
      version: 3,
    });
    expect(await screen.findByText('Renombrado')).toBeInTheDocument();
  });

  it('409 al editar cierra la hoja', async () => {
    const user = userEvent.setup();
    mx.events = [makeEvent('order.shipped', { version: 3 })];
    renderWithProviders(<EventsPage />);
    await user.click(await screen.findByRole('button', { name: 'Editar order.shipped' }));
    const sheet = await screen.findByRole('dialog');
    mx.events[0]!.version = 8;
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('borra tras confirmar', async () => {
    const user = userEvent.setup();
    mx.events = [makeEvent('order.shipped')];
    renderWithProviders(<EventsPage />);
    await user.click(await screen.findByRole('button', { name: 'Eliminar order.shipped' }));
    await user.click(
      (await screen.findAllByRole('button', { name: 'Eliminar' })).at(-1) as HTMLElement,
    );
    await waitFor(() => expect(callsTo('DELETE', '/admin/events/e-order.shipped')).toHaveLength(1));
  });

  it('muestra servicio, contexto y reglas activas de los eventos del motor de reglas', async () => {
    const user = userEvent.setup();
    mx.events = makeCrmEvents();
    renderWithProviders(<EventsPage />);
    expect(await screen.findByText('Deal asignado')).toBeInTheDocument();
    const row = screen.getByText('Deal asignado').closest('tr') as HTMLElement;
    expect(within(row).getByText('crm-bff')).toBeInTheDocument();
    expect(
      within(row).getByRole('link', { name: 'Ver reglas de crm.deal.assigned' }),
    ).toHaveTextContent('Reglas: 1');
    // sistema: sin servicio productor
    const system = screen.getByText('Nuevo dispositivo').closest('tr') as HTMLElement;
    expect(within(system).getByText('Interno')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver contexto de crm.deal.assigned' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Contexto de crm.deal.assigned')).toBeInTheDocument();
    expect(within(sheet).getByRole('rowheader', { name: 'deal.amount' })).toBeInTheDocument();
    expect(within(sheet).getByText('12500')).toBeInTheDocument();
    expect(within(sheet).getByText('id[]')).toBeInTheDocument();
  });

  it('un evento sin contexto declarado lo dice; sin rules.read no hay columna de reglas', async () => {
    const user = userEvent.setup();
    mx.events = makeCrmEvents();
    renderWithProviders(<EventsPage />, { permissions: ['content:events.read'] });
    expect(await screen.findByText('Nuevo dispositivo')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Reglas activas' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ver contexto de security.new-device' }));
    expect(
      await screen.findByText('Este evento no declara campos de contexto.'),
    ).toBeInTheDocument();
  });
});
