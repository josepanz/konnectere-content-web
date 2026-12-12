import type { Permission } from '@konnectere/contracts';

/** Permisos del módulo (formato `modulo:recurso.accion`). */
export const PERM = {
  templatesRead: 'content:templates.read',
  templatesWrite: 'content:templates.write',
  messagesRead: 'content:messages.read',
  messagesReadContent: 'content:messages.read-content',
  notificationsSend: 'content:notifications.send',
} as const satisfies Record<string, Permission>;

export const ALL_PERMISSIONS: readonly Permission[] = Object.values(PERM);
