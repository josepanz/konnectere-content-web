import { Badge } from '@konnectere/ui';
import type { Channel, MessageStatus } from '../api/types';
import { useContentT } from '../i18n/use-content-t';

const STATUS_VARIANT = {
  PENDING: 'info',
  ACCEPTED: 'success',
  REJECTED: 'destructive',
  UNAVAILABLE: 'warning',
} as const satisfies Record<MessageStatus, 'info' | 'success' | 'destructive' | 'warning'>;

export function StatusBadge({ status }: { status: MessageStatus }) {
  const t = useContentT();
  return <Badge variant={STATUS_VARIANT[status]}>{t(`statuses.${status}`)}</Badge>;
}

export function ChannelBadge({ channel }: { channel: Channel }) {
  const t = useContentT();
  return <Badge variant="outline">{t(`channels.${channel}`)}</Badge>;
}
