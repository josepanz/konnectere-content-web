import { ErrorState, PageHeader, toast } from '@konnectere/ui';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useBroadcastDetail, useCreateBroadcast, useUpdateBroadcast } from '../api/messaging-hooks';
import type { Broadcast } from '../api/messaging-types';
import { ContentForm } from '../components/content-form';
import { useContentT } from '../i18n/use-content-t';
import {
  BLANK_CONTENT,
  fromBroadcast,
  toBroadcastInput,
  type ContentFormValues,
} from '../lib/messaging-form';
import { contentPaths } from '../lib/paths';
import { isConflict, saveErrorMessage } from '../lib/save-error';

export function NewBroadcastPage() {
  const t = useContentT();
  const navigate = useNavigate();
  const create = useCreateBroadcast();
  const [error, setError] = useState<string | undefined>();
  const onSubmit = async (values: ContentFormValues) => {
    setError(undefined);
    try {
      const created = await create.mutateAsync(toBroadcastInput(values));
      toast.success(t('mx.bc.created'));
      void navigate(contentPaths.broadcastDetail(created.id));
    } catch (failure) {
      setError(saveErrorMessage(failure, t));
    }
  };
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t('mx.bc.newTitle')} description={t('mx.bc.newDescription')} />
      <ContentForm
        kind="broadcast"
        defaults={BLANK_CONTENT}
        submitLabel={t('mx.bc.create')}
        submitting={create.isPending}
        error={error}
        onSubmit={(v) => void onSubmit(v)}
        cancelTo={contentPaths.broadcasts}
      />
    </div>
  );
}

function EditForm({
  broadcast,
  onReload,
  notice,
}: {
  broadcast: Broadcast;
  onReload: (message: string) => void;
  notice?: string | undefined;
}) {
  const t = useContentT();
  const navigate = useNavigate();
  const update = useUpdateBroadcast();
  const [error, setError] = useState<string | undefined>();
  const sent = broadcast.status === 'SENT';
  const onSubmit = async (values: ContentFormValues) => {
    setError(undefined);
    const input = toBroadcastInput(values);
    // Ya enviado: sólo se puede ajustar el vencimiento.
    const patch = sent
      ? { expireAt: input.expireAt ?? null, version: broadcast.version }
      : { ...input, version: broadcast.version };
    try {
      await update.mutateAsync({ id: broadcast.id, patch });
      toast.success(t('mx.bc.updated'));
      void navigate(contentPaths.broadcastDetail(broadcast.id));
    } catch (failure) {
      setError(saveErrorMessage(failure, t));
      if (isConflict(failure)) onReload(saveErrorMessage(failure, t));
    }
  };
  return (
    <>
      {sent ? <p className="text-sm text-muted-foreground">{t('mx.bc.sentEditNote')}</p> : null}
      <ContentForm
        kind="broadcast"
        defaults={fromBroadcast(broadcast)}
        submitLabel={t('common.save')}
        submitting={update.isPending}
        error={error ?? notice}
        onSubmit={(v) => void onSubmit(v)}
        cancelTo={contentPaths.broadcastDetail(broadcast.id)}
      />
    </>
  );
}

export function EditBroadcastPage() {
  const t = useContentT();
  const { id } = useParams();
  const query = useBroadcastDetail(id);
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState<string | undefined>();
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t('mx.bc.editTitle')} description={t('mx.bc.editDescription')} />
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
          broadcast={query.data}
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
