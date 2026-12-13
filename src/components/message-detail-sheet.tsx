import { usePermission } from '@konnectere/auth-web';
import {
  Alert,
  AlertDescription,
  ErrorState,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
} from '@konnectere/ui';
import type { ReactNode } from 'react';
import { useMessageDetail } from '../api/hooks';
import type { MessageDetail } from '../api/types';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';

import { PERM } from '../lib/permissions';
import { ChannelBadge, StatusBadge } from './badges';
import { HtmlPreview } from './html-preview';

interface AuditedContent {
  to?: string;
  userIds?: string[];
  subject?: string;
  html?: string;
  body?: string;
  text?: string;
}

/** Estrecha el contenido descifrado (forma `unknown` del BFF) a los campos que se muestran. */
export function parseAuditedContent(value: unknown): AuditedContent {
  if (typeof value !== 'object' || value === null) return {};
  const record = value as Record<string, unknown>;
  const str = (key: string): string | undefined =>
    typeof record[key] === 'string' ? record[key] : undefined;
  const userIds = Array.isArray(record['userIds'])
    ? record['userIds'].filter((v): v is string => typeof v === 'string')
    : undefined;
  const out: AuditedContent = {};
  const to = str('to');
  const subject = str('subject');
  const html = str('html') ?? str('body');
  const text = str('text');
  if (to) out.to = to;
  if (userIds && userIds.length > 0) out.userIds = userIds;
  if (subject) out.subject = subject;
  if (html) out.html = html;
  if (text) out.text = text;
  return out;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-all">{children}</dd>
    </>
  );
}

function Timeline({ message }: { message: MessageDetail }) {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  return (
    <ol
      aria-label={t('ledger.detail.timeline')}
      className="flex flex-col gap-3 border-l border-border pl-4"
    >
      <li>
        <p className="text-sm font-medium">{t('ledger.detail.created')}</p>
        <p className="text-xs text-muted-foreground">{formatDateTime(message.createdAt)}</p>
      </li>
      <li>
        <p className="flex items-center gap-2 text-sm font-medium">
          {t('ledger.detail.updated')} <StatusBadge status={message.status} />
        </p>
        <p className="text-xs text-muted-foreground">{formatDateTime(message.updatedAt)}</p>
        {message.error ? <p className="text-xs text-destructive">{message.error}</p> : null}
      </li>
    </ol>
  );
}

function ContentSection({ message }: { message: MessageDetail }) {
  const t = useContentT();
  const canRead = usePermission(PERM.messagesReadContent);
  if (!canRead) {
    return (
      <Alert variant="warning" role="note">
        <AlertDescription>{t('ledger.detail.noPermission')}</AlertDescription>
      </Alert>
    );
  }
  if (!message.hasContent) {
    return <p className="text-sm text-muted-foreground">{t('ledger.detail.noContent')}</p>;
  }
  if (message.content === undefined) {
    return <p className="text-sm text-muted-foreground">{t('ledger.detail.expired')}</p>;
  }
  const content = parseAuditedContent(message.content);
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
        {content.to ? <Row label={t('ledger.detail.contentTo')}>{content.to}</Row> : null}
        {content.userIds ? (
          <Row label={t('ledger.detail.contentUsers')}>{content.userIds.join(', ')}</Row>
        ) : null}
        {content.subject ? (
          <Row label={t('ledger.detail.contentSubject')}>{content.subject}</Row>
        ) : null}
      </dl>
      {content.html ? (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-sm font-medium">{t('ledger.detail.contentHtml')}</h4>
          <HtmlPreview html={content.html} title={t('ledger.detail.contentFrameTitle')} />
        </div>
      ) : null}
      {content.text ? (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-sm font-medium">{t('ledger.detail.contentText')}</h4>
          <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{content.text}</pre>
        </div>
      ) : null}
    </div>
  );
}

type DetailQuery = ReturnType<typeof useMessageDetail>;

function DetailBody({ query }: { query: DetailQuery }) {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  const message = query.data;
  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (query.isError || !message) {
    return (
      <ErrorState
        description={t('ledger.detail.loadError')}
        onRetry={() => void query.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  return (
    <>
      <section aria-labelledby="msg-meta" className="flex flex-col gap-2">
        <h3 id="msg-meta" className="text-sm font-semibold">
          {t('ledger.detail.metadata')}
        </h3>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
          <Row label={t('ledger.detail.id')}>{message.id}</Row>
          <Row label={t('ledger.detail.channel')}>
            <ChannelBadge channel={message.channel} />
          </Row>
          <Row label={t('ledger.detail.provider')}>{message.provider ?? '—'}</Row>
          <Row label={t('ledger.detail.source')}>{message.sourceService}</Row>
          <Row label={t('ledger.detail.userReference')}>{message.userReference ?? '—'}</Row>
          <Row label={t('ledger.detail.requestId')}>{message.requestId ?? '—'}</Row>
          <Row label={t('ledger.detail.recipient')}>{message.recipient ?? '—'}</Row>
          <Row label={t('ledger.detail.template')}>{message.templateKey ?? '—'}</Row>
          <Row label={t('ledger.detail.policy')}>{message.contentPolicy}</Row>
          <Row label={t('ledger.detail.expires')}>{formatDateTime(message.contentExpiresAt)}</Row>
          {message.error ? <Row label={t('ledger.detail.error')}>{message.error}</Row> : null}
        </dl>
      </section>
      <section aria-labelledby="msg-timeline" className="flex flex-col gap-2">
        <h3 id="msg-timeline" className="text-sm font-semibold">
          {t('ledger.detail.timeline')}
        </h3>
        <Timeline message={message} />
      </section>
      <section aria-labelledby="msg-content" className="flex flex-col gap-2">
        <h3 id="msg-content" className="text-sm font-semibold">
          {t('ledger.detail.content')}
        </h3>
        <ContentSection message={message} />
      </section>
    </>
  );
}

export interface MessageDetailSheetProps {
  messageId: string | undefined;
  onClose: () => void;
}

/** Detalle de un mensaje del ledger en un Sheet: metadatos, estados y contenido (sólo con permiso). */
export function MessageDetailSheet({ messageId, onClose }: MessageDetailSheetProps) {
  const t = useContentT();
  const query = useMessageDetail(messageId);
  return (
    <Sheet open={messageId !== undefined} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t('ledger.detail.title')}</SheetTitle>
          <SheetDescription>{t('ledger.detail.description')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-6">
          <DetailBody query={query} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
