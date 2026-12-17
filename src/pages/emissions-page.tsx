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
import { Link, useSearchParams } from 'react-router';
import type { EventDefinition } from '../api/messaging-types';
import { useEventCatalog } from '../api/messaging-hooks';
import { useEmissionList } from '../api/rules-hooks';
import { EMISSION_STATUSES, type EmissionStatus, type EmissionSummary } from '../api/rules-types';
import { FilterSelect } from '../components/filter-select';
import { DeliverySummary, EmissionStatusBadge } from '../components/rules/emission-badges';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';
import { localToIso } from '../lib/messaging-form';
import { contentPaths } from '../lib/paths';
import { PAGE_SIZE, useCursorPager, useDebouncedValue } from '../lib/use-cursor-pager';

/** `tipo:id` filtra por ambos; un texto sin `:` filtra por id de recurso. */
function resourceFilter(text: string): { resourceType?: string; resourceId?: string } {
  const value = text.trim();
  if (value === '') return {};
  const at = value.indexOf(':');
  if (at < 0) return { resourceId: value };
  const type = value.slice(0, at);
  const id = value.slice(at + 1);
  return { ...(type ? { resourceType: type } : {}), ...(id ? { resourceId: id } : {}) };
}

const col = createDataTableColumns<EmissionSummary>();

function useColumns() {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  return useMemo<DataTableColumn<EmissionSummary>[]>(
    () =>
      col.columns([
        col.display({
          id: 'receivedAt',
          header: t('rules.emissions.receivedAt'),
          cell: ({ row }) => (
            <Link
              className="font-medium text-primary hover:underline"
              to={contentPaths.emission(row.original.id)}
              aria-label={t('rules.emissions.openLabel', {
                key: row.original.eventKey,
                date: formatDateTime(row.original.receivedAt),
              })}
            >
              {formatDateTime(row.original.receivedAt)}
            </Link>
          ),
        }),
        col.display({
          id: 'event',
          header: t('rules.list.event'),
          cell: ({ row }) => <span className="font-mono">{row.original.eventKey}</span>,
        }),
        col.display({
          id: 'source',
          header: t('rules.list.source'),
          cell: ({ row }) => row.original.source,
        }),
        col.display({
          id: 'status',
          header: t('rules.emissions.status'),
          cell: ({ row }) => <EmissionStatusBadge status={row.original.status} />,
        }),
        col.display({
          id: 'rules',
          header: t('rules.emissions.rulesMatched'),
          cell: ({ row }) => row.original.rulesMatched,
        }),
        col.display({
          id: 'recipients',
          header: t('rules.list.recipients'),
          cell: ({ row }) => row.original.recipients,
        }),
        col.display({
          id: 'deliveries',
          header: t('rules.emissions.deliveries'),
          cell: ({ row }) => <DeliverySummary deliveries={row.original.deliveries} />,
        }),
        col.display({
          id: 'resource',
          header: t('rules.emissions.resource'),
          cell: ({ row }) =>
            row.original.resourceId ? (
              <span className="font-mono text-xs">
                {row.original.resourceType ? `${row.original.resourceType}:` : ''}
                {row.original.resourceId}
              </span>
            ) : (
              '—'
            ),
        }),
      ]),
    [t, formatDateTime],
  );
}

interface FilterState {
  eventKey: string | undefined;
  setEventKey: (v: string | undefined) => void;
  source: string | undefined;
  setSource: (v: string | undefined) => void;
  status: EmissionStatus | undefined;
  setStatus: (v: EmissionStatus | undefined) => void;
  resource: string;
  setResource: (v: string) => void;
  from: string;
  setFrom: (v: string) => void;
  to: string;
  setTo: (v: string) => void;
}

function useFilterState(): FilterState {
  const [params] = useSearchParams();
  const [eventKey, setEventKey] = useState<string | undefined>(params.get('eventKey') ?? undefined);
  const [source, setSource] = useState<string | undefined>();
  const [status, setStatus] = useState<EmissionStatus | undefined>();
  const [resource, setResource] = useState(params.get('resource') ?? '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return {
    eventKey,
    setEventKey,
    source,
    setSource,
    status,
    setStatus,
    resource,
    setResource,
    from,
    setFrom,
    to,
    setTo,
  };
}

function TextFilters({ f }: { f: FilterState }) {
  const t = useContentT();
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="em-resource">{t('rules.emissions.resource')}</Label>
        <Input
          id="em-resource"
          value={f.resource}
          maxLength={200}
          placeholder="deal:1042"
          onChange={(e) => f.setResource(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="em-from">{t('rules.emissions.from')}</Label>
        <Input
          id="em-from"
          type="datetime-local"
          value={f.from}
          onChange={(e) => f.setFrom(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="em-to">{t('rules.emissions.to')}</Label>
        <Input
          id="em-to"
          type="datetime-local"
          value={f.to}
          onChange={(e) => f.setTo(e.target.value)}
        />
      </div>
    </>
  );
}

function EmissionFilters({
  f,
  sources,
  events,
  hasFilters,
}: {
  f: FilterState;
  sources: string[];
  events: readonly EventDefinition[];
  hasFilters: boolean;
}) {
  const t = useContentT();
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      role="search"
      aria-label={t('rules.emissions.title')}
      onSubmit={(e) => e.preventDefault()}
    >
      <FilterSelect
        label={t('rules.list.event')}
        allLabel={t('common.all')}
        value={f.eventKey}
        options={events.map((e) => ({
          value: e.key,
          label: `${e.name} · ${e.key}`,
        }))}
        onChange={f.setEventKey}
      />
      <FilterSelect
        label={t('rules.list.source')}
        allLabel={t('common.all')}
        value={f.source}
        options={sources.map((value) => ({ value, label: value }))}
        onChange={f.setSource}
      />
      <FilterSelect
        label={t('rules.emissions.status')}
        allLabel={t('common.all')}
        value={f.status}
        options={EMISSION_STATUSES.map((value) => ({
          value,
          label: t(`rules.emissions.statuses.${value}`),
        }))}
        onChange={f.setStatus}
      />
      <TextFilters f={f} />
      {hasFilters ? (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            f.setEventKey(undefined);
            f.setSource(undefined);
            f.setStatus(undefined);
            f.setResource('');
            f.setFrom('');
            f.setTo('');
          }}
        >
          {t('mx.bc.filters.clear')}
        </Button>
      ) : null}
    </form>
  );
}

/** Ledger de ejecuciones: cada evento emitido y qué hicieron las reglas con él. */
export function EmissionsPage() {
  const t = useContentT();
  const f = useFilterState();
  const debouncedResource = useDebouncedValue(f.resource);
  const filters = {
    eventKey: f.eventKey,
    source: f.source,
    status: f.status,
    ...resourceFilter(debouncedResource),
    from: localToIso(f.from),
    to: localToIso(f.to),
  };
  const events = useEventCatalog();
  const pager = useCursorPager(JSON.stringify(filters));
  const query = useEmissionList({ ...filters, limit: PAGE_SIZE, cursor: pager.cursor });
  const next = query.data?.nextCursor;
  const columns = useColumns();
  const rows = useMemo(() => query.data?.items ?? [], [query.data]);
  const sources = [...new Set((events.data ?? []).flatMap((e) => (e.source ? [e.source] : [])))];
  const hasFilters =
    Boolean(f.eventKey ?? f.source ?? f.status) ||
    f.resource !== '' ||
    f.from !== '' ||
    f.to !== '';
  const onPaginationChange = (updater: Updater<PaginationState>) => {
    const n = typeof updater === 'function' ? updater(pager.pagination) : updater;
    pager.go(n.pageIndex, next);
  };
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('rules.emissions.title')}
        description={t('rules.emissions.description')}
      />
      <EmissionFilters f={f} sources={sources} events={events.data ?? []} hasFilters={hasFilters} />
      <DataTable<EmissionSummary>
        aria-label={t('rules.emissions.title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('rules.emissions.emptyTitle')}
        emptyDescription={t('rules.emissions.emptyDescription')}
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
