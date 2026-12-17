import {
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@konnectere/ui';
import { useId } from 'react';
import type { EventDefinition } from '../../api/messaging-types';
import type { RuleThrottle, ThrottleKey } from '../../api/rules-types';
import { SEVERITIES, type Severity } from '../../api/types';
import { useContentT } from '../../i18n/use-content-t';
import { THROTTLE_MAX_SECONDS, type RuleDraft } from '../../lib/rule-draft';
import { FilterSelect } from '../filter-select';

export interface BasicsProps {
  draft: RuleDraft;
  events: readonly EventDefinition[];
  onChange: (patch: Partial<RuleDraft>) => void;
  nameInvalid: boolean;
  eventInvalid: boolean;
}

function RuleExtras({
  draft,
  onChange,
}: {
  draft: RuleDraft;
  onChange: (patch: Partial<RuleDraft>) => void;
}) {
  const t = useContentT();
  const id = useId();
  return (
    <>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor={`${id}-desc`}>{t('rules.editor.description')}</Label>
        <Textarea
          id={`${id}-desc`}
          rows={2}
          maxLength={500}
          value={draft.description ?? ''}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-priority`}>{t('rules.editor.priority')}</Label>
        <Input
          id={`${id}-priority`}
          type="number"
          min={0}
          max={100000}
          value={Number.isNaN(draft.priority) ? '' : draft.priority}
          onChange={(event) => onChange({ priority: event.target.valueAsNumber })}
        />
        <p className="text-xs text-muted-foreground">{t('rules.editor.priorityHelp')}</p>
      </div>
      <div className="flex items-center gap-3 self-end pb-2">
        <Switch
          id={`${id}-active`}
          checked={draft.active}
          onCheckedChange={(active) => onChange({ active })}
        />
        <Label htmlFor={`${id}-active`}>{t('rules.editor.active')}</Label>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-category`}>{t('rules.editor.category')}</Label>
        <Input
          id={`${id}-category`}
          value={draft.category ?? ''}
          maxLength={64}
          autoComplete="off"
          onChange={(event) => onChange({ category: event.target.value })}
        />
      </div>
      <FilterSelect<Severity>
        label={t('rules.editor.severity')}
        allLabel={t('rules.editor.severityEvent')}
        value={draft.severity ?? undefined}
        options={SEVERITIES.map((value) => ({ value, label: t(`severities.${value}`) }))}
        onChange={(severity) => onChange({ severity: severity ?? null })}
      />
    </>
  );
}

/** Identidad de la regla: nombre, evento, prioridad, estado y metadatos opcionales. */
export function RuleBasics({ draft, events, onChange, nameInvalid, eventInvalid }: BasicsProps) {
  const t = useContentT();
  const id = useId();
  const selected = events.find((event) => event.key === draft.eventKey);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>{t('rules.editor.name')}</Label>
        <Input
          id={`${id}-name`}
          value={draft.name}
          maxLength={120}
          autoComplete="off"
          aria-invalid={nameInvalid || undefined}
          onChange={(event) => onChange({ name: event.target.value })}
        />
        {nameInvalid ? (
          <p role="alert" className="text-xs text-destructive">
            {t('common.required')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-event`}>{t('rules.editor.event')}</Label>
        <Select
          value={draft.eventKey === '' ? undefined : draft.eventKey}
          onValueChange={(eventKey) => onChange({ eventKey })}
        >
          <SelectTrigger id={`${id}-event`} aria-invalid={eventInvalid || undefined}>
            <SelectValue placeholder={t('rules.editor.eventChoose')} />
          </SelectTrigger>
          <SelectContent>
            {events.map((event) => (
              <SelectItem key={event.key} value={event.key}>
                {event.name} · {event.key}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {eventInvalid ? (
          <p role="alert" className="text-xs text-destructive">
            {t('common.required')}
          </p>
        ) : selected ? (
          <p className="text-xs text-muted-foreground">
            {selected.description ||
              t('rules.editor.eventSource', {
                source: selected.source ?? t('rules.events.systemSource'),
              })}
          </p>
        ) : null}
      </div>
      <RuleExtras draft={draft} onChange={onChange} />
    </div>
  );
}

export interface ThrottleProps {
  value: RuleThrottle | null;
  onChange: (next: RuleThrottle | null) => void;
  invalid: boolean;
}

const KEYS: readonly ThrottleKey[] = ['recipient', 'recipient+resource'];

/** Límite de repetición: no avisar dos veces lo mismo al mismo destinatario dentro de una ventana. */
export function ThrottleEditor({ value, onChange, invalid }: ThrottleProps) {
  const t = useContentT();
  const id = useId();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Switch
          id={`${id}-on`}
          checked={value !== null}
          onCheckedChange={(on) => onChange(on ? { windowSeconds: 3600, key: 'recipient' } : null)}
        />
        <Label htmlFor={`${id}-on`}>{t('rules.throttle.enable')}</Label>
      </div>
      {value ? (
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-window`}>{t('rules.throttle.window')}</Label>
            <Input
              id={`${id}-window`}
              type="number"
              min={1}
              max={THROTTLE_MAX_SECONDS}
              className="w-40"
              value={Number.isNaN(value.windowSeconds) ? '' : value.windowSeconds}
              aria-invalid={invalid || undefined}
              onChange={(event) =>
                onChange({ ...value, windowSeconds: event.target.valueAsNumber })
              }
            />
            {invalid ? (
              <p role="alert" className="text-xs text-destructive">
                {t('rules.throttle.invalid', { max: THROTTLE_MAX_SECONDS })}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-key`}>{t('rules.throttle.key')}</Label>
            <Select
              value={value.key}
              onValueChange={(key) => onChange({ ...value, key: key as ThrottleKey })}
            >
              <SelectTrigger id={`${id}-key`} className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {t(`rules.throttle.keys.${key}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{t('rules.throttle.off')}</p>
      )}
    </div>
  );
}
