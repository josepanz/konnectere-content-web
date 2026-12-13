import { Badge, EmptyState, ErrorState, Spinner } from '@konnectere/ui';
import { Link } from 'react-router';
import { useTemplateHistory } from '../api/hooks';
import type { Template } from '../api/types';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { contentPaths } from '../lib/paths';

/** Versiones de la misma clave, canal e idioma (el BFF lista todas las versiones por `key`). */
export function TemplateHistoryTab({ template }: { template: Template }) {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  const query = useTemplateHistory(template.key);
  if (query.isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Spinner />
      </div>
    );
  }
  if (query.isError) {
    return (
      <ErrorState
        description={t('common.loadError')}
        onRetry={() => void query.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  const versions = (query.data ?? [])
    .filter((v) => v.channel === template.channel && v.locale === template.locale)
    .sort((a, b) => b.version - a.version);
  if (versions.length <= 1) return <EmptyState title={t('editor.history.empty')} />;
  return (
    <table className="w-full text-sm" aria-label={t('editor.history.title')}>
      <thead>
        <tr className="border-b border-border text-left text-muted-foreground">
          <th scope="col" className="py-2 font-medium">
            {t('editor.history.columns.version')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('editor.history.columns.state')}
          </th>
          <th scope="col" className="py-2 font-medium">
            {t('editor.history.columns.updated')}
          </th>
          <th scope="col" className="py-2" />
        </tr>
      </thead>
      <tbody>
        {versions.map((v) => (
          <tr key={v.id} className="border-b border-border">
            <td className="py-2">v{v.version}</td>
            <td className="flex gap-1 py-2">
              <Badge variant={v.active ? 'success' : 'secondary'}>
                {v.active ? t('templates.active') : t('templates.inactive')}
              </Badge>
              {v.id === template.id ? (
                <Badge variant="outline">{t('editor.history.current')}</Badge>
              ) : null}
            </td>
            <td className="py-2">{formatDateTime(v.updatedAt)}</td>
            <td className="py-2 text-right">
              {v.id === template.id ? null : (
                <Link className="text-primary hover:underline" to={contentPaths.template(v.id)}>
                  {t('editor.history.open')} v{v.version}
                </Link>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
