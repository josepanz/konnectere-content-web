import type { Selector, TargetType } from './messaging-types';
import type { Channel, Severity } from './types';

/**
 * Tipos del motor de reglas de notificación (contrato con `konnectere-content`, ADR 0013).
 * Se definen aquí a mano: el backend todavía no publica un paquete de contratos.
 */

export type ContextFieldType = 'string' | 'number' | 'boolean' | 'date' | 'id' | 'id[]';
export const CONTEXT_FIELD_TYPES: readonly ContextFieldType[] = [
  'string',
  'number',
  'boolean',
  'date',
  'id',
  'id[]',
];

/** Campo del contexto que un evento declara (`EventDefinition.contextSchema`). */
export interface ContextField {
  path: string;
  type: ContextFieldType;
  label: string;
  sample?: unknown;
}

export type ConditionOp =
  'eq' | 'neq' | 'in' | 'nin' | 'exists' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'changed';
export const CONDITION_OPS: readonly ConditionOp[] = [
  'eq',
  'neq',
  'in',
  'nin',
  'exists',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'changed',
];

export interface ConditionLeaf {
  path: string;
  op: ConditionOp;
  value?: unknown;
}
export interface ConditionAll {
  all: ConditionNode[];
}
export interface ConditionAny {
  any: ConditionNode[];
}
export interface ConditionNot {
  not: ConditionNode;
}
/** Árbol de condiciones: sin código arbitrario, sólo estas formas. */
export type ConditionNode = ConditionLeaf | ConditionAll | ConditionAny | ConditionNot;

export interface UsersRecipient {
  type: 'users';
  userIds: string[];
}
export interface PermissionRecipient {
  type: 'permission';
  permissions: string[];
}
export interface ContextRecipient {
  type: 'context';
  path: string;
}
export interface TargetRecipient {
  type: 'target';
  target: { type: Exclude<TargetType, 'USER'>; selectors: Selector[] };
  permission?: string;
}
export type RecipientSpec =
  UsersRecipient | PermissionRecipient | ContextRecipient | TargetRecipient;
export type RecipientSpecType = RecipientSpec['type'];
export const RECIPIENT_SPEC_TYPES: readonly RecipientSpecType[] = [
  'users',
  'permission',
  'context',
  'target',
];

export interface RuleContent {
  subject?: string | null;
  text: string;
}

export interface RuleAction {
  label: string;
  urlTemplate: string;
}

export type ThrottleKey = 'recipient' | 'recipient+resource';
export interface RuleThrottle {
  windowSeconds: number;
  key: ThrottleKey;
}

/** Cuerpo editable de una regla (alta, edición y borrador de la vista previa). */
export interface RuleInput {
  eventKey: string;
  name: string;
  description: string | null;
  active: boolean;
  priority: number;
  conditions: ConditionNode | null;
  recipients: RecipientSpec[];
  excludeActor: boolean;
  excludeUserIds: string[];
  /** `null` = canales por defecto del evento. */
  channels: Channel[] | null;
  templateOverrides: Partial<Record<Channel, string>> | null;
  content: RuleContent | null;
  action: RuleAction | null;
  category: string | null;
  severity: Severity | null;
  throttle: RuleThrottle | null;
}

export interface NotificationRule extends RuleInput {
  id: string;
  /** Concurrencia optimista (`If-Match`) si el servidor la expone. */
  version?: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface RuleListQuery {
  eventKey?: string | undefined;
  active?: 'true' | 'false' | undefined;
  source?: string | undefined;
}

/** Traza de evaluación de un nodo de condiciones. */
export interface ConditionTrace {
  result: boolean;
  /** `all`, `any`, `not` o `leaf`. */
  kind?: string;
  path?: string;
  op?: ConditionOp;
  expected?: unknown;
  actual?: unknown;
  children?: ConditionTrace[];
}

export type RecipientSample = string | { userId: string; display?: string | null };

export interface SpecCount {
  type: RecipientSpecType;
  count: number;
  /** Posición de la especificación en `recipients`, si el servidor la informa. */
  index?: number;
}

export interface RenderedChannel {
  subject?: string | null;
  text: string;
  actionUrl?: string | null;
}

export interface RulePreviewRequest {
  rule?: RuleInput;
  ruleId?: string;
  eventKey: string;
  context: Record<string, unknown>;
}

export interface RulePreview {
  matched: boolean;
  conditionTrace: ConditionTrace | null;
  recipients: { count: number; sample: RecipientSample[]; bySpec: SpecCount[] };
  rendered: Partial<Record<Channel, RenderedChannel>>;
  warnings: string[];
}

export interface RuleTestResult {
  sent: boolean;
  /** Canal y mensaje generados (inbox del operador), si el servidor los informa. */
  messageId?: string;
}

export interface KnownUser {
  userId: string;
  email?: string | null;
  displayName?: string | null;
}

export type EmissionStatus = 'PROCESSED' | 'PARTIAL' | 'FAILED' | 'NO_RULES' | 'QUEUED';
export const EMISSION_STATUSES: readonly EmissionStatus[] = [
  'PROCESSED',
  'PARTIAL',
  'FAILED',
  'NO_RULES',
  'QUEUED',
];

export interface DeliveryCount {
  sent: number;
  skipped: number;
  failed: number;
}
export type DeliveryMap = Partial<Record<Channel, DeliveryCount>>;

export interface EmissionSummary {
  id: string;
  source: string;
  eventKey: string;
  idempotencyKey: string;
  actorId: string | null;
  resourceType: string | null;
  resourceId: string | null;
  occurredAt: string;
  receivedAt: string;
  status: EmissionStatus;
  rulesMatched: number;
  recipients: number;
  deliveries: DeliveryMap;
  error: string | null;
  traceId: string | null;
}

/** Resultado de evaluar una regla contra la emisión (por qué matcheó o no). */
export interface RuleEvaluation {
  ruleId: string;
  ruleName: string;
  matched: boolean;
  conditionTrace: ConditionTrace | null;
  recipients: { count: number; bySpec: SpecCount[] };
  deliveries: DeliveryMap;
  /** Motivos de omisión con su cantidad (`no_contact`, `throttled`, `excluded_actor`…). */
  skipReasons?: Record<string, number>;
  warnings: string[];
  error: string | null;
}

export interface EmissionDetail extends EmissionSummary {
  context: Record<string, unknown>;
  evaluations: RuleEvaluation[];
}

export interface EmissionQuery {
  eventKey?: string | undefined;
  source?: string | undefined;
  status?: EmissionStatus | undefined;
  resource?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
}
