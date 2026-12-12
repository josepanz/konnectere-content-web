import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { BASE, callsTo, problem, server } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { BroadcastPage } from './broadcast-page';

setupBffServer();

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Título'), 'Mantenimiento');
  await user.type(screen.getByLabelText('Cuerpo'), 'Hoy a las 22:00');
  await user.type(screen.getByLabelText('Permiso'), 'crm:contacts.read');
}

describe('BroadcastPage', () => {
  it('valida el formulario y no abre la confirmación si es inválido', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BroadcastPage />);
    await user.click(await screen.findByRole('button', { name: 'Revisar y enviar' }));
    expect(await screen.findAllByText('Este campo es obligatorio.')).toHaveLength(2);
    expect(screen.getByText('Formato modulo:recurso.accion.')).toBeInTheDocument();
    expect(screen.queryByText('¿Enviar la difusión?')).toBeNull();
    expect(callsTo('POST', '/admin/notifications/broadcast')).toHaveLength(0);
  });

  it('pide confirmación; cancelar no envía', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BroadcastPage />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    expect(await screen.findByText('¿Enviar la difusión?')).toBeInTheDocument();
    expect(
      screen.getByText('Se enviará a todos los usuarios con el permiso crm:contacts.read.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByText('¿Enviar la difusión?')).toBeNull());
    expect(callsTo('POST', '/admin/notifications/broadcast')).toHaveLength(0);
  });

  it('al confirmar envía el broadcast y muestra el resumen del resultado', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BroadcastPage />);
    await fill(user);
    await user.type(screen.getByLabelText('Categoría'), 'system');
    await user.type(screen.getByLabelText('Enlace'), '/crm/deals');
    await user.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    await user.click(await screen.findByRole('button', { name: 'Enviar' }));

    expect(await screen.findByRole('heading', { name: 'Difusión registrada' })).toBeInTheDocument();
    expect(screen.getByText('m-broadcast-1')).toBeInTheDocument();
    expect(screen.getByText('Destinatarios')).toBeInTheDocument();
    expect(screen.getByText('7 usuarios alcanzados')).toBeInTheDocument();
    expect(screen.getByText('Aceptado')).toBeInTheDocument();
    expect(callsTo('POST', '/admin/notifications/broadcast')).toHaveLength(1);
    expect(callsTo('POST', '/admin/notifications/broadcast')[0]?.body).toEqual({
      title: 'Mantenimiento',
      body: 'Hoy a las 22:00',
      severity: 'info',
      category: 'system',
      link: '/crm/deals',
      permission: 'crm:contacts.read',
    });
    expect(screen.getByRole('link', { name: 'Ver en mensajes' })).toHaveAttribute(
      'href',
      '/content/messages',
    );

    await user.click(screen.getByRole('button', { name: 'Nueva difusión' }));
    expect(await screen.findByLabelText('Título')).toHaveValue('');
  });

  it('destino por lista de usuarios con auditoría', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BroadcastPage />);
    await user.type(await screen.findByLabelText('Título'), 'Hola');
    await user.type(screen.getByLabelText('Cuerpo'), 'Mensaje');
    await user.click(screen.getByRole('radio', { name: 'Lista de usuarios' }));
    await user.type(screen.getByLabelText('Usuarios'), 'u1, u2{enter}u3');
    await user.click(screen.getByRole('switch', { name: 'Conservar contenido para auditoría' }));
    await user.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    expect(await screen.findByText('Se enviará a 3 usuario(s).')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    await screen.findByRole('heading', { name: 'Difusión registrada' });
    expect(callsTo('POST', '/admin/notifications/broadcast')[0]?.body).toMatchObject({
      userIds: ['u1', 'u2', 'u3'],
      contentPolicy: 'AUDIT',
    });
    expect(callsTo('POST', '/admin/notifications/broadcast')[0]?.body).not.toHaveProperty(
      'permission',
    );
  });

  it('muestra el error del BFF y conserva el formulario', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/admin/notifications/broadcast`, () =>
        problem(403, 'Forbidden', { detail: 'Sin permiso para difundir' }),
      ),
    );
    renderWithProviders(<BroadcastPage />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    await user.click(await screen.findByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('Sin permiso para difundir')).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Mantenimiento');
  });

  it('resultado repetido o con error se refleja en el resumen', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/admin/notifications/broadcast`, () =>
        Response.json({
          id: 'm-x',
          channel: 'inbox',
          status: 'UNAVAILABLE',
          provider: null,
          idempotencyKey: 'k',
          error: 'Redis caído',
          replayed: true,
          recipients: 1,
          createdAt: '2026-12-04T10:00:00.000Z',
          updatedAt: '2026-12-04T10:00:00.000Z',
        }),
      ),
    );
    renderWithProviders(<BroadcastPage />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    await user.click(await screen.findByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('Redis caído')).toBeInTheDocument();
    expect(screen.getByText('Repetido (ya existía)')).toBeInTheDocument();
    expect(screen.getByText('1 usuario alcanzado')).toBeInTheDocument();
    expect(screen.getByText('No disponible')).toBeInTheDocument();
  });
});
