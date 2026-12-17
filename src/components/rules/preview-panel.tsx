import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Label,
  Textarea,
  toast,
} from '@konnectere/ui';
import { useId, useState } from 'react';
import { usePreviewRule, useTestRule } from '../../api/rules-hooks';
import type { ContextField, RenderedChannel, RulePreview } from '../../api/rules-types';
import type { Channel } from '../../api/types';
import { useContentT } from '../../i18n/use-content-t';
import { warningText } from '../../lib/rule-warnings';
import { problemDetail } from '../../lib/problem';
import { toRuleInput, type RuleDraft } from '../../lib/rule-draft';
import { buildSampleContext, parseContextText, type ParsedContext } from '../../lib/rule-variables';
import { ConditionTraceView } from './condition-trace';

export interface PreviewPanelProps {
  draft: RuleDraft;
  schema: readonly ContextField[];
  /** Id de la regla ya guardada: habilita "Enviarme prueba". */
  ruleId?: string | undefined;
  /** Hay cambios sin guardar: la prueba usa la versión guardada. */
  dirty: boolean;
}

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

function RecipientsSummary({ recipients }: { recipients: RulePreview['recipients'] }) {
  const t = useContentT();
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold">{t('rules.preview.bySpec')}</h4>
      {recipients.bySpec.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('rules.preview.noRecipients')}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {recipients.bySpec.map((spec, index) => (
            <li key={index}>
              {t('rules.preview.specLine', {
                type: t(`rules.rec.type.${spec.type}`),
                n: spec.count,
              })}
            </li>
          ))}
        </ul>
      )}
      {recipients.sample.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('rules.preview.sample', {
            list: recipients.sample.join(', '),
          })}
        </p>
      ) : null}
    </section>
  );
}

function RenderedChannels({ rendered }: { rendered: RulePreview['rendered'] }) {
  const t = useContentT();
  const channels = Object.entries(rendered) as [Channel, RenderedChannel][];
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold">{t('rules.preview.rendered')}</h4>
      {channels.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('rules.preview.noRendered')}</p>
      ) : (
        channels.map(([channel, rendered]) => (
          <article
            key={channel}
            aria-label={t(`channels.${channel}`)}
            className="flex flex-col gap-1 rounded-md border border-border p-3 text-sm"
          >
            <Badge variant="outline" className="self-start">
              {t(`channels.${channel}`)}
            </Badge>
            {rendered.subject ? <p className="font-semibold">{rendered.subject}</p> : null}
            <p className="whitespace-pre-wrap">{rendered.text}</p>
            {rendered.actionUrl ? (
              <p className="text-xs text-muted-foreground">
                {t('rules.preview.actionUrl')}: <code>{rendered.actionUrl}</code>
              </p>
            ) : null}
          </article>
        ))
      )}
    </section>
  );
}

function PreviewResult({ preview }: { preview: RulePreview }) {
  const t = useContentT();
  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <div className="flex items-center gap-2">
        <Badge variant={preview.matched ? 'success' : 'warning'}>
          {preview.matched ? t('rules.preview.matched') : t('rules.preview.notMatched')}
        </Badge>
        <span className="text-sm">
          {t('rules.preview.recipientsCount', { n: preview.recipients.count })}
        </span>
      </div>
      {preview.warnings.length > 0 ? (
        <Alert variant="warning">
          <AlertTitle>{t('rules.preview.warnings')}</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5">
              {preview.warnings.map((warning, index) => (
                <li key={index}>{warningText(warning, t)}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      <section className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold">{t('rules.preview.conditions')}</h4>
        <ConditionTraceView trace={preview.conditionTrace} />
      </section>
      <RecipientsSummary recipients={preview.recipients} />
      <RenderedChannels rendered={preview.rendered} />
    </div>
  );
}

function testHint(ruleId: string | undefined, dirty: boolean): string {
  if (!ruleId) return 'rules.preview.testNeedsSave';
  return dirty ? 'rules.preview.testSavedVersion' : 'rules.preview.testHelp';
}

function ContextEditor({
  text,
  parsed,
  onChange,
}: {
  text: string;
  parsed: ParsedContext;
  onChange: (next: string) => void;
}) {
  const t = useContentT();
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{t('rules.preview.context')}</Label>
      <Textarea
        id={id}
        rows={10}
        className="font-mono text-xs"
        spellCheck={false}
        value={text}
        aria-invalid={!parsed.ok || undefined}
        aria-describedby={parsed.ok ? undefined : errorId}
        onChange={(event) => onChange(event.target.value)}
      />
      {parsed.ok ? (
        <p className="text-xs text-muted-foreground">{t('rules.preview.contextHelp')}</p>
      ) : (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {t(`rules.preview.contextError.${parsed.reason}`)}
        </p>
      )}
    </div>
  );
}

/** Vista previa sin enviar: contexto de ejemplo editable (precargado con `sample`) y prueba al propio operador. */
export function PreviewPanel({ draft, schema, ruleId, dirty }: PreviewPanelProps) {
  const t = useContentT();
  const [text, setText] = useState(() => pretty(buildSampleContext(schema)));
  const [ranWith, setRanWith] = useState<string | undefined>();
  const currentKey = JSON.stringify([toRuleInput(draft), text]);
  const parsed = parseContextText(text);
  const preview = usePreviewRule();
  const test = useTestRule();
  const run = async () => {
    if (!parsed.ok || draft.eventKey === '') return;
    try {
      await preview.mutateAsync({
        rule: toRuleInput(draft),
        eventKey: draft.eventKey,
        context: parsed.value,
      });
      setRanWith(currentKey);
    } catch (error) {
      toast.error(problemDetail(error) ?? t('rules.preview.error'));
    }
  };
  const sendTest = async () => {
    if (!parsed.ok || !ruleId) return;
    try {
      await test.mutateAsync({ id: ruleId, context: parsed.value });
      toast.success(t('rules.preview.testSent'));
    } catch (error) {
      toast.error(problemDetail(error) ?? t('rules.preview.testError'));
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <ContextEditor text={text} parsed={parsed} onChange={setText} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          loading={preview.isPending}
          disabled={!parsed.ok || draft.eventKey === ''}
          onClick={() => void run()}
        >
          {t('rules.preview.run')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setText(pretty(buildSampleContext(schema)))}
        >
          {t('rules.preview.reset')}
        </Button>
        <Button
          type="button"
          variant="outline"
          loading={test.isPending}
          disabled={!parsed.ok || !ruleId}
          onClick={() => void sendTest()}
        >
          {t('rules.preview.sendTest')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t(testHint(ruleId, dirty))}</p>
      {preview.data && ranWith !== currentKey ? (
        <p role="status" className="text-xs text-warning">
          {t('rules.preview.stale')}
        </p>
      ) : null}
      {preview.data ? <PreviewResult preview={preview.data} /> : null}
    </div>
  );
}
