import type { Channel } from '../api/types';
import type {
  ContextField,
  NotificationRule,
  RecipientSpec,
  RuleInput,
  RuleThrottle,
} from '../api/rules-types';
import { validateConditions, type ConditionIssue } from './rule-conditions';
import {
  MAX_RECIPIENT_SPECS,
  cleanSelectors,
  validateRecipients,
  type SpecIssue,
} from './rule-recipients';
import { normalizeAction, validateAction, type ActionIssue } from './rule-variables';

export type RuleDraft = RuleInput;

export const THROTTLE_MAX_SECONDS = 2_592_000;

export const blankRule = (eventKey = ''): RuleDraft => ({
  eventKey,
  name: '',
  description: null,
  active: true,
  priority: 100,
  conditions: null,
  recipients: [],
  excludeActor: true,
  excludeUserIds: [],
  channels: null,
  templateOverrides: null,
  content: null,
  action: null,
  category: null,
  severity: null,
  throttle: null,
});

export function draftFromRule(rule: NotificationRule): RuleDraft {
  const {
    eventKey,
    name,
    description,
    active,
    priority,
    conditions,
    recipients,
    excludeActor,
    excludeUserIds,
    channels,
    templateOverrides,
    content,
    action,
    category,
    severity,
    throttle,
  } = rule;
  return {
    eventKey,
    name,
    description,
    active,
    priority,
    conditions,
    recipients,
    excludeActor,
    excludeUserIds,
    // El servidor trata `[]` igual que `null` (canales del evento).
    channels: channels && channels.length > 0 ? channels : null,
    templateOverrides,
    content,
    action,
    category,
    severity,
    throttle,
  };
}

const orNull = (text: string | null | undefined): string | null => {
  const trimmed = text?.trim();
  return trimmed ? trimmed : null;
};

function cleanSpec(spec: RecipientSpec): RecipientSpec {
  if (spec.type !== 'target') return spec;
  const { permission, ...rest } = spec;
  const trimmed = permission?.trim();
  return {
    ...rest,
    target: { ...spec.target, selectors: cleanSelectors(spec.target.selectors) },
    ...(trimmed ? { permission: trimmed } : {}),
  };
}

/** Cuerpo a enviar: recorta textos, descarta vacíos y limpia selectores. */
export function toRuleInput(draft: RuleDraft): RuleInput {
  const overrides = Object.fromEntries(
    Object.entries(draft.templateOverrides ?? {}).filter(([, key]) => key.trim() !== ''),
  ) as Partial<Record<Channel, string>>;
  const text = orNull(draft.content?.text);
  const subject = orNull(draft.content?.subject);
  return {
    ...draft,
    name: draft.name.trim(),
    description: orNull(draft.description),
    category: orNull(draft.category),
    recipients: draft.recipients.map(cleanSpec),
    templateOverrides: Object.keys(overrides).length > 0 ? overrides : null,
    content:
      text || subject ? { ...(subject ? { subject } : {}), ...(text ? { text } : {}) } : null,
    action: normalizeAction(draft.action),
  };
}

export type RuleIssueCode =
  | 'nameRequired'
  | 'eventRequired'
  | 'noRecipients'
  | 'tooManySpecs'
  | 'noChannels'
  | 'throttleWindow'
  | 'priorityRange'
  | 'noContent';

export interface RuleIssue {
  code: RuleIssueCode;
  severity: 'error' | 'warning';
}

export interface RuleValidation {
  rule: RuleIssue[];
  conditions: ConditionIssue[];
  recipients: SpecIssue[];
  action: ActionIssue[];
}

export function validateThrottle(throttle: RuleThrottle | null): boolean {
  if (!throttle) return true;
  return (
    Number.isInteger(throttle.windowSeconds) &&
    throttle.windowSeconds >= 1 &&
    throttle.windowSeconds <= THROTTLE_MAX_SECONDS
  );
}

/** `hasEventTemplates`: el evento ya trae plantillas por canal (sin ellas hace falta contenido en la regla). */
export function validateRule(
  draft: RuleDraft,
  schema: readonly ContextField[],
  hasEventTemplates: boolean,
): RuleValidation {
  const rule: RuleIssue[] = [];
  const error = (code: RuleIssueCode) => rule.push({ code, severity: 'error' });
  if (draft.name.trim() === '') error('nameRequired');
  if (draft.eventKey === '') error('eventRequired');
  if (draft.recipients.length === 0) error('noRecipients');
  if (draft.recipients.length > MAX_RECIPIENT_SPECS) error('tooManySpecs');
  if (draft.channels !== null && draft.channels.length === 0) error('noChannels');
  if (!validateThrottle(draft.throttle)) error('throttleWindow');
  if (!Number.isInteger(draft.priority) || draft.priority < 0 || draft.priority > 100_000)
    error('priorityRange');
  const input = toRuleInput(draft);
  if (!input.content && !input.templateOverrides && !hasEventTemplates)
    rule.push({ code: 'noContent', severity: 'warning' });
  return {
    rule,
    conditions: validateConditions(draft.conditions, schema),
    recipients: validateRecipients(draft.recipients, schema),
    action: validateAction(draft.action, schema),
  };
}

export const hasBlockingIssues = (validation: RuleValidation): boolean =>
  validation.rule.some((i) => i.severity === 'error') ||
  validation.conditions.some((i) => i.severity === 'error') ||
  validation.recipients.some((i) => i.severity === 'error') ||
  validation.action.some((i) => i.severity === 'error');
