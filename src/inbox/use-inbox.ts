import { useCallback, useEffect, useState } from 'react';
import type { InboxNotification } from '../api/messaging-types';
import { useInboxClient } from './inbox-context';

/** Subconjunto de `EventSource` que usamos (inyectable para tests). */
export interface StreamSource {
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void;
  close(): void;
  onerror: ((event: Event) => void) | null;
}
export type StreamFactory = (url: string) => StreamSource;

const defaultFactory: StreamFactory = (url) =>
  new EventSource(url, { withCredentials: true }) as unknown as StreamSource;

export interface UseInboxOptions {
  /** Fábrica del stream SSE (por defecto `EventSource`). */
  createStream?: StreamFactory;
  /** Intervalo de polling cuando el stream no se puede sostener (ms). */
  pollMs?: number;
  /** Intentos de reconexión SSE antes de caer a polling. */
  maxRetries?: number;
}

export interface InboxState {
  items: InboxNotification[];
  unread: number;
  status: 'loading' | 'ready' | 'error';
  live: 'sse' | 'polling';
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<void>;
  remove(id: string): Promise<void>;
  reload(): Promise<void>;
}

const parse = <T>(event: MessageEvent<string>): T | undefined => {
  try {
    return JSON.parse(event.data) as T;
  } catch {
    return undefined;
  }
};

interface StreamCallbacks {
  onCreated(item: InboxNotification): void;
  onRead(id: string): void;
  onCount(count: number): void;
  onPolling(): void;
  poll(): void;
}

interface StreamConfig {
  url: string;
  create: StreamFactory;
  pollMs: number;
  maxRetries: number;
}

/**
 * Conecta el SSE con reconexión de backoff exponencial (1 s, 2 s, 4 s... hasta 30 s). Superados `maxRetries` intentos
 * seguidos sin recibir datos cae a polling. Devuelve la función de limpieza.
 */
export function connectStream(config: StreamConfig, cb: StreamCallbacks): () => void {
  let stream: StreamSource | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let poller: ReturnType<typeof setInterval> | undefined;
  let retries = 0;
  let stopped = false;

  const fail = () => {
    stream?.close();
    retries += 1;
    if (retries > config.maxRetries) {
      cb.onPolling();
      poller = setInterval(cb.poll, config.pollMs);
      return;
    }
    timer = setTimeout(connect, Math.min(1000 * 2 ** (retries - 1), 30_000));
  };

  function connect() {
    if (stopped) return;
    const source = config.create(config.url);
    stream = source;
    source.addEventListener('notification.created', (e) => {
      const item = parse<InboxNotification>(e);
      if (item) cb.onCreated(item);
    });
    source.addEventListener('notification.read', (e) => {
      const read = parse<{ id: string }>(e);
      if (read) cb.onRead(read.id);
    });
    source.addEventListener('unread-count', (e) => {
      const count = parse<{ count: number }>(e);
      if (!count) return;
      retries = 0;
      cb.onCount(count.count);
    });
    source.onerror = fail;
  }
  connect();
  return () => {
    stopped = true;
    stream?.close();
    if (timer) clearTimeout(timer);
    if (poller) clearInterval(poller);
  };
}

const nowIso = () => new Date().toISOString();

/** Lista + contador del inbox con actualización en vivo por SSE (reconexión con backoff y fallback a polling). */
export function useInbox(options: UseInboxOptions = {}): InboxState {
  const client = useInboxClient();
  const { createStream = defaultFactory, pollMs = 30_000, maxRetries = 3 } = options;
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [status, setStatus] = useState<InboxState['status']>('loading');
  const [live, setLive] = useState<InboxState['live']>('sse');

  const reload = useCallback(async () => {
    try {
      const [page, count] = await Promise.all([
        client.inbox.list({ limit: 20 }),
        client.inbox.unreadCount(),
      ]);
      setItems(page.items);
      setUnread(count.count);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [client]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([client.inbox.list({ limit: 20 }), client.inbox.unreadCount()])
      .then(([page, count]) => {
        if (cancelled) return;
        setItems(page.items);
        setUnread(count.count);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    const disconnect = connectStream(
      { url: client.inbox.streamUrl(), create: createStream, pollMs, maxRetries },
      {
        onCreated: (item) => setItems((prev) => [item, ...prev.filter((p) => p.id !== item.id)]),
        onRead: (id) =>
          setItems((prev) =>
            prev.map((p) => (p.id === id ? { ...p, readAt: p.readAt ?? nowIso() } : p)),
          ),
        onCount: setUnread,
        onPolling: () => setLive('polling'),
        poll: () => void reload(),
      },
    );
    return () => {
      cancelled = true;
      disconnect();
    };
  }, [client, createStream, pollMs, maxRetries, reload]);

  const markRead = useCallback(
    async (id: string) => {
      await client.inbox.markRead(id);
      setItems((prev) =>
        prev.map((p) => (p.id === id ? { ...p, readAt: p.readAt ?? nowIso() } : p)),
      );
      setUnread((n) => Math.max(0, n - 1));
    },
    [client],
  );
  const markAllRead = useCallback(async () => {
    await client.inbox.markAllRead();
    setItems((prev) => prev.map((p) => ({ ...p, readAt: p.readAt ?? nowIso() })));
    setUnread(0);
  }, [client]);
  const remove = useCallback(
    async (id: string) => {
      await client.inbox.remove(id);
      await reload();
    },
    [client, reload],
  );

  return { items, unread, status, live, markRead, markAllRead, remove, reload };
}
