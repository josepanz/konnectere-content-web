import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { makeAnnouncement, mx } from '../test/bff-mx-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { AnnouncementDetailPage, NewAnnouncementPage } from './announcement-form-page';
import { AnnouncementsPage } from './announcements-page';

setupBffServer();

const routes = [
  { path: '/content/announcements', element: <AnnouncementsPage /> },
  { path: '/content/announcements/new', element: <NewAnnouncementPage /> },
  { path: '/content/announcements/:id', element: <AnnouncementDetailPage /> },
];
const at = (route: string, permissions?: readonly string[]) =>
  renderWithProviders(null, { route, routes, ...(permissions ? { permissions } : {}) });

describe('AnnouncementsPage', () => {
  it('lista con prioridad, tope y vigencia', async () => {
    mx.announcements = [makeAnnouncement(1, { priority: 80, dailyCap: 3 })];
    at('/content/announcements');
    expect(await screen.findByRole('link', { name: 'Anuncio 1' })).toHaveAttribute(
      'href',
      '/content/announcements/a-1',
    );
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nuevo anuncio' })).toBeInTheDocument();
  });
  it('vacío y sin permiso de escritura', async () => {
    at('/content/announcements', ['content:announcements.read']);
    expect(await screen.findByText('Sin anuncios')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nuevo anuncio' })).toBeNull();
  });
});

describe('NewAnnouncementPage', () => {
  it('crea con prioridad y tope; valida el rango', async () => {
    const user = userEvent.setup();
    at('/content/announcements/new');
    await user.type(await screen.findByLabelText('Título'), 'Novedad');
    await user.type(screen.getByLabelText('Cuerpo'), 'Texto');
    fireEvent.change(screen.getByLabelText('Tope diario'), { target: { value: '9' } });
    await user.click(screen.getByRole('button', { name: 'Nuevo anuncio' }));
    expect(await screen.findAllByText(/<= 5|Too big|menor|5/)).not.toHaveLength(0);
    expect(callsTo('POST', '/admin/announcements')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Tope diario'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Prioridad'), { target: { value: '70' } });
    await user.click(screen.getByRole('button', { name: 'Nuevo anuncio' }));
    await waitFor(() => expect(callsTo('POST', '/admin/announcements')).toHaveLength(1));
    expect(callsTo('POST', '/admin/announcements')[0]?.body).toMatchObject({
      priority: 70,
      dailyCap: 3,
      publishAt: null,
      target: { type: 'ALL' },
    });
  });
});

describe('AnnouncementDetailPage', () => {
  it('edita con versión, activa/desactiva y elimina', async () => {
    const user = userEvent.setup();
    mx.announcements = [makeAnnouncement(1, { version: 2 })];
    at('/content/announcements/a-1');
    const title = await screen.findByLabelText('Título');
    await user.clear(title);
    await user.type(title, 'Nuevo título');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('PUT', '/admin/announcements/a-1')).toHaveLength(1));
    expect(callsTo('PUT', '/admin/announcements/a-1')[0]?.body).toMatchObject({
      title: 'Nuevo título',
      version: 2,
    });
    await user.click(await screen.findByRole('button', { name: 'Desactivar' }));
    await waitFor(() =>
      expect(callsTo('POST', '/admin/announcements/a-1/deactivate')).toHaveLength(1),
    );
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    await user.click(
      (await screen.findAllByRole('button', { name: 'Eliminar' })).at(-1) as HTMLElement,
    );
    await waitFor(() => expect(callsTo('DELETE', '/admin/announcements/a-1')).toHaveLength(1));
  });

  it('409 al guardar recarga y avisa', async () => {
    const user = userEvent.setup();
    mx.announcements = [makeAnnouncement(1, { version: 2 })];
    at('/content/announcements/a-1');
    await screen.findByLabelText('Título');
    mx.announcements[0]!.version = 7;
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.getByText(/El registro cambió/)).toBeInTheDocument());
  });

  it('sin permiso de escritura no muestra acciones', async () => {
    mx.announcements = [makeAnnouncement(1)];
    at('/content/announcements/a-1', ['content:announcements.read']);
    await screen.findByLabelText('Título');
    expect(screen.queryByRole('button', { name: 'Desactivar' })).toBeNull();
  });
});
