import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ContextField, RecipientSpec } from '../../api/rules-types';
import { validateRecipients } from '../../lib/rule-recipients';
import { setupBffServer } from '../../test/setup-msw';
import { renderWithProviders } from '../../test/render';
import { RecipientsBuilder } from './recipients-builder';

setupBffServer();

const schema: ContextField[] = [
  { path: 'owner.id', type: 'id', label: 'Dueño' },
  { path: 'watcherIds', type: 'id[]', label: 'Seguidores' },
  { path: 'deal.name', type: 'string', label: 'Nombre' },
  { path: 'tenantId', type: 'string', label: 'Tenant' },
];

function Host({
  initial = [],
  onValue,
  fields = schema,
}: {
  initial?: RecipientSpec[];
  onValue: (value: RecipientSpec[]) => void;
  fields?: ContextField[];
}) {
  const [value, setValue] = useState<RecipientSpec[]>(initial);
  return (
    <RecipientsBuilder
      value={value}
      schema={fields}
      issues={validateRecipients(value, fields)}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

const last = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1)?.[0] as RecipientSpec[];

describe('RecipientsBuilder', () => {
  it('sin bloques invita a agregar y ofrece los cuatro tipos', () => {
    renderWithProviders(<Host onValue={vi.fn()} />);
    expect(screen.getByText('Todavía no hay destinatarios. Agregá un bloque.')).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'Agregar bloque de destinatarios' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Agregar personas', 'Agregar permisos', 'Agregar del evento', 'Agregar jerarquía']);
  });

  it('Personas: busca en known-users, agrega chips y los quita', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} />);
    await user.click(screen.getByRole('button', { name: 'Agregar personas' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Agregá al menos una persona.');
    await user.type(screen.getByLabelText('Buscar personas'), 'luis');
    await user.click(await screen.findByRole('button', { name: /luis.gomez/ }));
    expect(last(spy)).toEqual([{ type: 'users', userIds: ['u-luis'] }]);
    expect(screen.getByRole('list', { name: 'Personas seleccionadas: 1' })).toHaveTextContent(
      'luis.gomez',
    );
    await user.click(screen.getByRole('button', { name: 'Quitar luis.gomez' }));
    expect(last(spy)).toEqual([{ type: 'users', userIds: [] }]);
  });

  it('Personas: acepta un id manual de un usuario desconocido', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} initial={[{ type: 'users', userIds: [] }]} />);
    await user.type(screen.getByLabelText('Buscar personas'), 'zzz-9');
    await user.click(await screen.findByRole('button', { name: 'Usar “zzz-9” como id' }));
    expect(last(spy)).toEqual([{ type: 'users', userIds: ['zzz-9'] }]);
  });

  it('Permisos: autocompleta desde los conocidos, valida el formato y no repite', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} initial={[{ type: 'permission', permissions: [] }]} />);
    const input = screen.getByLabelText('Permiso (cualquiera de los de la lista)');
    await user.type(input, 'mal formato');
    await user.click(screen.getByRole('button', { name: 'Agregar permiso' }));
    expect(await screen.findAllByText('Usá el formato modulo:recurso.accion.')).not.toHaveLength(0);
    await user.clear(input);
    await user.type(input, 'crm:deals.write');
    await user.click(screen.getByRole('button', { name: 'Agregar permiso' }));
    expect(last(spy)).toEqual([{ type: 'permission', permissions: ['crm:deals.write'] }]);
    await user.type(input, 'crm:deals.write{Enter}');
    expect(last(spy)).toEqual([{ type: 'permission', permissions: ['crm:deals.write'] }]);
    await waitFor(() => {
      const options = document.querySelectorAll('datalist option');
      expect([...options].map((o) => o.getAttribute('value'))).toEqual([
        'crm:deals.read',
        'content:rules.read',
      ]);
    });
  });

  it('Del evento: ofrece sólo campos de id y avisa si es lista', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} />);
    await user.click(screen.getByRole('button', { name: 'Agregar del evento' }));
    expect(last(spy)).toEqual([{ type: 'context', path: 'owner.id' }]);
    await user.click(screen.getByRole('combobox', { name: 'Campo del evento con el usuario' }));
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(options).toEqual(['Dueño · owner.id', 'Seguidores · watcherIds']);
    await user.click(screen.getByRole('option', { name: 'Seguidores · watcherIds' }));
    expect(last(spy)).toEqual([{ type: 'context', path: 'watcherIds' }]);
    expect(
      screen.getByText(/todos los usuarios cuyos ids vienen en esa lista/),
    ).toBeInTheDocument();
  });

  it('Del evento sin schema: ruta libre con aviso', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} fields={[]} />);
    await user.click(screen.getByRole('button', { name: 'Agregar del evento' }));
    expect(screen.getByText(/El evento no declara contexto/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Campo del evento con el usuario'), 'a.b');
    expect(last(spy)).toEqual([{ type: 'context', path: 'a.b' }]);
  });

  it('Jerarquía: target con selectores, variables del contexto y permiso', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} />);
    await user.click(screen.getByRole('button', { name: 'Agregar jerarquía' }));
    await user.click(screen.getByRole('combobox', { name: 'Alcance' }));
    await user.click(await screen.findByRole('option', { name: 'Por tenant' }));
    await user.click(screen.getByRole('button', { name: 'Agregar destinatario' }));
    await user.click(screen.getByRole('combobox', { name: 'Insertar variable en Tenant 1' }));
    await user.click(await screen.findByRole('option', { name: 'Tenant · tenantId' }));
    await user.type(screen.getByLabelText('Permiso (opcional)'), 'crm:deals.read');
    expect(last(spy)).toEqual([
      {
        type: 'target',
        target: { type: 'TENANT', selectors: [{ tenant: '{{tenantId}}' }] },
        permission: 'crm:deals.read',
      },
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('combina bloques, los quita y respeta el máximo', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(
      <Host
        onValue={spy}
        initial={[
          { type: 'users', userIds: ['u-ana'] },
          { type: 'context', path: 'owner.id' },
        ]}
      />,
    );
    expect(screen.getByRole('region', { name: 'Bloque 1: Personas' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Bloque 2: Del evento' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Quitar bloque 1' }));
    expect(last(spy)).toEqual([{ type: 'context', path: 'owner.id' }]);
  });

  it('con 20 bloques deshabilita agregar', () => {
    const full: RecipientSpec[] = Array.from({ length: 20 }, () => ({
      type: 'users' as const,
      userIds: ['a'],
    }));
    renderWithProviders(<Host onValue={vi.fn()} initial={full} />);
    expect(screen.getByRole('button', { name: 'Agregar personas' })).toBeDisabled();
    expect(screen.getByText('Llegaste al máximo de 20 bloques.')).toBeInTheDocument();
  });
});
