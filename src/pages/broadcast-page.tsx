import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  ConfirmDialog,
  Form,
  PageHeader,
} from '@konnectere/ui';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { useBroadcast } from '../api/hooks';
import { type BroadcastResult } from '../api/types';
import { StatusBadge } from '../components/badges';
import { MessageFields, TargetFields } from '../components/broadcast-form-fields';
import { useContentT } from '../i18n/use-content-t';
import type { TFunction } from '@konnectere/ui';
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
  const t = useContentT();
  return (
    <section
      aria-labelledby="broadcast-result"
      className="flex flex-col gap-4 rounded-lg border border-border p-4"
    >
      <h2 id="broadcast-result" className="text-lg font-semibold">
        {t('broadcast.result.title')}
      </h2>
      <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{t('broadcast.result.status')}</dt>
        <dd>
          <StatusBadge status={result.status} />
        </dd>
        {typeof result.recipients === 'number' ? (
          <>
            <dt className="text-muted-foreground">{t('broadcast.result.recipients')}</dt>
            <dd>{t('broadcast.result.recipientsCount', { count: result.recipients })}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">{t('broadcast.result.id')}</dt>
        <dd className="break-all">{result.id}</dd>
        <dt className="text-muted-foreground">{t('broadcast.result.provider')}</dt>
        <dd>{result.provider ?? '—'}</dd>
        {result.replayed ? (
          <>
            <dt className="text-muted-foreground">{t('broadcast.result.replayed')}</dt>
            <dd>{t('common.yes')}</dd>
          </>
        ) : null}
        {result.error ? (
          <>
            <dt className="text-muted-foreground">{t('broadcast.result.error')}</dt>
            <dd className="text-destructive">{result.error}</dd>
          </>
        ) : null}
      </dl>
      <div className="flex gap-2">
        <Button asChild variant="outline">
          <Link to={contentPaths.messages}>{t('broadcast.result.viewLedger')}</Link>
        </Button>
        <Button type="button" onClick={onReset}>
          {t('broadcast.result.newOne')}
        </Button>
      </div>
    </section>
  );
}

function describeTarget(
  pending: BroadcastFormValues | undefined,
  t: TFunction,
): string | undefined {
  if (!pending) return undefined;
  return pending.targetKind === 'permission'
    ? t('broadcast.confirm.toPermission', { permission: pending.permission })
    : t('broadcast.confirm.toUsers', { count: parseUserIds(pending.userIds).length });
}

interface ConfirmSendProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: BroadcastFormValues | undefined;
  description: string | undefined;
  onConfirm: () => Promise<void>;
}

function ConfirmSend({ open, onOpenChange, pending, description, onConfirm }: ConfirmSendProps) {
  const t = useContentT();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('broadcast.confirm.title')}
      description={
        pending ? (
          <span className="flex flex-col gap-1">
            <strong>{pending.title}</strong>
            <span>{description}</span>
          </span>
        ) : undefined
      }
      confirmLabel={t('broadcast.confirm.action')}
      cancelLabel={t('common.cancel')}
      onConfirm={onConfirm}
    />
  );
}

export function BroadcastPage() {
  const t = useContentT();
  const schema = useMemo(() => broadcastFormSchema(t), [t]);
  const form = useForm<BroadcastFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
  });
  const broadcast = useBroadcast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState<BroadcastFormValues | undefined>();
  const [result, setResult] = useState<BroadcastResult | undefined>();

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
      form.setError('root', { message: problemDetail(error) ?? t('broadcast.error') });
    }
  };

  if (result) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <PageHeader title={t('broadcast.title')} description={t('broadcast.description')} />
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
  const confirmDescription = describeTarget(pending, t);

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t('broadcast.title')} description={t('broadcast.description')} />
      <Form {...form}>
        <form
          onSubmit={(event) => void onReview(event)}
          noValidate
          className="flex max-w-2xl flex-col gap-4"
        >
          <MessageFields form={form} />
          <TargetFields form={form} />
          {rootError ? (
            <Alert variant="destructive" role="alert">
              <AlertTitle>{t('broadcast.error')}</AlertTitle>
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}
          <div>
            <Button type="submit" loading={broadcast.isPending}>
              {t('broadcast.form.submit')}
            </Button>
          </div>
        </form>
      </Form>
      <ConfirmSend
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        pending={pending}
        description={confirmDescription}
        onConfirm={send}
      />
    </div>
  );
}
