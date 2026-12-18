import { describe, expect, it } from 'vitest';
import type { ConditionNode, ContextField } from '../api/rules-types';
import {
  appendChild,
  countLeaves,
  depthOf,
  getAt,
  issuesAt,
  needsValue,
  newLeaf,
  opsFor,
  parseValue,
  replaceAt,
  validateConditions,
  valueToText,
} from './rule-conditions';

const schema: ContextField[] = [
  { path: 'deal.amount', type: 'number', label: 'Monto' },
  { path: 'deal.stage', type: 'string', label: 'Etapa' },
  { path: 'closed', type: 'boolean', label: 'Cerrado' },
  { path: 'watcherIds', type: 'id[]', label: 'Seguidores' },
];

describe('operadores por tipo', () => {
  it('number admite comparaciones y boolean no', () => {
    expect(opsFor('number')).toEqual(expect.arrayContaining(['gt', 'gte', 'lt', 'lte']));
    expect(opsFor('boolean')).not.toContain('gt');
    expect(opsFor('id[]')).toEqual(['contains', 'exists', 'changed']);
  });
  it('sin tipo conocido ofrece todos', () => {
    expect(opsFor(undefined)).toHaveLength(11);
  });
  it('exists y changed no llevan valor', () => {
    expect(needsValue('exists')).toBe(false);
    expect(needsValue('changed')).toBe(false);
    expect(needsValue('eq')).toBe(true);
  });
});

describe('parseValue', () => {
  it('convierte números y rechaza texto no numérico', () => {
    expect(parseValue('gte', 'number', '10000')).toBe(10000);
    expect(parseValue('gte', 'number', 'abc')).toBeUndefined();
    expect(parseValue('eq', 'number', '')).toBeUndefined();
  });
  it('convierte booleanos', () => {
    expect(parseValue('eq', 'boolean', 'true')).toBe(true);
    expect(parseValue('eq', 'boolean', 'quizás')).toBeUndefined();
  });
  it('listas separadas por coma, tipadas por campo', () => {
    expect(parseValue('in', 'string', 'a, b ,c')).toEqual(['a', 'b', 'c']);
    expect(parseValue('in', 'number', '1, 2')).toEqual([1, 2]);
    expect(parseValue('in', 'number', '1, x')).toBeUndefined();
    expect(parseValue('in', 'string', ' , ')).toEqual([]);
  });
  it('exists no tiene valor', () => {
    expect(parseValue('exists', 'string', 'x')).toBeUndefined();
  });
  it('valueToText invierte parseValue', () => {
    expect(valueToText(['a', 'b'])).toBe('a, b');
    expect(valueToText(12)).toBe('12');
    expect(valueToText(undefined)).toBe('');
  });
});

describe('edición inmutable del árbol', () => {
  const root: ConditionNode = {
    all: [{ path: 'a', op: 'eq', value: 1 }, { any: [{ path: 'b', op: 'exists' }] }],
  };

  it('appendChild crea la raíz o agrega al grupo indicado', () => {
    expect(appendChild(null, [], newLeaf(schema))).toEqual({
      all: [{ path: 'deal.amount', op: 'eq' }],
    });
    const next = appendChild(root, [1], { path: 'c', op: 'exists' });
    expect(getAt(next, [1])).toEqual({
      any: [
        { path: 'b', op: 'exists' },
        { path: 'c', op: 'exists' },
      ],
    });
    // el original no se muta
    expect(getAt(root, [1])).toEqual({ any: [{ path: 'b', op: 'exists' }] });
  });

  it('replaceAt reemplaza, elimina y envuelve en not', () => {
    expect(replaceAt(root, [0], { path: 'a', op: 'neq', value: 2 })).toEqual({
      all: [{ path: 'a', op: 'neq', value: 2 }, { any: [{ path: 'b', op: 'exists' }] }],
    });
    expect(replaceAt(root, [1], null)).toEqual({ all: [{ path: 'a', op: 'eq', value: 1 }] });
    const negated = replaceAt(root, [0], { not: { path: 'a', op: 'eq', value: 1 } });
    expect(negated).toMatchObject({ all: [{ not: { path: 'a' } }, expect.anything()] });
    expect(replaceAt(root, [], null)).toBeNull();
  });

  it('un índice fuera de rango deja el árbol igual', () => {
    expect(replaceAt(root, [9], null)).toEqual(root);
  });

  it('cuenta hojas y profundidad', () => {
    expect(countLeaves(root)).toBe(2);
    expect(depthOf(root)).toBe(2);
    expect(depthOf({ not: { path: 'a', op: 'exists' } })).toBe(1);
  });
});

describe('validateConditions', () => {
  it('sin árbol no hay incidencias', () => {
    expect(validateConditions(null, schema)).toEqual([]);
  });
  it('detecta campo vacío, valor faltante y operador que no corresponde al tipo', () => {
    const issues = validateConditions(
      {
        all: [
          { path: '', op: 'eq' },
          { path: 'deal.amount', op: 'gte' },
          { path: 'closed', op: 'gt', value: 1 },
        ],
      },
      schema,
    );
    expect(issues.map((i) => i.code)).toEqual(['emptyPath', 'missingValue', 'badOp']);
    expect(issuesAt(issues, [1]).map((i) => i.code)).toEqual(['missingValue']);
  });
  it('un campo fuera del schema es advertencia, no error', () => {
    const [issue] = validateConditions({ all: [{ path: 'otro', op: 'exists' }] }, schema);
    expect(issue).toMatchObject({ code: 'unknownPath', severity: 'warning' });
  });
  it('sin schema no opina sobre el campo', () => {
    expect(validateConditions({ all: [{ path: 'x', op: 'eq', value: 1 }] }, [])).toEqual([]);
  });
  it('un grupo vacío es error', () => {
    expect(validateConditions({ any: [] }, schema)[0]?.code).toBe('emptyGroup');
  });
  it('limita la profundidad', () => {
    let deep: ConditionNode = { path: 'deal.stage', op: 'exists' };
    for (let i = 0; i < 6; i += 1) deep = { all: [deep] };
    expect(validateConditions(deep, schema).map((i) => i.code)).toContain('tooDeep');
  });
});
