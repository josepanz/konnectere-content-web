import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { mx } from '../test/bff-mx-data';
import { makeCrmEvents, rx } from '../test/bff-rules-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { RulesPage } from './rules-page';

setupBffServer();

const open = (route = '/', permissions?: readonly string[]) => {
  mx.events = makeCrmEvents();
  return renderWithProviders(<RulesPage />, { route, ...(permissions ? { permissions } : {}) });
};

describe('RulesPage', () => {
  it('lista las reglas con evento, bloques y canales', async () => {
    open();
    expect(await screen.findByText('Avisar al asignado')).toBeInTheDocument();
    expect(screen.getByText('Deals grandes al equipo comercial')).toBeInTheDocument();
    const row = screen.getByText('Deals grandes al equipo comercial').closest('tr') as HTMLElement;
    expect(within(row).getByText('crm.deal.created')).toBeInTheDocument();
    expect(within(row).getByText('Bloques: 2')).toBeInTheDocument();
    expect(within(row).getByText('Notificación, Correo')).toBeInTheDocument();
    expect(screen.getAllByText('Los del evento').length).toBeGreaterThan(0);
  });

  it('filtra por evento desde la URL (link desde el catálogo)', async () => {
    open('/?eventKey=crm.deal.assigned');
    expect(await screen.findByText('Avisar al asignado')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Deals grandes al equipo comercial')).toBeNull());
    expect(callsTo('GET', '/admin/rules').at(-1)?.search.get('eventKey')).toBe('crm.deal.assigned');
  });

  it('filtra por estado', async () => {
    const user = userEvent.setup();
    open();
    await screen.findByText('Avisar al asignado');
    await user.click(screen.getByRole('combobox', { name: 'Estado' }));
    await user.click(await screen.findByRole('option', { name: 'Inactivo' }));
    expect(await screen.findByText('Actividad vencida (apagada)')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Avisar al asignado')).toBeNull());
  });

  it('activa y desactiva con el interruptor', async () => {
    const user = userEvent.setup();
    open();
    const toggle = await screen.findByRole('switch', {
      name: 'Activar o desactivar Avisar al asignado',
    });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    await waitFor(() => expect(callsTo('POST', '/admin/rules/r-assigned/toggle')).toHaveLength(1));
    expect(callsTo('POST', '/admin/rules/r-assigned/toggle')[0]?.body).toEqual({ active: false });
    await waitFor(() => expect(toggle).not.toBeChecked());
  });

  it('duplica y navega a la copia', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Duplicar Avisar al asignado' }));
    await waitFor(() =>
      expect(callsTo('POST', '/admin/rules/r-assigned/duplicate')).toHaveLength(1),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/content/rules/r-copy-1'),
    );
  });

  it('borra con confirmación', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Eliminar Avisar al asignado' }));
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(callsTo('DELETE', '/admin/rules/r-assigned')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Avisar al asignado')).toBeNull());
    expect(rx.rules.some((r) => r.id === 'r-assigned')).toBe(false);
  });

  it('sólo lectura: sin alta, interruptor, duplicar ni borrar', async () => {
    open('/', ['content:rules.read', 'content:events.read']);
    expect(await screen.findByText('Avisar al asignado')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nueva regla' })).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: /Duplicar/ })).toBeNull();
  });

  it('error de carga con reintento', async () => {
    mx.failList = true;
    open();
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
  });
});
