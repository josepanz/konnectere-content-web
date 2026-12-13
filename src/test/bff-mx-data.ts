import type {
  Announcement,
  Broadcast,
  CsvReport,
  EventDefinition,
  InboxNotification,
  PendingAnnouncement,
  PreferenceItem,
} from '../api/messaging-types';

export const iso = (day: number) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;
export const STORAGE = 'http://storage.example.test';

export function makeBroadcast(index: number, overrides: Partial<Broadcast> = {}): Broadcast {
  return {
    id: `b-${index}`,
    title: `Aviso ${index}`,
    body: 'Cuerpo del aviso',
    category: 'general',
    severity: 'info',
    link: null,
    actionLabel: null,
    actionUrl: null,
    imageKey: null,
    target: { type: 'ALL', selectors: [] },
    permission: null,
    publishAt: iso(5),
    expireAt: null,
    status: 'SENT',
    active: true,
    recipients: 12,
    sentAt: iso(5),
    error: null,
    version: 1,
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
    deletedAt: null,
    deletedBy: null,
    createdAt: iso(5),
    updatedAt: iso(5),
    ...overrides,
  };
}

export function makeAnnouncement(
  index: number,
  overrides: Partial<Announcement> = {},
): Announcement {
  return {
    id: `a-${index}`,
    title: `Anuncio ${index}`,
    body: 'Texto del anuncio',
    severity: 'info',
    link: null,
    actionLabel: null,
    actionUrl: null,
    imageKey: null,
    target: { type: 'ALL', selectors: [] },
    permission: null,
    expireAt: null,
    publishAt: null,
    priority: 10,
    dailyCap: 1,
    active: true,
    version: 1,
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
    deletedAt: null,
    createdAt: iso(5),
    updatedAt: iso(5),
    ...overrides,
  };
}

export function makeEvent(key: string, overrides: Partial<EventDefinition> = {}): EventDefinition {
  return {
    id: `e-${key}`,
    key,
    name: `Evento ${key}`,
    description: '',
    category: 'system',
    severity: 'info',
    mandatory: false,
    system: false,
    defaultChannels: ['inbox'],
    templates: {},
    active: true,
    version: 1,
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
    createdAt: iso(5),
    updatedAt: iso(5),
    ...overrides,
  };
}

export const mx = {
  broadcasts: [] as Broadcast[],
  announcements: [] as Announcement[],
  events: [] as EventDefinition[],
  inbox: [] as InboxNotification[],
  pending: [] as PendingAnnouncement[],
  prefs: [] as PreferenceItem[],
  shown: [] as string[],
  csv: undefined as CsvReport | undefined,
  csvFail: undefined as { status: number; title: string } | undefined,
  csvBodies: [] as { contentType: string | null; text: string; type: string | null }[],
  uploads: [] as { name: string; contentType: string | null }[],
  imageFail: false,
  failList: false,
  next: 1,
};

export function resetMx(): void {
  mx.broadcasts = [];
  mx.announcements = [];
  mx.events = [];
  mx.inbox = [];
  mx.pending = [];
  mx.prefs = [];
  mx.shown = [];
  mx.csv = undefined;
  mx.csvFail = undefined;
  mx.csvBodies = [];
  mx.uploads = [];
  mx.imageFail = false;
  mx.failList = false;
  mx.next = 1;
}
