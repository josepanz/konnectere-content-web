import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { BASE, bff, callsTo, makeLayout, problem, server } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { LayoutsPage } from './layouts-page';

setupBffServer();

describe('LayoutsPage', () => {
  it('lista layouts por marca', async () => {
    renderWithProviders(<LayoutsPage />);
    expect(await screen.findByRole('button', { name: 'default' })).toBeInTheDocument();
    // La columna sólo elimina: su encabezado es "Acciones", no "Editar".
    expect(screen.getByRole('columnheader', { name: 'Acciones' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.getByText('Konnectere')).toBeInTheDocument();
  });

  it('estado vacío', async () => {
    bff.layouts = [];
    renderWithProviders(<LayoutsPage />);
    expect(await screen.findByText('No hay layouts')).toBeInTheDocument();
  });

  it('edita un layout: preview en iframe sandbox y PUT con los campos editables', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LayoutsPage />);
    await user.click(await screen.findByRole('button', { name: 'default' }));
    const dialog = await screen.findByRole('dialog');
    const frame = within(dialog).getByTitle('Vista previa del layout');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toContain('<h1>Konnectere</h1>');
    expect(within(dialog).getByLabelText('Marca')).toBeDisabled?.();

    const name = within(dialog).getByLabelText('Nombre');
    await user.clear(name);
    await user.type(name, 'Nueva marca');
    await waitFor(() =>
      expect(within(dialog).getByTitle('Vista previa del layout').getAttribute('srcdoc')).toContain(
        '<h1>Nueva marca</h1>',
      ),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('PUT', '/admin/layouts/l-default')).toHaveLength(1));
    const body = callsTo('PUT', '/admin/layouts/l-default')[0]?.body;
    expect(body).toMatchObject({ name: 'Nueva marca', primaryColor: '#2563eb', version: 1 });
    expect(body).not.toHaveProperty('brandId');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('un conflicto de versión (409) se muestra y no cierra el editor', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LayoutsPage />);
    await user.click(await screen.findByRole('button', { name: 'default' }));
    const dialog = await screen.findByRole('dialog');
    bff.layouts = [makeLayout({ version: 2 })]; // otro usuario guardó entretanto
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('crea un layout por marca con POST', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LayoutsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo layout' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('combobox', { name: 'Marca' }));
    await user.click(await screen.findByRole('option', { name: /emerald/ }));
    await user.type(within(dialog).getByLabelText('Nombre'), 'Esmeralda');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('POST', '/admin/layouts')).toHaveLength(1));
    expect(callsTo('POST', '/admin/layouts')[0]?.body).toMatchObject({
      brandId: 'emerald',
      name: 'Esmeralda',
      headerHtml: '',
      backgroundColor: '#f4f4f5',
    });
    expect(await screen.findByRole('button', { name: 'emerald' })).toBeInTheDocument();
  });

  it('valida el nombre y el formato de color', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LayoutsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo layout' }));
    const dialog = await screen.findByRole('dialog');
    const color = within(dialog).getByLabelText('Color primario');
    await user.clear(color);
    await user.type(color, 'rojo');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByText('Este campo es obligatorio.')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Formato #rrggbb.').length).toBeGreaterThan(0);
    expect(callsTo('POST', '/admin/layouts')).toHaveLength(0);
  });

  it('muestra el error del BFF al guardar', async () => {
    const user = userEvent.setup();
    server.use(
      http.put(`${BASE}/admin/layouts/:id`, () =>
        problem(422, 'Unprocessable Entity', { detail: 'Layout inválido' }),
      ),
    );
    renderWithProviders(<LayoutsPage />);
    await user.click(await screen.findByRole('button', { name: 'default' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Layout inválido');
  });

  it('elimina con confirmación', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LayoutsPage />);
    await user.click(await screen.findByRole('button', { name: 'Eliminar default' }));
    expect(await screen.findByText('¿Eliminar el layout?')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Eliminar' }).at(-1) as HTMLElement);
    await waitFor(() => expect(callsTo('DELETE', '/admin/layouts/l-default')).toHaveLength(1));
    expect(await screen.findByText('No hay layouts')).toBeInTheDocument();
  });

  it('sin permiso de escritura oculta crear/eliminar y deja el formulario de sólo lectura', async () => {
    const user = userEvent.setup();
    bff.layouts = [makeLayout({ brandId: 'legacy-brand' })];
    renderWithProviders(<LayoutsPage />, { permissions: ['content:templates.read'] });
    const edit = await screen.findByRole('button', { name: 'legacy-brand' });
    expect(screen.queryByRole('button', { name: 'Nuevo layout' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Eliminar/ })).toBeNull();
    await user.click(edit);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tenés acceso de solo lectura.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nombre')).toHaveAttribute('readonly');
    expect(within(dialog).queryByRole('button', { name: 'Guardar' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
