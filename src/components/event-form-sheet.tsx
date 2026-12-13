import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  AlertDescription,
  Button,
  Form,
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Switch,
  Textarea,
  toast,
} from '@konnectere/ui';
import { useMemo, useState } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { useCreateEvent, useUpdateEvent } from '../api/messaging-hooks';
import type { EventDefinition } from '../api/messaging-types';
import { CHANNELS, SEVERITIES, type Channel } from '../api/types';
import { useContentT } from '../i18n/use-content-t';
import type { TFunction } from '@konnectere/ui';
import { isConflict, saveErrorMessage } from '../lib/save-error';

const eventSchema = (t: TFunction) =>
  z.object({
    key: z.string().regex(/^[a-z0-9][a-z0-9.-]{0,99}$/, t('mx.ev.keyFormat')),
    name: z.string().trim().min(1, t('common.required')).max(100),
    description: z.string().max(500),
    category: z.string().trim().min(1, t('common.required')).max(64),
    severity: z.enum(['info', 'success', 'warning', 'error']),
    mandatory: z.boolean(),
    active: z.boolean(),
    defaultChannels: z
      .array(z.enum(['email', 'sms', 'push', 'inbox']))
      .min(1, t('mx.ev.needChannel')),
    templates: z.object({
      email: z.string().max(100),
      sms: z.string().max(100),
      push: z.string().max(100),
      inbox: z.string().max(100),
    }),
  });
type EventValues = z.infer<ReturnType<typeof eventSchema>>;
const TEMPLATE_KEY = /^[a-z0-9][a-z0-9-]{0,99}$/;

const blank: EventValues = {
  key: '',
  name: '',
  description: '',
  category: 'system',
  severity: 'info',
  mandatory: false,
  active: true,
  defaultChannels: ['inbox'],
  templates: { email: '', sms: '', push: '', inbox: '' },
};

const fromEvent = (e: EventDefinition): EventValues => ({
  key: e.key,
  name: e.name,
  description: e.description,
  category: e.category,
  severity: e.severity,
  mandatory: e.mandatory,
  active: e.active,
  defaultChannels: e.defaultChannels,
  templates: {
    email: e.templates.email ?? '',
    sms: e.templates.sms ?? '',
    push: e.templates.push ?? '',
    inbox: e.templates.inbox ?? '',
  },
});

function templatesOf(values: EventValues): Partial<Record<Channel, string>> {
  const out: Partial<Record<Channel, string>> = {};
  for (const channel of values.defaultChannels) {
    const key = values.templates[channel].trim();
    if (key) out[channel] = key;
  }
  return out;
}

function ChannelFields({ form }: { form: UseFormReturn<EventValues> }) {
  const t = useContentT();
  const selected = useWatch({ control: form.control, name: 'defaultChannels' });
  const toggle = (channel: Channel, on: boolean) =>
    form.setValue(
      'defaultChannels',
      on ? [...selected, channel] : selected.filter((c) => c !== channel),
      { shouldDirty: true, shouldValidate: true },
    );
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{t('mx.ev.channels')}</legend>
      {CHANNELS.map((channel) => (
        <div key={channel} className="flex flex-wrap items-center gap-3">
          <label className="flex w-32 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(channel)}
              onChange={(e) => toggle(channel, e.target.checked)}
            />
            {t(`channels.${channel}`)}
          </label>
          {selected.includes(channel) ? (
            <FormField
              control={form.control}
              name={`templates.${channel}`}
              render={({ field }) => (
                <FormItem className="flex-1">
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={t('mx.ev.templatePlaceholder')}
                      aria-label={`${t('mx.ev.template')} ${t(`channels.${channel}`)}`}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          ) : null}
        </div>
      ))}
      {form.formState.errors.defaultChannels?.message ? (
        <p role="alert" className="text-sm text-destructive">
          {form.formState.errors.defaultChannels.message}
        </p>
      ) : null}
    </fieldset>
  );
}

function TextFields({ form, editing }: { form: UseFormReturn<EventValues>; editing: boolean }) {
  const t = useContentT();
  const text = (
    name: 'key' | 'name' | 'category',
    label: string,
    disabled = false,
    help?: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...field} disabled={disabled} autoComplete="off" />
          </FormControl>
          {help ? <FormDescription>{help}</FormDescription> : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
  return (
    <>
      {text('key', t('mx.ev.key'), editing, t('mx.ev.keyHelp'))}
      {text('name', t('mx.ev.name'))}
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('mx.ev.descriptionLabel')}</FormLabel>
            <FormControl>
              <Textarea {...field} maxLength={500} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {text('category', t('mx.ev.category'))}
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
          </FormItem>
        )}
      />
    </>
  );
}

function Flags({ form, locked }: { form: UseFormReturn<EventValues>; locked: boolean }) {
  const t = useContentT();
  const flag = (name: 'mandatory' | 'active', label: string, help: string, disabled = false) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <div className="flex items-center gap-3">
            <FormControl>
              <Switch checked={field.value} disabled={disabled} onCheckedChange={field.onChange} />
            </FormControl>
            <FormLabel>{label}</FormLabel>
          </div>
          <FormDescription>{help}</FormDescription>
        </FormItem>
      )}
    />
  );
  return (
    <>
      {flag('mandatory', t('mx.ev.mandatory'), t('mx.ev.mandatoryHelp'), locked)}
      {flag('active', t('mx.common.active'), t('mx.ev.activeHelp'))}
    </>
  );
}

interface EventFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Evento a editar; sin él, alta. */
  event?: EventDefinition | undefined;
}

function EventFormBody({
  event,
  onDone,
}: {
  event?: EventDefinition | undefined;
  onDone: () => void;
}) {
  const t = useContentT();
  const schema = useMemo(() => eventSchema(t), [t]);
  const form = useForm<EventValues>({
    resolver: zodResolver(schema),
    defaultValues: event ? fromEvent(event) : blank,
  });
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const [error, setError] = useState<string | undefined>();

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const bad = CHANNELS.find(
      (c) =>
        values.defaultChannels.includes(c) &&
        values.templates[c].trim() &&
        !TEMPLATE_KEY.test(values.templates[c].trim()),
    );
    if (bad) return form.setError(`templates.${bad}`, { message: t('mx.ev.templateFormat') });
    const common = {
      name: values.name.trim(),
      description: values.description,
      category: values.category.trim(),
      severity: values.severity,
      mandatory: values.mandatory,
      active: values.active,
      defaultChannels: values.defaultChannels,
      templates: templatesOf(values),
    };
    try {
      if (event)
        await update.mutateAsync({ id: event.id, patch: { ...common, version: event.version } });
      else await create.mutateAsync({ key: values.key, ...common });
      toast.success(event ? t('mx.ev.updated') : t('mx.ev.created'));
      onDone();
    } catch (failure) {
      setError(saveErrorMessage(failure, t));
      if (isConflict(failure)) onDone();
    }
  });

  return (
    <Form {...form}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4 p-4">
        <TextFields form={form} editing={Boolean(event)} />
        <Flags form={form} locked={Boolean(event?.system)} />
        <ChannelFields form={form} />
        {error ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <SheetFooter>
          <Button type="submit" loading={create.isPending || update.isPending}>
            {t('common.save')}
          </Button>
        </SheetFooter>
      </form>
    </Form>
  );
}

export function EventFormSheet({ open, onOpenChange, event }: EventFormSheetProps) {
  const t = useContentT();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{event ? t('mx.ev.editTitle') : t('mx.ev.newTitle')}</SheetTitle>
          <SheetDescription>{t('mx.ev.description')}</SheetDescription>
        </SheetHeader>
        <EventFormBody key={event?.id ?? 'new'} event={event} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}
