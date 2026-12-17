import type { Selector } from '../api/messaging-types';
import type {
  ContextField,
  RecipientSpec,
  RecipientSpecType,
  TargetRecipient,
} from '../api/rules-types';
import { FIELDS_BY_TYPE, REQUIRED_FIELD } from './messaging-form';

export const MAX_RECIPIENT_SPECS = 20;
export const MAX_SELECTOR_ROWS = 50;

/** Jerarquías que una regla puede apuntar (`USER` se cubre con el bloque Personas). */
export const RULE_TARGET_TYPES = ['ALL', 'TENANT', 'GROUP', 'UNIT'] as const;
export type RuleTargetType = (typeof RULE_TARGET_TYPES)[number];

/** Campos de contexto que pueden aportar ids de usuario. */
export const idFields = (schema: readonly ContextField[]): ContextField[] =>
  schema.filter((field) => field.type === 'id' || field.type === 'id[]');

export function newSpec(type: RecipientSpecType, schema: readonly ContextField[]): RecipientSpec {
  switch (type) {
    case 'users':
      return { type, userIds: [] };
    case 'permission':
      return { type, permissions: [] };
    case 'context':
      return { type, path: idFields(schema)[0]?.path ?? '' };
    case 'target':
      return { type, target: { type: 'ALL', selectors: [] } };
  }
}

/** Agrega un valor sin repetirlo (comparación exacta, recortada). */
export function addUnique(list: readonly string[], raw: string): string[] {
  const value = raw.trim();
  return value === '' || list.includes(value) ? [...list] : [...list, value];
}

export const removeValue = (list: readonly string[], value: string): string[] =>
  list.filter((item) => item !== value);

/** Formato `modulo:recurso.accion` (o `platform:admin`), igual que el resto del módulo. */
export const PERMISSION_FORMAT = /^[^\s:]+:[^\s.]+\.\S+$|^platform:admin$/;

export type SpecIssueCode =
  | 'usersEmpty'
  | 'permissionsEmpty'
  | 'permissionFormat'
  | 'contextPathEmpty'
  | 'contextPathUnknown'
  | 'contextPathNotId'
  | 'selectorsEmpty'
  | 'selectorField';

export interface SpecIssue {
  code: SpecIssueCode;
  /** Índice de la especificación dentro de `recipients`. */
  index: number;
  severity: 'error' | 'warning';
  detail?: string;
}

function targetIssues(spec: TargetRecipient, index: number): SpecIssue[] {
  const issues: SpecIssue[] = [];
  const { type, selectors } = spec.target;
  if (type !== 'ALL') {
    if (selectors.length === 0) issues.push({ code: 'selectorsEmpty', index, severity: 'error' });
    const required = REQUIRED_FIELD[type];
    for (const selector of selectors) {
      if (!selector[required]?.trim()) {
        issues.push({ code: 'selectorField', index, severity: 'error', detail: required });
        break;
      }
    }
  }
  if (spec.permission && !PERMISSION_FORMAT.test(spec.permission))
    issues.push({ code: 'permissionFormat', index, severity: 'error' });
  return issues;
}

function specIssues(
  spec: RecipientSpec,
  index: number,
  schema: readonly ContextField[],
): SpecIssue[] {
  switch (spec.type) {
    case 'users':
      return spec.userIds.length === 0 ? [{ code: 'usersEmpty', index, severity: 'error' }] : [];
    case 'permission': {
      if (spec.permissions.length === 0)
        return [{ code: 'permissionsEmpty', index, severity: 'error' }];
      return spec.permissions.some((p) => !PERMISSION_FORMAT.test(p))
        ? [{ code: 'permissionFormat', index, severity: 'error' }]
        : [];
    }
    case 'context': {
      if (spec.path.trim() === '') return [{ code: 'contextPathEmpty', index, severity: 'error' }];
      if (schema.length === 0) return [];
      const field = schema.find((f) => f.path === spec.path);
      if (!field)
        return [{ code: 'contextPathUnknown', index, severity: 'error', detail: spec.path }];
      return field.type === 'id' || field.type === 'id[]'
        ? []
        : [{ code: 'contextPathNotId', index, severity: 'warning', detail: spec.path }];
    }
    case 'target':
      return targetIssues(spec, index);
  }
}

export function validateRecipients(
  specs: readonly RecipientSpec[],
  schema: readonly ContextField[],
): SpecIssue[] {
  return specs.flatMap((spec, index) => specIssues(spec, index, schema));
}

export const selectorFields = (type: Exclude<RuleTargetType, 'ALL'>): (keyof Selector)[] =>
  FIELDS_BY_TYPE[type];

/** Quita campos vacíos de los selectores y descarta los que quedan sin datos. */
export function cleanSelectors(selectors: readonly Selector[]): Selector[] {
  return selectors
    .map((selector) => {
      const out: Selector = {};
      for (const key of ['tenant', 'group', 'unit', 'user'] as const) {
        const value = selector[key]?.trim();
        if (value) out[key] = value;
      }
      return out;
    })
    .filter((selector) => Object.keys(selector).length > 0);
}
