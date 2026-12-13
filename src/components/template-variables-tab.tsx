import { Alert, AlertDescription, Badge, EmptyState } from '@konnectere/ui';
import { useContentT } from '../i18n/use-content-t';
import { collectVariables } from '../lib/placeholders';
import { placeholderMessage } from '../lib/template-schema';

export interface TemplateVariablesTabProps {
  subject: string;
  bodyHtml: string;
  bodyText: string;
}

/** Variables `{{clave}}` detectadas en el contenido actual del formulario, con dónde se usan. */
export function TemplateVariablesTab({ subject, bodyHtml, bodyText }: TemplateVariablesTabProps) {
  const t = useContentT();
  const { variables, issues } = collectVariables({ subject, bodyHtml, bodyText });
  const fieldLabel = (field: string): string => {
    if (field === 'subject') return t('editor.variables.fields.subject');
    if (field === 'bodyHtml') return t('editor.variables.fields.bodyHtml');
    return t('editor.variables.fields.bodyText');
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('editor.variables.description')}</p>
      {issues.length > 0 ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            <p className="font-medium">{t('editor.variables.issues')}</p>
            <ul className="list-disc pl-5">
              {issues.map((issue, i) => (
                <li key={`${issue.field}-${i}`}>
                  {fieldLabel(issue.field)}: {placeholderMessage(t, issue)}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {variables.length === 0 ? (
        <EmptyState title={t('editor.variables.empty')} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-medium">
                {t('editor.variables.key')}
              </th>
              <th scope="col" className="py-2 font-medium">
                {t('editor.variables.usedIn')}
              </th>
            </tr>
          </thead>
          <tbody>
            {variables.map((variable) => (
              <tr key={variable.key} className="border-b border-border">
                <td className="py-2 pr-4 font-mono text-xs">{`{{${variable.key}}}`}</td>
                <td className="flex flex-wrap gap-1 py-2">
                  {variable.fields.map((field) => (
                    <Badge key={field} variant="secondary">
                      {fieldLabel(field)}
                    </Badge>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
