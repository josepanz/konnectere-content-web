import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@konnectere/ui';
import { useEffect, useRef, useState } from 'react';
import type { PendingAnnouncement } from '../api/messaging-types';
import { useContentT } from '../i18n/use-content-t';
import { safeHref, safeImageSrc } from '../lib/safe-url';
import { useInboxClient } from './inbox-context';

export interface LoginAnnouncementsProps {
  /** Navegación interna del shell para rutas relativas. */
  onNavigate?: (path: string) => void;
  /** Se invoca cuando no quedan anuncios por mostrar. */
  onDone?: () => void;
}

/**
 * Popups al login: consulta los pendientes (ya ordenados por prioridad y filtrados por el tope diario), los muestra de a
 * uno y registra cada visualización (`POST .../shown`). Montar una sola vez tras el login.
 */
export function LoginAnnouncements({ onNavigate, onDone }: LoginAnnouncementsProps) {
  const t = useContentT();
  const client = useInboxClient();
  const [queue, setQueue] = useState<PendingAnnouncement[]>([]);
  const registered = useRef(new Set<string>());
  const current = queue[0];

  useEffect(() => {
    let cancelled = false;
    client.inbox
      .pendingAnnouncements()
      .then((res) => {
        if (!cancelled) setQueue(res.items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client]);

  useEffect(() => {
    if (!current || registered.current.has(current.id)) return;
    registered.current.add(current.id);
    // Si falla el registro, el anuncio igual se mostró: no se bloquea al usuario.
    client.inbox.announcementShown(current.id).catch(() => undefined);
  }, [client, current]);

  const next = () => {
    setQueue((q) => {
      const rest = q.slice(1);
      if (rest.length === 0) onDone?.();
      return rest;
    });
  };
  if (!current) return null;
  const action = safeHref(current.actionUrl);
  const link = safeHref(current.link);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : next())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{current.title}</DialogTitle>
          <DialogDescription className="whitespace-pre-wrap">{current.body}</DialogDescription>
        </DialogHeader>
        {current.imageUrl ? (
          <img
            src={safeImageSrc(current.imageUrl)}
            alt={t('mx.image.alt')}
            className="max-h-60 rounded"
          />
        ) : null}
        {queue.length > 1 ? (
          <p className="text-xs text-muted-foreground">
            {t('mx.inbox.remaining', { n: queue.length - 1 })}
          </p>
        ) : null}
        <DialogFooter>
          {link ? (
            <Button asChild variant="ghost">
              <a href={link}>{t('mx.inbox.open')}</a>
            </Button>
          ) : null}
          {action && current.actionLabel ? (
            <Button
              asChild
              onClick={(event) => {
                if (onNavigate && action.startsWith('/')) {
                  event.preventDefault();
                  onNavigate(action);
                }
                next();
              }}
            >
              <a href={action}>{current.actionLabel}</a>
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={next}>
            {queue.length > 1 ? t('mx.inbox.next') : t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
