import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@konnectere/ui';
import { useId } from 'react';
import type { Selector } from '../../api/messaging-types';
import type {
  ContextField,
  ContextRecipient,
  RecipientSpec,
  RecipientSpecType,
  TargetRecipient,
} from '../../api/rules-types';
import { RECIPIENT_SPEC_TYPES } from '../../api/rules-types';
import { useContentT } from '../../i18n/use-content-t';
import {
  MAX_RECIPIENT_SPECS,
  MAX_SELECTOR_ROWS,
  RULE_TARGET_TYPES,
  idFields,
  newSpec,
  selectorFields,
  type RuleTargetType,
  type SpecIssue,
} from '../../lib/rule-recipients';
import { PermissionPicker } from './permission-picker';
import { UserPicker } from './user-picker';
import { VariableField } from './variable-field';

export interface RecipientsBuilderProps {
  value: readonly RecipientSpec[];
  onChange: (next: RecipientSpec[]) => void;
  schema: readonly ContextField[];
  issues: readonly SpecIssue[];
}

function ContextBlock({
  spec,
  schema,
  onChange,
}: {
  spec: ContextRecipient;
  schema: readonly ContextField[];
  onChange: (next: ContextRecipient) => void;
}) {
  const t = useContentT();
  const id = useId();
  const fields = idFields(schema);
  if (schema.length === 0) {
    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{t('rules.rec.context.path')}</Label>
        <Input
          id={id}
          value={spec.path}
          autoComplete="off"
          placeholder="owner.id"
          onChange={(event) => onChange({ ...spec, path: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">{t('rules.rec.context.noSchema')}</p>
      </div>
    );
  }
  // Un path que ya no está en el schema se conserva como opción para que el error sea visible.
  const known = fields.some((field) => field.path === spec.path);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{t('rules.rec.context.path')}</Label>
      <Select
        value={spec.path === '' ? undefined : spec.path}
        onValueChange={(path) => onChange({ ...spec, path })}
      >
        <SelectTrigger id={id}>
          <SelectValue placeholder={t('rules.rec.context.choose')} />
        </SelectTrigger>
        <SelectContent>
          {!known && spec.path !== '' ? (
            <SelectItem value={spec.path}>{spec.path}</SelectItem>
          ) : null}
          {fields.map((field) => (
            <SelectItem key={field.path} value={field.path}>
              {field.label} · {field.path}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {fields.find((field) => field.path === spec.path)?.type === 'id[]'
          ? t('rules.rec.context.helpMany')
          : t('rules.rec.context.helpOne')}
      </p>
    </div>
  );
}

function SelectorRows({
  type,
  selectors,
  schema,
  onChange,
}: {
  type: Exclude<RuleTargetType, 'ALL'>;
  selectors: Selector[];
  schema: readonly ContextField[];
  onChange: (next: Selector[]) => void;
}) {
  const t = useContentT();
  const fields = selectorFields(type);
  const setRow = (index: number, field: keyof Selector, value: string) =>
    onChange(selectors.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">{t('rules.rec.target.variablesHelp')}</p>
      {selectors.map((row, index) => (
        <div
          key={index}
          className="flex flex-wrap items-start gap-3 rounded-md border border-border p-3"
        >
          {fields.map((field) => (
            <div key={field} className="min-w-52 flex-1">
              <VariableField
                label={t('rules.rec.target.rowField', {
                  field: t(`mx.target.fields.${field}`),
                  n: index + 1,
                })}
                value={row[field] ?? ''}
                maxLength={128}
                schema={schema}
                onChange={(value) => setRow(index, field, value)}
              />
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            aria-label={t('mx.target.removeRow', { n: index + 1 })}
            onClick={() => onChange(selectors.filter((_, i) => i !== index))}
          >
            {t('common.delete')}
          </Button>
        </div>
      ))}
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={selectors.length >= MAX_SELECTOR_ROWS}
          onClick={() => onChange([...selectors, {}])}
        >
          {t('mx.target.addRow')}
        </Button>
      </div>
    </div>
  );
}

function TargetBlock({
  spec,
  schema,
  onChange,
}: {
  spec: TargetRecipient;
  schema: readonly ContextField[];
  onChange: (next: TargetRecipient) => void;
}) {
  const t = useContentT();
  const id = useId();
  const { type, selectors } = spec.target;
  const setTarget = (next: { type: RuleTargetType; selectors: Selector[] }) =>
    onChange({ ...spec, target: next });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-type`}>{t('rules.rec.target.type')}</Label>
        <Select
          value={type}
          onValueChange={(next) => setTarget({ type: next as RuleTargetType, selectors: [] })}
        >
          <SelectTrigger id={`${id}-type`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RULE_TARGET_TYPES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`mx.target.types.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {type === 'ALL' ? (
        <p className="text-sm text-muted-foreground">{t('mx.target.allHelp')}</p>
      ) : (
        <SelectorRows
          type={type}
          selectors={selectors}
          schema={schema}
          onChange={(next) => setTarget({ type, selectors: next })}
        />
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-perm`}>{t('mx.target.permission')}</Label>
        <Input
          id={`${id}-perm`}
          value={spec.permission ?? ''}
          autoComplete="off"
          onChange={(event) => onChange({ ...spec, permission: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">{t('mx.target.permissionHelp')}</p>
      </div>
    </div>
  );
}

function BlockBody({
  spec,
  schema,
  onChange,
}: {
  spec: RecipientSpec;
  schema: readonly ContextField[];
  onChange: (next: RecipientSpec) => void;
}) {
  const t = useContentT();
  switch (spec.type) {
    case 'users':
      return (
        <UserPicker
          label={t('rules.rec.users.search')}
          selected={spec.userIds}
          onChange={(userIds) => onChange({ ...spec, userIds })}
        />
      );
    case 'permission':
      return (
        <PermissionPicker
          label={t('rules.rec.permission.add')}
          selected={spec.permissions}
          onChange={(permissions) => onChange({ ...spec, permissions })}
        />
      );
    case 'context':
      return <ContextBlock spec={spec} schema={schema} onChange={onChange} />;
    case 'target':
      return <TargetBlock spec={spec} schema={schema} onChange={onChange} />;
  }
}

/** Bloques de destinatarios combinables (unión de todos); cada bloque valida lo suyo. */
export function RecipientsBuilder({ value, onChange, schema, issues }: RecipientsBuilderProps) {
  const t = useContentT();
  const full = value.length >= MAX_RECIPIENT_SPECS;
  const replace = (index: number, next: RecipientSpec) =>
    onChange(value.map((spec, i) => (i === index ? next : spec)));
  return (
    <div className="flex flex-col gap-4">
      {value.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('rules.rec.empty')}</p>
      ) : null}
      {value.map((spec, index) => {
        const own = issues.filter((issue) => issue.index === index);
        return (
          <section
            key={index}
            aria-label={t('rules.rec.blockLabel', {
              n: index + 1,
              type: t(`rules.rec.type.${spec.type}`),
            })}
            className="flex flex-col gap-3 rounded-lg border border-border p-4"
          >
            <header className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">
                {index + 1}. {t(`rules.rec.type.${spec.type}`)}
              </h4>
              <Button
                type="button"
                variant="ghost"
                aria-label={t('rules.rec.remove', { n: index + 1 })}
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                {t('common.delete')}
              </Button>
            </header>
            <BlockBody spec={spec} schema={schema} onChange={(next) => replace(index, next)} />
            {own.length > 0 ? (
              <ul className="flex flex-col gap-0.5 text-xs">
                {own.map((issue) => (
                  <li
                    key={`${issue.code}-${issue.detail ?? ''}`}
                    role={issue.severity === 'error' ? 'alert' : undefined}
                    className={issue.severity === 'error' ? 'text-destructive' : 'text-warning'}
                  >
                    {t(`rules.rec.issue.${issue.code}`, { detail: issue.detail ?? '' })}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
      <div role="group" aria-label={t('rules.rec.add')} className="flex flex-wrap gap-2">
        {RECIPIENT_SPEC_TYPES.map((type: RecipientSpecType) => (
          <Button
            key={type}
            type="button"
            variant="outline"
            disabled={full}
            onClick={() => onChange([...value, newSpec(type, schema)])}
          >
            {t(`rules.rec.addType.${type}`)}
          </Button>
        ))}
      </div>
      {full ? (
        <p className="text-xs text-muted-foreground">
          {t('rules.rec.max', { n: MAX_RECIPIENT_SPECS })}
        </p>
      ) : null}
    </div>
  );
}

export interface ExclusionsProps {
  excludeActor: boolean;
  excludeUserIds: readonly string[];
  onExcludeActor: (next: boolean) => void;
  onExcludeUserIds: (next: string[]) => void;
}

/** Exclusiones: el actor que originó el evento y una lista fija de personas. */
export function Exclusions({
  excludeActor,
  excludeUserIds,
  onExcludeActor,
  onExcludeUserIds,
}: ExclusionsProps) {
  const t = useContentT();
  const id = useId();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Switch id={id} checked={excludeActor} onCheckedChange={onExcludeActor} />
        <Label htmlFor={id}>{t('rules.exclude.actor')}</Label>
      </div>
      <UserPicker
        label={t('rules.exclude.users')}
        selected={excludeUserIds}
        onChange={onExcludeUserIds}
      />
    </div>
  );
}
