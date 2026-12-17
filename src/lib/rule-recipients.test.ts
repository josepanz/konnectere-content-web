import { describe, expect, it } from 'vitest';
import type { ContextField, RecipientSpec } from '../api/rules-types';
import {
  MAX_RECIPIENT_SPECS,
  addUnique,
  cleanSelectors,
  idFields,
  newSpec,
  removeValue,
  validateRecipients,
} from './rule-recipients';
import { blankRule, hasBlockingIssues, toRuleInput, validateRule } from './rule-draft';

const schema: ContextField[] = [
  { path: 'owner.id', type: 'id', label: 'Dueño' },
  { path: 'watcherIds', type: 'id[]', label: 'Seguidores' },
  { path: 'deal.name', type: 'string', label: 'Nombre' },
];

describe('bloques de destinatarios', () => {
  it('newSpec precarga el primer campo id del schema', () => {
    expect(newSpec('context', schema)).toEqual({ type: 'context', path: 'owner.id' });
    expect(newSpec('context', [])).toEqual({ type: 'context', path: '' });
    expect(newSpec('users', schema)).toEqual({ type: 'users', userIds: [] });
    expect(newSpec('target', schema)).toEqual({
      type: 'target',
      target: { type: 'ALL', selectors: [] },
    });
    expect(idFields(schema).map((f) => f.path)).toEqual(['owner.id', 'watcherIds']);
  });

  it('addUnique ignora vacíos y repetidos; removeValue quita', () => {
    expect(addUnique(['a'], ' b ')).toEqual(['a', 'b']);
    expect(addUnique(['a'], 'a')).toEqual(['a']);
    expect(addUnique(['a'], '  ')).toEqual(['a']);
    expect(removeValue(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('cleanSelectors recorta y descarta selectores vacíos', () => {
    expect(cleanSelectors([{ tenant: ' t1 ', unit: '' }, {}, { group: ' ' }])).toEqual([
      { tenant: 't1' },
    ]);
  });
});

describe('validateRecipients', () => {
  const codes = (specs: RecipientSpec[]) => validateRecipients(specs, schema).map((i) => i.code);

  it('cada tipo vacío es error', () => {
    expect(
      codes([
        { type: 'users', userIds: [] },
        { type: 'permission', permissions: [] },
        { type: 'context', path: '' },
        { type: 'target', target: { type: 'UNIT', selectors: [] } },
      ]),
    ).toEqual(['usersEmpty', 'permissionsEmpty', 'contextPathEmpty', 'selectorsEmpty']);
  });
  it('permiso con formato inválido', () => {
    expect(codes([{ type: 'permission', permissions: ['mal formato'] }])).toEqual([
      'permissionFormat',
    ]);
    expect(
      codes([{ type: 'permission', permissions: ['crm:deals.write', 'platform:admin'] }]),
    ).toEqual([]);
  });
  it('la ruta del contexto debe existir y ser id (advertencia si no lo es)', () => {
    expect(codes([{ type: 'context', path: 'otro.id' }])).toEqual(['contextPathUnknown']);
    const [issue] = validateRecipients([{ type: 'context', path: 'deal.name' }], schema);
    expect(issue).toMatchObject({ code: 'contextPathNotId', severity: 'warning' });
    expect(codes([{ type: 'context', path: 'watcherIds' }])).toEqual([]);
  });
  it('sin schema la ruta libre no se cuestiona', () => {
    expect(validateRecipients([{ type: 'context', path: 'x.y' }], [])).toEqual([]);
  });
  it('jerarquía: exige el campo propio del tipo y admite variables', () => {
    expect(
      codes([
        { type: 'target', target: { type: 'UNIT', selectors: [{ tenant: '{{tenantId}}' }] } },
      ]),
    ).toEqual(['selectorField']);
    expect(
      codes([
        {
          type: 'target',
          target: { type: 'UNIT', selectors: [{ tenant: '{{tenantId}}', unit: '{{unitId}}' }] },
          permission: 'crm:deals.read',
        },
      ]),
    ).toEqual([]);
    expect(codes([{ type: 'target', target: { type: 'ALL', selectors: [] } }])).toEqual([]);
  });
  it('señala el índice del bloque', () => {
    const issues = validateRecipients(
      [
        { type: 'users', userIds: ['a'] },
        { type: 'users', userIds: [] },
      ],
      schema,
    );
    expect(issues[0]?.index).toBe(1);
  });
});

describe('validateRule', () => {
  it('una regla en blanco exige nombre, evento y destinatarios', () => {
    const result = validateRule(blankRule(), schema, false);
    expect(result.rule.map((i) => i.code)).toEqual(
      expect.arrayContaining(['nameRequired', 'eventRequired', 'noRecipients', 'noContent']),
    );
    expect(hasBlockingIssues(result)).toBe(true);
  });
  it('una regla completa no bloquea (el contenido ausente sólo advierte)', () => {
    const draft = {
      ...blankRule('crm.deal.assigned'),
      name: 'Avisar',
      recipients: [{ type: 'context', path: 'owner.id' } as const],
    };
    const result = validateRule(draft, schema, false);
    expect(hasBlockingIssues(result)).toBe(false);
    expect(result.rule).toEqual([{ code: 'noContent', severity: 'warning' }]);
  });
  it('máximo de bloques, canales vacíos y throttle inválido', () => {
    const draft = {
      ...blankRule('e'),
      name: 'x',
      recipients: Array.from({ length: MAX_RECIPIENT_SPECS + 1 }, () => ({
        type: 'users' as const,
        userIds: ['a'],
      })),
      channels: [],
      throttle: { windowSeconds: 0, key: 'recipient' as const },
    };
    expect(validateRule(draft, schema, true).rule.map((i) => i.code)).toEqual(
      expect.arrayContaining(['tooManySpecs', 'noChannels', 'throttleWindow']),
    );
  });
});

describe('toRuleInput', () => {
  it('normaliza textos vacíos, plantillas vacías y acción vacía', () => {
    const input = toRuleInput({
      ...blankRule('e'),
      name: ' Regla ',
      description: '  ',
      templateOverrides: { email: ' ', inbox: 'aviso' },
      content: { text: '   ', subject: 'x' },
      action: { label: ' ', urlTemplate: '' },
    });
    expect(input).toMatchObject({
      name: 'Regla',
      description: null,
      templateOverrides: { inbox: 'aviso' },
      content: { subject: 'x' },
      action: null,
    });
  });
  it('conserva el contenido con asunto y limpia selectores', () => {
    const input = toRuleInput({
      ...blankRule('e'),
      content: { text: ' Hola ', subject: ' Asunto ' },
      recipients: [
        {
          type: 'target',
          target: { type: 'TENANT', selectors: [{ tenant: ' t1 ' }, {}] },
          permission: ' ',
        },
      ],
    });
    expect(input.content).toEqual({ text: 'Hola', subject: 'Asunto' });
    expect(input.recipients).toEqual([
      { type: 'target', target: { type: 'TENANT', selectors: [{ tenant: 't1' }] } },
    ]);
  });
});
