import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { mx } from '../test/bff-mx-data';
import { makeCrmEvents } from '../test/bff-rules-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { EmissionDetailPage } from './emission-detail-page';
import { EmissionsPage } from './emissions-page';

setupBffServer();

describe('EmissionsPage', () => {
  it('muestra el ledger con estados mixtos y entregas por canal', async () => {
    mx.events = makeCrmEvents();
    renderWithProviders(<EmissionsPage />);
    expect(await screen.findAllByText('crm.deal.created')).toHaveLength(2);
    for (const status of ['Procesado', 'Sin reglas', 'Parcial', 'Fallido', 'En cola'])
      expect(screen.getAllByText(status).length).toBeGreaterThan(0);
    expect(
      screen.getByText('Notificación: 5 enviadas, 0 omitidas, 0 fallidas'),
    ).toBeInTheDocument();
    expect(screen.getByText('Correo: 3 enviadas, 2 omitidas, 0 fallidas')).toBeInTheDocument();
    expect(screen.getAllByText('deal:1042').length).toBeGreaterThan(0);
  });

  it('filtra por estado y por recurso', async () => {
    const user = userEvent.setup();
    renderWithProviders(<EmissionsPage />);
    await screen.findAllByText('crm.deal.created');
    await user.click(screen.getByRole('combobox', { name: 'Estado' }));
    await user.click(await screen.findByRole('option', { name: 'Fallido' }));
    await waitFor(() => expect(screen.queryByText('crm.deal.created')).toBeNull());
    expect(screen.getByText('crm.activity.overdue')).toBeInTheDocument();
    expect(callsTo('GET', '/admin/emissions').at(-1)?.search.get('status')).toBe('FAILED');

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await user.type(screen.getByLabelText('Recurso'), 'activity:77');
    await waitFor(() => expect(screen.queryByText('crm.deal.created')).toBeNull());
    const last = callsTo('GET', '/admin/emissions').at(-1)?.search;
    expect(last?.get('resourceType')).toBe('activity');
    expect(last?.get('resourceId')).toBe('77');
  });

  it('abre el detalle desde la lista', async () => {
    const user = userEvent.setup();
    renderWithProviders(null, {
      routes: [
        { path: '/', element: <EmissionsPage /> },
        { path: '/content/emissions/:id', element: <p>detalle</p> },
      ],
    });
    const links = await screen.findAllByRole('link', {
      name: /Abrir ejecución de crm.deal.created/,
    });
    await user.click(links[0] as HTMLElement);
    expect(await screen.findByText('detalle')).toBeInTheDocument();
  });
});

const detail = (id: string) =>
  renderWithProviders(null, {
    route: `/em/${id}`,
    routes: [{ path: '/em/:id', element: <EmissionDetailPage /> }],
  });

describe('EmissionDetailPage', () => {
  it('explica por qué matcheó: condiciones cumplidas, destinatarios por bloque y omisiones', async () => {
    detail('em-1');
    expect(await screen.findByRole('heading', { name: 'crm.deal.created' })).toBeInTheDocument();
    const card = screen.getByRole('article', { name: 'Deals grandes al equipo comercial' });
    expect(within(card).getByText('Coincide')).toBeInTheDocument();
    expect(within(card).getAllByText('Cumple').length).toBeGreaterThan(1);
    expect(within(card).getByText('Destinatarios: 5')).toBeInTheDocument();
    expect(within(card).getByText('Permisos: 3')).toBeInTheDocument();
    expect(within(card).getByText('Omitidas por no_contact: 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'deal:1042' })).toBeInTheDocument();
  });

  it('explica por qué NO matcheó con el valor recibido', async () => {
    detail('em-2');
    const card = await screen.findByRole('article', { name: 'Deals grandes al equipo comercial' });
    expect(within(card).getByText('No coincide')).toBeInTheDocument();
    expect(within(card).getAllByText('No cumple')).toHaveLength(2);
    expect(within(card).getByText('valor recibido: 300')).toBeInTheDocument();
  });

  it('muestra errores de entrega y advertencias; y el error de la emisión', async () => {
    detail('em-3');
    const card = await screen.findByRole('article', { name: 'Avisar al asignado' });
    expect(within(card).getByText('email: proveedor no disponible')).toBeInTheDocument();
    expect(within(card).getByText('Variable sin valor: actor.display')).toBeInTheDocument();
  });

  it('emisión fallida sin reglas evaluadas', async () => {
    detail('em-4');
    expect(await screen.findByText('contexto inválido')).toBeInTheDocument();
    expect(screen.getByText('No se evaluó ninguna regla para este evento.')).toBeInTheDocument();
  });

  it('id inexistente muestra error con reintento', async () => {
    detail('nope');
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
