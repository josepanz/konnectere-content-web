import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@konnectere/ui';
import type { EventDefinition } from '../../api/messaging-types';
import { useContentT } from '../../i18n/use-content-t';

export interface ContextSchemaSheetProps {
  event: EventDefinition | undefined;
  onOpenChange: (open: boolean) => void;
}

const show = (value: unknown): string => {
  if (value === undefined) return '—';
  return typeof value === 'string' ? value : JSON.stringify(value);
};

/** Campos de contexto que el productor declara para un evento (los que usan condiciones y variables). */
export function ContextSchemaSheet({ event, onOpenChange }: ContextSchemaSheetProps) {
  const t = useContentT();
  const schema = event?.contextSchema ?? [];
  return (
    <Sheet open={event !== undefined} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t('rules.events.contextTitle', { key: event?.key ?? '' })}</SheetTitle>
          <SheetDescription>{t('rules.events.contextDescription')}</SheetDescription>
        </SheetHeader>
        {schema.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t('rules.events.contextEmpty')}</p>
        ) : (
          <table
            className="m-4 text-sm"
            aria-label={t('rules.events.contextTitle', { key: event?.key ?? '' })}
          >
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pr-3">
                  {t('rules.events.fieldPath')}
                </th>
                <th scope="col" className="pr-3">
                  {t('rules.events.fieldType')}
                </th>
                <th scope="col" className="pr-3">
                  {t('rules.events.fieldLabel')}
                </th>
                <th scope="col">{t('rules.events.fieldSample')}</th>
              </tr>
            </thead>
            <tbody>
              {schema.map((field) => (
                <tr key={field.path} className="align-top">
                  <th scope="row" className="pr-3 text-left font-mono text-xs font-normal">
                    {field.path}
                  </th>
                  <td className="pr-3">{field.type}</td>
                  <td className="pr-3">{field.label}</td>
                  <td className="font-mono text-xs">{show(field.sample)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SheetContent>
    </Sheet>
  );
}
