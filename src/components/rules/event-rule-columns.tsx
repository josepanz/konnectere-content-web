import { Button, createDataTableColumns, type DataTableColumn } from '@konnectere/ui';
import { useMemo } from 'react';
import { Link } from 'react-router';
import type { EventDefinition } from '../../api/messaging-types';
import { useContentT } from '../../i18n/use-content-t';
import { contentPaths } from '../../lib/paths';

const col = createDataTableColumns<EventDefinition>();

/** Columnas del catálogo que aporta el motor de reglas: servicio, contexto y reglas activas. */
export function useEventRuleColumns(
  canReadRules: boolean,
  onContext: (event: EventDefinition) => void,
): DataTableColumn<EventDefinition>[] {
  const t = useContentT();
  return useMemo(
    () => [
      col.display({
        id: 'source',
        header: t('rules.events.source'),
        cell: ({ row }) => row.original.source ?? t('rules.events.systemSource'),
      }),
      col.display({
        id: 'context',
        header: t('rules.events.context'),
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            aria-label={t('rules.events.viewContext', { key: row.original.key })}
            onClick={() => onContext(row.original)}
          >
            {t('rules.events.fields', { n: row.original.contextSchema?.length ?? 0 })}
          </Button>
        ),
      }),
      ...(canReadRules
        ? [
            col.display({
              id: 'rules',
              header: t('rules.events.rules'),
              cell: ({ row }) => (
                <Link
                  className="text-primary hover:underline"
                  to={contentPaths.rulesOfEvent(row.original.key)}
                  aria-label={t('rules.events.rulesOf', { key: row.original.key })}
                >
                  {t('rules.events.rulesCount', { n: row.original.rules?.active ?? 0 })}
                </Link>
              ),
            }),
          ]
        : []),
    ],
    [t, canReadRules, onContext],
  );
}
