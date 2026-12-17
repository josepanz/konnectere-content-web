import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ContextField, RuleAction } from '../../api/rules-types';
import { setupBffServer } from '../../test/setup-msw';
import { renderWithProviders } from '../../test/render';
import { ActionEditor } from './action-editor';
import { VariableField } from './variable-field';

setupBffServer();

const schema: ContextField[] = [
  { path: 'deal.name', type: 'string', label: 'Nombre del deal' },
  { path: 'tenantId', type: 'string', label: 'Tenant' },
];

function ActionHost({
  initial = null,
  onValue,
}: {
  initial?: RuleAction | null;
  onValue: (value: RuleAction | null) => void;
}) {
  const [value, setValue] = useState<RuleAction | null>(initial);
  return (
    <ActionEditor
      value={value}
      schema={schema}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

const last = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1)?.[0] as RuleAction | null;

describe('ActionEditor: validación en vivo', () => {
  it('vacía es opcional', () => {
    renderWithProviders(<ActionHost onValue={vi.fn()} />);
    expect(screen.getByText('La acción es opcional.')).toBeInTheDocument();
  });

  it('valida una ruta relativa con variables', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<ActionHost onValue={spy} />);
    await user.type(screen.getByLabelText('Texto del botón'), 'Ver deal');
    await user.type(screen.getByLabelText('Destino del botón'), '/crm/deals/');
    await user.click(
      screen.getByRole('combobox', { name: 'Insertar variable en Destino del botón' }),
    );
    await user.click(await screen.findByRole('option', { name: 'resource.id' }));
    expect(last(spy)).toEqual({ label: 'Ver deal', urlTemplate: '/crm/deals/{{resource.id}}' });
    expect(screen.getByText('La acción es válida.')).toBeInTheDocument();
  });

  it('rechaza destinos inseguros y pide el texto del botón', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ActionHost onValue={vi.fn()} />);
    await user.type(screen.getByLabelText('Destino del botón'), 'javascript:alert(1)');
    expect(
      screen.getByText('El destino debe ser una ruta que empiece con / o una URL https.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Falta el texto del botón.').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Destino del botón')).toBeInvalid();
  });

  it('advierte de variables que el evento no declara y de llaves sin cerrar', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ActionHost onValue={vi.fn()} initial={{ label: 'Ver', urlTemplate: '/x/{{nada}}' }} />,
    );
    expect(
      screen.getByText('La variable nada no existe en el contexto del evento.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Destino del botón'), '{{{{deal');
    expect(screen.getByText(/Variable mal escrita/)).toBeInTheDocument();
  });
});

describe('VariableField: inserción de variables', () => {
  function Field({ onValue }: { onValue: (v: string) => void }) {
    const [value, setValue] = useState('Hola , bienvenido');
    return (
      <VariableField
        label="Texto"
        value={value}
        schema={schema}
        multiline
        onChange={(next) => {
          setValue(next);
          onValue(next);
        }}
      />
    );
  }

  it('inserta la variable en la posición del cursor y la deja seleccionable', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Field onValue={spy} />);
    const box = screen.getByLabelText('Texto') as HTMLTextAreaElement;
    box.focus();
    box.setSelectionRange(5, 5);
    await user.click(screen.getByRole('combobox', { name: 'Insertar variable en Texto' }));
    await user.click(await screen.findByRole('option', { name: /Nombre del deal/ }));
    expect(spy).toHaveBeenLastCalledWith('Hola {{deal.name}}, bienvenido');
  });

  it('agrupa las variables del sistema y las del contexto', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Field onValue={vi.fn()} />);
    await user.click(screen.getByRole('combobox', { name: 'Insertar variable en Texto' }));
    expect(await screen.findByText('Del sistema')).toBeInTheDocument();
    expect(screen.getByText('Del contexto')).toBeInTheDocument();
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'event.key',
      'resource.id',
      'actor.display',
      'Nombre del deal · deal.name',
      'Tenant · tenantId',
    ]);
  });

  it('sin foco previo agrega al final', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Field onValue={spy} />);
    await user.click(screen.getByRole('combobox', { name: 'Insertar variable en Texto' }));
    await user.click(await screen.findByRole('option', { name: 'actor.display' }));
    expect(spy).toHaveBeenLastCalledWith('Hola , bienvenido{{actor.display}}');
  });
});
