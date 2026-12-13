import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  createDataTableColumns,
  DataTable,
  Input,
  Label,
  PageHeader,
  type DataTableColumn,
} from '@konnectere/ui';
import type { PaginationState, Updater } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useBroadcastList } from '../api/messaging-hooks';
import { BROADCAST_STATUSES, type Broadcast, type BroadcastStatus } from '../api/messaging-types';
import { FilterSelect } from '../components/filter-select';
import { ActiveBadge, BroadcastStatusBadge } from '../components/state-badges';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { PAGE_SIZE, useCursorPager, useDebouncedValue } from '../lib/use-cursor-pager';

const col = createDataTableColumns<Broadcast>();

function useColumns() {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  return useMemo<DataTableColumn<Broadcast>[]>(
    () =>
      col.columns([
        col.display({
          id: 'title',
          header: t('mx.bc.columns.title'),
          cell: ({ row }) => (
            <Link
              className="font-medium text-primary hover:underline"
              to={contentPaths.broadcastDetail(row.original.id)}
            >
              {row.original.title}
            </Link>
          ),
        }),
        col.display({
          id: 'status',
          header: t('mx.bc.columns.status'),
          cell: ({ row }) => <BroadcastStatusBadge status={row.original.status} />,
        }),
        col.display({
          id: 'active',
          header: t('mx.bc.columns.active'),
          cell: ({ row }) => (
            <ActiveBadge active={row.original.active} deleted={row.original.deletedAt !== null} />
          ),
        }),
        col.display({
          id: 'target',
          header: t('mx.bc.columns.target'),
          cell: ({ row }) => t(`mx.target.types.${row.original.target.type}`),
        }),
        col.display({
          id: 'publishAt',
          header: t('mx.bc.columns.publishAt'),
          cell: ({ row }) => formatDateTime(row.original.publishAt),
        }),
        col.display({
          id: 'recipients',
          header: t('mx.bc.columns.recipients'),
          cell: ({ row }) => (row.original.status === 'SENT' ? row.original.recipients : '—'),
        }),
        col.display({
          id: 'author',
          header: t('mx.bc.columns.author'),
          cell: ({ row }) => row.original.createdBy,
        }),
      ]),
    [t, formatDateTime],
  );
}

function useBroadcastFilters() {
  const [status, setStatus] = useState<BroadcastStatus | undefined>();
  const [active, setActive] = useState<'true' | 'false' | undefined>();
  const [q, setQ] = useState('');
  const [deleted, setDeleted] = useState(false);
  const debouncedQ = useDebouncedValue(q);
  const params = {
    status,
    active,
    q: debouncedQ.trim() || undefined,
    deleted: deleted ? ('true' as const) : undefined,
  };
  const clear = () => {
    setStatus(undefined);
    setActive(undefined);
    setQ('');
    setDeleted(false);
  };
  return { status, active, q, deleted, setStatus, setActive, setQ, setDeleted, params, clear };
}

function FilterBar({ f }: { f: ReturnType<typeof useBroadcastFilters> }) {
  const t = useContentT();
  const hasFilters = Boolean(f.status ?? f.active ?? f.deleted) || f.q !== '';
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      role="search"
      aria-label={t('mx.bc.title')}
      onSubmit={(e) => e.preventDefault()}
    >
      <FilterSelect
        label={t('mx.bc.filters.status')}
        allLabel={t('common.all')}
        value={f.status}
        options={BROADCAST_STATUSES.map((value) => ({
          value,
          label: t(`mx.bc.statuses.${value}`),
        }))}
        onChange={f.setStatus}
      />
      <FilterSelect
        label={t('mx.bc.filters.active')}
        allLabel={t('common.all')}
        value={f.active}
        options={[
          { value: 'true' as const, label: t('mx.common.active') },
          { value: 'false' as const, label: t('mx.common.inactive') },
        ]}
        onChange={f.setActive}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="bc-q">{t('mx.bc.filters.search')}</Label>
        <Input id="bc-q" value={f.q} maxLength={100} onChange={(e) => f.setQ(e.target.value)} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={f.deleted}
          onChange={(e) => f.setDeleted(e.target.checked)}
        />
        {t('mx.bc.filters.deleted')}
      </label>
      {hasFilters ? (
        <Button type="button" variant="ghost" onClick={f.clear}>
          {t('mx.bc.filters.clear')}
        </Button>
      ) : null}
    </form>
  );
}

export function BroadcastsPage() {
  const t = useContentT();
  const canWrite = usePermission(PERM.broadcastsWrite);
  const f = useBroadcastFilters();
  const pager = useCursorPager(JSON.stringify(f.params));
  const query = useBroadcastList({ ...f.params, limit: PAGE_SIZE, cursor: pager.cursor });
  const next = query.data?.nextCursor;
  const columns = useColumns();
  const rows = useMemo(() => query.data?.items ?? [], [query.data]);
  const onPaginationChange = (updater: Updater<PaginationState>) => {
    const n = typeof updater === 'function' ? updater(pager.pagination) : updater;
    pager.go(n.pageIndex, next);
  };

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('mx.bc.title')}
        description={t('mx.bc.description')}
        actions={
          canWrite ? (
            <Button asChild>
              <Link to={contentPaths.newBroadcast}>{t('mx.bc.create')}</Link>
            </Button>
          ) : undefined
        }
      />
      <FilterBar f={f} />
      <DataTable<Broadcast>
        aria-label={t('mx.bc.title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('mx.bc.emptyTitle')}
        emptyDescription={t('mx.bc.emptyDescription')}
        manualPagination
        manualSorting
        manualFiltering
        rowCount={pager.rowCount(Boolean(next))}
        pagination={pager.pagination}
        onPaginationChange={onPaginationChange}
        pageSizeOptions={[PAGE_SIZE]}
      />
    </div>
  );
}
