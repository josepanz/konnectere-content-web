import { Alert, AlertDescription, Button, Input, Label } from '@konnectere/ui';
import { useId, useState } from 'react';
import { useValidateCsv } from '../api/messaging-hooks';
import type { CsvReport, Selector, TargetType } from '../api/messaging-types';
import { useContentT } from '../i18n/use-content-t';
import { problemDetail } from '../lib/problem';

interface CsvImportProps {
  type: Exclude<TargetType, 'ALL'>;
  /** Reemplaza los selectores del formulario con los válidos del CSV. */
  onApply: (selectors: Selector[]) => void;
}

function InvalidRows({ report }: { report: CsvReport }) {
  const t = useContentT();
  if (report.invalidCount === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-medium text-destructive">
        {t('mx.csv.invalidTitle', { n: report.invalidCount })}
      </p>
      <table
        className="w-full text-left text-xs"
        aria-label={t('mx.csv.invalidTitle', { n: report.invalidCount })}
      >
        <thead>
          <tr>
            <th className="pr-3">{t('mx.csv.row')}</th>
            <th className="pr-3">{t('mx.csv.reason')}</th>
            <th>{t('mx.csv.values')}</th>
          </tr>
        </thead>
        <tbody>
          {report.invalid.map((row) => (
            <tr key={row.row}>
              <td className="pr-3">{row.row}</td>
              <td className="pr-3">{row.reason}</td>
              <td className="font-mono">{Object.values(row.values).join(' | ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {report.invalidCount > report.invalid.length ? (
        <p className="text-xs text-muted-foreground">
          {t('mx.csv.truncated', { shown: report.invalid.length, total: report.invalidCount })}
        </p>
      ) : null}
    </div>
  );
}

/** Carga de destinatarios por CSV: el BFF valida y devuelve el reporte; el usuario decide aplicarlo. */
export function CsvImport({ type, onApply }: CsvImportProps) {
  const t = useContentT();
  const id = useId();
  const validate = useValidateCsv();
  const [error, setError] = useState<string | undefined>();
  const [report, setReport] = useState<CsvReport | undefined>();

  const onFile = async (file: File | undefined) => {
    setError(undefined);
    setReport(undefined);
    if (!file) return;
    try {
      setReport(await validate.mutateAsync({ type, csv: await file.text() }));
    } catch (failure) {
      setError(problemDetail(failure) ?? t('mx.csv.error'));
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      <Label htmlFor={id}>{t('mx.csv.label')}</Label>
      <Input
        id={id}
        type="file"
        accept=".csv,text/csv"
        onChange={(event) => void onFile(event.target.files?.[0])}
      />
      <p className="text-xs text-muted-foreground">{t('mx.csv.help', { type })}</p>
      {validate.isPending ? <p role="status">{t('common.loading')}</p> : null}
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {report ? (
        <div className="flex flex-col gap-2" role="status">
          <p className="text-sm">
            {t('mx.csv.summary', {
              total: report.total,
              valid: report.valid,
              dup: report.duplicates,
              invalid: report.invalidCount,
            })}
          </p>
          <InvalidRows report={report} />
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={report.valid === 0}
              onClick={() => onApply(report.selectors)}
            >
              {t('mx.csv.apply', { n: report.valid })}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
