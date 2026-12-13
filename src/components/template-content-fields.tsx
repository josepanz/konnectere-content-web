import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@konnectere/ui';
import type { UseFormReturn } from 'react-hook-form';
import { CHANNELS } from '../api/types';
import { useContentT } from '../i18n/use-content-t';
import type { TemplateFormValues } from '../lib/template-schema';

const mono = 'min-h-48 font-mono text-xs';

type EditorForm = UseFormReturn<TemplateFormValues>;

export function IdentityFields({ form, isNew }: { form: EditorForm; isNew: boolean }) {
  const t = useContentT();
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <FormField
        control={form.control}
        name="key"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('editor.key')}</FormLabel>
            <FormControl>
              <Input {...field} disabled={!isNew} autoComplete="off" />
            </FormControl>
            <FormDescription>{t('editor.keyHelp')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="channel"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('editor.channel')}</FormLabel>
            <Select value={field.value} onValueChange={field.onChange} disabled={!isNew}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {CHANNELS.map((channel) => (
                  <SelectItem key={channel} value={channel}>
                    {t(`channels.${channel}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="locale"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('editor.locale')}</FormLabel>
            <FormControl>
              <Input {...field} disabled={!isNew} autoComplete="off" />
            </FormControl>
            <FormDescription>{t('editor.localeHelp')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}

interface ContentFieldsProps {
  form: EditorForm;
  readOnly: boolean;
  showHtml: boolean;
}

export function ContentFields({ form, readOnly, showHtml }: ContentFieldsProps) {
  const t = useContentT();
  return (
    <>
      <FormField
        control={form.control}
        name="subject"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('editor.subject')}</FormLabel>
            <FormControl>
              <Input {...field} readOnly={readOnly} autoComplete="off" />
            </FormControl>
            <FormDescription>{t('editor.subjectHelp')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      {showHtml ? (
        <FormField
          control={form.control}
          name="bodyHtml"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('editor.bodyHtml')}</FormLabel>
              <FormControl>
                <Textarea {...field} readOnly={readOnly} spellCheck={false} className={mono} />
              </FormControl>
              <FormDescription>{t('editor.bodyHtmlHelp')}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
      <FormField
        control={form.control}
        name="bodyText"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('editor.bodyText')}</FormLabel>
            <FormControl>
              <Textarea {...field} readOnly={readOnly} spellCheck={false} className={mono} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="active"
        render={({ field }) => (
          <FormItem className="flex items-center gap-3">
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} disabled={readOnly} />
            </FormControl>
            <FormLabel>{t('editor.active')}</FormLabel>
          </FormItem>
        )}
      />
    </>
  );
}
