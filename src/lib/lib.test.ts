import { ProblemError } from '@konnectere/contracts';
import { describe, expect, it } from 'vitest';
import { es } from '../i18n/messages';
import { broadcastFormSchema, parseUserIds, toBroadcastInput } from './broadcast-schema';
import { DEFAULT_LAYOUT_COLORS, isHexColor, safeColor } from './brand-colors';
import { endOfDay, formatDateTime, startOfDay } from './format';
import { buildLayoutPreview } from './layout-preview';
import { analyzePlaceholders, collectVariables, sampleData } from './placeholders';
import { problemDetail, problemStatus } from './problem';
import { templateFormSchema } from './template-schema';

describe('analyzePlaceholders', () => {
  it('detecta claves únicas, con espacios y rutas', () => {
    expect(analyzePlaceholders('Hola {{ name }} {{user.email}} {{name}}')).toEqual({
      keys: ['name', 'user.email'],
      issues: [],
    });
  });
  it('acepta vacío/null', () => {
    expect(analyzePlaceholders(null).keys).toEqual([]);
    expect(analyzePlaceholders('').issues).toEqual([]);
  });
  it('reporta placeholder sin cerrar', () => {
    expect(analyzePlaceholders('Hola {{name').issues.map((i) => i.kind)).toEqual(['unclosed']);
    expect(analyzePlaceholders('{{a {{b}}').issues.map((i) => i.kind)).toEqual(['unclosed']);
  });
  it('reporta cierre suelto', () => {
    expect(analyzePlaceholders('texto }} fin').issues.map((i) => i.kind)).toEqual(['stray-close']);
    expect(analyzePlaceholders('}} {{a}}').issues.map((i) => i.kind)).toEqual(['stray-close']);
  });
  it('reporta claves vacías e inválidas', () => {
    expect(analyzePlaceholders('{{ }}').issues.map((i) => i.kind)).toEqual(['empty']);
    expect(analyzePlaceholders('{{a b}} {{a$}}').issues.map((i) => i.kind)).toEqual([
      'invalid-key',
      'invalid-key',
    ]);
  });
});

describe('collectVariables / sampleData', () => {
  it('une campos y agrega el campo a los problemas', () => {
    const result = collectVariables({
      subject: '{{a}}',
      bodyText: '{{a}} {{b}} {{c',
      bodyHtml: null,
    });
    expect(result.variables).toEqual([
      { key: 'a', fields: ['subject', 'bodyText'] },
      { key: 'b', fields: ['bodyText'] },
    ]);
    expect(result.issues).toEqual([
      expect.objectContaining({ field: 'bodyText', kind: 'unclosed' }),
    ]);
  });
  it('genera datos anidados para rutas a.b', () => {
    expect(sampleData(['name', 'user.email', 'user.id', 'user'])).toEqual({
      name: '',
      user: { email: '', id: '' },
    });
  });
  it('un nodo escalar previo es reemplazado por objeto', () => {
    expect(sampleData(['a', 'a.b'])).toEqual({ a: { b: '' } });
  });
});

describe('templateFormSchema', () => {
  const schema = templateFormSchema(es);
  const base = {
    key: 'welcome',
    channel: 'email',
    locale: 'es',
    subject: 'Hola {{name}}',
    bodyHtml: '<p>{{name}}</p>',
    bodyText: 'Hola {{name}}',
    active: true,
  };
  const messages = (value: unknown) =>
    schema.safeParse(value).error?.issues.map((i) => `${i.path.join('.')}:${i.message}`) ?? [];

  it('acepta una plantilla válida', () => {
    expect(schema.safeParse(base).success).toBe(true);
  });
  it('exige asunto en email y prohíbe saltos de línea', () => {
    expect(messages({ ...base, subject: '' })).toContain(
      `subject:${es.editor.errors.subjectRequired}`,
    );
    expect(messages({ ...base, subject: 'a\nb' })).toContain(
      `subject:${es.editor.errors.subjectLineBreak}`,
    );
    expect(schema.safeParse({ ...base, channel: 'sms', subject: '' }).success).toBe(true);
  });
  it('valida formato de clave y locale', () => {
    expect(messages({ ...base, key: 'Bad Key' })).toContain(`key:${es.editor.errors.keyFormat}`);
    expect(messages({ ...base, locale: 'espanol' })).toContain(
      `locale:${es.editor.errors.localeFormat}`,
    );
  });
  it('valida placeholders en cada campo', () => {
    expect(messages({ ...base, subject: 'Hola {{name' })).toEqual([
      `subject:${es.editor.errors.unclosed('{{name')}`,
    ]);
    expect(messages({ ...base, bodyHtml: '{{a b}}' })).toEqual([
      `bodyHtml:${es.editor.errors.invalidKey('{{a b}}')}`,
    ]);
    expect(messages({ ...base, bodyText: 'x }}' })).toEqual([
      `bodyText:${es.editor.errors.strayClose('}}')}`,
    ]);
    expect(messages({ ...base, bodyText: '{{ }}' })).toEqual([
      `bodyText:${es.editor.errors.empty('{{ }}')}`,
    ]);
  });
  it('exige cuerpo de texto', () => {
    expect(messages({ ...base, bodyText: '' })).toContain(
      `bodyText:${es.editor.errors.bodyRequired}`,
    );
  });
});

describe('broadcast schema', () => {
  const schema = broadcastFormSchema(es);
  const base = {
    title: 'Mantenimiento',
    body: 'Hoy a las 22:00',
    severity: 'warning',
    category: '',
    link: '',
    targetKind: 'permission',
    permission: 'crm:contacts.read',
    userIds: '',
    audit: false,
  } as const;
  const errors = (value: unknown) =>
    schema.safeParse(value).error?.issues.map((i) => i.path.join('.')) ?? [];

  it('parseUserIds separa por coma/espacio/salto y deduplica', () => {
    expect(parseUserIds('a, b\nc  a;d')).toEqual(['a', 'b', 'c', 'd']);
    expect(parseUserIds('  ')).toEqual([]);
  });
  it('acepta destino por permiso (incluido platform:admin) o por usuarios', () => {
    expect(schema.safeParse(base).success).toBe(true);
    expect(schema.safeParse({ ...base, permission: 'platform:admin' }).success).toBe(true);
    expect(schema.safeParse({ ...base, targetKind: 'users', userIds: 'u1, u2' }).success).toBe(
      true,
    );
  });
  it('rechaza permiso mal formado, usuarios vacíos o excesivos', () => {
    expect(errors({ ...base, permission: 'nope' })).toEqual(['permission']);
    expect(errors({ ...base, targetKind: 'users', userIds: ' ' })).toEqual(['userIds']);
    const many = Array.from({ length: 1001 }, (_, i) => `u${i}`).join(',');
    expect(errors({ ...base, targetKind: 'users', userIds: many })).toEqual(['userIds']);
  });
  it('rechaza saltos de línea en el título y enlaces peligrosos', () => {
    expect(errors({ ...base, title: 'a\nb' })).toEqual(['title']);
    expect(errors({ ...base, link: 'javascript:alert(1)' })).toEqual(['link']);
    expect(errors({ ...base, link: '//evil.test' })).toEqual(['link']);
    expect(schema.safeParse({ ...base, link: '/crm/deals' }).success).toBe(true);
    expect(schema.safeParse({ ...base, link: 'https://example.test/x' }).success).toBe(true);
  });
  it('toBroadcastInput arma el cuerpo del BFF', () => {
    expect(toBroadcastInput({ ...base, category: 'system', link: '/x', audit: true })).toEqual({
      title: 'Mantenimiento',
      body: 'Hoy a las 22:00',
      severity: 'warning',
      category: 'system',
      link: '/x',
      permission: 'crm:contacts.read',
      contentPolicy: 'AUDIT',
    });
    expect(toBroadcastInput({ ...base, targetKind: 'users', userIds: 'u1 u2' })).toEqual({
      title: 'Mantenimiento',
      body: 'Hoy a las 22:00',
      severity: 'warning',
      userIds: ['u1', 'u2'],
    });
  });
});

describe('format, colors, problem', () => {
  it('formatDateTime tolera vacíos e inválidos', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('nope')).toBe('—');
    expect(formatDateTime('2026-12-01T10:00:00.000Z')).not.toBe('—');
    expect(formatDateTime(new Date(2026, 11, 1))).not.toBe('—');
  });
  it('startOfDay / endOfDay', () => {
    const d = new Date(2026, 11, 5, 13, 30);
    expect(startOfDay(d).getHours()).toBe(0);
    expect(endOfDay(d).getHours()).toBe(23);
    expect(endOfDay(d).getMilliseconds()).toBe(999);
  });
  it('colores', () => {
    expect(isHexColor('#aabbcc')).toBe(true);
    expect(isHexColor('red')).toBe(false);
    expect(safeColor('javascript:x', DEFAULT_LAYOUT_COLORS.primaryColor)).toBe(
      DEFAULT_LAYOUT_COLORS.primaryColor,
    );
  });
  it('problem helpers', () => {
    const err = (extra: Record<string, unknown> = {}) =>
      new ProblemError({ title: 'x', status: 422, ...extra });
    expect(problemStatus(err())).toBe(422);
    expect(problemStatus(new Error('x'))).toBeUndefined();
    expect(problemDetail(err({ detail: 'mal' }))).toBe('mal');
    expect(problemDetail(err({ errors: ['primero'] }))).toBe('primero');
    expect(problemDetail(err())).toBeUndefined();
    expect(problemDetail(new Error('x'))).toBeUndefined();
  });
});

describe('buildLayoutPreview', () => {
  const layout = {
    name: 'Mi <Marca>',
    headerHtml: '<h1>{{brandName}}</h1>',
    footerHtml: 'Pie {{ other }}',
    primaryColor: '#112233',
    backgroundColor: 'javascript:bad',
    textColor: '#445566',
  };
  it('resuelve brandName escapado y cae a colores por defecto si son inválidos', () => {
    const html = buildLayoutPreview(layout, '<b>hola</b>');
    expect(html).toContain('<h1>Mi &lt;Marca&gt;</h1>');
    expect(html).toContain('{{ other }}');
    expect(html).toContain('&lt;b&gt;hola&lt;/b&gt;');
    expect(html).toContain('#112233');
    expect(html).not.toContain('javascript:bad');
    expect(html).toContain(DEFAULT_LAYOUT_COLORS.backgroundColor);
  });
});
