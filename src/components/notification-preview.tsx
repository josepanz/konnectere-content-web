import { Badge } from '@konnectere/ui';
import { useContentT } from '../i18n/use-content-t';
import { safeHref, safeImageSrc } from '../lib/safe-url';
import type { Severity } from '../api/types';

interface NotificationPreviewProps {
  title: string;
  body: string;
  severity: Severity;
  actionLabel?: string | undefined;
  actionUrl?: string | undefined;
  imageUrl?: string | undefined;
}

/** Vista previa de cómo se verá la notificación en el inbox del usuario. */
export function NotificationPreview(props: NotificationPreviewProps) {
  const t = useContentT();
  const href = safeHref(props.actionUrl);
  return (
    <section
      aria-label={t('mx.preview.title')}
      className="flex flex-col gap-2 rounded-lg border border-border p-3"
    >
      <h3 className="text-sm font-semibold text-muted-foreground">{t('mx.preview.title')}</h3>
      <div className="flex flex-col gap-1 rounded-md bg-muted/40 p-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline">{t(`severities.${props.severity}`)}</Badge>
          <strong>{props.title || t('mx.preview.noTitle')}</strong>
        </div>
        <p className="whitespace-pre-wrap text-sm">{props.body || t('mx.preview.noBody')}</p>
        {props.imageUrl ? (
          <img
            src={safeImageSrc(props.imageUrl)}
            alt={t('mx.image.alt')}
            className="max-h-32 rounded"
          />
        ) : null}
        {props.actionLabel && href ? (
          <span className="text-sm font-medium text-primary underline">{props.actionLabel}</span>
        ) : null}
      </div>
    </section>
  );
}
