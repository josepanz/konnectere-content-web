import { Badge } from '@konnectere/ui';
import type { DeliveryMap, EmissionStatus } from '../../api/rules-types';
import { useContentT } from '../../i18n/use-content-t';

const VARIANT = {
  PROCESSED: 'success',
  PARTIAL: 'warning',
  FAILED: 'destructive',
  NO_RULES: 'outline',
  QUEUED: 'info',
  PROCESSING: 'info',
} as const satisfies Record<
  EmissionStatus,
  'success' | 'warning' | 'destructive' | 'outline' | 'info'
>;

export function EmissionStatusBadge({ status }: { status: EmissionStatus }) {
  const t = useContentT();
  return <Badge variant={VARIANT[status]}>{t(`rules.emissions.statuses.${status}`)}</Badge>;
}

/** Entregas por canal: `Correo 2/0/1` (enviadas / omitidas / fallidas). */
export function DeliverySummary({ deliveries }: { deliveries: DeliveryMap }) {
  const t = useContentT();
  const entries = Object.entries(deliveries) as [
    keyof DeliveryMap & string,
    NonNullable<DeliveryMap[keyof DeliveryMap]>,
  ][];
  if (entries.length === 0) return <span>—</span>;
  return (
    <ul className="flex flex-col text-xs">
      {entries.map(([channel, count]) => (
        <li key={channel}>
          {t('rules.emissions.deliveryLine', {
            channel: t(`channels.${channel}`),
            sent: count.sent,
            skipped: count.skipped,
            failed: count.failed,
          })}
        </li>
      ))}
    </ul>
  );
}
