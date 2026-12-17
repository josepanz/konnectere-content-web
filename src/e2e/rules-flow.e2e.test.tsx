import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRoutes, type RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import contentModule from '../module';
import { callsTo } from '../test/bff';
import { mx } from '../test/bff-mx-data';
import { makeCrmEvents, rx } from '../test/bff-rules-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';

setupBffServer();

function ModuleRoutes() {
  return useRoutes(contentModule.routes.private as RouteObject[]);
}
const open = (route: string, permissions?: readonly string[]) =>
  renderWithProviders(null, {
    route,
    routes: [{ path: '/content/*', element: <ModuleRoutes /> }],
    ...(permissions ? { permissions } : {}),
  });

describe('flujo: regla de notificación', () => {
  it('crear -> vista previa -> guardar -> prueba -> ver ejecución', async () => {
    const user = userEvent.setup();
    mx.events = makeCrmEvents();
    open('/content/rules/new?eventKey=crm.deal.assigned');

    // datos y condición
    await user.type(await screen.findByLabelText('Nombre'), 'Avisar a quien recibe el deal');
    await user.click(screen.getByRole('button', { name: 'Agregar condición' }));
    await user.click(screen.getByRole('combobox', { name: 'Campo de la condición 1' }));
    await user.click(await screen.findByRole('option', { name: 'Monto · deal.amount' }));
    await user.click(screen.getByRole('combobox', { name: 'Operador de la condición 1' }));
    await user.click(await screen.findByRole('option', { name: 'es mayor o igual que' }));
    await user.type(screen.getByLabelText('Valor de la condición 1'), '1000');

    // destinatarios: del evento (asignado) + una persona
    await user.click(screen.getByRole('button', { name: 'Agregar del evento' }));
    await user.click(screen.getByRole('combobox', { name: 'Campo del evento con el usuario' }));
    await user.click(await screen.findByRole('option', { name: 'Asignado · assignee.id' }));
    await user.click(screen.getByRole('button', { name: 'Agregar personas' }));
    await user.type(screen.getByLabelText('Buscar personas'), 'admin');
    await user.click(await screen.findByRole('button', { name: /u-admin/ }));

    // contenido con variable y acción
    await user.type(screen.getByLabelText('Texto'), 'Te asignaron ');
    await user.click(screen.getByRole('combobox', { name: 'Insertar variable en Texto' }));
    await user.click(await screen.findByRole('option', { name: /Nombre del deal/ }));
    await user.type(screen.getByLabelText('Texto del botón'), 'Ver deal');
    await user.type(screen.getByLabelText('Destino del botón'), '/crm/deals/');
    await user.click(
      screen.getByRole('combobox', { name: 'Insertar variable en Destino del botón' }),
    );
    await user.click(await screen.findByRole('option', { name: 'resource.id' }));
    expect(screen.getByText('La acción es válida.')).toBeInTheDocument();

    // vista previa con el ejemplo editado (sample precargado)
    const context = screen.getByLabelText('Contexto de ejemplo (JSON)') as HTMLTextAreaElement;
    expect(JSON.parse(context.value)).toMatchObject({ deal: { amount: 12500 } });
    fireEvent.change(context, {
      target: {
        value: JSON.stringify({
          deal: { name: 'ACME', amount: 5000 },
          assignee: { id: 'u-ana' },
          resource: { id: '1042' },
        }),
      },
    });
    await user.click(screen.getByRole('button', { name: 'Ejecutar vista previa' }));
    expect(await screen.findByText('Coincide')).toBeInTheDocument();
    expect(screen.getByText('Del evento: 1')).toBeInTheDocument();
    expect(screen.getByText('Personas: 1')).toBeInTheDocument();
    const inbox = screen.getByRole('article', { name: 'Notificación' });
    expect(within(inbox).getByText('Te asignaron ACME')).toBeInTheDocument();
    expect(within(inbox).getByText('/crm/deals/1042')).toBeInTheDocument();
    // antes de guardar no se puede probar
    expect(screen.getByRole('button', { name: 'Enviarme prueba' })).toBeDisabled();

    // guardar -> pasa al editor de la regla creada
    await user.click(screen.getByRole('button', { name: 'Crear regla' }));
    await waitFor(() => expect(callsTo('POST', '/admin/rules')).toHaveLength(1));
    expect(callsTo('POST', '/admin/rules')[0]?.body).toMatchObject({
      eventKey: 'crm.deal.assigned',
      name: 'Avisar a quien recibe el deal',
      conditions: { all: [{ path: 'deal.amount', op: 'gte', value: 1000 }] },
      recipients: [
        { type: 'context', path: 'assignee.id' },
        { type: 'users', userIds: ['u-admin'] },
      ],
      channels: null,
      content: { text: 'Te asignaron {{deal.name}}' },
      action: { label: 'Ver deal', urlTemplate: '/crm/deals/{{resource.id}}' },
    });
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/content/rules/r-new-1'),
    );

    // prueba al propio operador con la regla ya guardada
    const send = await screen.findByRole('button', { name: 'Enviarme prueba' });
    await waitFor(() => expect(send).toBeEnabled());
    await user.click(send);
    await waitFor(() => expect(rx.tests).toHaveLength(1));
    expect(rx.tests[0]?.id).toBe('r-new-1');
  }, 30_000);

  it('navega del catálogo a las reglas del evento y a una ejecución', async () => {
    const user = userEvent.setup();
    mx.events = makeCrmEvents();
    open('/content/events');
    await user.click(await screen.findByRole('link', { name: 'Ver reglas de crm.deal.assigned' }));
    expect(await screen.findByText('Avisar al asignado')).toBeInTheDocument();
    expect(screen.queryByText('Deals grandes al equipo comercial')).toBeNull();
    expect(screen.getByTestId('location')).toHaveTextContent('?eventKey=crm.deal.assigned');
  });

  it('sin content:rules.write no se puede abrir el alta', async () => {
    mx.events = makeCrmEvents();
    open('/content/rules/new', ['content:rules.read']);
    expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
  });
});
