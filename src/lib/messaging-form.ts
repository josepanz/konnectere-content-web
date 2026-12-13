import { z } from 'zod';
import type {
  Announcement,
  AnnouncementInput,
  Broadcast,
  BroadcastInput,
  Selector,
  TargetType,
} from '../api/messaging-types';
import type { Severity } from '../api/types';
import type { TFunction } from '@konnectere/ui';
import { isSafeUrl } from './safe-url';

/** Valores del formulario de broadcast/anuncio (fechas en `datetime-local`, vacío = sin valor). */
export interface ContentFormValues {
  title: string;
  body: string;
  severity: Severity;
  category: string;
  link: string;
  actionLabel: string;
  actionUrl: string;
  targetType: TargetType;
  selectors: Selector[];
  permission: string;
  publishAt: string;
  expireAt: string;
  imageKey: string;
  priority: number;
  dailyCap: number;
}

export const MAX_SELECTORS = 5000;

export const BLANK_CONTENT: ContentFormValues = {
  title: '',
  body: '',
  severity: 'info',
  category: '',
  link: '',
  actionLabel: '',
  actionUrl: '',
  targetType: 'ALL',
  selectors: [],
  permission: '',
  publishAt: '',
  expireAt: '',
  imageKey: '',
  priority: 0,
  dailyCap: 1,
};

/** Campo que cada tipo exige en cada selector (los demás acotan). */
export const REQUIRED_FIELD: Record<Exclude<TargetType, 'ALL'>, keyof Selector> = {
  TENANT: 'tenant',
  GROUP: 'group',
  UNIT: 'unit',
  USER: 'user',
};

/** Campos que el editor ofrece por tipo (USER: sólo user; TENANT: tenant; GROUP: tenant+group; UNIT: los tres). */
export const FIELDS_BY_TYPE: Record<Exclude<TargetType, 'ALL'>, (keyof Selector)[]> = {
  TENANT: ['tenant'],
  GROUP: ['tenant', 'group'],
  UNIT: ['tenant', 'group', 'unit'],
  USER: ['user'],
};

export const localToIso = (local: string): string | undefined => {
  if (!local) return undefined;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

export function isoToLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

function checkSelectors(
  values: ContentFormValues,
  t: TFunction,
  add: (message: string, path: (string | number)[]) => void,
): void {
  if (values.targetType === 'ALL') return;
  if (values.selectors.length === 0) add(t('mx.target.needSelector'), ['selectors']);
  if (values.selectors.length > MAX_SELECTORS)
    add(t('mx.target.tooMany', { n: MAX_SELECTORS }), ['selectors']);
  const required = REQUIRED_FIELD[values.targetType];
  values.selectors.forEach((selector, index) => {
    if (!selector[required]?.trim())
      add(t('mx.target.missingField', { field: required }), ['selectors', index]);
  });
}

type Add = (message: string, path: (string | number)[]) => void;

function checkLinks(v: ContentFormValues, t: TFunction, add: Add): void {
  if (v.link && !isSafeUrl(v.link)) add(t('mx.form.urlInvalid'), ['link']);
  if (v.actionUrl && !isSafeUrl(v.actionUrl)) add(t('mx.form.urlInvalid'), ['actionUrl']);
  if (!!v.actionLabel !== !!v.actionUrl) {
    add(t('mx.form.actionPair'), [v.actionLabel ? 'actionUrl' : 'actionLabel']);
  }
  if (v.permission && !/^[^\s:]+:[^\s.]+\.\S+$|^platform:admin$/.test(v.permission)) {
    add(t('mx.form.permissionFormat'), ['permission']);
  }
}

function checkDates(v: ContentFormValues, t: TFunction, kind: string, add: Add): void {
  const publish = localToIso(v.publishAt);
  const expire = localToIso(v.expireAt);
  if (publish && expire && expire <= publish) add(t('mx.form.expireAfterPublish'), ['expireAt']);
  if (kind === 'broadcast' && !publish && expire && expire <= new Date().toISOString()) {
    add(t('mx.form.expireInPast'), ['expireAt']);
  }
}

/** Esquema del formulario compartido por broadcasts y anuncios. */
export function contentFormSchema(t: TFunction, kind: 'broadcast' | 'announcement') {
  const required = t('common.required');
  return z
    .object({
      title: z.string().trim().min(1, required).max(200),
      body: z.string().trim().min(1, required).max(5000),
      severity: z.enum(['info', 'success', 'warning', 'error']),
      category: z.string().trim().max(64),
      link: z.string().trim().max(2000),
      actionLabel: z.string().trim().max(40),
      actionUrl: z.string().trim().max(2000),
      targetType: z.enum(['ALL', 'TENANT', 'GROUP', 'UNIT', 'USER']),
      selectors: z.array(
        z.object({
          tenant: z.string().optional(),
          group: z.string().optional(),
          unit: z.string().optional(),
          user: z.string().optional(),
        }),
      ),
      permission: z.string().trim().max(128),
      publishAt: z.string(),
      expireAt: z.string(),
      imageKey: z.string(),
      priority: z.number().int().min(0).max(100),
      dailyCap: z.number().int().min(1).max(5),
    })
    .superRefine((v, ctx) => {
      const add = (message: string, path: (string | number)[]) =>
        ctx.addIssue({ code: 'custom', message, path });
      checkLinks(v, t, add);
      checkDates(v, t, kind, add);
      checkSelectors(v, t, add);
    });
}

const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

function contentBody(v: ContentFormValues) {
  return {
    title: v.title.trim(),
    body: v.body.trim(),
    severity: v.severity,
    link: orNull(v.link),
    actionLabel: orNull(v.actionLabel),
    actionUrl: orNull(v.actionUrl),
    imageKey: orNull(v.imageKey),
    target: { type: v.targetType, selectors: v.targetType === 'ALL' ? [] : v.selectors },
    permission: orNull(v.permission),
    expireAt: localToIso(v.expireAt) ?? null,
  };
}

export function toBroadcastInput(v: ContentFormValues): BroadcastInput {
  const publishAt = localToIso(v.publishAt);
  return {
    ...contentBody(v),
    ...(v.category.trim() ? { category: v.category.trim() } : {}),
    ...(publishAt ? { publishAt } : {}),
  };
}

export function toAnnouncementInput(v: ContentFormValues): AnnouncementInput {
  return {
    ...contentBody(v),
    priority: v.priority,
    dailyCap: v.dailyCap,
    publishAt: localToIso(v.publishAt) ?? null,
  };
}

function contentValues(c: Broadcast | Announcement): ContentFormValues {
  return {
    ...BLANK_CONTENT,
    title: c.title,
    body: c.body,
    severity: c.severity,
    link: c.link ?? '',
    actionLabel: c.actionLabel ?? '',
    actionUrl: c.actionUrl ?? '',
    targetType: c.target.type,
    selectors: c.target.selectors,
    permission: c.permission ?? '',
    expireAt: isoToLocal(c.expireAt),
    imageKey: c.imageKey ?? '',
  };
}

export const fromBroadcast = (b: Broadcast): ContentFormValues => ({
  ...contentValues(b),
  category: b.category,
  publishAt: isoToLocal(b.publishAt),
});

export const fromAnnouncement = (a: Announcement): ContentFormValues => ({
  ...contentValues(a),
  publishAt: isoToLocal(a.publishAt),
  priority: a.priority,
  dailyCap: a.dailyCap,
});
