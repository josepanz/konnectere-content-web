import { z } from 'zod';
import type { BroadcastInput } from '../api/types';
import { SEVERITIES } from '../api/types';
import type { TFunction } from '@konnectere/ui';

export const MAX_USERS = 1000;

/** Separa identificadores por coma, espacios o saltos de línea; quita vacíos y duplicados. */
export function parseUserIds(raw: string): string[] {
  return [...new Set(raw.split(/[\s,;]+/).filter((id) => id !== ''))];
}

const isAllowedLink = (value: string): boolean =>
  (value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')) ||
  /^https?:\/\/[^\s]+$/i.test(value);

export const broadcastFormSchema = (t: TFunction) => {
  const e = (key: string) => t(`broadcast.errors.${key}`);
  return z
    .object({
      title: z.string().trim().min(1, t('common.required')).max(200, e('titleMax')),
      body: z.string().trim().min(1, t('common.required')).max(5000, e('bodyMax')),
      severity: z.enum(SEVERITIES as unknown as [string, ...string[]]),
      category: z.string().trim().max(64),
      link: z.string().trim().max(2000),
      targetKind: z.enum(['permission', 'users']),
      permission: z.string().trim(),
      userIds: z.string(),
      audit: z.boolean(),
    })
    .superRefine((v, ctx) => {
      if (/[\r\n]/.test(v.title)) {
        ctx.addIssue({ code: 'custom', path: ['title'], message: e('titleLineBreak') });
      }
      if (v.link !== '' && !isAllowedLink(v.link)) {
        ctx.addIssue({ code: 'custom', path: ['link'], message: e('linkFormat') });
      }
      if (v.targetKind === 'permission') {
        if (!/^platform:admin$|^[^:\s]+:[^.\s]+\.[^.\s]+$/.test(v.permission)) {
          ctx.addIssue({ code: 'custom', path: ['permission'], message: e('permissionFormat') });
        }
      } else {
        const ids = parseUserIds(v.userIds);
        if (ids.length === 0) {
          ctx.addIssue({ code: 'custom', path: ['userIds'], message: e('usersRequired') });
        } else if (ids.length > MAX_USERS) {
          ctx.addIssue({ code: 'custom', path: ['userIds'], message: e('usersMax') });
        }
      }
    });
};

export type BroadcastFormValues = z.infer<ReturnType<typeof broadcastFormSchema>>;

/** Valores del formulario -> cuerpo de `POST /admin/notifications/broadcast`. */
export function toBroadcastInput(v: BroadcastFormValues): BroadcastInput {
  return {
    title: v.title,
    body: v.body,
    severity: v.severity as BroadcastInput['severity'],
    ...(v.category ? { category: v.category } : {}),
    ...(v.link ? { link: v.link } : {}),
    ...(v.targetKind === 'permission'
      ? { permission: v.permission }
      : { userIds: parseUserIds(v.userIds) }),
    ...(v.audit ? { contentPolicy: 'AUDIT' as const } : {}),
  };
}
