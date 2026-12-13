import { Badge, Button, Popover, PopoverContent, PopoverTrigger } from '@konnectere/ui';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { safeHref, safeImageSrc } from '../lib/safe-url';
import type { InboxNotification } from '../api/messaging-types';
import { useInbox, type UseInboxOptions } from './use-inbox';

export interface NotificationBellProps extends UseInboxOptions {
  /** Navegación interna del shell (rutas relativas); por defecto el `href` navega normalmente. */
  onNavigate?: (path: string) => void;
}

function Item({
  n,
  onRead,
  onRemove,
  onNavigate,
}: {
  n: InboxNotification;
  onRead: () => void;
  onRemove: () => void;
  onNavigate?: ((path: string) => void) | undefined;
}) {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  const action = safeHref(n.actionUrl);
  const link = safeHref(n.link);
  const go = (href: string) => (event: React.MouseEvent) => {
    onRead();
    if (onNavigate && href.startsWith('/')) {
      event.preventDefault();
      onNavigate(href);
    }
  };
  return (
    <li
      className={`flex flex-col gap-1 border-b border-border p-3 ${n.readAt ? 'opacity-70' : ''}`}
    >
      <div className="flex items-center gap-2">
        <Badge variant="outline">{t(`severities.${n.severity}`)}</Badge>
        <strong className="text-sm">{n.title}</strong>
      </div>
      <p className="whitespace-pre-wrap text-sm">{n.body}</p>
      {n.imageUrl ? (
        <img src={safeImageSrc(n.imageUrl)} alt={t('mx.image.alt')} className="max-h-32 rounded" />
      ) : null}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <time dateTime={n.createdAt}>{formatDateTime(n.createdAt)}</time>
        {link ? (
          <a className="text-primary underline" href={link} onClick={go(link)}>
            {t('mx.inbox.open')}
          </a>
        ) : null}
        {action && n.actionLabel ? (
          <a className="font-medium text-primary underline" href={action} onClick={go(action)}>
            {n.actionLabel}
          </a>
        ) : null}
        {n.readAt ? null : (
          <button type="button" className="underline" onClick={onRead}>
            {t('mx.inbox.markRead')}
          </button>
        )}
        <button type="button" className="underline" onClick={onRemove}>
          {t('common.delete')}
        </button>
      </div>
    </li>
  );
}

/** Campana del inbox con contador, lista y actualización en vivo (SSE con reconexión y polling de respaldo). */
export function NotificationBell({ onNavigate, ...options }: NotificationBellProps) {
  const t = useContentT();
  const inbox = useInbox(options);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={
            inbox.unread === 0
              ? t('mx.inbox.bellLabel')
              : t('mx.inbox.bellLabelUnread', { n: inbox.unread })
          }
        >
          <span aria-hidden="true">🔔</span>
          {inbox.unread > 0 ? (
            <Badge variant="destructive">{inbox.unread > 99 ? '99+' : inbox.unread}</Badge>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" aria-label={t('mx.inbox.title')}>
        <div className="flex items-center justify-between border-b border-border p-3">
          <h2 className="text-sm font-semibold">{t('mx.inbox.title')}</h2>
          <Button
            type="button"
            variant="ghost"
            disabled={inbox.unread === 0}
            onClick={() => void inbox.markAllRead()}
          >
            {t('mx.inbox.markAll')}
          </Button>
        </div>
        {inbox.status === 'loading' ? (
          <p role="status" className="p-3 text-sm">
            {t('common.loading')}
          </p>
        ) : null}
        {inbox.status === 'error' ? (
          <div role="alert" className="flex items-center gap-2 p-3 text-sm">
            {t('common.loadError')}
            <Button type="button" variant="outline" onClick={() => void inbox.reload()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : null}
        {inbox.status === 'ready' && inbox.items.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">{t('mx.inbox.empty')}</p>
        ) : null}
        <ul className="max-h-96 overflow-y-auto" aria-label={t('mx.inbox.title')}>
          {inbox.items.map((n) => (
            <Item
              key={n.id}
              n={n}
              onNavigate={onNavigate}
              onRead={() => void inbox.markRead(n.id)}
              onRemove={() => void inbox.remove(n.id)}
            />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
