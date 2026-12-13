import { z } from 'zod';
import type { TFunction } from '@konnectere/ui';
import { CHANNELS } from '../api/types';
import { collectVariables, type PlaceholderIssue } from './placeholders';

export const templateFormSchema = (t: TFunction) => {
  const e = (key: string, params?: Record<string, string | number>) =>
    t(`editor.errors.${key}`, params);
  return z
    .object({
      key: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/, e('keyFormat')),
      channel: z.enum(CHANNELS as unknown as [string, ...string[]]),
      locale: z.string().regex(/^[a-z]{2}(-[A-Za-z]{2})?$/, e('localeFormat')),
      subject: z.string().max(998),
      bodyHtml: z.string().max(200_000),
      bodyText: z.string().min(1, e('bodyRequired')).max(50_000),
      active: z.boolean(),
    })
    .superRefine((value, ctx) => {
      if (value.channel === 'email' && value.subject.trim() === '') {
        ctx.addIssue({ code: 'custom', path: ['subject'], message: e('subjectRequired') });
      }
      if (/[\r\n]/.test(value.subject)) {
        ctx.addIssue({ code: 'custom', path: ['subject'], message: e('subjectLineBreak') });
      }
      const { issues } = collectVariables({
        subject: value.subject,
        bodyHtml: value.bodyHtml,
        bodyText: value.bodyText,
      });
      for (const issue of issues) {
        ctx.addIssue({
          code: 'custom',
          path: [issue.field],
          message: placeholderMessage(t, issue),
        });
      }
    });
};

export type TemplateFormValues = z.infer<ReturnType<typeof templateFormSchema>>;

export function placeholderMessage(t: TFunction, issue: PlaceholderIssue): string {
  const e = (key: string, params?: Record<string, string | number>) =>
    t(`editor.errors.${key}`, params);
  switch (issue.kind) {
    case 'unclosed':
      return e('unclosed', { snippet: issue.snippet });
    case 'stray-close':
      return e('strayClose', { snippet: issue.snippet });
    case 'invalid-key':
      return e('invalidKey', { snippet: issue.snippet });
    case 'empty':
      return e('empty', { snippet: issue.snippet });
  }
}
