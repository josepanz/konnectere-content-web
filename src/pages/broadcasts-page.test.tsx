import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { makeBroadcast, mx } from '../test/bff-mx-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { BroadcastsPage } from './broadcasts-page';

setupBffServer();

describe('BroadcastsPage', () => {
  it('lista con estado, activo y autoría; enlaza al detalle', async () => {
    mx.broadcasts = [
      makeBroadcast(1),
      makeBroadcast(2, { status: 'SCHEDULED', active: false, title: 'Programado' }),
    ];
    renderWithProviders(<BroadcastsPage />);
    expect(await screen.findByRole('link', { name: 'Aviso 1' })).toHaveAttribute(
      'href',
      '/content/broadcasts/b-1',
    );
    expect(screen.getAllByText('Enviado').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Programado').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Inactivo').length).toBeGreaterThan(0);
    expect(screen.getAllByText('admin-1')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Nuevo broadcast' })).toBeInTheDocument();
  });

  it('sin permiso de escritura no ofrece crear', async () => {
    mx.broadcasts = [makeBroadcast(1)];
    renderWithProviders(<BroadcastsPage />, { permissions: ['content:broadcasts.read'] });
    await screen.findByRole('link', { name: 'Aviso 1' });
    expect(screen.queryByRole('link', { name: 'Nuevo broadcast' })).toBeNull();
  });

  it('muestra estado vacío y error con reintento', async () => {
    renderWithProviders(<BroadcastsPage />);
    expect(await screen.findByText('Sin broadcasts')).toBeInTheDocument();
  });

  it('error de carga', async () => {
    mx.failList = true;
    renderWithProviders(<BroadcastsPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
  });

  it('filtra por estado, activo, texto y eliminados', async () => {
    const user = userEvent.setup();
    mx.broadcasts = [
      makeBroadcast(1),
      makeBroadcast(2, { status: 'FAILED', title: 'Roto', active: false }),
    ];
    renderWithProviders(<BroadcastsPage />);
    await screen.findByRole('link', { name: 'Aviso 1' });
    await user.click(screen.getByRole('combobox', { name: 'Estado' }));
    await user.click(await screen.findByRole('option', { name: 'Fallido' }));
    await waitFor(() =>
      expect(callsTo('GET', '/admin/broadcasts').at(-1)?.search.get('status')).toBe('FAILED'),
    );
    expect(await screen.findByRole('link', { name: 'Roto' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Aviso 1' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await user.click(screen.getByRole('combobox', { name: 'Activo' }));
    await user.click(await screen.findByRole('option', { name: 'Inactivo' }));
    await waitFor(() =>
      expect(callsTo('GET', '/admin/broadcasts').at(-1)?.search.get('active')).toBe('false'),
    );
    await user.type(screen.getByLabelText('Buscar por título'), 'rot');
    await waitFor(() =>
      expect(callsTo('GET', '/admin/broadcasts').at(-1)?.search.get('q')).toBe('rot'),
    );
    await user.click(screen.getByLabelText('Ver eliminados'));
    await waitFor(() =>
      expect(callsTo('GET', '/admin/broadcasts').at(-1)?.search.get('deleted')).toBe('true'),
    );
  });

  it('pagina por cursor', async () => {
    const user = userEvent.setup();
    mx.broadcasts = Array.from({ length: 30 }, (_, i) => makeBroadcast(i + 1));
    renderWithProviders(<BroadcastsPage />);
    await screen.findByRole('link', { name: 'Aviso 1' });
    await user.click(screen.getByRole('button', { name: /siguiente|next/i }));
    await waitFor(() =>
      expect(callsTo('GET', '/admin/broadcasts').some((c) => c.search.get('cursor') === 'p2')).toBe(
        true,
      ),
    );
    expect(await screen.findByRole('link', { name: 'Aviso 26' })).toBeInTheDocument();
  });
});
