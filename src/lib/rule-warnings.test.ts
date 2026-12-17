import { describe, expect, it } from 'vitest';
import { makeT } from '../test/t';
import { makeRules } from '../test/bff-rules-data';
import { draftFromRule } from './rule-draft';
import { warningText } from './rule-warnings';

const t = makeT('es');

describe('warningText', () => {
  it('traduce códigos con y sin canal', () => {
    expect(warningText('missing:deal.name', t)).toBe('Variable sin valor: deal.name');
    expect(warningText('email:no_content', t)).toBe(
      'Correo: Sin plantilla ni texto para este canal',
    );
    expect(warningText('inbox:action_url_dropped', t)).toContain('Notificación');
  });
  it('deja intacto un código desconocido', () => {
    expect(warningText('algo_nuevo:x', t)).toBe('algo_nuevo:x');
  });
});

describe('draftFromRule', () => {
  it('canales [] equivale a los del evento (null)', () => {
    const rule = { ...(makeRules()[0] as ReturnType<typeof makeRules>[number]), channels: [] };
    expect(draftFromRule(rule).channels).toBeNull();
  });
});
