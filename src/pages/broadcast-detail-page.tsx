import { usePermission } from '@konnectere/auth-web';
import {
  Alert,
  AlertDescription,
  Button,
  ConfirmDialog,
  ErrorState,
  PageHeader,
  toast,
} from '@konnectere/ui';
import { Link, useNavigate, useParams } from 'react-router';
import { useBroadcastDetail, useDeleteBroadcast, useToggleBroadcast } from '../api/messaging-hooks';
import type { Broadcast } from '../api/messaging-types';
import { NotificationPreview } from '../components/notification-preview';
import { ActiveBadge, BroadcastStatusBadge } from '../components/state-badges';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { saveErrorMessage } from '../lib/save-error';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

function Details({ b }: { b: Broadcast }) {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  return (
    <dl className="grid grid-cols-[11rem_1fr] gap-x-3 gap-y-2 text-sm">
      <Row label={t('mx.bc.columns.status')}>
        <span className="flex gap-2">
          <BroadcastStatusBadge status={b.status} />
          <ActiveBadge active={b.active} deleted={b.deletedAt !== null} />
        </span>
      </Row>
      <Row label={t('mx.bc.columns.target')}>
        {t(`mx.target.types.${b.target.type}`)}
        {b.target.selectors.length > 0
          ? ` (${t('mx.target.bulk', { n: b.target.selectors.length })})`
          : ''}
        {b.permission ? ` · ${b.permission}` : ''}
      </Row>
      <Row label={t('mx.bc.columns.publishAt')}>{formatDateTime(b.publishAt)}</Row>
      <Row label={t('mx.form.expireAt')}>{formatDateTime(b.expireAt)}</Row>
      <Row label={t('mx.bc.columns.recipients')}>{b.status === 'SENT' ? b.recipients : '—'}</Row>
      {b.stats ? (
        <Row label={t('mx.bc.metrics')}>
          {t('mx.bc.metricsValue', { delivered: b.stats.delivered, read: b.stats.read })}
        </Row>
      ) : null}
      <Row label={t('mx.bc.createdBy')}>{`${b.createdBy} · ${formatDateTime(b.createdAt)}`}</Row>
      <Row label={t('mx.bc.updatedBy')}>{`${b.updatedBy} · ${formatDateTime(b.updatedAt)}`}</Row>
      <Row label={t('mx.form.category')}>{b.category}</Row>
    </dl>
  );
}

function Actions({ b }: { b: Broadcast }) {
  const t = useContentT();
  const navigate = useNavigate();
  const toggle = useToggleBroadcast();
  const remove = useDeleteBroadcast();
  const sending = b.status === 'SENDING';
  const run = async (action: () => Promise<unknown>, ok: string) => {
    try {
      await action();
      toast.success(ok);
    } catch (error) {
      toast.error(saveErrorMessage(error, t));
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" disabled={sending}>
        <Link to={contentPaths.broadcastEdit(b.id)}>{t('common.edit')}</Link>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={sending}
        loading={toggle.isPending}
        onClick={() =>
          void run(
            () => toggle.mutateAsync({ id: b.id, version: b.version, active: !b.active }),
            b.active ? t('mx.common.deactivated') : t('mx.common.activated'),
          )
        }
      >
        {b.active ? t('mx.common.deactivate') : t('mx.common.activate')}
      </Button>
      <ConfirmDialog
        trigger={
          <Button type="button" variant="destructive" disabled={sending}>
            {t('common.delete')}
          </Button>
        }
        title={t('mx.bc.deleteTitle')}
        description={t('mx.bc.deleteDescription', { title: b.title })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() =>
          run(async () => {
            await remove.mutateAsync(b.id);
            void navigate(contentPaths.broadcasts);
          }, t('mx.bc.deleted'))
        }
      />
    </div>
  );
}

export function BroadcastDetailPage() {
  const t = useContentT();
  const { id } = useParams();
  const canWrite = usePermission(PERM.broadcastsWrite);
  const query = useBroadcastDetail(id);
  const b = query.data;
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={b?.title ?? t('mx.bc.detailTitle')}
        description={t('mx.bc.detailDescription')}
      />
      {query.isLoading ? <p role="status">{t('common.loading')}</p> : null}
      {query.isError ? (
        <ErrorState
          description={t('common.loadError')}
          onRetry={() => void query.refetch()}
          retryLabel={t('common.retry')}
        />
      ) : null}
      {b ? (
        <>
          {b.error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{t('mx.bc.failed', { error: b.error })}</AlertDescription>
            </Alert>
          ) : null}
          <Details b={b} />
          <div className="max-w-xl">
            <NotificationPreview
              title={b.title}
              body={b.body}
              severity={b.severity}
              actionLabel={b.actionLabel ?? undefined}
              actionUrl={b.actionUrl ?? undefined}
            />
          </div>
          {canWrite && b.deletedAt === null ? <Actions b={b} /> : null}
        </>
      ) : null}
    </div>
  );
}
