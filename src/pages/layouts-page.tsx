import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  ConfirmDialog,
  createDataTableColumns,
  DataTable,
  PageHeader,
  toast,
  type DataTableColumn,
} from '@konnectere/ui';
import { useMemo, useState } from 'react';
import { useDeleteLayout, useLayouts } from '../api/hooks';
import type { Layout } from '../api/types';
import { LayoutFormSheet } from '../components/layout-form-sheet';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { PERM } from '../lib/permissions';
import { problemDetail } from '../lib/problem';

const col = createDataTableColumns<Layout>();

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-4 rounded border border-border"
      style={{ backgroundColor: color }}
    />
  );
}

function DeleteLayoutButton({ layout }: { layout: Layout }) {
  const t = useContentT();
  const remove = useDeleteLayout();
  return (
    <ConfirmDialog
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`${t('common.delete')} ${layout.brandId}`}
        >
          {t('common.delete')}
        </Button>
      }
      title={t('layouts.deleteConfirmTitle')}
      description={t('layouts.deleteConfirmDescription')}
      confirmLabel={t('common.delete')}
      cancelLabel={t('common.cancel')}
      tone="destructive"
      onConfirm={async () => {
        try {
          await remove.mutateAsync(layout.id);
          toast.success(t('layouts.deleted'));
        } catch (error) {
          toast.error(problemDetail(error) ?? t('common.unexpectedError'));
        }
      }}
    />
  );
}

function useLayoutColumns(canWrite: boolean, onEdit: (layout: Layout) => void) {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  const columns = useMemo<DataTableColumn<Layout>[]>(
    () =>
      col.columns([
        col.display({
          id: 'brand',
          header: t('layouts.columns.brand'),
          cell: ({ row }) => (
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => onEdit(row.original)}
            >
              {row.original.brandId}
            </button>
          ),
        }),
        col.display({
          id: 'name',
          header: t('layouts.columns.name'),
          cell: ({ row }) => row.original.name,
        }),
        col.display({
          id: 'colors',
          header: t('layouts.columns.colors'),
          cell: ({ row }) => (
            <span className="flex items-center gap-1">
              <Swatch color={row.original.primaryColor} />
              <Swatch color={row.original.backgroundColor} />
              <Swatch color={row.original.textColor} />
            </span>
          ),
        }),
        col.display({
          id: 'updated',
          header: t('layouts.columns.updated'),
          cell: ({ row }) => formatDateTime(row.original.updatedAt),
        }),
        col.display({
          id: 'actions',
          header: () => <span className="sr-only">{t('common.actions')}</span>,
          cell: ({ row }) =>
            canWrite ? (
              <div className="flex justify-end">
                <DeleteLayoutButton layout={row.original} />
              </div>
            ) : null,
        }),
      ]),
    [t, formatDateTime, canWrite, onEdit],
  );

  return columns;
}

export function LayoutsPage() {
  const t = useContentT();
  const canWrite = usePermission(PERM.templatesWrite);
  const query = useLayouts();
  const [editing, setEditing] = useState<Layout | undefined>();
  const [open, setOpen] = useState(false);

  const openEditor = (layout?: Layout) => {
    setEditing(layout);
    setOpen(true);
  };

  const columns = useLayoutColumns(canWrite, openEditor);

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('layouts.title')}
        description={t('layouts.description')}
        actions={
          canWrite ? <Button onClick={() => openEditor()}>{t('layouts.create')}</Button> : undefined
        }
      />
      <DataTable<Layout>
        aria-label={t('layouts.title')}
        columns={columns}
        data={query.data ?? []}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('layouts.emptyTitle')}
        emptyDescription={t('layouts.emptyDescription')}
        disablePagination
      />
      <LayoutFormSheet
        open={open}
        layout={editing}
        canWrite={canWrite}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
