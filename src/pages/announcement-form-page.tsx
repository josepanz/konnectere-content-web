import { usePermission } from '@konnectere/auth-web';
import { Button, ConfirmDialog, ErrorState, PageHeader, toast } from '@konnectere/ui';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  useAnnouncementDetail,
  useCreateAnnouncement,
  useDeleteAnnouncement,
  useToggleAnnouncement,
  useUpdateAnnouncement,
} from '../api/messaging-hooks';
import type { Announcement } from '../api/messaging-types';
import { ContentForm } from '../components/content-form';
import { ActiveBadge } from '../components/state-badges';
import { useContentT } from '../i18n/use-content-t';
import {
  BLANK_CONTENT,
  fromAnnouncement,
  toAnnouncementInput,
  type ContentFormValues,
} from '../lib/messaging-form';
import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { isConflict, saveErrorMessage } from '../lib/save-error';

export function NewAnnouncementPage() {
  const t = useContentT();
  const navigate = useNavigate();
  const create = useCreateAnnouncement();
  const [error, setError] = useState<string | undefined>();
  const onSubmit = async (values: ContentFormValues) => {
    setError(undefined);
    try {
      const created = await create.mutateAsync(toAnnouncementInput(values));
      toast.success(t('mx.ann.created'));
      void navigate(contentPaths.announcementDetail(created.id));
    } catch (failure) {
      setError(saveErrorMessage(failure, t));
    }
  };
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t('mx.ann.newTitle')} description={t('mx.ann.description')} />
      <ContentForm
        kind="announcement"
        defaults={BLANK_CONTENT}
        submitLabel={t('mx.ann.create')}
        submitting={create.isPending}
        error={error}
        onSubmit={(v) => void onSubmit(v)}
        cancelTo={contentPaths.announcements}
      />
    </div>
  );
}

function Toolbar({ a }: { a: Announcement }) {
  const t = useContentT();
  const navigate = useNavigate();
  const toggle = useToggleAnnouncement();
  const remove = useDeleteAnnouncement();
  const run = async (action: () => Promise<unknown>, ok: string) => {
    try {
      await action();
      toast.success(ok);
    } catch (error) {
      toast.error(saveErrorMessage(error, t));
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActiveBadge active={a.active} />
      <Button
        type="button"
        variant="outline"
        loading={toggle.isPending}
        onClick={() =>
          void run(
            () => toggle.mutateAsync({ id: a.id, version: a.version, active: !a.active }),
            a.active ? t('mx.common.deactivated') : t('mx.common.activated'),
          )
        }
      >
        {a.active ? t('mx.common.deactivate') : t('mx.common.activate')}
      </Button>
      <ConfirmDialog
        trigger={
          <Button type="button" variant="destructive">
            {t('common.delete')}
          </Button>
        }
        title={t('mx.ann.deleteTitle')}
        description={t('mx.ann.deleteDescription', { title: a.title })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() =>
          run(async () => {
            await remove.mutateAsync(a.id);
            void navigate(contentPaths.announcements);
          }, t('mx.ann.deleted'))
        }
      />
    </div>
  );
}

function EditForm({
  announcement,
  onReload,
  notice,
}: {
  announcement: Announcement;
  onReload: (message: string) => void;
  notice?: string | undefined;
}) {
  const t = useContentT();
  const update = useUpdateAnnouncement();
  const canWrite = usePermission(PERM.announcementsWrite);
  const [error, setError] = useState<string | undefined>();
  const onSubmit = async (values: ContentFormValues) => {
    setError(undefined);
    try {
      await update.mutateAsync({
        id: announcement.id,
        patch: { ...toAnnouncementInput(values), version: announcement.version },
      });
      toast.success(t('mx.ann.updated'));
    } catch (failure) {
      setError(saveErrorMessage(failure, t));
      if (isConflict(failure)) onReload(saveErrorMessage(failure, t));
    }
  };
  return (
    <>
      {canWrite ? <Toolbar a={announcement} /> : null}
      <ContentForm
        kind="announcement"
        defaults={fromAnnouncement(announcement)}
        submitLabel={t('common.save')}
        submitting={update.isPending}
        error={error ?? notice}
        onSubmit={(v) => void onSubmit(v)}
        cancelTo={contentPaths.announcements}
      />
    </>
  );
}

export function AnnouncementDetailPage() {
  const t = useContentT();
  const { id } = useParams();
  const query = useAnnouncementDetail(id);
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState<string | undefined>();
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={query.data?.title ?? t('mx.ann.detailTitle')}
        description={t('mx.ann.description')}
      />
      {query.isLoading ? <p role="status">{t('common.loading')}</p> : null}
      {query.isError ? (
        <ErrorState
          description={t('common.loadError')}
          onRetry={() => void query.refetch()}
          retryLabel={t('common.retry')}
        />
      ) : null}
      {query.data ? (
        <EditForm
          key={`${query.data.version}-${generation}`}
          announcement={query.data}
          notice={notice}
          onReload={(message) => {
            setNotice(message);
            void query.refetch();
            setGeneration((g) => g + 1);
          }}
        />
      ) : null}
    </div>
  );
}
