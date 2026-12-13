import { ErrorState, toast } from '@konnectere/ui';
import { useEffect, useState } from 'react';
import type { PreferenceItem } from '../api/messaging-types';
import type { Channel } from '../api/types';
import { useContentT } from '../i18n/use-content-t';
import { saveErrorMessage } from '../lib/save-error';
import { useInboxClient } from './inbox-context';

/** Preferencias de canal por evento del propio usuario; los eventos obligatorios (seguridad) vienen bloqueados. */
export function NotificationPreferences() {
  const t = useContentT();
  const client = useInboxClient();
  const [items, setItems] = useState<PreferenceItem[] | undefined>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    client.inbox
      .preferences()
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client, attempt]);

  const toggle = async (eventKey: string, channel: Channel, enabled: boolean) => {
    setSaving(true);
    try {
      setItems((await client.inbox.savePreferences([{ eventKey, channel, enabled }])).items);
      toast.success(t('mx.prefs.saved'));
    } catch (error) {
      toast.error(saveErrorMessage(error, t));
    } finally {
      setSaving(false);
    }
  };

  if (failed)
    return (
      <ErrorState
        description={t('common.loadError')}
        onRetry={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
        retryLabel={t('common.retry')}
      />
    );
  if (!items) return <p role="status">{t('common.loading')}</p>;
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">{t('mx.prefs.empty')}</p>;
  return (
    <ul className="flex max-w-2xl flex-col gap-3" aria-label={t('mx.prefs.title')}>
      {items.map((item) => (
        <li key={item.eventKey} className="flex flex-col gap-1 rounded-lg border border-border p-3">
          <strong>{item.name}</strong>
          {item.description ? (
            <p className="text-sm text-muted-foreground">{item.description}</p>
          ) : null}
          {item.mandatory ? <p className="text-xs">{t('mx.prefs.mandatoryNote')}</p> : null}
          <div className="flex flex-wrap gap-4">
            {item.channels.map((c) => (
              <label key={c.channel} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={c.enabled}
                  disabled={c.locked || saving}
                  aria-label={`${item.name} · ${t(`channels.${c.channel}`)}`}
                  onChange={(e) => void toggle(item.eventKey, c.channel, e.target.checked)}
                />
                {t(`channels.${c.channel}`)}
              </label>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
