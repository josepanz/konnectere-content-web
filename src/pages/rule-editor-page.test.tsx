import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo } from '../test/bff';
import { mx } from '../test/bff-mx-data';
import { makeCrmEvents, rx } from '../test/bff-rules-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { EditRulePage, NewRulePage } from './rule-editor-page';

setupBffServer();

const edit = (id: string, permissions?: readonly string[]) => {
  mx.events = makeCrmEvents();
  return renderWithProviders(null, {
    route: `/rules/${id}`,
    routes: [{ path: '/rules/:id', element: <EditRulePage /> }],
    ...(permissions ? { permissions } : {}),
  });
};

/** El catálogo llega async: el contexto de ejemplo se precarga cuando el evento y su schema están. */
const ready = () => waitFor(() => expect(contextBox().value).toContain('"deal"'));
const contextBox = () => screen.getByLabelText('Contexto de ejemplo (JSON)') as HTMLTextAreaElement;
const setContext = (value: unknown) =>
  fireEvent.change(contextBox(), { target: { value: JSON.stringify(value) } });

describe('EditRulePage', () => {
  it('carga la regla con condiciones, bloques, canales, acción y throttle', async () => {
    edit('r-big');
    expect(
      await screen.findByDisplayValue('Deals grandes al equipo comercial'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Regla: Deals grandes/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Valor de la condición 1')).toHaveValue('10000');
    expect(screen.getByLabelText('Valor de la condición 2')).toHaveValue('negociación, propuesta');
    expect(screen.getByRole('region', { name: 'Bloque 1: Permisos' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Bloque 2: Jerarquía' })).toBeInTheDocument();
    expect(screen.getByLabelText('Plantilla Correo')).toHaveValue('deal-big');
    expect(screen.getByLabelText('Texto del botón')).toHaveValue('Ver deal');
    expect(screen.getByLabelText('Ventana (segundos)')).toHaveValue(3600);
    expect(screen.getByText('La acción es válida.')).toBeInTheDocument();
  });

  it('precarga el contexto de ejemplo con los sample del schema', async () => {
    edit('r-big');
    await screen.findByDisplayValue('Deals grandes al equipo comercial');
    await ready();
    const parsed = JSON.parse(contextBox().value) as {
      deal: { amount: number };
      watcherIds: string[];
    };
    expect(parsed.deal.amount).toBe(12500);
    expect(parsed.watcherIds).toEqual(['u-luis', 'u-marta']);
  });

  it('no guarda con errores y los marca', async () => {
    const user = userEvent.setup();
    edit('r-assigned');
    const name = await screen.findByDisplayValue('Avisar al asignado');
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: 'Quitar bloque 1' }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect((await screen.findAllByText('Revisá los campos marcados')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Este campo es obligatorio.').length).toBeGreaterThan(0);
    expect(screen.getByText('Agregá al menos un bloque de destinatarios.')).toBeInTheDocument();
    expect(callsTo('PATCH', '/admin/rules/r-assigned')).toHaveLength(0);
  });

  it('guarda los cambios con PATCH', async () => {
    const user = userEvent.setup();
    edit('r-assigned');
    const name = await screen.findByDisplayValue('Avisar al asignado');
    await user.clear(name);
    await user.type(name, 'Avisar a quien recibe');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(callsTo('PATCH', '/admin/rules/r-assigned')).toHaveLength(1));
    expect(callsTo('PATCH', '/admin/rules/r-assigned')[0]?.body).toMatchObject({
      name: 'Avisar a quien recibe',
      recipients: [{ type: 'context', path: 'assignee.id' }],
      action: { label: 'Ver deal', urlTemplate: '/crm/deals/{{resource.id}}' },
    });
    expect(rx.rules.find((r) => r.id === 'r-assigned')?.name).toBe('Avisar a quien recibe');
  });

  it('vista previa: destinatarios por bloque, mensaje renderizado y URL codificada', async () => {
    const user = userEvent.setup();
    edit('r-big');
    await screen.findByDisplayValue('Deals grandes al equipo comercial');
    await ready();
    setContext({
      deal: { name: 'ACME & Co', amount: 12500, stage: 'negociación' },
      resource: { id: 'a/b' },
    });
    await user.click(screen.getByRole('button', { name: 'Ejecutar vista previa' }));
    expect(await screen.findByText('Coincide')).toBeInTheDocument();
    expect(screen.getByText('Destinatarios: 7')).toBeInTheDocument();
    expect(screen.getByText('Permisos: 3')).toBeInTheDocument();
    expect(screen.getByText('Jerarquía: 4')).toBeInTheDocument();
    const email = screen.getByRole('article', { name: 'Correo' });
    expect(within(email).getByText('Nuevo deal de 12500: ACME & Co')).toBeInTheDocument();
    expect(within(email).getByText('/crm/deals/a%2Fb')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Notificación' })).toBeInTheDocument();
    expect(callsTo('POST', '/admin/rules/preview')[0]?.body).toMatchObject({
      eventKey: 'crm.deal.created',
      rule: { name: 'Deals grandes al equipo comercial' },
    });
  });

  it('vista previa: no matchea con otro contexto y muestra qué condición falló', async () => {
    const user = userEvent.setup();
    edit('r-big');
    await screen.findByDisplayValue('Deals grandes al equipo comercial');
    await ready();
    setContext({ deal: { name: 'Chico', amount: 300, stage: 'nuevo' } });
    await user.click(screen.getByRole('button', { name: 'Ejecutar vista previa' }));
    expect(await screen.findByText('No coincide')).toBeInTheDocument();
    expect(screen.getByText('valor recibido: 300')).toBeInTheDocument();
    expect(screen.getByText('No se generó ningún mensaje.')).toBeInTheDocument();
  });

  it('vista previa: advierte de variables sin valor y avisa si queda desactualizada', async () => {
    const user = userEvent.setup();
    edit('r-assigned');
    await screen.findByDisplayValue('Avisar al asignado');
    await ready();
    setContext({ assignee: { id: 'u-ana' } });
    await user.click(screen.getByRole('button', { name: 'Ejecutar vista previa' }));
    expect(await screen.findByText('Variable sin valor: deal.name')).toBeInTheDocument();
    await user.type(screen.getByDisplayValue('Avisar al asignado'), '!');
    expect(screen.getByText(/La vista previa es de una versión anterior/)).toBeInTheDocument();
  });

  it('contexto con JSON inválido deshabilita la ejecución', async () => {
    edit('r-assigned');
    await screen.findByDisplayValue('Avisar al asignado');
    fireEvent.change(contextBox(), { target: { value: '{roto' } });
    expect(screen.getByText('El JSON no es válido.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ejecutar vista previa' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviarme prueba' })).toBeDisabled();
  });

  it('Enviarme prueba manda el contexto editado a la regla guardada', async () => {
    const user = userEvent.setup();
    edit('r-assigned');
    await screen.findByDisplayValue('Avisar al asignado');
    await ready();
    setContext({ deal: { name: 'X' }, assignee: { id: 'u-ana' } });
    await user.click(screen.getByRole('button', { name: 'Enviarme prueba' }));
    await waitFor(() => expect(rx.tests).toHaveLength(1));
    expect(rx.tests[0]).toEqual({
      id: 'r-assigned',
      context: { deal: { name: 'X' }, assignee: { id: 'u-ana' } },
    });
  });

  it('con cambios sin guardar avisa que la prueba usa la versión guardada', async () => {
    const user = userEvent.setup();
    edit('r-assigned');
    await user.type(await screen.findByDisplayValue('Avisar al asignado'), ' v2');
    expect(
      screen.getByText('La prueba usa la versión guardada: hay cambios sin guardar.'),
    ).toBeInTheDocument();
  });

  it('sólo lectura: no se guarda ni se envían pruebas', async () => {
    edit('r-assigned', ['content:rules.read', 'content:events.read']);
    await screen.findByDisplayValue('Avisar al asignado');
    expect(screen.getByText(/sólo lectura/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviarme prueba' })).toBeDisabled();
  });

  it('regla inexistente muestra el error', async () => {
    edit('nope');
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
  });
});

describe('NewRulePage', () => {
  it('precarga el evento desde ?eventKey= y avisa que la prueba exige guardar', async () => {
    mx.events = makeCrmEvents();
    renderWithProviders(null, {
      route: '/rules/new?eventKey=crm.deal.assigned',
      routes: [{ path: '/rules/new', element: <NewRulePage /> }],
    });
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Evento' })).toHaveTextContent('Deal asignado'),
    );
    expect(screen.getByText('Guardá la regla para poder enviarte una prueba.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviarme prueba' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Crear regla' })).toBeEnabled();
  });
});
