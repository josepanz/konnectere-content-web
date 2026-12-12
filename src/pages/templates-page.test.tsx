import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BASE, bff, callsTo, server } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { TemplatesPage } from './templates-page';

setupBffServer();

describe('TemplatesPage', () => {
  it('lista las plantillas con canal, idioma, versión y estado', async () => {
    renderWithProviders(<TemplatesPage />);
    expect(
      await screen.findByRole('link', { name: 'Abrir plantilla generic-notice' }),
    ).toHaveAttribute('href', '/content/templates/t-notice-es');
    expect(screen.getAllByRole('link', { name: /Abrir plantilla welcome/ })).toHaveLength(2);
    expect(screen.getAllByText('Activa').length).toBeGreaterThan(0);
  });

  it('filtra por canal en el servidor y por idioma en el cliente', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplatesPage />);
    await screen.findByRole('link', { name: 'Abrir plantilla generic-notice' });

    await user.click(screen.getByRole('combobox', { name: 'Canal' }));
    await user.click(await screen.findByRole('option', { name: 'Correo' }));
    await waitFor(() => {
      expect(
        callsTo('GET', '/admin/templates').some((c) => c.search.get('channel') === 'email'),
      ).toBe(true);
    });
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Abrir plantilla generic-notice' })).toBeNull(),
    );

    await user.click(screen.getByRole('combobox', { name: 'Idioma' }));
    await user.click(await screen.findByRole('option', { name: 'en' }));
    await waitFor(() =>
      expect(screen.getAllByRole('link', { name: /Abrir plantilla welcome/ })).toHaveLength(1),
    );
    const rows = screen.getAllByRole('row');
    expect(within(rows[1] as HTMLElement).getByText('en')).toBeInTheDocument();
  });

  it('muestra "Nueva plantilla" sólo con permiso de escritura', async () => {
    const { unmount } = renderWithProviders(<TemplatesPage />);
    expect(await screen.findByRole('link', { name: 'Nueva plantilla' })).toHaveAttribute(
      'href',
      '/content/templates/new',
    );
    unmount();
    renderWithProviders(<TemplatesPage />, { permissions: ['content:templates.read'] });
    await screen.findByRole('link', { name: 'Abrir plantilla generic-notice' });
    expect(screen.queryByRole('link', { name: 'Nueva plantilla' })).toBeNull();
  });

  it('muestra estado vacío y error con reintento', async () => {
    bff.templates = [];
    const { unmount } = renderWithProviders(<TemplatesPage />);
    expect(await screen.findByText('No hay plantillas')).toBeInTheDocument();
    unmount();

    let fail = true;
    server.use(
      http.get(`${BASE}/admin/templates`, () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json([]),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<TemplatesPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay plantillas')).toBeInTheDocument();
  });
});
