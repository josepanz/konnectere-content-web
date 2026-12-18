import { Checkbox, Input, Label, Switch } from '@konnectere/ui';
import { useId } from 'react';
import { useTemplates } from '../../api/hooks';
import type { ContextField, RuleContent } from '../../api/rules-types';
import { CHANNELS, type Channel } from '../../api/types';
import { useContentT } from '../../i18n/use-content-t';
import { VariableField } from './variable-field';

export interface ChannelsEditorProps {
  channels: Channel[] | null;
  templateOverrides: Partial<Record<Channel, string>> | null;
  content: RuleContent | null;
  /** Canales por defecto del evento elegido. */
  defaultChannels: readonly Channel[];
  schema: readonly ContextField[];
  onChannels: (next: Channel[] | null) => void;
  onTemplates: (next: Partial<Record<Channel, string>> | null) => void;
  onContent: (next: RuleContent | null) => void;
}

function TemplateKeyInput({
  channel,
  value,
  onChange,
}: {
  channel: Channel;
  value: string;
  onChange: (next: string) => void;
}) {
  const t = useContentT();
  const id = useId();
  const templates = useTemplates({ channel });
  const keys = [...new Set((templates.data ?? []).map((template) => template.key))];
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {t('rules.content.template', { channel: t(`channels.${channel}`) })}
      </Label>
      <Input
        id={id}
        list={`${id}-list`}
        value={value}
        maxLength={100}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
      <datalist id={`${id}-list`}>
        {keys.map((key) => (
          <option key={key} value={key} />
        ))}
      </datalist>
    </div>
  );
}

function ChannelPicker({
  channels,
  defaultChannels,
  onChannels,
}: {
  channels: Channel[] | null;
  defaultChannels: readonly Channel[];
  onChannels: (next: Channel[] | null) => void;
}) {
  const t = useContentT();
  const switchId = useId();
  const effective = channels ?? defaultChannels;
  const inherit = channels === null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Switch
          id={switchId}
          checked={inherit}
          onCheckedChange={(next) => onChannels(next ? null : [...defaultChannels])}
        />
        <Label htmlFor={switchId}>{t('rules.channels.inherit')}</Label>
      </div>
      <p className="text-xs text-muted-foreground">
        {inherit
          ? t('rules.channels.inheritHelp', {
              channels:
                defaultChannels.map((c) => t(`channels.${c}`)).join(', ') || t('common.none'),
            })
          : t('rules.channels.customHelp')}
      </p>
      {inherit ? null : (
        <div role="group" aria-label={t('rules.channels.title')} className="flex flex-wrap gap-4">
          {CHANNELS.map((channel) => (
            <label key={channel} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={effective.includes(channel)}
                onCheckedChange={(checked) =>
                  onChannels(
                    checked === true
                      ? [...effective, channel]
                      : effective.filter((c) => c !== channel),
                  )
                }
              />
              {t(`channels.${channel}`)}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Canales (los del evento o una selección propia), plantilla por canal y contenido inline como respaldo. */
export function ChannelsEditor({
  channels,
  templateOverrides,
  content,
  defaultChannels,
  schema,
  onChannels,
  onTemplates,
  onContent,
}: ChannelsEditorProps) {
  const t = useContentT();
  const effective = channels ?? defaultChannels;
  const setTemplate = (channel: Channel, key: string) =>
    onTemplates({ ...(templateOverrides ?? {}), [channel]: key });
  const text = content?.text ?? '';
  return (
    <div className="flex flex-col gap-5">
      <ChannelPicker
        channels={channels}
        defaultChannels={defaultChannels}
        onChannels={onChannels}
      />
      <div className="flex flex-col gap-3">
        <h4 className="text-sm font-semibold">{t('rules.content.templatesTitle')}</h4>
        <p className="text-xs text-muted-foreground">{t('rules.content.priority')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {effective.map((channel) => (
            <TemplateKeyInput
              key={channel}
              channel={channel}
              value={templateOverrides?.[channel] ?? ''}
              onChange={(key) => setTemplate(channel, key)}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <h4 className="text-sm font-semibold">{t('rules.content.inlineTitle')}</h4>
        {effective.includes('email') ? (
          <VariableField
            label={t('rules.content.subject')}
            value={content?.subject ?? ''}
            maxLength={200}
            schema={schema}
            onChange={(subject) => onContent({ ...(content ?? {}), subject })}
          />
        ) : null}
        <VariableField
          label={t('rules.content.text')}
          value={text}
          multiline
          rows={5}
          maxLength={5000}
          schema={schema}
          hint={t('rules.content.textHelp')}
          onChange={(next) => onContent({ ...(content ?? {}), text: next })}
        />
      </div>
    </div>
  );
}
