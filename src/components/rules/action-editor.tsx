import type { ContextField, RuleAction } from '../../api/rules-types';
import { useContentT } from '../../i18n/use-content-t';
import { validateAction } from '../../lib/rule-variables';
import { VariableField } from './variable-field';

export interface ActionEditorProps {
  value: RuleAction | null;
  onChange: (next: RuleAction | null) => void;
  schema: readonly ContextField[];
}

const EMPTY: RuleAction = {};

/** Etiqueta + URL con variables y validación en vivo (relativa o https, variables conocidas). */
export function ActionEditor({ value, onChange, schema }: ActionEditorProps) {
  const t = useContentT();
  const action = value ?? EMPTY;
  const issues = validateAction(value, schema);
  const label = action.label ?? '';
  const urlTemplate = action.urlTemplate ?? '';
  const empty = label.trim() === '' && urlTemplate.trim() === '';
  const labelIssue = issues.some((i) => i.code === 'labelRequired');
  const urlIssues = issues.filter((i) => i.code !== 'labelRequired');
  return (
    <div className="flex flex-col gap-3">
      <VariableField
        label={t('rules.action.label')}
        value={label}
        maxLength={40}
        schema={schema}
        invalid={labelIssue}
        hint={labelIssue ? t('rules.action.issue.labelRequired') : t('rules.action.labelHelp')}
        onChange={(label) => onChange({ ...action, label })}
      />
      <VariableField
        label={t('rules.action.url')}
        value={urlTemplate}
        maxLength={2000}
        schema={schema}
        invalid={urlIssues.some((i) => i.severity === 'error')}
        hint={t('rules.action.urlHelp')}
        onChange={(urlTemplate) => onChange({ ...action, urlTemplate })}
      />
      <div aria-live="polite" className="text-xs">
        {empty ? (
          <p className="text-muted-foreground">{t('rules.action.optional')}</p>
        ) : urlIssues.length === 0 && !labelIssue ? (
          <p className="text-success">{t('rules.action.ok')}</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {urlIssues.map((issue) => (
              <li
                key={`${issue.code}-${issue.detail ?? ''}`}
                className={issue.severity === 'error' ? 'text-destructive' : 'text-warning'}
              >
                {t(`rules.action.issue.${issue.code}`, { detail: issue.detail ?? '' })}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
