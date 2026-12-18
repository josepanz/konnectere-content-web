import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@konnectere/ui';
import { Link, useParams } from 'react-router';
import { useEmission } from '../api/rules-hooks';
import type { EmissionDetail, RuleEvaluation } from '../api/rules-types';
import { ConditionTraceView } from '../components/rules/condition-trace';
import { DeliverySummary, EmissionStatusBadge } from '../components/rules/emission-badges';
import { useContentT, useFormatDateTime } from '../i18n/use-content-t';
import { warningText } from '../lib/rule-warnings';
import { contentPaths } from '../lib/paths';

function Evaluation({ evaluation }: { evaluation: RuleEvaluation }) {
  const t = useContentT();
  const skips = Object.entries(evaluation.skipReasons ?? {});
  return (
    <article
      aria-label={evaluation.ruleName}
      className="flex flex-col gap-3 rounded-lg border border-border p-4"
    >
      <header className="flex flex-wrap items-center gap-2">
        <Link
          className="font-semibold text-primary hover:underline"
          to={contentPaths.rule(evaluation.ruleId)}
        >
          {evaluation.ruleName}
        </Link>
        <Badge variant={evaluation.matched ? 'success' : 'outline'}>
          {evaluation.matched ? t('rules.preview.matched') : t('rules.preview.notMatched')}
        </Badge>
      </header>
      {evaluation.error ? (
        <Alert variant="destructive">
          <AlertDescription>{evaluation.error}</AlertDescription>
        </Alert>
      ) : null}
      <section className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{t('rules.emissions.whyTitle')}</h3>
        <ConditionTraceView trace={evaluation.conditionTrace} />
      </section>
      {evaluation.matched ? (
        <>
          <section className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">
              {t('rules.preview.recipientsCount', { n: evaluation.recipients.count })}
            </h3>
            <ul className="text-sm">
              {evaluation.recipients.bySpec.map((spec, index) => (
                <li key={index}>
                  {t('rules.preview.specLine', {
                    type: t(`rules.rec.type.${spec.type}`),
                    n: spec.count,
                  })}
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">{t('rules.emissions.deliveries')}</h3>
            <DeliverySummary deliveries={evaluation.deliveries} />
            {skips.length > 0 ? (
              <ul className="text-xs text-muted-foreground">
                {skips.map(([reason, count]) => (
                  <li key={reason}>{t('rules.emissions.skip', { reason, n: count })}</li>
                ))}
              </ul>
            ) : null}
          </section>
        </>
      ) : null}
      {evaluation.warnings.length > 0 ? (
        <Alert variant="warning">
          <AlertDescription>
            <ul className="list-disc pl-5">
              {evaluation.warnings.map((warning, index) => (
                <li key={index}>{warningText(warning, t)}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
    </article>
  );
}

function resourceRef(emission: EmissionDetail): string | undefined {
  if (!emission.resourceId) return undefined;
  const type = emission.resourceType ? `${emission.resourceType}:` : '';
  return type + emission.resourceId;
}

function EmissionFacts({
  emission,
  resource,
}: {
  emission: EmissionDetail;
  resource: string | undefined;
}) {
  const t = useContentT();
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <dt className="text-muted-foreground">{t('rules.emissions.status')}</dt>
        <dd>
          <EmissionStatusBadge status={emission.status} />
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t('rules.emissions.rulesMatched')}</dt>
        <dd>{emission.rulesMatched}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t('rules.list.recipients')}</dt>
        <dd>{emission.recipients}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t('rules.emissions.deliveries')}</dt>
        <dd>
          <DeliverySummary deliveries={emission.deliveries} />
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t('rules.emissions.actor')}</dt>
        <dd className="font-mono text-xs">{emission.actorId ?? '—'}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t('rules.emissions.resource')}</dt>
        <dd className="font-mono text-xs">
          {resource ? (
            <Link
              className="text-primary hover:underline"
              to={contentPaths.emissionsOfResource(resource)}
            >
              {resource}
            </Link>
          ) : (
            '—'
          )}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t('rules.emissions.traceId')}</dt>
        <dd className="font-mono text-xs">{emission.traceId ?? '—'}</dd>
      </div>
    </dl>
  );
}

/** Detalle de una ejecución: por qué matcheó (o no) cada regla, a cuántos llegó por canal y los errores. */
export function EmissionDetailPage() {
  const t = useContentT();
  const formatDateTime = useFormatDateTime();
  const { id } = useParams();
  const query = useEmission(id);
  if (query.isLoading) return <Skeleton className="m-6 h-64" />;
  if (query.isError || !query.data) {
    return (
      <ErrorState
        title={t('common.loadError')}
        onRetry={() => void query.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  const emission = query.data;
  const resource = resourceRef(emission);
  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHeader
        title={emission.eventKey}
        description={t('rules.emissions.detailDescription', {
          source: emission.source,
          date: formatDateTime(emission.receivedAt),
        })}
        actions={
          <Button asChild variant="outline">
            <Link to={contentPaths.emissions}>{t('common.back')}</Link>
          </Button>
        }
      />
      <EmissionFacts emission={emission} resource={resource} />
      {emission.error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{emission.error}</AlertDescription>
        </Alert>
      ) : null}
      <section className="flex flex-col gap-3" aria-labelledby="em-evals">
        <h2 id="em-evals" className="text-base font-semibold">
          {t('rules.emissions.evaluations')}
        </h2>
        {emission.evaluation.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('rules.emissions.noEvaluations')}</p>
        ) : (
          emission.evaluation.map((evaluation) => (
            <Evaluation key={evaluation.ruleId} evaluation={evaluation} />
          ))
        )}
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="em-context">
        <h2 id="em-context" className="text-base font-semibold">
          {t('rules.emissions.context')}
        </h2>
        <pre className="max-h-96 overflow-auto rounded-md border border-border bg-muted p-3 text-xs">
          {JSON.stringify(emission.context, null, 2)}
        </pre>
      </section>
    </div>
  );
}
