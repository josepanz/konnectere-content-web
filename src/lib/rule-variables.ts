import type { ContextField, RuleAction } from '../api/rules-types';
import { analyzePlaceholders } from './placeholders';
import { isSafeUrl } from './safe-url';

/** Variables que el motor siempre aporta, además de los campos del contexto. */
export const BUILTIN_VARIABLES = ['event.key', 'resource.id', 'actor.display'] as const;

export interface VariableOption {
  /** Ruta sin llaves, p. ej. `deal.name`. */
  path: string;
  label: string;
  group: 'builtin' | 'context';
}

/** Un campo `id[]` no se puede sustituir en un texto: se excluye. */
export function variableOptions(schema: readonly ContextField[]): VariableOption[] {
  const builtin: VariableOption[] = BUILTIN_VARIABLES.map((path) => ({
    path,
    label: path,
    group: 'builtin',
  }));
  const fromContext: VariableOption[] = schema
    .filter((field) => field.type !== 'id[]')
    .map((field) => ({ path: field.path, label: field.label, group: 'context' }));
  return [...builtin, ...fromContext];
}

export const toToken = (path: string): string => `{{${path}}}`;

export interface InsertResult {
  value: string;
  /** Posición del cursor tras el token insertado. */
  caret: number;
}

/** Inserta `{{path}}` reemplazando la selección `[start, end)`; las posiciones se acotan al texto. */
export function insertVariable(
  value: string,
  start: number,
  end: number,
  path: string,
): InsertResult {
  const from = Math.max(0, Math.min(start, value.length));
  const to = Math.max(from, Math.min(end, value.length));
  const token = toToken(path);
  return { value: value.slice(0, from) + token + value.slice(to), caret: from + token.length };
}

/** Variables usadas en un texto que no son built-in ni campos del schema (con schema vacío no se opina). */
export function unknownVariables(text: string, schema: readonly ContextField[]): string[] {
  if (schema.length === 0) return [];
  const known = new Set<string>([...BUILTIN_VARIABLES, ...schema.map((f) => f.path)]);
  return analyzePlaceholders(text).keys.filter((key) => !known.has(key));
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const segments = path.replace(/\[\]$/, '').split('.');
  let cursor = target;
  segments.forEach((segment, index) => {
    if (index === segments.length - 1) {
      cursor[segment] = value;
      return;
    }
    const existing = cursor[segment];
    if (typeof existing === 'object' && existing !== null && !Array.isArray(existing)) {
      cursor = existing as Record<string, unknown>;
    } else {
      const created: Record<string, unknown> = {};
      cursor[segment] = created;
      cursor = created;
    }
  });
}

const DEFAULT_SAMPLE: Record<ContextField['type'], unknown> = {
  string: 'texto',
  number: 1,
  boolean: true,
  date: '2026-01-15T10:00:00.000Z',
  id: 'id-1',
  'id[]': ['id-1'],
};

/** Contexto de ejemplo: usa `sample` de cada campo y, si falta, un valor por defecto de su tipo. */
export function buildSampleContext(schema: readonly ContextField[]): Record<string, unknown> {
  const context: Record<string, unknown> = {};
  for (const field of schema)
    setPath(context, field.path, field.sample ?? DEFAULT_SAMPLE[field.type]);
  return context;
}

export type ParsedContext =
  { ok: true; value: Record<string, unknown> } | { ok: false; reason: 'syntax' | 'shape' | 'size' };

export const CONTEXT_MAX_BYTES = 32_768;

/** Texto del editor de contexto -> objeto. Rechaza sintaxis inválida, no-objetos y más de 32 KB. */
export function parseContextText(text: string): ParsedContext {
  if (new Blob([text]).size > CONTEXT_MAX_BYTES) return { ok: false, reason: 'size' };
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null || Array.isArray(value))
      return { ok: false, reason: 'shape' };
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, reason: 'syntax' };
  }
}

export type ActionIssueCode =
  'labelRequired' | 'urlRequired' | 'urlUnsafe' | 'urlSyntax' | 'unknownVariable';
export interface ActionIssue {
  code: ActionIssueCode;
  severity: 'error' | 'warning';
  detail?: string;
}

/** Sustituye cada `{{var}}` por un valor inocuo para validar la forma de la URL ya renderizada. */
const withSamples = (template: string): string => template.replace(/\{\{[^{}]{0,200}\}\}/g, 'x');

/**
 * Validación en vivo de la acción: etiqueta y URL van juntas, la URL (ya con variables sustituidas)
 * debe ser relativa o `https:` y las variables deben existir. El BFF vuelve a validar el host.
 */
export function validateAction(
  action: RuleAction | null,
  schema: readonly ContextField[],
): ActionIssue[] {
  if (!action) return [];
  const label = (action.label ?? '').trim();
  const url = (action.urlTemplate ?? '').trim();
  if (label === '' && url === '') return [];
  const issues: ActionIssue[] = [];
  if (label === '') issues.push({ code: 'labelRequired', severity: 'error' });
  if (url === '') {
    issues.push({ code: 'urlRequired', severity: 'error' });
    return issues;
  }
  const analysis = analyzePlaceholders(url);
  if (analysis.issues.length > 0) {
    issues.push({
      code: 'urlSyntax',
      severity: 'error',
      detail: analysis.issues[0]?.snippet ?? '',
    });
  } else if (!isSafeUrl(withSamples(url))) {
    issues.push({ code: 'urlUnsafe', severity: 'error' });
  }
  for (const key of unknownVariables(url, schema))
    issues.push({ code: 'unknownVariable', severity: 'warning', detail: key });
  return issues;
}

/** `null` si la acción está vacía (no se envía). */
export function normalizeAction(action: RuleAction | null): RuleAction | null {
  if (!action) return null;
  const label = (action.label ?? '').trim();
  const urlTemplate = (action.urlTemplate ?? '').trim();
  const link = action.link?.trim();
  if (label === '' && urlTemplate === '' && !link) return null;
  return {
    ...(label ? { label } : {}),
    ...(urlTemplate ? { urlTemplate } : {}),
    ...(link ? { link } : {}),
  };
}
