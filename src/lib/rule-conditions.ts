import type {
  ConditionLeaf,
  ConditionNode,
  ConditionOp,
  ContextField,
  ContextFieldType,
} from '../api/rules-types';

/** Operadores válidos por tipo de campo del contexto. */
const OPS_BY_TYPE: Record<ContextFieldType, readonly ConditionOp[]> = {
  string: ['eq', 'neq', 'in', 'nin', 'contains', 'exists', 'changed'],
  id: ['eq', 'neq', 'in', 'nin', 'exists', 'changed'],
  number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'nin', 'exists', 'changed'],
  boolean: ['eq', 'neq', 'exists', 'changed'],
  date: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'exists', 'changed'],
  'id[]': ['contains', 'exists', 'changed'],
};

const ALL_OPS: readonly ConditionOp[] = [
  'eq',
  'neq',
  'in',
  'nin',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'exists',
  'changed',
];

/** Operadores que no llevan valor. */
const VALUELESS: ReadonlySet<ConditionOp> = new Set(['exists', 'changed']);
const LIST_OPS: ReadonlySet<ConditionOp> = new Set(['in', 'nin']);

export const opsFor = (type: ContextFieldType | undefined): readonly ConditionOp[] =>
  type ? OPS_BY_TYPE[type] : ALL_OPS;
export const needsValue = (op: ConditionOp): boolean => !VALUELESS.has(op);
export const isListOp = (op: ConditionOp): boolean => LIST_OPS.has(op);

export const isLeaf = (node: ConditionNode): node is ConditionLeaf => 'path' in node;
export const isAll = (node: ConditionNode): node is { all: ConditionNode[] } => 'all' in node;
export const isAny = (node: ConditionNode): node is { any: ConditionNode[] } => 'any' in node;
export const isNot = (node: ConditionNode): node is { not: ConditionNode } => 'not' in node;

export const MAX_CONDITION_DEPTH = 5;
export const MAX_CONDITION_LEAVES = 30;

export function findField(schema: readonly ContextField[], path: string): ContextField | undefined {
  return schema.find((field) => field.path === path);
}

/** Convierte el texto del editor al valor tipado del campo (`undefined` si no es válido). */
export function coerceScalar(type: ContextFieldType | undefined, raw: string): unknown {
  const text = raw.trim();
  switch (type) {
    case 'number': {
      if (text === '') return undefined;
      const n = Number(text);
      return Number.isFinite(n) ? n : undefined;
    }
    case 'boolean':
      if (text === 'true') return true;
      if (text === 'false') return false;
      return undefined;
    default:
      return raw === '' ? undefined : raw;
  }
}

/** Valor del nodo -> texto del editor (listas separadas por coma). */
export function valueToText(value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => String(item)).join(', ');
  if (value === undefined || value === null) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Texto del editor -> valor del nodo según operador y tipo de campo. */
export function parseValue(
  op: ConditionOp,
  type: ContextFieldType | undefined,
  raw: string,
): unknown {
  if (!needsValue(op)) return undefined;
  if (isListOp(op)) {
    const parts = raw
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '');
    const values = parts.map((part) => coerceScalar(type, part));
    return values.every((v) => v !== undefined) ? values : undefined;
  }
  return coerceScalar(type === 'id[]' ? 'id' : type, raw);
}

export function newLeaf(schema: readonly ContextField[]): ConditionLeaf {
  const field = schema[0];
  const op = opsFor(field?.type)[0] ?? 'eq';
  return { path: field?.path ?? '', op };
}

/** Ruta de índices desde la raíz hasta un nodo (`[]` = raíz). */
export type NodePath = readonly number[];

function childrenOf(node: ConditionNode): ConditionNode[] | undefined {
  if (isAll(node)) return node.all;
  if (isAny(node)) return node.any;
  return undefined;
}

function withChildren(node: ConditionNode, children: ConditionNode[]): ConditionNode {
  return isAll(node) ? { all: children } : { any: children };
}

/** Reemplaza (o elimina con `null`) el nodo en `path`, de forma inmutable. */
export function replaceAt(
  root: ConditionNode,
  path: NodePath,
  next: ConditionNode | null,
): ConditionNode | null {
  if (path.length === 0) return next;
  const [head, ...rest] = path as [number, ...number[]];
  if (isNot(root)) {
    if (head !== 0) return root;
    const inner = replaceAt(root.not, rest, next);
    return inner ? { not: inner } : null;
  }
  const children = childrenOf(root);
  if (!children || head < 0 || head >= children.length) return root;
  const child = children[head];
  if (!child) return root;
  const updated = replaceAt(child, rest, next);
  const nextChildren =
    updated === null
      ? children.filter((_, index) => index !== head)
      : children.map((item, index) => (index === head ? updated : item));
  return withChildren(root, nextChildren);
}

export function getAt(root: ConditionNode, path: NodePath): ConditionNode | undefined {
  let current: ConditionNode | undefined = root;
  for (const index of path) {
    if (!current) return undefined;
    current = isNot(current) ? current.not : childrenOf(current)?.[index];
  }
  return current;
}

/** Agrega un hijo al grupo en `path`. Si la raíz es nula crea un grupo `all`. */
export function appendChild(
  root: ConditionNode | null,
  path: NodePath,
  child: ConditionNode,
): ConditionNode {
  if (!root) return { all: [child] };
  const target = getAt(root, path);
  const children = target ? childrenOf(target) : undefined;
  if (!target || !children) return root;
  return replaceAt(root, path, withChildren(target, [...children, child])) ?? root;
}

export function countLeaves(node: ConditionNode | null): number {
  if (!node) return 0;
  if (isLeaf(node)) return 1;
  if (isNot(node)) return countLeaves(node.not);
  return (childrenOf(node) ?? []).reduce((sum, child) => sum + countLeaves(child), 0);
}

export function depthOf(node: ConditionNode | null): number {
  if (!node || isLeaf(node)) return 0;
  if (isNot(node)) return 1 + depthOf(node.not);
  return 1 + Math.max(0, ...(childrenOf(node) ?? []).map(depthOf));
}

export type ConditionIssueCode =
  'emptyPath' | 'unknownPath' | 'badOp' | 'missingValue' | 'emptyGroup' | 'tooDeep' | 'tooMany';
export interface ConditionIssue {
  code: ConditionIssueCode;
  path: NodePath;
  /** Los errores bloquean el guardado; las advertencias no. */
  severity: 'error' | 'warning';
  detail?: string;
}

function leafIssues(
  leaf: ConditionLeaf,
  at: NodePath,
  schema: readonly ContextField[],
): ConditionIssue[] {
  const issues: ConditionIssue[] = [];
  if (leaf.path.trim() === '') {
    issues.push({ code: 'emptyPath', path: at, severity: 'error' });
    return issues;
  }
  const field = findField(schema, leaf.path);
  if (schema.length > 0 && !field)
    issues.push({ code: 'unknownPath', path: at, severity: 'warning', detail: leaf.path });
  if (!opsFor(field?.type).includes(leaf.op))
    issues.push({ code: 'badOp', path: at, severity: 'error', detail: leaf.op });
  const hasValue =
    leaf.value !== undefined && !(Array.isArray(leaf.value) && leaf.value.length === 0);
  if (needsValue(leaf.op) && !hasValue)
    issues.push({ code: 'missingValue', path: at, severity: 'error' });
  return issues;
}

/** Valida el árbol completo: errores (bloquean) y advertencias (campo fuera del schema). */
export function validateConditions(
  root: ConditionNode | null,
  schema: readonly ContextField[],
): ConditionIssue[] {
  if (!root) return [];
  const issues: ConditionIssue[] = [];
  const walk = (node: ConditionNode, at: NodePath): void => {
    if (isLeaf(node)) {
      issues.push(...leafIssues(node, at, schema));
      return;
    }
    if (isNot(node)) {
      walk(node.not, [...at, 0]);
      return;
    }
    const children = childrenOf(node) ?? [];
    if (children.length === 0) issues.push({ code: 'emptyGroup', path: at, severity: 'error' });
    children.forEach((child, index) => walk(child, [...at, index]));
  };
  walk(root, []);
  if (depthOf(root) > MAX_CONDITION_DEPTH)
    issues.push({ code: 'tooDeep', path: [], severity: 'error' });
  if (countLeaves(root) > MAX_CONDITION_LEAVES)
    issues.push({ code: 'tooMany', path: [], severity: 'error' });
  return issues;
}

export const issuesAt = (issues: readonly ConditionIssue[], at: NodePath): ConditionIssue[] =>
  issues.filter(
    (issue) => issue.path.length === at.length && issue.path.every((v, i) => v === at[i]),
  );
