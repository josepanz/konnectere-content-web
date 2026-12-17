import { Badge } from '@konnectere/ui';
import type { ConditionTrace } from '../../api/rules-types';
import { useContentT } from '../../i18n/use-content-t';

const show = (value: unknown): string => {
  if (value === undefined) return '—';
  return typeof value === 'string' ? `"${value}"` : JSON.stringify(value);
};

function TraceNode({ node }: { node: ConditionTrace }) {
  const t = useContentT();
  const label =
    node.kind === 'leaf' || node.path !== undefined
      ? `${node.path ?? ''} ${node.op ? t(`rules.cond.op.${node.op}`) : ''}${
          node.expected !== undefined ? ` ${show(node.expected)}` : ''
        }`.trim()
      : t(`rules.trace.kind.${node.kind ?? 'all'}`);
  return (
    <li className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={node.matched ? 'success' : 'destructive'}>
          {node.matched ? t('rules.trace.pass') : t('rules.trace.fail')}
        </Badge>
        <span className="font-mono text-xs">{label}</span>
        {node.path !== undefined ? (
          <span className="text-xs text-muted-foreground">
            {t('rules.trace.actual', { value: show(node.actual) })}
          </span>
        ) : null}
      </span>
      {node.children && node.children.length > 0 ? (
        <ul className="ml-4 flex flex-col gap-1 border-l border-border pl-3">
          {node.children.map((child, index) => (
            <TraceNode key={index} node={child} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Árbol de evaluación de condiciones: qué se cumplió y qué valor real vio el motor. */
export function ConditionTraceView({ trace }: { trace: ConditionTrace | null }) {
  const t = useContentT();
  if (!trace) return <p className="text-sm text-muted-foreground">{t('rules.trace.none')}</p>;
  return (
    <ul aria-label={t('rules.trace.title')} className="flex flex-col gap-1">
      <TraceNode node={trace} />
    </ul>
  );
}
