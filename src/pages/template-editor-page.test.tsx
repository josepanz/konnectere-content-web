import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { BASE, bff, callsTo, makeTemplate, problem, server } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { NewTemplatePage, TemplateEditorPage } from './template-editor-page';

setupBffServer();

const editorRoutes = [
  { path: '/content/templates/:id', element: <TemplateEditorPage /> },
  { path: '/content/templates', element: <p>lista</p> },
];
const open = (permissions?: readonly string[], id = 't-welcome-es') =>
  renderWithProviders(null, {
    route: `/content/templates/${id}`,
    routes: editorRoutes,
    ...(permissions ? { permissions } : {}),
  });

describe('TemplateEditorPage - contenido y validación', () => {
  it('carga la plantilla en el formulario', async () => {
    open();
    expect(await screen.findByRole('heading', { name: 'welcome · v1' })).toBeInTheDocument();
    expect(screen.getByLabelText('Asunto')).toHaveValue('Bienvenido {{name}}');
    expect(screen.getByLabelText('Cuerpo HTML')).toHaveValue('<p>Hola {{name}}</p>');
    expect(screen.getByLabelText('Cuerpo de texto')).toHaveValue('Hola {{name}}');
    expect(screen.getByLabelText('Clave')).toBeDisabled();
  });

  it('muestra error si la plantilla no existe', async () => {
    open(undefined, 'nope');
    expect(await screen.findByText('La plantilla no existe.')).toBeInTheDocument();
  });

  it('un 403 al cargar no se presenta como "no existe"', async () => {
    server.use(http.get(`${BASE}/admin/templates/:id`, () => problem(403, 'Forbidden')));
    open();
    expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
    expect(screen.queryByText('La plantilla no existe.')).not.toBeInTheDocument();
  });

  it('un 500 al cargar muestra error de carga con reintento', async () => {
    server.use(http.get(`${BASE}/admin/templates/:id`, () => problem(500, 'Error')));
    open();
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    expect(screen.queryByText('La plantilla no existe.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('valida placeholders al escribir y no envía si hay errores', async () => {
    const user = userEvent.setup();
    open();
    const text = await screen.findByLabelText('Cuerpo de texto');
    await user.clear(text);
    await user.type(text, 'Hola {{{{name');
    expect(await screen.findByText(/Placeholder sin cerrar cerca de/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(screen.getAllByText(/Placeholder sin cerrar/).length).toBeGreaterThan(0),
    );
    expect(callsTo('PUT', '/admin/templates/t-welcome-es')).toHaveLength(0);
  });

  it('guarda cambios con PUT sólo con los campos editables', async () => {
    const user = userEvent.setup();
    open();
    const text = await screen.findByLabelText('Cuerpo de texto');
    await user.clear(text);
    await user.type(text, 'Nuevo {{{{name}}');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(callsTo('PUT', '/admin/templates/t-welcome-es')).toHaveLength(1));
    expect(callsTo('PUT', '/admin/templates/t-welcome-es')[0]?.body).toEqual({
      subject: 'Bienvenido {{name}}',
      bodyHtml: '<p>Hola {{name}}</p>',
      bodyText: 'Nuevo {{name}}',
      active: true,
    });
    expect(bff.templates.find((t) => t.id === 't-welcome-es')?.bodyText).toBe('Nuevo {{name}}');
  });

  it('"Guardar como nueva versión" crea con POST y navega a la nueva versión', async () => {
    const user = userEvent.setup();
    open();
    await screen.findByLabelText('Cuerpo de texto');
    await user.click(screen.getByRole('button', { name: 'Guardar como nueva versión' }));
    await waitFor(() => expect(callsTo('POST', '/admin/templates')).toHaveLength(1));
    expect(callsTo('POST', '/admin/templates')[0]?.body).toMatchObject({
      key: 'welcome',
      channel: 'email',
      locale: 'es',
    });
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/content/templates/t-100'),
    );
    expect(await screen.findByRole('heading', { name: 'welcome · v2' })).toBeInTheDocument();
  });

  it('eliminar pide confirmación y vuelve a la lista', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('¿Eliminar esta versión?')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Eliminar' }).at(-1) as HTMLElement);
    await waitFor(() => expect(callsTo('DELETE', '/admin/templates/t-welcome-es')).toHaveLength(1));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/content/templates'),
    );
  });

  it('sin permiso de escritura: campos de sólo lectura y sin acciones de escritura', async () => {
    open(['content:templates.read']);
    await screen.findByRole('heading', { name: 'welcome · v1' });
    expect(screen.getByText(/acceso de solo lectura/)).toBeInTheDocument();
    expect(screen.getByLabelText('Asunto')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar como nueva versión' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull();
  });

  it('muestra el error del BFF al fallar el guardado', async () => {
    const user = userEvent.setup();
    server.use(
      http.put(`${BASE}/admin/templates/:id`, () =>
        problem(422, 'Unprocessable Entity', { detail: 'Rechazado por el servicio' }),
      ),
    );
    open();
    await screen.findByLabelText('Cuerpo de texto');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Rechazado por el servicio');
  });
});

describe('TemplateEditorPage - variables, vista previa e historial', () => {
  it('lista las variables detectadas y dónde se usan', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Variables' }));
    const cell = await screen.findByText('{{name}}');
    expect(cell.closest('tr')).toHaveTextContent('Asunto');
    expect(cell.closest('tr')).toHaveTextContent('HTML');
    expect(cell.closest('tr')).toHaveTextContent('Texto');
  });

  it('sin variables muestra el estado vacío', async () => {
    const user = userEvent.setup();
    bff.templates = [makeTemplate({ subject: 'Hola', bodyHtml: '<p>x</p>', bodyText: 'x' })];
    open();
    await user.click(await screen.findByRole('tab', { name: 'Variables' }));
    expect(await screen.findByText('La plantilla no usa variables.')).toBeInTheDocument();
  });

  it('previsualiza con datos editables y muestra el HTML en un iframe sandbox sin allow-scripts', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Vista previa' }));
    const data = await screen.findByLabelText('Datos de ejemplo (JSON)');
    expect(data).toHaveValue(JSON.stringify({ name: '' }, null, 2));
    await user.clear(data);
    await user.click(data);
    await user.paste('{"name": "Ana <b>"}');
    await user.click(screen.getByRole('button', { name: 'Previsualizar' }));

    const frame = await screen.findByTitle('Vista previa del HTML de la plantilla');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts');
    expect(frame.getAttribute('srcdoc')).toContain('Hola Ana <b>');
    expect(screen.getByText('Bienvenido Ana <b>')).toBeInTheDocument();
    expect(screen.getByText('Borrador · es')).toBeInTheDocument();

    const [call] = callsTo('POST', '/admin/templates/preview');
    expect(call?.body).toEqual({
      channel: 'email',
      locale: 'es',
      subject: 'Bienvenido {{name}}',
      html: '<p>Hola {{name}}</p>',
      text: 'Hola {{name}}',
      templateData: { name: 'Ana <b>' },
    });
  });

  it('envía la marca elegida', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Vista previa' }));
    await user.click(await screen.findByRole('combobox', { name: 'Marca del layout' }));
    await user.click(await screen.findByRole('option', { name: /emerald|Esmeralda/i }));
    const data = screen.getByLabelText('Datos de ejemplo (JSON)');
    await user.clear(data);
    await user.click(data);
    await user.paste('{"name": "x"}');
    await user.click(screen.getByRole('button', { name: 'Previsualizar' }));
    await screen.findByTitle('Vista previa del HTML de la plantilla');
    expect(callsTo('POST', '/admin/templates/preview')[0]?.body).toMatchObject({
      brandId: 'emerald',
    });
  });

  it('valida el JSON de los datos antes de llamar al BFF', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Vista previa' }));
    const data = await screen.findByLabelText('Datos de ejemplo (JSON)');
    await user.clear(data);
    await user.click(data);
    await user.paste('{ roto');
    await user.click(screen.getByRole('button', { name: 'Previsualizar' }));
    expect(await screen.findByText('JSON inválido.')).toBeInTheDocument();
    await user.clear(data);
    await user.click(data);
    await user.paste('[1,2]');
    await user.click(screen.getByRole('button', { name: 'Previsualizar' }));
    expect(await screen.findByText('Debe ser un objeto JSON.')).toBeInTheDocument();
    expect(callsTo('POST', '/admin/templates/preview')).toHaveLength(0);
  });

  it('muestra el error 422 del BFF (variable faltante)', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Vista previa' }));
    const data = await screen.findByLabelText('Datos de ejemplo (JSON)');
    await user.clear(data);
    await user.click(data);
    await user.paste('{}');
    await user.click(screen.getByRole('button', { name: 'Previsualizar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Faltan variables: name');
  });

  it('previsualiza el borrador sin guardar y no persiste nada', async () => {
    const user = userEvent.setup();
    open();
    const text = await screen.findByLabelText('Cuerpo de texto');
    await user.clear(text);
    await user.click(text);
    await user.paste('Borrador {{name}}');
    await user.click(screen.getByRole('tab', { name: 'Vista previa' }));
    expect(await screen.findByText(/No se guarda nada/)).toBeInTheDocument();
    const data = await screen.findByLabelText('Datos de ejemplo (JSON)');
    await user.clear(data);
    await user.click(data);
    await user.paste('{"name": "Luz"}');
    await user.click(screen.getByRole('button', { name: 'Previsualizar' }));
    expect(await screen.findByText('Borrador Luz')).toBeInTheDocument();
    expect(callsTo('POST', '/admin/templates/preview')[0]?.body).toMatchObject({
      text: 'Borrador {{name}}',
    });
    expect(callsTo('PUT', '/admin/templates/t-welcome-es')).toHaveLength(0);
    expect(callsTo('POST', '/admin/templates')).toHaveLength(0);
    expect(bff.templates.find((t) => t.id === 't-welcome-es')?.bodyText).toBe('Hola {{name}}');
  });

  it('pide completar el contenido si el borrador está vacío', async () => {
    const user = userEvent.setup();
    open();
    const text = await screen.findByLabelText('Cuerpo de texto');
    await user.clear(text);
    await user.clear(screen.getByLabelText('Cuerpo HTML'));
    await user.click(screen.getByRole('tab', { name: 'Vista previa' }));
    await user.click(await screen.findByRole('button', { name: 'Previsualizar' }));
    expect(await screen.findByText(/Completá el asunto/)).toBeInTheDocument();
    expect(callsTo('POST', '/admin/templates/preview')).toHaveLength(0);
  });

  it('historial: lista versiones de la misma clave/idioma y enlaza a las otras', async () => {
    const user = userEvent.setup();
    bff.templates.push(makeTemplate({ id: 't-welcome-es-2', version: 2, active: false }));
    open();
    await user.click(await screen.findByRole('tab', { name: 'Historial' }));
    const table = await screen.findByRole('table', { name: 'Versiones' });
    expect(table).toHaveTextContent('v2');
    expect(table).toHaveTextContent('v1');
    expect(table).toHaveTextContent('Actual');
    expect(screen.getByRole('link', { name: 'Abrir v2' })).toHaveAttribute(
      'href',
      '/content/templates/t-welcome-es-2',
    );
    expect(screen.queryByRole('link', { name: 'Abrir v1' })).toBeNull();
  });

  it('historial vacío si hay una sola versión', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Historial' }));
    expect(await screen.findByText('No hay otras versiones.')).toBeInTheDocument();
  });
});

describe('NewTemplatePage', () => {
  it('previsualiza una plantilla nueva antes de crearla', async () => {
    const user = userEvent.setup();
    renderWithProviders(null, {
      route: '/content/templates/new',
      routes: [{ path: '/content/templates/new', element: <NewTemplatePage /> }],
    });
    await user.type(await screen.findByLabelText('Clave'), 'reminder');
    await user.type(screen.getByLabelText('Asunto'), 'Hola');
    await user.type(screen.getByLabelText('Cuerpo de texto'), 'Texto fijo');
    await user.click(screen.getByRole('tab', { name: 'Vista previa' }));
    await user.click(await screen.findByRole('button', { name: 'Previsualizar' }));
    expect(await screen.findByText('Texto fijo')).toBeInTheDocument();
    expect(callsTo('POST', '/admin/templates/preview')).toHaveLength(1);
    expect(callsTo('POST', '/admin/templates')).toHaveLength(0);
  });

  it('crea una plantilla nueva y navega a ella', async () => {
    const user = userEvent.setup();
    renderWithProviders(null, {
      route: '/content/templates/new',
      routes: [
        { path: '/content/templates/new', element: <NewTemplatePage /> },
        { path: '/content/templates/:id', element: <p>editor</p> },
      ],
    });
    await user.type(await screen.findByLabelText('Clave'), 'reminder');
    await user.type(screen.getByLabelText('Asunto'), 'Recordatorio');
    await user.type(screen.getByLabelText('Cuerpo de texto'), 'No olvides {{{{what}}');
    await user.click(screen.getByRole('button', { name: 'Crear plantilla' }));
    await waitFor(() => expect(callsTo('POST', '/admin/templates')).toHaveLength(1));
    expect(callsTo('POST', '/admin/templates')[0]?.body).toMatchObject({
      key: 'reminder',
      channel: 'email',
      locale: 'es',
      subject: 'Recordatorio',
      bodyHtml: null,
      bodyText: 'No olvides {{what}}',
      active: true,
    });
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/content/templates/t-100'),
    );
  });

  it('exige clave válida y asunto para correo', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NewTemplatePage />);
    await user.type(await screen.findByLabelText('Clave'), 'Mala Clave');
    await user.type(screen.getByLabelText('Cuerpo de texto'), 'x');
    await user.click(screen.getByRole('button', { name: 'Crear plantilla' }));
    expect(await screen.findByText('Usá minúsculas, números y guiones.')).toBeInTheDocument();
    expect(screen.getByText('El correo requiere asunto.')).toBeInTheDocument();
    expect(callsTo('POST', '/admin/templates')).toHaveLength(0);
  });
});
