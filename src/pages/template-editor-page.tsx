import { usePermission } from '@konnectere/auth-web';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  AlertDescription,
  Button,
  ConfirmDialog,
  ErrorState,
  Form,
  PageHeader,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@konnectere/ui';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import { useCreateTemplate, useDeleteTemplate, useTemplate, useUpdateTemplate } from '../api/hooks';
import { type Channel, type Template } from '../api/types';
import { ContentFields, IdentityFields } from '../components/template-content-fields';
import { TemplateHistoryTab } from '../components/template-history-tab';
import { TemplatePreviewTab } from '../components/template-preview-tab';
import { TemplateVariablesTab } from '../components/template-variables-tab';
import { useContentT } from '../i18n/use-content-t';
import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { collectVariables } from '../lib/placeholders';
import { problemDetail, problemStatus } from '../lib/problem';
import { templateFormSchema, type TemplateFormValues } from '../lib/template-schema';

function toFormValues(template: Template | undefined): TemplateFormValues {
  return {
    key: template?.key ?? '',
    channel: template?.channel ?? 'email',
    locale: template?.locale ?? 'es',
    subject: template?.subject ?? '',
    bodyHtml: template?.bodyHtml ?? '',
    bodyText: template?.bodyText ?? '',
    active: template?.active ?? true,
  };
}

const contentOf = (v: TemplateFormValues) => ({
  subject: v.channel === 'email' || v.subject.trim() !== '' ? v.subject : null,
  bodyHtml: v.channel === 'email' && v.bodyHtml.trim() !== '' ? v.bodyHtml : null,
  bodyText: v.bodyText,
  active: v.active,
});

/** Formulario y acciones (guardar, nueva versión, borrar) del editor de plantillas. */
function useTemplateEditor(template: Template | undefined) {
  const t = useContentT();
  const navigate = useNavigate();
  const isNew = template === undefined;
  const schema = useMemo(() => templateFormSchema(t), [t]);
  const form = useForm<TemplateFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(template),
    mode: 'onChange',
  });
  const create = useCreateTemplate();
  const update = useUpdateTemplate();
  const remove = useDeleteTemplate();

  const fail = (error: unknown) =>
    form.setError('root', { message: problemDetail(error) ?? t('common.unexpectedError') });

  const onSave = form.handleSubmit(async (v) => {
    try {
      if (template) {
        await update.mutateAsync({ id: template.id, patch: contentOf(v) });
        form.reset(v);
        toast.success(t('editor.saved'));
        return;
      }
      const created = await create.mutateAsync({
        key: v.key,
        channel: v.channel as Channel,
        locale: v.locale,
        ...contentOf(v),
      });
      toast.success(t('editor.created'));
      void navigate(contentPaths.template(created.id), { replace: true });
    } catch (error) {
      fail(error);
    }
  });

  const onSaveNewVersion = form.handleSubmit(async (v) => {
    if (!template) return;
    try {
      const created = await create.mutateAsync({
        key: template.key,
        channel: template.channel,
        locale: template.locale,
        ...contentOf(v),
      });
      toast.success(t('editor.savedNewVersion', { version: created.version }));
      void navigate(contentPaths.template(created.id));
    } catch (error) {
      fail(error);
    }
  });

  const onDelete = async () => {
    if (!template) return;
    try {
      await remove.mutateAsync(template.id);
      toast.success(t('editor.deleted'));
      void navigate(contentPaths.templates);
    } catch (error) {
      fail(error);
    }
  };

  return {
    form,
    isNew,
    onSave,
    onSaveNewVersion,
    onDelete,
    busy: create.isPending || update.isPending,
  };
}

function DeleteTemplateAction({ onConfirm }: { onConfirm: () => Promise<void> }) {
  const t = useContentT();
  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="destructive" size="sm">
          {t('common.delete')}
        </Button>
      }
      title={t('editor.deleteConfirmTitle')}
      description={t('editor.deleteConfirmDescription')}
      confirmLabel={t('common.delete')}
      cancelLabel={t('common.cancel')}
      tone="destructive"
      onConfirm={onConfirm}
    />
  );
}

function RootError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

interface EditorActionsProps {
  isNew: boolean;
  busy: boolean;
  /** Presente sólo al editar una plantilla existente. */
  onSaveNewVersion: ((event?: React.BaseSyntheticEvent) => Promise<void>) | undefined;
}

function EditorActions({ isNew, busy, onSaveNewVersion }: EditorActionsProps) {
  const t = useContentT();
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" loading={busy}>
        {isNew ? t('editor.createTemplate') : t('editor.saveChanges')}
      </Button>
      {onSaveNewVersion ? (
        <Button
          type="button"
          variant="outline"
          loading={busy}
          onClick={(event) => void onSaveNewVersion(event)}
        >
          {t('editor.saveNewVersion')}
        </Button>
      ) : null}
    </div>
  );
}

interface TemplateEditorProps {
  template?: Template | undefined;
}

function EditorTabsList({ hasHistory }: { hasHistory: boolean }) {
  const t = useContentT();
  return (
    <TabsList>
      <TabsTrigger value="content">{t('editor.tabs.content')}</TabsTrigger>
      <TabsTrigger value="variables">{t('editor.tabs.variables')}</TabsTrigger>
      <TabsTrigger value="preview">{t('editor.tabs.preview')}</TabsTrigger>
      {hasHistory ? <TabsTrigger value="history">{t('editor.tabs.history')}</TabsTrigger> : null}
    </TabsList>
  );
}

export function TemplateEditor({ template }: TemplateEditorProps) {
  const t = useContentT();
  const canWrite = usePermission(PERM.templatesWrite);
  const readOnly = !canWrite;
  const { form, isNew, onSave, onSaveNewVersion, onDelete, busy } = useTemplateEditor(template);
  // useWatch tipa los valores como parciales; el formulario siempre arranca con todos los campos (defaultValues).
  const values = useWatch({ control: form.control }) as TemplateFormValues;
  const { variables } = collectVariables({
    subject: values.subject,
    bodyHtml: values.bodyHtml,
    bodyText: values.bodyText,
  });
  const showHtml = values.channel === 'email';
  const rootError = form.formState.errors.root?.message;

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={
          template
            ? t('editor.title', { key: template.key, version: template.version })
            : t('editor.newTitle')
        }
        breadcrumbs={[
          { label: t('templates.title'), href: contentPaths.templates },
          { label: template ? template.key : t('editor.newTitle') },
        ]}
        actions={canWrite && template ? <DeleteTemplateAction onConfirm={onDelete} /> : undefined}
      />
      {readOnly ? (
        <Alert variant="info" role="note">
          <AlertDescription>{t('editor.readOnly')}</AlertDescription>
        </Alert>
      ) : null}
      <Form {...form}>
        <form onSubmit={(event) => void onSave(event)} noValidate className="flex flex-col gap-4">
          <Tabs defaultValue="content">
            <EditorTabsList hasHistory={Boolean(template)} />

            <TabsContent value="content" className="flex flex-col gap-4 pt-4">
              <IdentityFields form={form} isNew={isNew} />
              <ContentFields form={form} readOnly={readOnly} showHtml={showHtml} />
            </TabsContent>

            <TabsContent value="variables" className="pt-4">
              <TemplateVariablesTab
                subject={values.subject}
                bodyHtml={showHtml ? values.bodyHtml : ''}
                bodyText={values.bodyText}
              />
            </TabsContent>

            <TabsContent value="preview" className="pt-4">
              <TemplatePreviewTab
                channel={values.channel as Channel}
                locale={values.locale}
                subject={values.subject}
                bodyHtml={showHtml ? values.bodyHtml : ''}
                bodyText={values.bodyText}
                variableKeys={variables.map((v) => v.key)}
              />
            </TabsContent>
            {template ? (
              <TabsContent value="history" className="pt-4">
                <TemplateHistoryTab template={template} />
              </TabsContent>
            ) : null}
          </Tabs>

          <RootError message={rootError} />

          {canWrite ? (
            <EditorActions
              isNew={isNew}
              busy={busy}
              onSaveNewVersion={template ? onSaveNewVersion : undefined}
            />
          ) : null}
        </form>
      </Form>
    </div>
  );
}

/** `templates/new`: formulario vacío (requiere `content:templates.write`, lo valida la ruta). */
export function NewTemplatePage() {
  return <TemplateEditor />;
}

/** `templates/:id`: carga la versión y monta el editor. */
export function TemplateEditorPage() {
  const t = useContentT();
  const { id } = useParams();
  const query = useTemplate(id);
  if (query.isLoading) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }
  if (query.isError || !query.data) {
    const status = problemStatus(query.error);
    // Sólo un 404 significa "no existe"; 403 y el resto (5xx, red) se informan como lo que son.
    const message =
      status === 404
        ? { description: t('editor.notFound') }
        : status === 403
          ? { title: t('common.forbiddenTitle'), description: t('common.forbiddenDescription') }
          : { description: t('common.loadError') };
    return (
      <div className="p-6">
        <ErrorState
          {...message}
          {...(status === 404 || status === 403
            ? {}
            : { onRetry: () => void query.refetch(), retryLabel: t('common.retry') })}
        />
      </div>
    );
  }
  return <TemplateEditor key={query.data.id} template={query.data} />;
}
