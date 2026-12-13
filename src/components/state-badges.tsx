import { Badge } from '@konnectere/ui';
import type { BroadcastStatus } from '../api/messaging-types';
import { useContentT } from '../i18n/use-content-t';

const VARIANT = {
  SCHEDULED: 'info',
  SENDING: 'warning',
  SENT: 'success',
  FAILED: 'destructive',
} as const satisfies Record<BroadcastStatus, 'info' | 'warning' | 'success' | 'destructive'>;

export function BroadcastStatusBadge({ status }: { status: BroadcastStatus }) {
  const t = useContentT();
  return <Badge variant={VARIANT[status]}>{t(`mx.bc.statuses.${status}`)}</Badge>;
}

export function ActiveBadge({ active, deleted }: { active: boolean; deleted?: boolean }) {
  const t = useContentT();
  if (deleted) return <Badge variant="destructive">{t('mx.common.deleted')}</Badge>;
  return (
    <Badge variant={active ? 'success' : 'outline'}>
      {active ? t('mx.common.active') : t('mx.common.inactive')}
    </Badge>
  );
}
