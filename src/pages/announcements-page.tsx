import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  createDataTableColumns,
  DataTable,
  PageHeader,
  type DataTableColumn,
} from '@konnectere/ui';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useAnnouncementList } from '../api/messaging-hooks';
import type { Announcement } from '../api/messaging-types';
import { ActiveBadge } from '../components/state-badges';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

const col = createDataTableColumns<Announcement>();

export function AnnouncementsPage() {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  const canWrite = usePermission(PERM.announcementsWrite);
  const query = useAnnouncementList();
  const columns = useMemo<DataTableColumn<Announcement>[]>(
    () =>
      col.columns([
        col.display({
          id: 'title',
          header: t('mx.ann.columns.title'),
          cell: ({ row }) => (
            <Link
              className="font-medium text-primary hover:underline"
              to={contentPaths.announcementDetail(row.original.id)}
            >
              {row.original.title}
            </Link>
          ),
        }),
        col.display({
          id: 'priority',
          header: t('mx.ann.priority'),
          cell: ({ row }) => row.original.priority,
        }),
        col.display({
          id: 'cap',
          header: t('mx.ann.dailyCap'),
          cell: ({ row }) => row.original.dailyCap,
        }),
        col.display({
          id: 'active',
          header: t('mx.bc.columns.active'),
          cell: ({ row }) => <ActiveBadge active={row.original.active} />,
        }),
        col.display({
          id: 'window',
          header: t('mx.ann.columns.window'),
          cell: ({ row }) =>
            `${formatDateTime(row.original.publishAt)} → ${formatDateTime(row.original.expireAt)}`,
        }),
        col.display({
          id: 'author',
          header: t('mx.bc.columns.author'),
          cell: ({ row }) => row.original.createdBy,
        }),
      ]),
    [t, formatDateTime],
  );
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('mx.ann.title')}
        description={t('mx.ann.description')}
        actions={
          canWrite ? (
            <Button asChild>
              <Link to={contentPaths.newAnnouncement}>{t('mx.ann.create')}</Link>
            </Button>
          ) : undefined
        }
      />
      <DataTable<Announcement>
        aria-label={t('mx.ann.title')}
        columns={columns}
        data={useMemo(() => query.data?.items ?? [], [query.data])}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('mx.ann.emptyTitle')}
        emptyDescription={t('mx.ann.emptyDescription')}
      />
    </div>
  );
}
