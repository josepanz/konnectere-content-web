import { Badge } from '@konnectere/ui';
import type { Channel, MessageStatus } from '../api/types';
import { useT } from '../i18n/i18n';

const STATUS_VARIANT = {
  PENDING: 'info',
  ACCEPTED: 'success',
  REJECTED: 'destructive',
  UNAVAILABLE: 'warning',
} as const satisfies Record<MessageStatus, 'info' | 'success' | 'destructive' | 'warning'>;

export function StatusBadge({ status }: { status: MessageStatus }) {
  const t = useT();
  return <Badge variant={STATUS_VARIANT[status]}>{t.statuses[status]}</Badge>;
}

export function ChannelBadge({ channel }: { channel: Channel }) {
  const t = useT();
  return <Badge variant="outline">{t.channels[channel]}</Badge>;
}
