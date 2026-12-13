import {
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
  Textarea,
} from '@konnectere/ui';
import type { UseFormReturn } from 'react-hook-form';
import { SEVERITIES } from '../api/types';
import { useContentT } from '../i18n/use-content-t';
import type { ContentFormValues } from '../lib/messaging-form';

type Form = UseFormReturn<ContentFormValues>;
type TextName = 'title' | 'category' | 'link' | 'actionLabel' | 'actionUrl';

function TextField({
  form,
  name,
  label,
  help,
  max,
}: {
  form: Form;
  name: TextName;
  label: string;
  help?: string;
  max: number;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...field} maxLength={max} autoComplete="off" />
          </FormControl>
          {help ? <FormDescription>{help}</FormDescription> : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Título, cuerpo, severidad, categoría (broadcast), enlace y botón de acción. */
export function BasicFields({ form, kind }: { form: Form; kind: 'broadcast' | 'announcement' }) {
  const t = useContentT();
  return (
    <>
      <TextField form={form} name="title" label={t('mx.form.title')} max={200} />
      <FormField
        control={form.control}
        name="body"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('mx.form.body')}</FormLabel>
            <FormControl>
              <Textarea {...field} maxLength={5000} className="min-h-28" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="severity"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('mx.form.severity')}</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {SEVERITIES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`severities.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        {kind === 'broadcast' ? (
          <TextField
            form={form}
            name="category"
            label={t('mx.form.category')}
            max={64}
            help={t('mx.form.categoryHelp')}
          />
        ) : null}
      </div>
      <TextField
        form={form}
        name="link"
        label={t('mx.form.link')}
        help={t('mx.form.linkHelp')}
        max={2000}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="actionLabel" label={t('mx.form.actionLabel')} max={40} />
        <TextField
          form={form}
          name="actionUrl"
          label={t('mx.form.actionUrl')}
          help={t('mx.form.actionUrlHelp')}
          max={2000}
        />
      </div>
    </>
  );
}

function DateField({
  form,
  name,
  label,
  help,
}: {
  form: Form;
  name: 'publishAt' | 'expireAt';
  label: string;
  help: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...field} type="datetime-local" />
          </FormControl>
          <FormDescription>{help}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function NumberField({
  form,
  name,
  label,
  help,
  min,
  max,
}: {
  form: Form;
  name: 'priority' | 'dailyCap';
  label: string;
  help: string;
  min: number;
  max: number;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              min={min}
              max={max}
              value={field.value}
              onChange={(event) => field.onChange(event.target.valueAsNumber)}
            />
          </FormControl>
          <FormDescription>{help}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Publicación diferida y vencimiento; en anuncios además prioridad y tope diario. */
export function ScheduleFields({ form, kind }: { form: Form; kind: 'broadcast' | 'announcement' }) {
  const t = useContentT();
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <legend className="px-1 text-sm font-semibold">{t('mx.form.scheduleLegend')}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <DateField
          form={form}
          name="publishAt"
          label={t('mx.form.publishAt')}
          help={kind === 'broadcast' ? t('mx.form.publishAtHelp') : t('mx.form.publishAtOptional')}
        />
        <DateField
          form={form}
          name="expireAt"
          label={t('mx.form.expireAt')}
          help={t('mx.form.expireAtHelp')}
        />
      </div>
      {kind === 'announcement' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            form={form}
            name="priority"
            label={t('mx.ann.priority')}
            help={t('mx.ann.priorityHelp')}
            min={0}
            max={100}
          />
          <NumberField
            form={form}
            name="dailyCap"
            label={t('mx.ann.dailyCap')}
            help={t('mx.ann.dailyCapHelp')}
            min={1}
            max={5}
          />
        </div>
      ) : null}
    </fieldset>
  );
}
