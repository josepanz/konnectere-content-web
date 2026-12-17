import {
  Input,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@konnectere/ui';
import { useId, useRef } from 'react';
import type { ContextField } from '../../api/rules-types';
import { useContentT } from '../../i18n/use-content-t';
import { insertVariable, variableOptions } from '../../lib/rule-variables';

export interface VariableFieldProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  schema: readonly ContextField[];
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
  /** Texto de ayuda o error asociado (se enlaza con `aria-describedby`). */
  hint?: string | undefined;
  invalid?: boolean;
}

type Control = HTMLInputElement | HTMLTextAreaElement;

function VariableMenu({
  label,
  schema,
  onPick,
}: {
  label: string;
  schema: readonly ContextField[];
  onPick: (path: string) => void;
}) {
  const t = useContentT();
  const options = variableOptions(schema);
  return (
    <Select value="" onValueChange={onPick}>
      <SelectTrigger
        className="h-8 w-auto min-w-44 text-xs"
        aria-label={t('rules.var.insertFor', { field: label })}
      >
        <SelectValue placeholder={t('rules.var.insert')} />
      </SelectTrigger>
      <SelectContent>
        {(['builtin', 'context'] as const).map((group) => {
          const rows = options.filter((option) => option.group === group);
          return rows.length === 0 ? null : (
            <SelectGroup key={group}>
              <SelectLabel>{t(`rules.var.group.${group}`)}</SelectLabel>
              {rows.map((option) => (
                <SelectItem key={option.path} value={option.path}>
                  {option.group === 'context' ? `${option.label} · ${option.path}` : option.path}
                </SelectItem>
              ))}
            </SelectGroup>
          );
        })}
      </SelectContent>
    </Select>
  );
}

/** Campo de texto con un selector "Insertar variable" que escribe `{{ruta}}` en la posición del cursor. */
export function VariableField({
  label,
  value,
  onChange,
  schema,
  multiline = false,
  rows = 4,
  placeholder,
  maxLength,
  hint,
  invalid = false,
}: VariableFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const control = useRef<Control | null>(null);
  const selection = useRef<{ start: number; end: number } | null>(null);
  const remember = () => {
    const el = control.current;
    if (el) selection.current = { start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 };
  };
  const insert = (path: string) => {
    const at = selection.current ?? { start: value.length, end: value.length };
    const result = insertVariable(value, at.start, at.end, path);
    onChange(result.value);
    selection.current = { start: result.caret, end: result.caret };
    // El foco vuelve al campo con el cursor tras la variable (Radix lo devuelve al selector al cerrar).
    setTimeout(() => {
      control.current?.focus();
      control.current?.setSelectionRange(result.caret, result.caret);
    }, 0);
  };
  const common = {
    id,
    value,
    placeholder,
    maxLength,
    'aria-invalid': invalid || undefined,
    'aria-describedby': hint ? hintId : undefined,
    onChange: (event: { target: Control }) => {
      onChange(event.target.value);
      remember();
    },
    onSelect: remember,
    onBlur: remember,
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <VariableMenu label={label} schema={schema} onPick={insert} />
      </div>
      {multiline ? (
        <Textarea
          {...common}
          rows={rows}
          ref={(el) => {
            control.current = el;
          }}
        />
      ) : (
        <Input
          {...common}
          autoComplete="off"
          ref={(el) => {
            control.current = el;
          }}
        />
      )}
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
