import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  ConfirmDialog,
  createDataTableColumns,
  DataTable,
  PageHeader,
  Switch,
  toast,
  type DataTableColumn,
} from '@konnectere/ui';
import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useEventCatalog } from '../api/messaging-hooks';
import { useDeleteRule, useDuplicateRule, useRuleList, useToggleRule } from '../api/rules-hooks';
import type { EventDefinition } from '../api/messaging-types';
import type { NotificationRule } from '../api/rules-types';
import { FilterSelect } from '../components/filter-select';
import { ActiveBadge } from '../components/state-badges';
import { useContentT } from '../i18n/use-content-t';
import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { saveErrorMessage } from '../lib/save-error';

const col = createDataTableColumns<NotificationRule>();

function RowActions({ rule }: { rule: NotificationRule }) {
  const t = useContentT();
  const navigate = useNavigate();
  const duplicate = useDuplicateRule();
  const remove = useDeleteRule();
  return (
    <span className="flex gap-1">
      <Button
        type="button"
        variant="ghost"
        loading={duplicate.isPending}
        aria-label={t('rules.list.duplicateLabel', { name: rule.name })}
        onClick={async () => {
          try {
            const copy = await duplicate.mutateAsync(rule.id);
            toast.success(t('rules.list.duplicated'));
            void navigate(contentPaths.rule(copy.id));
          } catch (error) {
            toast.error(saveErrorMessage(error, t));
          }
        }}
      >
        {t('rules.list.duplicate')}
      </Button>
      <ConfirmDialog
        trigger={
          <Button
            type="button"
            variant="ghost"
            aria-label={t('rules.list.deleteLabel', { name: rule.name })}
          >
            {t('common.delete')}
          </Button>
        }
        title={t('rules.list.deleteTitle')}
        description={t('rules.list.deleteDescription', { name: rule.name })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(rule.id);
            toast.success(t('rules.list.deleted'));
          } catch (error) {
            toast.error(saveErrorMessage(error, t));
          }
        }}
      />
    </span>
  );
}

function ToggleCell({ rule }: { rule: NotificationRule }) {
  const t = useContentT();
  const toggle = useToggleRule();
  return (
    <Switch
      checked={rule.active}
      disabled={toggle.isPending}
      aria-label={t('rules.list.toggleLabel', { name: rule.name })}
      onCheckedChange={async (active) => {
        try {
          await toggle.mutateAsync({ id: rule.id, active });
          toast.success(active ? t('mx.common.activated') : t('mx.common.deactivated'));
        } catch (error) {
          toast.error(saveErrorMessage(error, t));
        }
      }}
    />
  );
}

function useColumns(canWrite: boolean) {
  const t = useContentT();
  return useMemo<DataTableColumn<NotificationRule>[]>(
    () =>
      col.columns([
        col.display({
          id: 'name',
          header: t('rules.list.name'),
          cell: ({ row }) => (
            <Link
              className="font-medium text-primary hover:underline"
              to={contentPaths.rule(row.original.id)}
            >
              {row.original.name}
            </Link>
          ),
        }),
        col.display({
          id: 'event',
          header: t('rules.list.event'),
          cell: ({ row }) => <span className="font-mono">{row.original.eventKey}</span>,
        }),
        col.display({
          id: 'recipients',
          header: t('rules.list.recipients'),
          cell: ({ row }) => t('rules.list.blocks', { n: row.original.recipients.length }),
        }),
        col.display({
          id: 'channels',
          header: t('rules.list.channels'),
          cell: ({ row }) =>
            row.original.channels
              ? row.original.channels.map((c) => t(`channels.${c}`)).join(', ')
              : t('rules.list.channelsEvent'),
        }),
        col.display({
          id: 'priority',
          header: t('rules.list.priority'),
          cell: ({ row }) => row.original.priority,
        }),
        col.display({
          id: 'active',
          header: t('mx.bc.columns.active'),
          cell: ({ row }) =>
            canWrite ? (
              <ToggleCell rule={row.original} />
            ) : (
              <ActiveBadge active={row.original.active} />
            ),
        }),
        ...(canWrite
          ? [
              col.display({
                id: 'actions',
                header: t('common.actions'),
                cell: ({ row }) => <RowActions rule={row.original} />,
              }),
            ]
          : []),
      ]),
    [t, canWrite],
  );
}

function RuleFilters({
  eventKey,
  active,
  source,
  setParam,
  events,
}: {
  eventKey: string | undefined;
  active: 'true' | 'false' | undefined;
  source: string | undefined;
  setParam: (name: string, value: string | undefined) => void;
  events: readonly EventDefinition[];
}) {
  const t = useContentT();
  const sources = [...new Set(events.flatMap((e) => (e.source ? [e.source] : [])))];
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      role="search"
      aria-label={t('rules.list.title')}
      onSubmit={(e) => e.preventDefault()}
    >
      <FilterSelect
        label={t('rules.list.event')}
        allLabel={t('common.all')}
        value={eventKey}
        options={events.map((e) => ({
          value: e.key,
          label: `${e.name} · ${e.key}`,
        }))}
        onChange={(value) => setParam('eventKey', value)}
      />
      <FilterSelect
        label={t('rules.list.active')}
        allLabel={t('common.all')}
        value={active}
        options={[
          { value: 'true' as const, label: t('mx.common.active') },
          { value: 'false' as const, label: t('mx.common.inactive') },
        ]}
        onChange={(value) => setParam('active', value)}
      />
      <FilterSelect
        label={t('rules.list.source')}
        allLabel={t('common.all')}
        value={source}
        options={sources.map((value) => ({ value, label: value }))}
        onChange={(value) => setParam('source', value)}
      />
    </form>
  );
}

/** Listado de reglas con filtros por evento, estado y servicio productor. */
export function RulesPage() {
  const t = useContentT();
  const canWrite = usePermission(PERM.rulesWrite);
  const [params, setParams] = useSearchParams();
  const eventKey = params.get('eventKey') ?? undefined;
  const active =
    params.get('active') === 'true' || params.get('active') === 'false'
      ? (params.get('active') as 'true' | 'false')
      : undefined;
  const source = params.get('source') ?? undefined;
  const setParam = (name: string, value: string | undefined) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  const events = useEventCatalog();
  const query = useRuleList({ eventKey, active, source });
  const columns = useColumns(canWrite);
  const rows = useMemo(() => query.data ?? [], [query.data]);
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('rules.list.title')}
        description={t('rules.list.description')}
        actions={
          canWrite ? (
            <Button asChild>
              <Link
                to={
                  eventKey
                    ? `${contentPaths.newRule}?eventKey=${encodeURIComponent(eventKey)}`
                    : contentPaths.newRule
                }
              >
                {t('rules.list.create')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <RuleFilters
        eventKey={eventKey}
        active={active}
        source={source}
        setParam={setParam}
        events={events.data ?? []}
      />
      <DataTable<NotificationRule>
        aria-label={t('rules.list.title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('rules.list.emptyTitle')}
        emptyDescription={t('rules.list.emptyDescription')}
      />
    </div>
  );
}
