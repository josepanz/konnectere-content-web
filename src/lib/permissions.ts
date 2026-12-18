import type { Permission } from '@konnectere/contracts';

/** Permisos del módulo (formato `modulo:recurso.accion`). */
export const PERM = {
  templatesRead: 'content:templates.read',
  templatesWrite: 'content:templates.write',
  messagesRead: 'content:messages.read',
  messagesReadContent: 'content:messages.read-content',
  notificationsSend: 'content:notifications.send',
  broadcastsRead: 'content:broadcasts.read',
  broadcastsWrite: 'content:broadcasts.write',
  announcementsRead: 'content:announcements.read',
  announcementsWrite: 'content:announcements.write',
  eventsRead: 'content:events.read',
  eventsWrite: 'content:events.write',
  rulesRead: 'content:rules.read',
  rulesWrite: 'content:rules.write',
} as const satisfies Record<string, Permission>;

export const ALL_PERMISSIONS: readonly Permission[] = Object.values(PERM);
