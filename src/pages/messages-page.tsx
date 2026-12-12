import {
  Button,
  createDataTableColumns,
  DataTable,
  DatePicker,
  Input,
  Label,
  PageHeader,
  type DataTableColumn,
} from '@konnectere/ui';
import type { PaginationState, Updater } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { useLedger } from '../api/hooks';
import {
  CHANNELS,
  MESSAGE_STATUSES,
  type Channel,
  type MessageStatus,
  type MessageSummary,
} from '../api/types';
import { ChannelBadge, StatusBadge } from '../components/badges';
import { FilterSelect } from '../components/filter-select';
import { MessageDetailSheet } from '../components/message-detail-sheet';
import { useT } from '../i18n/i18n';
import { endOfDay, formatDateTime, startOfDay } from '../lib/format';
import { PAGE_SIZE, useCursorPager, useDebouncedValue } from '../lib/use-cursor-pager';

const col = createDataTableColumns<MessageSummary>();

export function MessagesPage() {
  const t = useT();
  const [channel, setChannel] = useState<Channel | undefined>();
  const [status, setStatus] = useState<MessageStatus | undefined>();
  const [from, setFrom] = useState<Date | undefined>();
  const [to, setTo] = useState<Date | undefined>();
  const [source, setSource] = useState('');
  const [reference, setReference] = useState('');
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const debouncedSource = useDebouncedValue(source);
  const debouncedReference = useDebouncedValue(reference);

  const filters = {
    channel,
    status,
    sourceService: debouncedSource.trim() || undefined,
    reference: debouncedReference.trim() || undefined,
    from: from ? startOfDay(from).toISOString() : undefined,
    to: to ? endOfDay(to).toISOString() : undefined,
  };
  const resetKey = JSON.stringify(filters);
  const pager = useCursorPager(resetKey);
  const query = useLedger({ ...filters, limit: PAGE_SIZE, cursor: pager.cursor });
  const nextCursor = query.data?.nextCursor;

  const rows = useMemo(() => query.data?.items ?? [], [query.data]);

  const columns = useMemo<DataTableColumn<MessageSummary>[]>(
    () =>
      col.columns([
        col.display({
          id: 'createdAt',
          header: t.ledger.columns.createdAt,
          cell: ({ row }) => (
            <button
              type="button"
              className="text-left font-medium text-primary hover:underline"
              aria-label={t.ledger.open(row.original.id)}
              onClick={() => setSelectedId(row.original.id)}
            >
              {formatDateTime(row.original.createdAt)}
            </button>
          ),
        }),
        col.display({
          id: 'channel',
          header: t.ledger.columns.channel,
          cell: ({ row }) => <ChannelBadge channel={row.original.channel} />,
        }),
        col.display({
          id: 'status',
          header: t.ledger.columns.status,
          cell: ({ row }) => <StatusBadge status={row.original.status} />,
        }),
        col.display({
          id: 'source',
          header: t.ledger.columns.source,
          cell: ({ row }) => row.original.sourceService,
        }),
        col.display({
          id: 'recipient',
          header: t.ledger.columns.recipient,
          cell: ({ row }) => row.original.recipient ?? '—',
        }),
        col.display({
          id: 'template',
          header: t.ledger.columns.template,
          cell: ({ row }) => row.original.templateKey ?? '—',
        }),
        col.display({
          id: 'provider',
          header: t.ledger.columns.provider,
          cell: ({ row }) => row.original.provider ?? '—',
        }),
      ]),
    [t],
  );

  const hasFilters = Boolean(channel ?? status ?? from ?? to) || source !== '' || reference !== '';
  const clear = () => {
    setChannel(undefined);
    setStatus(undefined);
    setFrom(undefined);
    setTo(undefined);
    setSource('');
    setReference('');
  };
  const onPaginationChange = (updater: Updater<PaginationState>) => {
    const next = typeof updater === 'function' ? updater(pager.pagination) : updater;
    pager.go(next.pageIndex, nextCursor);
  };

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t.ledger.title} description={t.ledger.description} />
      <form
        className="flex flex-wrap items-end gap-3"
        role="search"
        aria-label={t.ledger.title}
        onSubmit={(event) => event.preventDefault()}
      >
        <FilterSelect
          label={t.ledger.filters.channel}
          allLabel={t.common.all}
          value={channel}
          options={CHANNELS.map((value) => ({ value, label: t.channels[value] }))}
          onChange={setChannel}
        />
        <FilterSelect
          label={t.ledger.filters.status}
          allLabel={t.common.all}
          value={status}
          options={MESSAGE_STATUSES.map((value) => ({ value, label: t.statuses[value] }))}
          onChange={setStatus}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ledger-from">{t.ledger.filters.from}</Label>
          <DatePicker
            id="ledger-from"
            {...(from ? { value: from } : {})}
            onChange={setFrom}
            placeholder={t.ledger.filters.pickDate}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ledger-to">{t.ledger.filters.to}</Label>
          <DatePicker
            id="ledger-to"
            {...(to ? { value: to } : {})}
            onChange={setTo}
            placeholder={t.ledger.filters.pickDate}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ledger-source">{t.ledger.filters.source}</Label>
          <Input
            id="ledger-source"
            value={source}
            maxLength={64}
            onChange={(event) => setSource(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ledger-reference">{t.ledger.filters.reference}</Label>
          <Input
            id="ledger-reference"
            value={reference}
            maxLength={128}
            aria-describedby="ledger-reference-help"
            onChange={(event) => setReference(event.target.value)}
          />
          <span id="ledger-reference-help" className="sr-only">
            {t.ledger.filters.referenceHelp}
          </span>
        </div>
        {hasFilters ? (
          <Button type="button" variant="ghost" onClick={clear}>
            {t.ledger.filters.clear}
          </Button>
        ) : null}
      </form>
      <DataTable<MessageSummary>
        aria-label={t.ledger.title}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t.common.loadError : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t.ledger.emptyTitle}
        emptyDescription={t.ledger.emptyDescription}
        manualPagination
        manualSorting
        manualFiltering
        rowCount={pager.rowCount(Boolean(nextCursor))}
        pagination={pager.pagination}
        onPaginationChange={onPaginationChange}
        pageSizeOptions={[PAGE_SIZE]}
      />
      <MessageDetailSheet messageId={selectedId} onClose={() => setSelectedId(undefined)} />
    </div>
  );
}
