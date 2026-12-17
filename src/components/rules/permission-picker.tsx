import { Button, Input, Label } from '@konnectere/ui';
import { useId, useState } from 'react';
import { useKnownPermissions } from '../../api/rules-hooks';
import { useContentT } from '../../i18n/use-content-t';
import { PERMISSION_FORMAT, addUnique, removeValue } from '../../lib/rule-recipients';
import { ChipList } from './chip-list';

export interface PermissionPickerProps {
  label: string;
  selected: readonly string[];
  onChange: (next: string[]) => void;
}

/** Permisos con autocompletar (los vistos en sesiones) y chips; el resultado es OR entre ellos. */
export function PermissionPicker({ label, selected, onChange }: PermissionPickerProps) {
  const t = useContentT();
  const id = useId();
  const listId = `${id}-list`;
  const errorId = `${id}-error`;
  const known = useKnownPermissions();
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const commit = () => {
    const value = text.trim();
    if (value === '') return;
    if (!PERMISSION_FORMAT.test(value)) {
      setError(true);
      return;
    }
    onChange(addUnique(selected, value));
    setText('');
    setError(false);
  };
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <ChipList
        label={t('rules.perms.selected', { n: selected.length })}
        values={selected}
        onRemove={(value) => onChange(removeValue(selected, value))}
      />
      <div className="flex gap-2">
        <Input
          id={id}
          list={listId}
          value={text}
          autoComplete="off"
          placeholder="crm:deals.write"
          aria-invalid={error || undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setText(event.target.value);
            setError(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            }
          }}
        />
        <datalist id={listId}>
          {(known.data ?? [])
            .filter((permission) => !selected.includes(permission))
            .map((permission) => (
              <option key={permission} value={permission} />
            ))}
        </datalist>
        <Button type="button" variant="outline" onClick={commit}>
          {t('rules.perms.add')}
        </Button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {t('rules.perms.format')}
        </p>
      ) : null}
    </div>
  );
}
