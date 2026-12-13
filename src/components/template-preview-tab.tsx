import { useTheme } from '@konnectere/ui';
import {
  Alert,
  AlertDescription,
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@konnectere/ui';
import { useId, useState } from 'react';
import { usePreviewDraft } from '../api/hooks';
import type { Channel } from '../api/types';
import { useContentT } from '../i18n/use-content-t';
import { problemDetail } from '../lib/problem';
import { sampleData } from '../lib/placeholders';
import { HtmlPreview } from './html-preview';

const DEFAULT_BRAND = '__default__';

export interface TemplatePreviewTabProps {
  channel: Channel;
  locale: string;
  /** Contenido actual del editor (borrador, guardado o no). */
  subject: string;
  bodyHtml: string;
  bodyText: string;
  /** Variables detectadas en el contenido actual (para el JSON inicial). */
  variableKeys: readonly string[];
}

/** Parsea el JSON de datos: debe ser un objeto. Devuelve el error ya traducido si no lo es. */
export function parseTemplateData(
  raw: string,
  messages: { invalidJson: string; notObject: string },
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: messages.invalidJson };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: messages.notObject };
  }
  return { ok: true, data: parsed as Record<string, unknown> };
}

/** Arma el borrador a enviar: sólo manda lo que el canal usa (el HTML es exclusivo de correo). */
export function draftFromEditor({
  channel,
  subject,
  bodyHtml,
  bodyText,
}: Pick<TemplatePreviewTabProps, 'channel' | 'subject' | 'bodyHtml' | 'bodyText'>): {
  subject?: string;
  html?: string;
  text?: string;
} {
  return {
    ...(subject.trim() !== '' ? { subject } : {}),
    ...(channel === 'email' && bodyHtml.trim() !== '' ? { html: bodyHtml } : {}),
    ...(bodyText.trim() !== '' ? { text: bodyText } : {}),
  };
}

type PreviewData = NonNullable<ReturnType<typeof usePreviewDraft>['data']>;

interface DataFieldProps {
  raw: string;
  parseError: string | undefined;
  onChange: (value: string) => void;
}

function DataField({ raw, parseError, onChange }: DataFieldProps) {
  const t = useContentT();
  const dataId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={dataId}>{t('editor.preview.data')}</Label>
      <Textarea
        id={dataId}
        className="min-h-48 font-mono text-xs"
        spellCheck={false}
        value={raw}
        aria-invalid={parseError ? true : undefined}
        aria-describedby={`${dataId}-help`}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={`${dataId}-help`} className="text-xs text-muted-foreground">
        {t('editor.preview.dataHelp')}
      </p>
      {parseError ? (
        <p role="alert" className="text-sm text-destructive">
          {parseError}
        </p>
      ) : null}
    </div>
  );
}

function BrandSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useContentT();
  const { brands } = useTheme();
  const brandId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={brandId}>{t('editor.preview.brand')}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={brandId} aria-label={t('editor.preview.brand')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_BRAND}>{t('editor.preview.defaultBrand')}</SelectItem>
          {brands.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function PreviewResult({ result }: { result: PreviewData }) {
  const t = useContentT();
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t('editor.preview.meta', { locale: result.locale })}
      </p>
      {result.subject ? (
        <div>
          <h4 className="text-sm font-medium">{t('editor.preview.subject')}</h4>
          <p className="text-sm">{result.subject}</p>
        </div>
      ) : null}
      {result.html ? (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-sm font-medium">{t('editor.preview.html')}</h4>
          <HtmlPreview html={result.html} title={t('editor.preview.frameTitle')} />
          <p className="text-xs text-muted-foreground">{t('editor.preview.sandboxNote')}</p>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <h4 className="text-sm font-medium">{t('editor.preview.text')}</h4>
        <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{result.text}</pre>
      </div>
    </>
  );
}

export function TemplatePreviewTab({
  channel,
  locale,
  subject,
  bodyHtml,
  bodyText,
  variableKeys,
}: TemplatePreviewTabProps) {
  const t = useContentT();
  const [raw, setRaw] = useState(() => JSON.stringify(sampleData(variableKeys), null, 2));
  const [brand, setBrand] = useState(DEFAULT_BRAND);
  const [parseError, setParseError] = useState<string | undefined>();
  const preview = usePreviewDraft();
  const result = preview.data;

  const run = () => {
    const parsed = parseTemplateData(raw, {
      invalidJson: t('editor.preview.invalidJson'),
      notObject: t('editor.preview.notObject'),
    });
    if (!parsed.ok) {
      setParseError(parsed.error);
      return;
    }
    const draft = draftFromEditor({ channel, subject, bodyHtml, bodyText });
    if (draft.text === undefined && draft.html === undefined) {
      setParseError(t('editor.preview.missingContent'));
      return;
    }
    setParseError(undefined);
    preview.mutate({
      channel,
      locale,
      ...draft,
      templateData: parsed.data,
      ...(brand !== DEFAULT_BRAND ? { brandId: brand } : {}),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="info" role="note">
        <AlertDescription>{t('editor.preview.notice')}</AlertDescription>
      </Alert>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <DataField
            raw={raw}
            parseError={parseError}
            onChange={(value) => {
              setRaw(value);
              setParseError(undefined);
            }}
          />
          {channel === 'email' ? <BrandSelect value={brand} onChange={setBrand} /> : null}
          <div>
            <Button type="button" onClick={run} loading={preview.isPending}>
              {t('editor.preview.run')}
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-3" aria-live="polite">
          {preview.isError ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>
                {problemDetail(preview.error) ?? t('editor.preview.error')}
              </AlertDescription>
            </Alert>
          ) : null}
          {result ? <PreviewResult result={result} /> : null}
        </div>
      </div>
    </div>
  );
}
