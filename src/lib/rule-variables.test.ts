import { describe, expect, it } from 'vitest';
import type { ContextField } from '../api/rules-types';
import {
  buildSampleContext,
  insertVariable,
  normalizeAction,
  parseContextText,
  unknownVariables,
  validateAction,
  variableOptions,
} from './rule-variables';

const schema: ContextField[] = [
  { path: 'deal.name', type: 'string', label: 'Nombre', sample: 'ACME' },
  { path: 'deal.amount', type: 'number', label: 'Monto', sample: 12500 },
  { path: 'watcherIds', type: 'id[]', label: 'Seguidores' },
  { path: 'owner.id', type: 'id', label: 'Dueño' },
];

describe('insertVariable', () => {
  it('inserta en la posición del cursor', () => {
    expect(insertVariable('Hola !', 5, 5, 'deal.name')).toEqual({
      value: 'Hola {{deal.name}}!',
      caret: 18,
    });
  });
  it('reemplaza la selección', () => {
    expect(insertVariable('Hola NOMBRE', 5, 11, 'deal.name').value).toBe('Hola {{deal.name}}');
  });
  it('acota posiciones fuera de rango y soporta texto vacío', () => {
    expect(insertVariable('ab', 50, 90, 'x').value).toBe('ab{{x}}');
    expect(insertVariable('', 0, 0, 'x')).toEqual({ value: '{{x}}', caret: 5 });
    expect(insertVariable('ab', 2, 1, 'x').value).toBe('ab{{x}}');
  });
});

describe('variableOptions', () => {
  it('incluye las del sistema y excluye listas de ids', () => {
    const paths = variableOptions(schema).map((o) => o.path);
    expect(paths).toEqual([
      'event.key',
      'resource.id',
      'actor.display',
      'deal.name',
      'deal.amount',
      'owner.id',
    ]);
  });
});

describe('unknownVariables', () => {
  it('señala las que no están en el schema ni son del sistema', () => {
    expect(unknownVariables('{{deal.name}} {{resource.id}} {{nada}}', schema)).toEqual(['nada']);
  });
  it('sin schema no opina', () => {
    expect(unknownVariables('{{nada}}', [])).toEqual([]);
  });
});

describe('buildSampleContext', () => {
  it('usa sample y valores por defecto por tipo, anidando por punto', () => {
    expect(buildSampleContext(schema)).toEqual({
      deal: { name: 'ACME', amount: 12500 },
      watcherIds: ['id-1'],
      owner: { id: 'id-1' },
    });
  });
  it('tolera rutas terminadas en []', () => {
    expect(buildSampleContext([{ path: 'items[]', type: 'id[]', label: 'x' }])).toEqual({
      items: ['id-1'],
    });
  });
});

describe('parseContextText', () => {
  it('acepta objetos y rechaza sintaxis, formas y tamaño', () => {
    expect(parseContextText('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
    expect(parseContextText('{a')).toEqual({ ok: false, reason: 'syntax' });
    expect(parseContextText('[1]')).toEqual({ ok: false, reason: 'shape' });
    expect(parseContextText('null')).toEqual({ ok: false, reason: 'shape' });
    expect(parseContextText(`{"a":"${'x'.repeat(33_000)}"}`)).toEqual({
      ok: false,
      reason: 'size',
    });
  });
});

describe('validateAction', () => {
  const codes = (label: string, urlTemplate: string) =>
    validateAction({ label, urlTemplate }, schema).map((i) => i.code);

  it('vacía o nula no tiene incidencias', () => {
    expect(validateAction(null, schema)).toEqual([]);
    expect(codes('', '')).toEqual([]);
  });
  it('acepta rutas relativas con variables y query', () => {
    expect(codes('Ver', '/crm/deals/{{resource.id}}')).toEqual([]);
    expect(codes('Ver', '/crm/activities?overdue=true')).toEqual([]);
  });
  it('acepta https y rechaza javascript:, //host y http', () => {
    expect(codes('Ver', 'https://app.example.test/x')).toEqual([]);
    expect(codes('Ver', 'javascript:alert(1)')).toEqual(['urlUnsafe']);
    expect(codes('Ver', '//evil.test')).toEqual(['urlUnsafe']);
    expect(codes('Ver', 'http://app.example.test')).toEqual(['urlUnsafe']);
  });
  it('exige etiqueta y URL juntas', () => {
    expect(codes('', '/x')).toEqual(['labelRequired']);
    expect(codes('Ver', '')).toEqual(['urlRequired']);
  });
  it('detecta variables mal escritas y desconocidas', () => {
    expect(codes('Ver', '/x/{{deal.name')).toEqual(['urlSyntax']);
    const issues = validateAction({ label: 'Ver', urlTemplate: '/x/{{nada}}' }, schema);
    expect(issues).toEqual([{ code: 'unknownVariable', severity: 'warning', detail: 'nada' }]);
  });
});

describe('normalizeAction', () => {
  it('descarta la acción vacía y recorta la completa', () => {
    expect(normalizeAction({ label: ' ', urlTemplate: '' })).toBeNull();
    expect(normalizeAction({ label: ' Ver ', urlTemplate: ' /x ' })).toEqual({
      label: 'Ver',
      urlTemplate: '/x',
    });
  });
});
