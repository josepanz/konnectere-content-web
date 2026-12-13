import { usePermission } from '@konnectere/auth-web';
import {
  Badge,
  Button,
  createDataTableColumns,
  DataTable,
  PageHeader,
  type DataTableColumn,
} from '@konnectere/ui';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useTemplates } from '../api/hooks';
import { CHANNELS, type Channel, type Template } from '../api/types';
import { ChannelBadge } from '../components/badges';
import { FilterSelect } from '../components/filter-select';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

const col = createDataTableColumns<Template>();

function useTemplateColumns() {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  const columns = useMemo<DataTableColumn<Template>[]>(
    () =>
      col.columns([
        col.display({
          id: 'key',
          header: t('templates.columns.key'),
          cell: ({ row }) => (
            <Link
              className="font-medium text-primary hover:underline"
              to={contentPaths.template(row.original.id)}
              aria-label={t('templates.open', { key: row.original.key })}
            >
              {row.original.key}
            </Link>
          ),
        }),
        col.display({
          id: 'channel',
          header: t('templates.columns.channel'),
          cell: ({ row }) => <ChannelBadge channel={row.original.channel} />,
        }),
        col.display({
          id: 'locale',
          header: t('templates.columns.locale'),
          cell: ({ row }) => row.original.locale,
        }),
        col.display({
          id: 'version',
          header: t('templates.columns.version'),
          cell: ({ row }) => `v${row.original.version}`,
        }),
        col.display({
          id: 'active',
          header: t('templates.columns.active'),
          cell: ({ row }) => (
            <Badge variant={row.original.active ? 'success' : 'secondary'}>
              {row.original.active ? t('templates.active') : t('templates.inactive')}
            </Badge>
          ),
        }),
        col.display({
          id: 'updated',
          header: t('templates.columns.updated'),
          cell: ({ row }) => formatDateTime(row.original.updatedAt),
        }),
      ]),
    [t, formatDateTime],
  );

  return columns;
}

export function TemplatesPage() {
  const t = useContentT();
  const canWrite = usePermission(PERM.templatesWrite);
  const [channel, setChannel] = useState<Channel | undefined>();
  const [locale, setLocale] = useState<string | undefined>();
  const query = useTemplates({ channel });

  const all = useMemo(() => query.data ?? [], [query.data]);
  const locales = useMemo(() => [...new Set(all.map((tpl) => tpl.locale))].sort(), [all]);
  const activeLocale = locale && locales.includes(locale) ? locale : undefined;
  const rows = useMemo(
    () => (activeLocale ? all.filter((tpl) => tpl.locale === activeLocale) : all),
    [all, activeLocale],
  );

  const columns = useTemplateColumns();

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('templates.title')}
        description={t('templates.description')}
        actions={
          canWrite ? (
            <Button asChild>
              <Link to={contentPaths.newTemplate}>{t('templates.create')}</Link>
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect
          label={t('templates.filterChannel')}
          allLabel={t('common.all')}
          value={channel}
          options={CHANNELS.map((value) => ({ value, label: t(`channels.${value}`) }))}
          onChange={setChannel}
        />
        <FilterSelect
          label={t('templates.filterLocale')}
          allLabel={t('common.all')}
          value={activeLocale}
          options={locales.map((value) => ({ value, label: value }))}
          onChange={setLocale}
        />
      </div>
      <DataTable<Template>
        aria-label={t('templates.title')}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        loading={query.isLoading}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        searchable
        searchPlaceholder={t('common.search')}
        emptyTitle={t('templates.emptyTitle')}
        emptyDescription={t('templates.emptyDescription')}
      />
    </div>
  );
}
