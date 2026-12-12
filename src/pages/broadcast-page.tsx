import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  ConfirmDialog,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  PageHeader,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@konnectere/ui';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { useBroadcast } from '../api/hooks';
import { SEVERITIES, type BroadcastResult } from '../api/types';
import { StatusBadge } from '../components/badges';
import { useT } from '../i18n/i18n';
import {
  broadcastFormSchema,
  parseUserIds,
  toBroadcastInput,
  type BroadcastFormValues,
} from '../lib/broadcast-schema';
import { contentPaths } from '../lib/paths';
import { problemDetail } from '../lib/problem';

const DEFAULTS: BroadcastFormValues = {
  title: '',
  body: '',
  severity: 'info',
  category: '',
  link: '',
  targetKind: 'permission',
  permission: '',
  userIds: '',
  audit: false,
};

function ResultSummary({ result, onReset }: { result: BroadcastResult; onReset: () => void }) {
  const t = useT();
  return (
    <section
      aria-labelledby="broadcast-result"
      className="flex flex-col gap-4 rounded-lg border border-border p-4"
    >
      <h2 id="broadcast-result" className="text-lg font-semibold">
        {t.broadcast.result.title}
      </h2>
      <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{t.broadcast.result.status}</dt>
        <dd>
          <StatusBadge status={result.status} />
        </dd>
        {typeof result.recipients === 'number' ? (
          <>
            <dt className="text-muted-foreground">{t.broadcast.result.recipients}</dt>
            <dd>{t.broadcast.result.recipientsCount(result.recipients)}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">{t.broadcast.result.id}</dt>
        <dd className="break-all">{result.id}</dd>
        <dt className="text-muted-foreground">{t.broadcast.result.provider}</dt>
        <dd>{result.provider ?? '—'}</dd>
        {result.replayed ? (
          <>
            <dt className="text-muted-foreground">{t.broadcast.result.replayed}</dt>
            <dd>{t.common.yes}</dd>
          </>
        ) : null}
        {result.error ? (
          <>
            <dt className="text-muted-foreground">{t.broadcast.result.error}</dt>
            <dd className="text-destructive">{result.error}</dd>
          </>
        ) : null}
      </dl>
      <div className="flex gap-2">
        <Button asChild variant="outline">
          <Link to={contentPaths.messages}>{t.broadcast.result.viewLedger}</Link>
        </Button>
        <Button type="button" onClick={onReset}>
          {t.broadcast.result.newOne}
        </Button>
      </div>
    </section>
  );
}

export function BroadcastPage() {
  const t = useT();
  const schema = useMemo(() => broadcastFormSchema(t), [t]);
  const form = useForm<BroadcastFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });
  const broadcast = useBroadcast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState<BroadcastFormValues | undefined>();
  const [result, setResult] = useState<BroadcastResult | undefined>();
  const targetKind = useWatch({ control: form.control, name: 'targetKind' });

  // 1) Valida; 2) abre la confirmación; 3) recién al confirmar se envía.
  const onReview = form.handleSubmit((values) => {
    setPending(values);
    setConfirmOpen(true);
  });

  const send = async () => {
    if (!pending) return;
    try {
      const outcome = await broadcast.mutateAsync(toBroadcastInput(pending));
      setResult(outcome);
    } catch (error) {
      form.setError('root', { message: problemDetail(error) ?? t.broadcast.error });
    }
  };

  if (result) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <PageHeader title={t.broadcast.title} description={t.broadcast.description} />
        <ResultSummary
          result={result}
          onReset={() => {
            setResult(undefined);
            setPending(undefined);
            form.reset(DEFAULTS);
          }}
        />
      </div>
    );
  }

  const rootError = form.formState.errors.root?.message;
  const confirmDescription = pending
    ? pending.targetKind === 'permission'
      ? t.broadcast.confirm.toPermission(pending.permission)
      : t.broadcast.confirm.toUsers(parseUserIds(pending.userIds).length)
    : undefined;

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t.broadcast.title} description={t.broadcast.description} />
      <Form {...form}>
        <form
          onSubmit={(event) => void onReview(event)}
          noValidate
          className="flex max-w-2xl flex-col gap-4"
        >
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.broadcast.form.title}</FormLabel>
                <FormControl>
                  <Input {...field} maxLength={200} autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="body"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.broadcast.form.body}</FormLabel>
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
                  <FormLabel>{t.broadcast.form.severity}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {SEVERITIES.map((severity) => (
                        <SelectItem key={severity} value={severity}>
                          {t.severities[severity]}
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
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.broadcast.form.category}</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={64} autoComplete="off" />
                  </FormControl>
                  <FormDescription>{t.broadcast.form.categoryHelp}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="link"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.broadcast.form.link}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
                </FormControl>
                <FormDescription>{t.broadcast.form.linkHelp}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="targetKind"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.broadcast.form.target}</FormLabel>
                <FormControl>
                  <RadioGroup
                    value={field.value}
                    onValueChange={field.onChange}
                    className="flex flex-col gap-2"
                  >
                    <label className="flex items-center gap-2 text-sm">
                      <RadioGroupItem value="permission" />
                      {t.broadcast.form.byPermission}
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <RadioGroupItem value="users" />
                      {t.broadcast.form.byUsers}
                    </label>
                  </RadioGroup>
                </FormControl>
              </FormItem>
            )}
          />
          {targetKind === 'permission' ? (
            <FormField
              control={form.control}
              name="permission"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.broadcast.form.permission}</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" />
                  </FormControl>
                  <FormDescription>{t.broadcast.form.permissionHelp}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <FormField
              control={form.control}
              name="userIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.broadcast.form.userIds}</FormLabel>
                  <FormControl>
                    <Textarea {...field} className="min-h-24 font-mono text-xs" />
                  </FormControl>
                  <FormDescription>{t.broadcast.form.userIdsHelp}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          <FormField
            control={form.control}
            name="audit"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center gap-3">
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel>{t.broadcast.form.audit}</FormLabel>
                </div>
                <FormDescription>{t.broadcast.form.auditHelp}</FormDescription>
              </FormItem>
            )}
          />
          {rootError ? (
            <Alert variant="destructive" role="alert">
              <AlertTitle>{t.broadcast.error}</AlertTitle>
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}
          <div>
            <Button type="submit" loading={broadcast.isPending}>
              {t.broadcast.form.submit}
            </Button>
          </div>
        </form>
      </Form>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t.broadcast.confirm.title}
        description={
          pending ? (
            <span className="flex flex-col gap-1">
              <strong>{pending.title}</strong>
              <span>{confirmDescription}</span>
            </span>
          ) : undefined
        }
        confirmLabel={t.broadcast.confirm.action}
        cancelLabel={t.common.cancel}
        onConfirm={send}
      />
    </div>
  );
}
