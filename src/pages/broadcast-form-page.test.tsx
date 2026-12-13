import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { makeBroadcast, mx } from '../test/bff-mx-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { EditBroadcastPage, NewBroadcastPage } from './broadcast-form-page';

setupBffServer();

const routes = [
  { path: '/content/broadcasts/new', element: <NewBroadcastPage /> },
  { path: '/content/broadcasts/:id/edit', element: <EditBroadcastPage /> },
  { path: '/content/broadcasts/:id', element: <p>detalle</p> },
];
const renderNew = (permissions?: readonly string[]) =>
  renderWithProviders(null, {
    route: '/content/broadcasts/new',
    routes,
    ...(permissions ? { permissions } : {}),
  });

async function basics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Título'), 'Mantenimiento');
  await user.type(screen.getByLabelText('Cuerpo'), 'Hoy a las 22:00');
}

describe('NewBroadcastPage', () => {
  it('valida y no envía si faltan datos o el destino está incompleto', async () => {
    const user = userEvent.setup();
    renderNew();
    await user.click(await screen.findByRole('button', { name: 'Nuevo broadcast' }));
    expect((await screen.findAllByText('Este campo es obligatorio.')).length).toBe(2);
    expect(callsTo('POST', '/admin/broadcasts')).toHaveLength(0);
  });

  it('envía ahora a todos y navega al detalle', async () => {
    const user = userEvent.setup();
    renderNew();
    await basics(user);
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    await waitFor(() => expect(callsTo('POST', '/admin/broadcasts')).toHaveLength(1));
    expect(callsTo('POST', '/admin/broadcasts')[0]?.body).toMatchObject({
      title: 'Mantenimiento',
      target: { type: 'ALL', selectors: [] },
      link: null,
      permission: null,
    });
    expect(await screen.findByText('detalle')).toBeInTheDocument();
  });

  it('bloquea URLs peligrosas y el botón sin texto', async () => {
    const user = userEvent.setup();
    renderNew();
    await basics(user);
    await user.type(screen.getByLabelText('Enlace'), 'javascript:alert(1)');
    await user.type(screen.getByLabelText('URL del botón'), '//evil.test/x');
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    expect((await screen.findAllByText(/URL no permitida/)).length).toBe(2);
    expect(await screen.findByText('El texto y la URL del botón van juntos.')).toBeInTheDocument();
    expect(callsTo('POST', '/admin/broadcasts')).toHaveLength(0);
  });

  it('destino por unidad: selectores editables, alcance estimado y envío', async () => {
    const user = userEvent.setup();
    renderNew();
    await basics(user);
    await user.click(screen.getByRole('combobox', { name: 'Destino' }));
    await user.click(await screen.findByRole('option', { name: 'Por unidad' }));
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    expect(await screen.findByText('Agregá al menos un destinatario.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Agregar destinatario' }));
    await user.type(screen.getByLabelText('Unidad 1'), 'u-7');
    await user.type(screen.getByLabelText('Tenant 1'), 't-1');
    await user.click(screen.getByRole('button', { name: 'Calcular alcance' }));
    expect(await screen.findByText('Alcanza a 7 usuarios')).toBeInTheDocument();
    expect(callsTo('POST', '/admin/broadcasts/recipients/preview')[0]?.body).toEqual({
      target: { type: 'UNIT', selectors: [{ unit: 'u-7', tenant: 't-1' }] },
    });
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    await waitFor(() => expect(callsTo('POST', '/admin/broadcasts')).toHaveLength(1));
    expect(callsTo('POST', '/admin/broadcasts')[0]?.body).toMatchObject({
      target: { type: 'UNIT', selectors: [{ unit: 'u-7', tenant: 't-1' }] },
    });
  });

  it('CSV: muestra el reporte de filas inválidas y aplica sólo las válidas', async () => {
    const user = userEvent.setup();
    mx.csv = {
      type: 'USER',
      total: 3,
      valid: 2,
      duplicates: 0,
      invalidCount: 1,
      invalid: [{ row: 4, reason: 'falta user', values: { userId: '' } }],
      selectors: [{ user: 'u1' }, { user: 'u2' }],
    };
    renderNew();
    await basics(user);
    await user.click(screen.getByRole('combobox', { name: 'Destino' }));
    await user.click(await screen.findByRole('option', { name: 'Por usuario' }));
    await user.upload(
      screen.getByLabelText('Cargar destinatarios desde CSV'),
      new File(['userId\nu1\nu2\n'], 'u.csv', { type: 'text/csv' }),
    );
    expect(
      await screen.findByText('3 filas: 2 válidas, 0 duplicadas, 1 inválidas.'),
    ).toBeInTheDocument();
    expect(screen.getByText('falta user')).toBeInTheDocument();
    expect(mx.csvBodies[0]).toMatchObject({ type: 'USER', contentType: 'text/csv' });
    await user.click(screen.getByRole('button', { name: 'Usar 2 destinatarios válidos' }));
    expect(screen.getByLabelText('Usuario 1')).toHaveValue('u1');
    expect(screen.getByLabelText('Usuario 2')).toHaveValue('u2');
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    await waitFor(() => expect(callsTo('POST', '/admin/broadcasts')).toHaveLength(1));
    expect(callsTo('POST', '/admin/broadcasts')[0]?.body).toMatchObject({
      target: { type: 'USER', selectors: [{ user: 'u1' }, { user: 'u2' }] },
    });
  });

  it('CSV rechazado por el BFF muestra el motivo', async () => {
    const user = userEvent.setup();
    mx.csvFail = { status: 413, title: 'El CSV tiene 9000 filas; el máximo es 5000' };
    renderNew();
    await user.click(await screen.findByRole('combobox', { name: 'Destino' }));
    await user.click(await screen.findByRole('option', { name: 'Por usuario' }));
    await user.upload(
      screen.getByLabelText('Cargar destinatarios desde CSV'),
      new File(['userId\nu1'], 'u.csv', { type: 'text/csv' }),
    );
    expect(await screen.findByText(/máximo es 5000/)).toBeInTheDocument();
  });

  it('programa publishAt/expireAt y valida que el vencimiento sea posterior', async () => {
    const user = userEvent.setup();
    renderNew();
    await basics(user);
    fireEvent.change(screen.getByLabelText('Publicar el'), {
      target: { value: '2030-01-02T10:00' },
    });
    fireEvent.change(screen.getByLabelText('Deja de mostrarse el'), {
      target: { value: '2030-01-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    expect(
      await screen.findByText('El vencimiento debe ser posterior a la publicación.'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Deja de mostrarse el'), {
      target: { value: '2030-02-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    await waitFor(() => expect(callsTo('POST', '/admin/broadcasts')).toHaveLength(1));
    const body = callsTo('POST', '/admin/broadcasts')[0]?.body as {
      publishAt: string;
      expireAt: string;
    };
    expect(new Date(body.publishAt).getTime()).toBeLessThan(new Date(body.expireAt).getTime());
  });

  it('imagen: valida tipo y tamaño, sube por URL prefirmada y envía el imageKey', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderNew();
    await basics(user);
    const input = screen.getByLabelText('Imagen');
    await user.upload(input, new File(['x'], 'a.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText('Tipo de imagen no permitido.')).toBeInTheDocument();
    await user.upload(
      input,
      new File([new Uint8Array(3_000_000)], 'big.png', { type: 'image/png' }),
    );
    expect(await screen.findByText(/La imagen supera/)).toBeInTheDocument();
    await user.upload(input, new File(['png'], 'ok.png', { type: 'image/png' }));
    expect(await screen.findByText('Imagen adjunta')).toBeInTheDocument();
    expect(mx.uploads).toEqual([{ name: 'img-1', contentType: 'image/png' }]);
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    await waitFor(() => expect(callsTo('POST', '/admin/broadcasts')).toHaveLength(1));
    expect(callsTo('POST', '/admin/broadcasts')[0]?.body).toMatchObject({
      imageKey: 'images/00000000-0000-4000-8000-000000000001.png',
    });
  });

  it('imagen: error del storage', async () => {
    const user = userEvent.setup();
    mx.imageFail = true;
    renderNew();
    await user.upload(
      await screen.findByLabelText('Imagen'),
      new File(['png'], 'ok.png', { type: 'image/png' }),
    );
    expect(await screen.findByText('No pudimos subir la imagen.')).toBeInTheDocument();
  });

  it('la vista previa refleja título, cuerpo y botón', async () => {
    const user = userEvent.setup();
    renderNew();
    await basics(user);
    await user.type(screen.getByLabelText('Texto del botón'), 'Ver más');
    await user.type(screen.getByLabelText('URL del botón'), '/pedidos');
    const preview = screen.getByRole('region', { name: 'Vista previa' });
    expect(within(preview).getByText('Mantenimiento')).toBeInTheDocument();
    expect(within(preview).getByText('Hoy a las 22:00')).toBeInTheDocument();
    expect(within(preview).getByText('Ver más')).toBeInTheDocument();
  });

  it('muestra el error del BFF al crear', async () => {
    const user = userEvent.setup();
    const { server } = await import('../test/bff');
    const { http } = await import('msw');
    const { BASE, problem } = await import('../test/bff');
    server.use(
      http.post(`${BASE}/admin/broadcasts`, () =>
        problem(400, 'Bad Request', { detail: 'actionUrl no permitida' }),
      ),
    );
    renderNew();
    await basics(user);
    await user.click(screen.getByRole('button', { name: 'Nuevo broadcast' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('actionUrl no permitida');
  });
});

describe('EditBroadcastPage', () => {
  const renderEdit = (id = 'b-1') =>
    renderWithProviders(null, { route: `/content/broadcasts/${id}/edit`, routes });

  it('carga, edita con If-Match y vuelve al detalle', async () => {
    const user = userEvent.setup();
    mx.broadcasts = [
      makeBroadcast(1, { status: 'SCHEDULED', publishAt: '2030-01-01T10:00:00.000Z', version: 4 }),
    ];
    renderEdit();
    const title = await screen.findByLabelText('Título');
    expect(title).toHaveValue('Aviso 1');
    await user.clear(title);
    await user.type(title, 'Cambiado');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('PUT', '/admin/broadcasts/b-1')).toHaveLength(1));
    expect(callsTo('PUT', '/admin/broadcasts/b-1')[0]?.body).toMatchObject({
      title: 'Cambiado',
      version: 4,
    });
    expect(await screen.findByText('detalle')).toBeInTheDocument();
    expect(mx.broadcasts[0]?.version).toBe(5);
  });

  it('409: avisa que cambió y recarga la última versión', async () => {
    const user = userEvent.setup();
    mx.broadcasts = [makeBroadcast(1, { status: 'SCHEDULED', version: 2 })];
    renderEdit();
    await screen.findByLabelText('Título');
    mx.broadcasts[0]!.version = 3; // otro admin editó mientras tanto
    mx.broadcasts[0]!.title = 'Editado por otro';
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.getByLabelText('Título')).toHaveValue('Editado por otro'));
    expect(screen.getByText(/El registro cambió mientras lo editabas/)).toBeInTheDocument();
  });

  it('ya enviado: avisa y sólo manda expireAt', async () => {
    const user = userEvent.setup();
    mx.broadcasts = [makeBroadcast(1, { status: 'SENT' })];
    renderEdit();
    expect(await screen.findByText(/sólo se puede cambiar el vencimiento/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Deja de mostrarse el'), {
      target: { value: '2031-01-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('PUT', '/admin/broadcasts/b-1')).toHaveLength(1));
    const body = callsTo('PUT', '/admin/broadcasts/b-1')[0]?.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['expireAt', 'version']);
  });

  it('no existe: muestra error con reintento', async () => {
    renderEdit('nada');
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
  });
});
