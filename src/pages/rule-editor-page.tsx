import { usePermission } from '@konnectere/auth-web';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  ErrorState,
  PageHeader,
  Skeleton,
  toast,
} from '@konnectere/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useEventCatalog } from '../api/messaging-hooks';
import type { EventDefinition } from '../api/messaging-types';
import { useCreateRule, useRule, useUpdateRule } from '../api/rules-hooks';
import type { ContextField, NotificationRule } from '../api/rules-types';
import type { Channel } from '../api/types';
import { ChannelsEditor } from '../components/rules/channels-editor';
import { ActionEditor } from '../components/rules/action-editor';
import { ConditionBuilder } from '../components/rules/condition-builder';
import { PreviewPanel } from '../components/rules/preview-panel';
import { RecipientsBuilder, Exclusions } from '../components/rules/recipients-builder';
import { RuleBasics, ThrottleEditor } from '../components/rules/rule-basics';
import { useContentT } from '../i18n/use-content-t';
import { contentPaths } from '../lib/paths';
import {
  blankRule,
  draftFromRule,
  hasBlockingIssues,
  toRuleInput,
  validateRule,
  validateThrottle,
  type RuleDraft,
  type RuleValidation,
} from '../lib/rule-draft';
import { PERM } from '../lib/permissions';
import { saveErrorMessage } from '../lib/save-error';

function Section({
  n,
  title,
  hint,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = `rule-section-${String(n)}`;
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border border-border p-5"
    >
      <div>
        <h2 id={id} className="text-base font-semibold">
          {n}. {title}
        </h2>
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

interface EditorProps {
  initial: RuleDraft;
  rule?: NotificationRule | undefined;
}

interface SectionsProps {
  draft: RuleDraft;
  patch: (changes: Partial<RuleDraft>) => void;
  events: readonly EventDefinition[];
  validation: RuleValidation;
  submitted: boolean;
  ruleId: string | undefined;
  dirty: boolean;
}

interface PartProps {
  draft: RuleDraft;
  patch: (changes: Partial<RuleDraft>) => void;
  schema: readonly ContextField[];
  validation: RuleValidation;
}

function hasIssue(validation: RuleValidation, code: string): boolean {
  return validation.rule.some((issue) => issue.code === code);
}

function RecipientsSection({
  draft,
  patch,
  schema,
  validation,
  submitted,
}: PartProps & { submitted: boolean }) {
  const t = useContentT();
  return (
    <Section n={3} title={t('rules.section.recipients')} hint={t('rules.section.recipientsHint')}>
      <RecipientsBuilder
        value={draft.recipients}
        onChange={(recipients) => patch({ recipients })}
        schema={schema}
        issues={validation.recipients}
      />
      {submitted && hasIssue(validation, 'noRecipients') ? (
        <p role="alert" className="text-sm text-destructive">
          {t('rules.editor.issue.noRecipients')}
        </p>
      ) : null}
      <h3 className="pt-2 text-sm font-semibold">{t('rules.section.exclusions')}</h3>
      <Exclusions
        excludeActor={draft.excludeActor}
        excludeUserIds={draft.excludeUserIds}
        onExcludeActor={(excludeActor) => patch({ excludeActor })}
        onExcludeUserIds={(excludeUserIds) => patch({ excludeUserIds })}
      />
    </Section>
  );
}

function ChannelsSection({
  draft,
  patch,
  schema,
  validation,
  defaultChannels,
}: PartProps & { defaultChannels: readonly Channel[] }) {
  const t = useContentT();
  return (
    <Section n={4} title={t('rules.section.channels')} hint={t('rules.section.channelsHint')}>
      <ChannelsEditor
        channels={draft.channels}
        templateOverrides={draft.templateOverrides}
        content={draft.content}
        defaultChannels={defaultChannels}
        schema={schema}
        onChannels={(channels) => patch({ channels })}
        onTemplates={(templateOverrides) => patch({ templateOverrides })}
        onContent={(content) => patch({ content })}
      />
      {hasIssue(validation, 'noChannels') ? (
        <p role="alert" className="text-sm text-destructive">
          {t('rules.editor.issue.noChannels')}
        </p>
      ) : null}
      {hasIssue(validation, 'noContent') ? (
        <p className="text-sm text-warning">{t('rules.editor.issue.noContent')}</p>
      ) : null}
    </Section>
  );
}

function RuleSections({
  draft,
  patch,
  events,
  validation,
  submitted,
  ruleId,
  dirty,
}: SectionsProps) {
  const t = useContentT();
  const event = events.find((candidate) => candidate.key === draft.eventKey);
  const schema = useMemo(() => event?.contextSchema ?? [], [event]);
  const has = (code: string) => validation.rule.some((issue) => issue.code === code);
  return (
    <>
      <Section n={1} title={t('rules.section.basics')}>
        <RuleBasics
          draft={draft}
          events={events}
          onChange={patch}
          nameInvalid={submitted && has('nameRequired')}
          eventInvalid={submitted && has('eventRequired')}
        />
      </Section>
      <Section n={2} title={t('rules.section.conditions')} hint={t('rules.section.conditionsHint')}>
        <ConditionBuilder
          value={draft.conditions}
          onChange={(conditions) => patch({ conditions })}
          schema={schema}
          issues={validation.conditions}
        />
      </Section>
      <RecipientsSection
        draft={draft}
        patch={patch}
        schema={schema}
        validation={validation}
        submitted={submitted}
      />
      <ChannelsSection
        draft={draft}
        patch={patch}
        schema={schema}
        validation={validation}
        defaultChannels={event?.defaultChannels ?? []}
      />
      <Section n={5} title={t('rules.section.action')} hint={t('rules.section.actionHint')}>
        <ActionEditor
          value={draft.action}
          onChange={(action) => patch({ action })}
          schema={schema}
        />
      </Section>
      <Section n={6} title={t('rules.section.throttle')} hint={t('rules.section.throttleHint')}>
        <ThrottleEditor
          value={draft.throttle}
          onChange={(throttle) => patch({ throttle })}
          invalid={!validateThrottle(draft.throttle)}
        />
      </Section>
      <Section n={7} title={t('rules.section.preview')} hint={t('rules.section.previewHint')}>
        <PreviewPanel
          // Se precarga con el schema: de nuevo al cambiar de evento o al terminar de cargar el catálogo.
          key={`${draft.eventKey}|${event ? 'ready' : 'pending'}`}
          draft={draft}
          schema={schema}
          ruleId={ruleId}
          dirty={dirty}
        />
      </Section>
    </>
  );
}

/** Guarda (alta o edición) y avisa; `onSaved` recibe la regla creada para navegar a su editor. */
function useSaveRule(rule: NotificationRule | undefined) {
  const t = useContentT();
  const navigate = useNavigate();
  const create = useCreateRule();
  const update = useUpdateRule();
  const save = async (draft: RuleDraft) => {
    try {
      const input = toRuleInput(draft);
      if (rule) {
        const version = rule.version === undefined ? {} : { version: rule.version };
        await update.mutateAsync({ id: rule.id, patch: input, ...version });
        toast.success(t('rules.editor.updated'));
      } else {
        const created = await create.mutateAsync(input);
        toast.success(t('rules.editor.created'));
        void navigate(contentPaths.rule(created.id), { replace: true });
      }
    } catch (error) {
      toast.error(saveErrorMessage(error, t));
    }
  };
  return { save, saving: create.isPending || update.isPending };
}

const serialize = (draft: RuleDraft): string => JSON.stringify(toRuleInput(draft));

function RuleEditor({ initial, rule }: EditorProps) {
  const t = useContentT();
  const canWrite = usePermission(PERM.rulesWrite);
  const events = useEventCatalog();
  const { save, saving } = useSaveRule(rule);
  const [draft, setDraft] = useState<RuleDraft>(initial);
  const [submitted, setSubmitted] = useState(false);
  const patch = (changes: Partial<RuleDraft>) => setDraft((prev) => ({ ...prev, ...changes }));
  const eventList = useMemo(() => events.data ?? [], [events.data]);
  const event = eventList.find((candidate) => candidate.key === draft.eventKey);
  const validation = validateRule(
    draft,
    event?.contextSchema ?? [],
    Object.keys(event?.templates ?? {}).length > 0,
  );
  const blocking = hasBlockingIssues(validation);
  const dirty = rule !== undefined && serialize(draft) !== serialize(draftFromRule(rule));
  const onSave = async () => {
    setSubmitted(true);
    if (!blocking) await save(draft);
  };
  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHeader
        title={rule ? t('rules.editor.editTitle', { name: rule.name }) : t('rules.editor.newTitle')}
        description={t('rules.editor.pageDescription')}
        actions={
          <Button asChild variant="outline">
            <Link
              to={draft.eventKey ? contentPaths.rulesOfEvent(draft.eventKey) : contentPaths.rules}
            >
              {t('common.back')}
            </Link>
          </Button>
        }
      />
      {canWrite ? null : (
        <Alert variant="info">
          <AlertDescription>{t('rules.editor.readOnly')}</AlertDescription>
        </Alert>
      )}
      {submitted && blocking ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>{t('rules.editor.fixErrors')}</AlertTitle>
          <AlertDescription>{t('rules.editor.fixErrorsHelp')}</AlertDescription>
        </Alert>
      ) : null}
      <RuleSections
        draft={draft}
        patch={patch}
        events={eventList}
        validation={validation}
        submitted={submitted}
        ruleId={canWrite ? rule?.id : undefined}
        dirty={dirty}
      />
      <div>
        <Button type="button" loading={saving} disabled={!canWrite} onClick={() => void onSave()}>
          {rule ? t('common.save') : t('rules.editor.create')}
        </Button>
      </div>
    </div>
  );
}

/** `/rules/new`: acepta `?eventKey=` para precargar el evento. */
export function NewRulePage() {
  const [params] = useSearchParams();
  return <RuleEditor initial={blankRule(params.get('eventKey') ?? '')} />;
}

/** `/rules/:id`: carga la regla y abre el editor (sólo lectura de datos; el guardado exige `rules.write`). */
export function EditRulePage() {
  const t = useContentT();
  const { id } = useParams();
  const query = useRule(id);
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
  return <RuleEditor key={query.data.id} initial={draftFromRule(query.data)} rule={query.data} />;
}
