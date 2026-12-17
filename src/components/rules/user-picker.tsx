import { Button, Input, Label } from '@konnectere/ui';
import { useId, useState } from 'react';
import { useKnownUsers } from '../../api/rules-hooks';
import type { KnownUser } from '../../api/rules-types';
import { useContentT } from '../../i18n/use-content-t';
import { addUnique, removeValue } from '../../lib/rule-recipients';
import { useDebouncedValue } from '../../lib/use-cursor-pager';
import { ChipList } from './chip-list';

export interface UserPickerProps {
  label: string;
  selected: readonly string[];
  onChange: (next: string[]) => void;
}

const userLabel = (user: KnownUser): string => user.username || user.userId;

/** Buscador de usuarios conocidos (por id, correo o nombre) con chips; admite ids manuales de usuarios aún desconocidos. */
export function UserPicker({ label, selected, onChange }: UserPickerProps) {
  const t = useContentT();
  const id = useId();
  const [text, setText] = useState('');
  // Nombres vistos en búsquedas anteriores para que el chip muestre algo más que el id.
  const [names, setNames] = useState<Record<string, string>>({});
  const query = text.trim();
  const found = useKnownUsers(useDebouncedValue(query));
  const results = (found.data ?? []).filter((user) => !selected.includes(user.userId));
  const exact = (found.data ?? []).some((user) => user.userId === query);
  const add = (userId: string, user?: KnownUser) => {
    onChange(addUnique(selected, userId));
    if (user) setNames((prev) => ({ ...prev, [user.userId]: userLabel(user) }));
    setText('');
  };
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <ChipList
        label={t('rules.users.selected', { n: selected.length })}
        values={selected}
        render={(value) => names[value] ?? value}
        onRemove={(value) => onChange(removeValue(selected, value))}
      />
      <Input
        id={id}
        value={text}
        placeholder={t('rules.users.searchPlaceholder')}
        autoComplete="off"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (query !== '') add(query);
          }
        }}
      />
      <div aria-live="polite" className="flex flex-col gap-1 text-sm">
        {query.length >= 2 && found.isFetching ? (
          <span className="text-muted-foreground">{t('common.loading')}</span>
        ) : null}
        {found.isError ? <span className="text-destructive">{t('rules.users.error')}</span> : null}
        {query.length >= 2 && !found.isFetching && results.length === 0 && !found.isError ? (
          <span className="text-muted-foreground">{t('rules.users.noResults')}</span>
        ) : null}
        {results.length > 0 ? (
          <ul className="flex flex-col gap-1" aria-label={t('rules.users.results')}>
            {results.map((user) => (
              <li key={user.userId}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-start py-1 text-left"
                  onClick={() => add(user.userId, user)}
                >
                  <span className="font-medium">{userLabel(user)}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {[user.userId, user.tenantId, user.unitId].filter(Boolean).join(' · ')}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {query !== '' && !exact ? (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => add(query)}>
              {t('rules.users.useAsId', { value: query })}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
