import { usePermission } from '@konnectere/auth-web';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  AlertDescription,
  Button,
  ConfirmDialog,
  ErrorState,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@konnectere/ui';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import { useCreateTemplate, useDeleteTemplate, useTemplate, useUpdateTemplate } from '../api/hooks';
import { CHANNELS, type Channel, type Template } from '../api/types';
import { TemplateHistoryTab } from '../components/template-history-tab';
import { TemplatePreviewTab } from '../components/template-preview-tab';
import { TemplateVariablesTab } from '../components/template-variables-tab';
import { useT } from '../i18n/i18n';
import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { collectVariables } from '../lib/placeholders';
import { problemDetail } from '../lib/problem';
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

const mono = 'min-h-48 font-mono text-xs';

interface TemplateEditorProps {
  template?: Template | undefined;
}

export function TemplateEditor({ template }: TemplateEditorProps) {
  const t = useT();
  const navigate = useNavigate();
  const canWrite = usePermission(PERM.templatesWrite);
  const isNew = template === undefined;
  const readOnly = !canWrite;
  const schema = useMemo(() => templateFormSchema(t), [t]);
  const form = useForm<TemplateFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(template),
    mode: 'onChange',
  });
  const create = useCreateTemplate();
  const update = useUpdateTemplate();
  const remove = useDeleteTemplate();
  // useWatch tipa los valores como parciales; el formulario siempre arranca con todos los campos (defaultValues).
  const values = useWatch({ control: form.control }) as TemplateFormValues;
  const { variables } = collectVariables({
    subject: values.subject,
    bodyHtml: values.bodyHtml,
    bodyText: values.bodyText,
  });
  const showHtml = values.channel === 'email';

  const content = (v: TemplateFormValues) => ({
    subject: v.channel === 'email' || v.subject.trim() !== '' ? v.subject : null,
    bodyHtml: v.channel === 'email' && v.bodyHtml.trim() !== '' ? v.bodyHtml : null,
    bodyText: v.bodyText,
    active: v.active,
  });

  const fail = (error: unknown) =>
    form.setError('root', { message: problemDetail(error) ?? t.common.unexpectedError });

  const onSave = form.handleSubmit(async (v) => {
    try {
      if (isNew) {
        const created = await create.mutateAsync({
          key: v.key,
          channel: v.channel as Channel,
          locale: v.locale,
          ...content(v),
        });
        toast.success(t.editor.created);
        void navigate(contentPaths.template(created.id), { replace: true });
      } else {
        await update.mutateAsync({ id: template.id, patch: content(v) });
        form.reset(v);
        toast.success(t.editor.saved);
      }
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
        ...content(v),
      });
      toast.success(t.editor.savedNewVersion(created.version));
      void navigate(contentPaths.template(created.id));
    } catch (error) {
      fail(error);
    }
  });

  const onDelete = async () => {
    if (!template) return;
    try {
      await remove.mutateAsync(template.id);
      toast.success(t.editor.deleted);
      void navigate(contentPaths.templates);
    } catch (error) {
      fail(error);
    }
  };

  const busy = create.isPending || update.isPending;
  const rootError = form.formState.errors.root?.message;

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={template ? t.editor.title(template.key, template.version) : t.editor.newTitle}
        breadcrumbs={[
          { label: t.templates.title, href: contentPaths.templates },
          { label: template ? template.key : t.editor.newTitle },
        ]}
        actions={
          canWrite && template ? (
            <ConfirmDialog
              trigger={
                <Button type="button" variant="destructive" size="sm">
                  {t.common.delete}
                </Button>
              }
              title={t.editor.deleteConfirmTitle}
              description={t.editor.deleteConfirmDescription}
              confirmLabel={t.common.delete}
              cancelLabel={t.common.cancel}
              tone="destructive"
              onConfirm={onDelete}
            />
          ) : undefined
        }
      />
      {readOnly ? (
        <Alert variant="info" role="note">
          <AlertDescription>{t.editor.readOnly}</AlertDescription>
        </Alert>
      ) : null}
      <Form {...form}>
        <form onSubmit={(event) => void onSave(event)} noValidate className="flex flex-col gap-4">
          <Tabs defaultValue="content">
            <TabsList>
              <TabsTrigger value="content">{t.editor.tabs.content}</TabsTrigger>
              <TabsTrigger value="variables">{t.editor.tabs.variables}</TabsTrigger>
              <TabsTrigger value="preview">{t.editor.tabs.preview}</TabsTrigger>
              {template ? <TabsTrigger value="history">{t.editor.tabs.history}</TabsTrigger> : null}
            </TabsList>

            <TabsContent value="content" className="flex flex-col gap-4 pt-4">
              <div className="grid gap-4 md:grid-cols-3">
                <FormField
                  control={form.control}
                  name="key"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t.editor.key}</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={!isNew} autoComplete="off" />
                      </FormControl>
                      <FormDescription>{t.editor.keyHelp}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="channel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t.editor.channel}</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange} disabled={!isNew}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CHANNELS.map((channel) => (
                            <SelectItem key={channel} value={channel}>
                              {t.channels[channel]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="locale"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t.editor.locale}</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={!isNew} autoComplete="off" />
                      </FormControl>
                      <FormDescription>{t.editor.localeHelp}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="subject"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.editor.subject}</FormLabel>
                    <FormControl>
                      <Input {...field} readOnly={readOnly} autoComplete="off" />
                    </FormControl>
                    <FormDescription>{t.editor.subjectHelp}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {showHtml ? (
                <FormField
                  control={form.control}
                  name="bodyHtml"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t.editor.bodyHtml}</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          readOnly={readOnly}
                          spellCheck={false}
                          className={mono}
                        />
                      </FormControl>
                      <FormDescription>{t.editor.bodyHtmlHelp}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
              <FormField
                control={form.control}
                name="bodyText"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.editor.bodyText}</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        readOnly={readOnly}
                        spellCheck={false}
                        className={mono}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="active"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-3">
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={readOnly}
                      />
                    </FormControl>
                    <FormLabel>{t.editor.active}</FormLabel>
                  </FormItem>
                )}
              />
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

          {rootError ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}

          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={busy}>
                {isNew ? t.editor.createTemplate : t.editor.saveChanges}
              </Button>
              {template ? (
                <Button
                  type="button"
                  variant="outline"
                  loading={busy}
                  onClick={(event) => void onSaveNewVersion(event)}
                >
                  {t.editor.saveNewVersion}
                </Button>
              ) : null}
            </div>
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
  const t = useT();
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
    return (
      <div className="p-6">
        <ErrorState
          description={t.editor.notFound}
          onRetry={() => void query.refetch()}
          retryLabel={t.common.retry}
        />
      </div>
    );
  }
  return <TemplateEditor key={query.data.id} template={query.data} />;
}
