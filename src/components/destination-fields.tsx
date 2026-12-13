import {
  Button,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import { useState } from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { usePreviewRecipients } from '../api/messaging-hooks';
import { TARGET_TYPES, type Selector } from '../api/messaging-types';
import { useContentT } from '../i18n/use-content-t';
import { FIELDS_BY_TYPE, type ContentFormValues } from '../lib/messaging-form';
import { problemDetail } from '../lib/problem';
import { CsvImport } from './csv-import';

type Form = UseFormReturn<ContentFormValues>;
/** Por encima de esto no se editan filas una a una (p. ej. venidas de un CSV grande). */
const EDITABLE_ROWS = 50;

function SelectorRows({ form }: { form: Form }) {
  const t = useContentT();
  const type = useWatch({ control: form.control, name: 'targetType' });
  const selectors = useWatch({ control: form.control, name: 'selectors' });
  if (type === 'ALL')
    return <p className="text-sm text-muted-foreground">{t('mx.target.allHelp')}</p>;
  const fields = FIELDS_BY_TYPE[type];
  const set = (next: Selector[]) =>
    form.setValue('selectors', next, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  if (selectors.length > EDITABLE_ROWS) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span>{t('mx.target.bulk', { n: selectors.length })}</span>
        <Button type="button" variant="ghost" onClick={() => set([])}>
          {t('mx.target.clear')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {selectors.map((selector, index) => (
        <div key={index} className="flex flex-wrap items-end gap-2">
          {fields.map((field) => (
            <label key={field} className="flex flex-col gap-1 text-xs">
              {t(`mx.target.fields.${field}`)} {index + 1}
              <Input
                value={selector[field] ?? ''}
                maxLength={128}
                onChange={(event) =>
                  set(
                    selectors.map((s, i) =>
                      i === index ? { ...s, [field]: event.target.value } : s,
                    ),
                  )
                }
              />
            </label>
          ))}
          <Button
            type="button"
            variant="ghost"
            aria-label={t('mx.target.removeRow', { n: index + 1 })}
            onClick={() => set(selectors.filter((_, i) => i !== index))}
          >
            {t('common.delete')}
          </Button>
        </div>
      ))}
      <div>
        <Button type="button" variant="outline" onClick={() => set([...selectors, {}])}>
          {t('mx.target.addRow')}
        </Button>
      </div>
      {form.formState.errors.selectors?.message ? (
        <p role="alert" className="text-sm text-destructive">
          {form.formState.errors.selectors.message}
        </p>
      ) : null}
    </div>
  );
}

function Reach({ form }: { form: Form }) {
  const t = useContentT();
  const preview = usePreviewRecipients();
  const [error, setError] = useState<string | undefined>();
  const run = async () => {
    setError(undefined);
    const v = form.getValues();
    try {
      await preview.mutateAsync({
        target: { type: v.targetType, selectors: v.targetType === 'ALL' ? [] : v.selectors },
        ...(v.permission.trim() ? { permission: v.permission.trim() } : {}),
      });
    } catch (failure) {
      setError(problemDetail(failure) ?? t('mx.target.reachError'));
    }
  };
  return (
    <div className="flex items-center gap-3 text-sm" aria-live="polite">
      <Button
        type="button"
        variant="outline"
        loading={preview.isPending}
        onClick={() => void run()}
      >
        {t('mx.target.reach')}
      </Button>
      {preview.data ? (
        <span>{t('mx.target.reachCount', { n: preview.data.recipients })}</span>
      ) : null}
      {error ? <span className="text-destructive">{error}</span> : null}
    </div>
  );
}

/** Destino jerárquico (ALL/TENANT/GROUP/UNIT/USER), selectores, CSV, permiso opcional y alcance estimado. */
export function DestinationFields({ form }: { form: Form }) {
  const t = useContentT();
  const type = useWatch({ control: form.control, name: 'targetType' });
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <legend className="px-1 text-sm font-semibold">{t('mx.target.legend')}</legend>
      <FormField
        control={form.control}
        name="targetType"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('mx.target.type')}</FormLabel>
            <Select
              value={field.value}
              onValueChange={(next) => {
                field.onChange(next);
                form.setValue('selectors', [], { shouldDirty: true });
              }}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {TARGET_TYPES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`mx.target.types.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      <SelectorRows form={form} />
      {type === 'ALL' ? null : (
        <CsvImport
          type={type}
          onApply={(selectors) => form.setValue('selectors', selectors, { shouldDirty: true })}
        />
      )}
      <FormField
        control={form.control}
        name="permission"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('mx.target.permission')}</FormLabel>
            <FormControl>
              <Input {...field} autoComplete="off" />
            </FormControl>
            <FormDescription>{t('mx.target.permissionHelp')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <Reach form={form} />
    </fieldset>
  );
}
