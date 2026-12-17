import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ConditionNode, ContextField } from '../../api/rules-types';
import { validateConditions } from '../../lib/rule-conditions';
import { renderWithProviders } from '../../test/render';
import { ConditionBuilder } from './condition-builder';

const schema: ContextField[] = [
  { path: 'deal.amount', type: 'number', label: 'Monto' },
  { path: 'deal.stage', type: 'string', label: 'Etapa' },
  { path: 'closed', type: 'boolean', label: 'Cerrado' },
];

/** Anfitrión controlado: refleja el árbol emitido y avisa de cada cambio. */
function Host({
  initial = null,
  onValue,
}: {
  initial?: ConditionNode | null;
  onValue: (value: ConditionNode | null) => void;
}) {
  const [value, setValue] = useState<ConditionNode | null>(initial);
  return (
    <ConditionBuilder
      value={value}
      schema={schema}
      issues={validateConditions(value, schema)}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

const last = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1)?.[0] as ConditionNode | null;

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(screen.getByRole('combobox', { name }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('ConditionBuilder', () => {
  it('sin condiciones explica que aplica siempre y agrega la primera', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} />);
    expect(screen.getByText(/aplica a todos los eventos/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Agregar condición' }));
    expect(last(spy)).toEqual({ all: [{ path: 'deal.amount', op: 'eq' }] });
  });

  it('arma una condición numérica con campo, operador y valor tipado', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(<Host onValue={spy} />);
    await user.click(screen.getByRole('button', { name: 'Agregar condición' }));
    await pick(user, 'Operador de la condición 1', 'es mayor o igual que');
    await user.type(screen.getByLabelText('Valor de la condición 1'), '10000');
    expect(last(spy)).toEqual({ all: [{ path: 'deal.amount', op: 'gte', value: 10000 }] });
  });

  it('al cambiar a un campo de otro tipo ajusta el operador a uno válido', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(
      <Host onValue={spy} initial={{ all: [{ path: 'deal.amount', op: 'gt', value: 5 }] }} />,
    );
    await pick(user, 'Campo de la condición 1', 'Cerrado · closed');
    expect(last(spy)).toEqual({ all: [{ path: 'closed', op: 'eq' }] });
  });

  it('una lista se escribe separada por comas', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(
      <Host onValue={spy} initial={{ all: [{ path: 'deal.stage', op: 'in' }] }} />,
    );
    await user.type(screen.getByLabelText('Valor de la condición 1'), 'a, b,');
    expect(last(spy)).toEqual({ all: [{ path: 'deal.stage', op: 'in', value: ['a', 'b'] }] });
    expect(screen.getByLabelText('Valor de la condición 1')).toHaveValue('a, b,');
  });

  it('exists no muestra campo de valor', () => {
    renderWithProviders(
      <Host onValue={vi.fn()} initial={{ all: [{ path: 'deal.stage', op: 'exists' }] }} />,
    );
    expect(screen.queryByLabelText('Valor de la condición 1')).toBeNull();
  });

  it('agrega un grupo, lo cambia a "alguna" y quita condiciones', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(
      <Host onValue={spy} initial={{ all: [{ path: 'closed', op: 'eq', value: false }] }} />,
    );
    await user.click(screen.getByRole('button', { name: 'Agregar grupo' }));
    expect(last(spy)).toEqual({
      all: [
        { path: 'closed', op: 'eq', value: false },
        { all: [{ path: 'deal.amount', op: 'eq' }] },
      ],
    });
    const groups = screen.getAllByRole('group', { name: 'Se cumplen todas (Y)' });
    const inner = groups[1] as HTMLElement;
    await user.click(within(inner).getByRole('combobox', { name: 'Tipo de grupo' }));
    await user.click(await screen.findByRole('option', { name: 'Se cumple alguna (O)' }));
    expect(last(spy)).toMatchObject({ all: [expect.anything(), { any: [expect.anything()] }] });
    await user.click(screen.getByRole('button', { name: 'Quitar condición 1' }));
    expect(last(spy)).toEqual({ all: [{ any: [{ path: 'deal.amount', op: 'eq' }] }] });
  });

  it('niega y deja de negar una condición', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(
      <Host onValue={spy} initial={{ all: [{ path: 'closed', op: 'eq', value: true }] }} />,
    );
    await user.click(screen.getByRole('button', { name: 'Negar condición 1' }));
    expect(last(spy)).toEqual({ all: [{ not: { path: 'closed', op: 'eq', value: true } }] });
    expect(screen.getByRole('group', { name: 'No se cumple:' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Quitar negación' }));
    expect(last(spy)).toEqual({ all: [{ path: 'closed', op: 'eq', value: true }] });
  });

  it('muestra errores de valor faltante y advertencia de campo desconocido', () => {
    renderWithProviders(
      <Host
        onValue={vi.fn()}
        initial={{
          all: [
            { path: 'deal.amount', op: 'gt' },
            { path: 'otro', op: 'exists' },
          ],
        }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Falta un valor válido.');
    expect(
      screen.getByText('El campo otro no está en el contexto del evento.'),
    ).toBeInTheDocument();
  });

  it('sin schema el campo es texto libre', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    function NoSchema() {
      const [value, setValue] = useState<ConditionNode | null>({ all: [{ path: '', op: 'eq' }] });
      return (
        <ConditionBuilder
          value={value}
          schema={[]}
          issues={[]}
          onChange={(next) => {
            setValue(next);
            spy(next);
          }}
        />
      );
    }
    renderWithProviders(<NoSchema />);
    await user.type(screen.getByLabelText('Campo de la condición 1'), 'a.b');
    expect(last(spy)).toEqual({ all: [{ path: 'a.b', op: 'eq' }] });
  });

  it('quitar todas vuelve al estado sin condiciones', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    renderWithProviders(
      <Host onValue={spy} initial={{ all: [{ path: 'closed', op: 'eq', value: true }] }} />,
    );
    await user.click(screen.getByRole('button', { name: 'Quitar todas las condiciones' }));
    expect(last(spy)).toBeNull();
  });
});
