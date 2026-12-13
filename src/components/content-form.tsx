import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AlertDescription, AlertTitle, Button, Form } from '@konnectere/ui';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { useContentT } from '../i18n/use-content-t';
import { contentFormSchema, type ContentFormValues } from '../lib/messaging-form';
import { BasicFields, ScheduleFields } from './content-form-fields';
import { DestinationFields } from './destination-fields';
import { ImageUpload } from './image-upload';
import { NotificationPreview } from './notification-preview';

interface ContentFormProps {
  kind: 'broadcast' | 'announcement';
  defaults: ContentFormValues;
  submitLabel: string;
  submitting: boolean;
  /** Mensaje de error del último intento (409, 428, 400...). */
  error?: string | undefined;
  onSubmit: (values: ContentFormValues) => void;
  cancelTo: string;
  existingImageUrl?: string | undefined;
}

/** Formulario compartido de broadcast y anuncio: contenido, destino, programación, imagen y vista previa. */
export function ContentForm(props: ContentFormProps) {
  const t = useContentT();
  const schema = useMemo(() => contentFormSchema(t, props.kind), [t, props.kind]);
  const form = useForm<ContentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: props.defaults,
  });
  const watched = useWatch({ control: form.control });
  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(props.onSubmit)(event)}
        className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
      >
        <div className="flex max-w-3xl flex-col gap-4">
          <BasicFields form={form} kind={props.kind} />
          <DestinationFields form={form} />
          <ScheduleFields form={form} kind={props.kind} />
          <ImageUpload
            value={watched.imageKey ?? ''}
            existingPreview={props.existingImageUrl}
            onChange={(key) => form.setValue('imageKey', key, { shouldDirty: true })}
          />
          {props.error ? (
            <Alert variant="destructive" role="alert">
              <AlertTitle>{t('mx.form.saveError')}</AlertTitle>
              <AlertDescription>{props.error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" loading={props.submitting}>
              {props.submitLabel}
            </Button>
            <Button asChild variant="ghost">
              <Link to={props.cancelTo}>{t('common.cancel')}</Link>
            </Button>
          </div>
        </div>
        <NotificationPreview
          title={watched.title ?? ''}
          body={watched.body ?? ''}
          severity={watched.severity ?? 'info'}
          actionLabel={watched.actionLabel}
          actionUrl={watched.actionUrl}
          imageUrl={props.existingImageUrl}
        />
      </form>
    </Form>
  );
}
