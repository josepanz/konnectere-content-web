import { describe, expect, it } from 'vitest';
import { messagesFor } from '../i18n/i18n';
import {
  BLANK_CONTENT,
  contentFormSchema,
  fromBroadcast,
  isoToLocal,
  localToIso,
  toAnnouncementInput,
  toBroadcastInput,
  type ContentFormValues,
} from './messaging-form';
import { isSafeUrl, safeHref } from './safe-url';
import { saveErrorMessage } from './save-error';
import { ProblemError } from '@konnectere/contracts';
import { makeBroadcast } from '../test/bff-mx-data';

const t = messagesFor('es');
const valid = (over: Partial<ContentFormValues> = {}): ContentFormValues => ({
  ...BLANK_CONTENT,
  title: 'Aviso',
  body: 'Cuerpo',
  ...over,
});
const issues = (values: ContentFormValues, kind: 'broadcast' | 'announcement' = 'broadcast') => {
  const result = contentFormSchema(t, kind).safeParse(values);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('isSafeUrl', () => {
  it.each(['/inbox', '/a?b=1', 'https://app.example.test/x'])('acepta %s', (url) =>
    expect(isSafeUrl(url)).toBe(true),
  );
  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    '//evil.test',
    '/\\x',
    'http://x.test',
    'x y',
    '',
    'relativa',
  ])('rechaza %j', (url) => expect(isSafeUrl(url)).toBe(false));
  it('safeHref filtra', () => {
    expect(safeHref('/ok')).toBe('/ok');
    expect(safeHref('javascript:1')).toBeUndefined();
    expect(safeHref(null)).toBeUndefined();
  });
});

describe('fechas locales', () => {
  it('convierte ida y vuelta y tolera vacío o inválido', () => {
    const iso = localToIso('2026-12-20T15:30');
    expect(iso).toBeDefined();
    expect(isoToLocal(iso)).toBe('2026-12-20T15:30');
    expect(localToIso('')).toBeUndefined();
    expect(localToIso('basura')).toBeUndefined();
    expect(isoToLocal(null)).toBe('');
    expect(isoToLocal('nada')).toBe('');
  });
});

describe('contentFormSchema', () => {
  it('acepta un formulario mínimo', () => expect(issues(valid())).toEqual([]));
  it('exige título y cuerpo', () => {
    expect(issues(valid({ title: '', body: ' ' }))).toEqual([
      expect.stringContaining('title'),
      expect.stringContaining('body'),
    ]);
  });
  it('valida URLs y el par etiqueta/URL', () => {
    expect(issues(valid({ link: 'javascript:alert(1)' }))[0]).toContain('link');
    expect(issues(valid({ actionUrl: '//evil.test' }))).toEqual(
      expect.arrayContaining([expect.stringContaining('actionUrl')]),
    );
    expect(issues(valid({ actionLabel: 'Ir' }))[0]).toContain('actionUrl');
    expect(issues(valid({ actionUrl: '/x' }))[0]).toContain('actionLabel');
    expect(issues(valid({ actionLabel: 'Ir', actionUrl: '/x' }))).toEqual([]);
  });
  it('valida el formato del permiso', () => {
    expect(issues(valid({ permission: 'malo' }))[0]).toContain('permission');
    expect(issues(valid({ permission: 'crm:orders.read' }))).toEqual([]);
    expect(issues(valid({ permission: 'platform:admin' }))).toEqual([]);
  });
  it('expireAt debe ser posterior a publishAt y no estar en el pasado', () => {
    expect(
      issues(valid({ publishAt: '2030-01-02T10:00', expireAt: '2030-01-01T10:00' }))[0],
    ).toContain('expireAt');
    expect(issues(valid({ expireAt: '2020-01-01T10:00' }))[0]).toContain('expireAt');
    expect(issues(valid({ expireAt: '2020-01-01T10:00' }), 'announcement')).toEqual([]);
  });
  it('los selectores exigen el campo propio del tipo', () => {
    expect(issues(valid({ targetType: 'UNIT', selectors: [] }))[0]).toContain('selectors');
    expect(issues(valid({ targetType: 'UNIT', selectors: [{ tenant: 't1' }] }))[0]).toContain(
      'selectors.0',
    );
    expect(issues(valid({ targetType: 'UNIT', selectors: [{ unit: 'a' }] }))).toEqual([]);
    expect(issues(valid({ targetType: 'ALL', selectors: [{ unit: 'a' }] }))).toEqual([]);
  });
  it('anuncios: prioridad 0-100 y tope 1-5', () => {
    expect(issues(valid({ priority: 101 }), 'announcement')[0]).toContain('priority');
    expect(issues(valid({ dailyCap: 6 }), 'announcement')[0]).toContain('dailyCap');
    expect(issues(valid({ dailyCap: 0 }), 'announcement')[0]).toContain('dailyCap');
  });
});

describe('conversiones', () => {
  it('toBroadcastInput arma el cuerpo del BFF (nulls para vacíos, ALL sin selectores)', () => {
    const body = toBroadcastInput(
      valid({ selectors: [{ unit: 'x' }], publishAt: '2030-01-01T10:00', category: ' ops ' }),
    );
    expect(body).toMatchObject({
      title: 'Aviso',
      link: null,
      actionUrl: null,
      imageKey: null,
      permission: null,
      expireAt: null,
      category: 'ops',
      target: { type: 'ALL', selectors: [] },
    });
    expect(typeof body.publishAt).toBe('string');
    expect(toBroadcastInput(valid())).not.toHaveProperty('publishAt');
  });
  it('toAnnouncementInput incluye prioridad, tope y publishAt nulo', () => {
    expect(toAnnouncementInput(valid({ priority: 5, dailyCap: 3 }))).toMatchObject({
      priority: 5,
      dailyCap: 3,
      publishAt: null,
    });
  });
  it('fromBroadcast rellena el formulario', () => {
    const values = fromBroadcast(
      makeBroadcast(1, { link: '/x', target: { type: 'UNIT', selectors: [{ unit: 'a' }] } }),
    );
    expect(values).toMatchObject({
      title: 'Aviso 1',
      link: '/x',
      targetType: 'UNIT',
      category: 'general',
    });
    expect(values.publishAt).toMatch(/^2026-12-05T/);
  });
});

describe('saveErrorMessage', () => {
  const err = (status: number, extra = {}) => new ProblemError({ title: 'x', status, ...extra });
  it('mapea 409, 428 y detalle', () => {
    expect(saveErrorMessage(err(409), t)).toBe(t.mx.errors.conflict);
    expect(saveErrorMessage(err(409, { detail: 'Otro' }), t)).toBe('Otro');
    expect(saveErrorMessage(err(428), t)).toBe(t.mx.errors.precondition);
    expect(saveErrorMessage(err(400, { detail: 'Mal' }), t)).toBe('Mal');
    expect(saveErrorMessage(new Error('x'), t)).toBe(t.common.unexpectedError);
  });
});
