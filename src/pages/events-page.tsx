import { usePermission } from '@konnectere/auth-web';
import {
  Badge,
  Button,
  ConfirmDialog,
  createDataTableColumns,
  DataTable,
  PageHeader,
  toast,
  type DataTableColumn,
} from '@konnectere/ui';
import { useCallback, useMemo, useState } from 'react';
import { useDeleteEvent, useEventCatalog } from '../api/messaging-hooks';
import type { EventDefinition } from '../api/messaging-types';
import { ActiveBadge } from '../components/state-badges';
import { EventFormSheet } from '../components/event-form-sheet';
import { useEventRuleColumns } from '../components/rules/event-rule-columns';
import { ContextSchemaSheet } from '../components/rules/context-schema-sheet';
import { useContentT } from '../i18n/use-content-t';
import { PERM } from '../lib/permissions';
import { saveErrorMessage } from '../lib/save-error';

const col = createDataTableColumns<EventDefinition>();

function DeleteEvent({ event }: { event: EventDefinition }) {
  const t = useContentT();
  const remove = useDeleteEvent();
  return (
    <ConfirmDialog
      trigger={
        <Button
          type="button"
          variant="ghost"
          aria-label={t('mx.ev.deleteLabel', { key: event.key })}
          disabled={event.system}
        >
          {t('common.delete')}
        </Button>
      }
      title={t('mx.ev.deleteTitle')}
      description={t('mx.ev.deleteDescription', { key: event.key })}
      confirmLabel={t('common.delete')}
      cancelLabel={t('common.cancel')}
      onConfirm={async () => {
        try {
          await remove.mutateAsync(event.id);
          toast.success(t('mx.ev.deleted'));
        } catch (error) {
          toast.error(saveErrorMessage(error, t));
        }
      }}
    />
  );
}

function useEventColumns(
  canWrite: boolean,
  extra: DataTableColumn<EventDefinition>[],
  onEdit: (event: EventDefinition) => void,
) {
  const t = useContentT();
  return useMemo<DataTableColumn<EventDefinition>[]>(
    () =>
      col.columns([
        col.display({
          id: 'key',
          header: t('mx.ev.key'),
          cell: ({ row }) => <span className="font-mono">{row.original.key}</span>,
        }),
        col.display({ id: 'name', header: t('mx.ev.name'), cell: ({ row }) => row.original.name }),
        ...extra,
        col.display({
          id: 'channels',
          header: t('mx.ev.channels'),
          cell: ({ row }) => row.original.defaultChannels.map((c) => t(`channels.${c}`)).join(', '),
        }),
        col.display({
          id: 'flags',
          header: t('mx.ev.flags'),
          cell: ({ row }) => (
            <span className="flex gap-1">
              {row.original.mandatory ? (
                <Badge variant="warning">{t('mx.ev.mandatory')}</Badge>
              ) : null}
              {row.original.system ? <Badge variant="outline">{t('mx.ev.system')}</Badge> : null}
            </span>
          ),
        }),
        col.display({
          id: 'active',
          header: t('mx.bc.columns.active'),
          cell: ({ row }) => <ActiveBadge active={row.original.active} />,
        }),
        ...(canWrite
          ? [
              col.display({
                id: 'actions',
                header: t('common.actions'),
                cell: ({ row }) => (
                  <span className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={t('mx.ev.editLabel', { key: row.original.key })}
                      onClick={() => onEdit(row.original)}
                    >
                      {t('common.edit')}
                    </Button>
                    <DeleteEvent event={row.original} />
                  </span>
                ),
              }),
            ]
          : []),
      ]),
    [t, canWrite, extra, onEdit],
  );
}

export function EventsPage() {
  const t = useContentT();
  const canWrite = usePermission(PERM.eventsWrite);
  const canReadRules = usePermission(PERM.rulesRead);
  const [contextOf, setContextOf] = useState<EventDefinition | undefined>();
  const query = useEventCatalog();
  const [editing, setEditing] = useState<EventDefinition | undefined>();
  const [open, setOpen] = useState(false);
  const openSheet = useCallback((event?: EventDefinition) => {
    setEditing(event);
    setOpen(true);
  }, []);
  const ruleColumns = useEventRuleColumns(canReadRules, setContextOf);
  const columns = useEventColumns(canWrite, ruleColumns, openSheet);
  const rows = useMemo(() => query.data ?? [], [query.data]);
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('mx.ev.title')}
        description={t('mx.ev.description')}
        actions={
          canWrite ? (
            <Button type="button" onClick={() => openSheet()}>
              {t('mx.ev.create')}
            </Button>
          ) : undefined
        }
      />
      <DataTable<EventDefinition>
        aria-label={t('mx.ev.title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('mx.ev.emptyTitle')}
        emptyDescription={t('mx.ev.emptyDescription')}
      />
      <EventFormSheet open={open} onOpenChange={setOpen} event={editing} />
      <ContextSchemaSheet
        event={contextOf}
        onOpenChange={(next) => {
          if (!next) setContextOf(undefined);
        }}
      />
    </div>
  );
}
