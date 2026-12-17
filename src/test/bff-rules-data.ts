import type { ContextField, EmissionDetail, KnownUser, NotificationRule } from '../api/rules-types';
import { makeEvent, iso } from './bff-mx-data';
import type { EventDefinition } from '../api/messaging-types';

const field = (
  path: string,
  type: ContextField['type'],
  label: string,
  sample?: unknown,
): ContextField => ({ path, type, label, ...(sample === undefined ? {} : { sample }) });

const DEAL_FIELDS: ContextField[] = [
  field('deal.name', 'string', 'Nombre del deal', 'Renovación ACME'),
  field('deal.amount', 'number', 'Monto', 12500),
  field('deal.stage', 'string', 'Etapa', 'negociación'),
  field('owner.id', 'id', 'Dueño', 'u-owner'),
  field('assignee.id', 'id', 'Asignado', 'u-ana'),
  field('watcherIds', 'id[]', 'Seguidores', ['u-luis', 'u-marta']),
  field('tenantId', 'string', 'Tenant', 't-1'),
  field('unitId', 'string', 'Unidad', 'u-ventas'),
  field('closed', 'boolean', 'Cerrado', false),
];

export function makeCrmEvents(): EventDefinition[] {
  const base = { source: 'crm-bff', category: 'crm', resourceType: 'deal' };
  return [
    makeEvent('crm.deal.created', {
      ...base,
      name: 'Deal creado',
      description: 'Se creó un deal en el CRM.',
      defaultChannels: ['inbox'],
      contextSchema: DEAL_FIELDS,
      rules: { total: 1, active: 1 },
    }),
    makeEvent('crm.deal.assigned', {
      ...base,
      name: 'Deal asignado',
      description: 'Un deal se asignó a otra persona.',
      defaultChannels: ['inbox', 'email'],
      templates: { email: 'deal-assigned' },
      contextSchema: DEAL_FIELDS,
      rules: { total: 1, active: 1 },
    }),
    makeEvent('crm.deal.stage_changed', {
      ...base,
      name: 'Deal cambió de etapa',
      defaultChannels: ['inbox'],
      contextSchema: DEAL_FIELDS,
      rules: { total: 1, active: 1 },
    }),
    makeEvent('crm.activity.overdue', {
      source: 'crm-bff',
      category: 'crm',
      resourceType: 'activity',
      name: 'Actividad vencida',
      defaultChannels: ['inbox', 'push'],
      contextSchema: [
        field('activity.title', 'string', 'Título', 'Llamar a ACME'),
        field('activity.dueAt', 'date', 'Vence', '2026-12-01T10:00:00.000Z'),
        field('assignee.id', 'id', 'Responsable', 'u-ana'),
      ],
      rules: { total: 0, active: 0 },
    }),
    makeEvent('security.new-device', {
      name: 'Nuevo dispositivo',
      system: true,
      mandatory: true,
      source: null,
      contextSchema: [],
      rules: { total: 0, active: 0 },
    }),
  ];
}

const ruleBase: Omit<
  NotificationRule,
  'id' | 'eventKey' | 'name' | 'conditions' | 'recipients' | 'content'
> = {
  active: true,
  priority: 100,
  excludeActor: true,
  excludeUserIds: [],
  action: null,
  channels: null,
  templateOverrides: null,
  category: null,
  severity: null,
  throttle: null,
  description: null,
  version: 1,
  createdAt: iso(3),
  createdBy: 'ana',
  updatedAt: iso(4),
  updatedBy: 'ana',
};

export function makeRules(): NotificationRule[] {
  return [
    {
      ...ruleBase,
      id: 'r-assigned',
      eventKey: 'crm.deal.assigned',
      name: 'Avisar al asignado',
      conditions: null,
      recipients: [{ type: 'context', path: 'assignee.id' }],
      content: {
        subject: 'Te asignaron {{deal.name}}',
        text: '{{actor.display}} te asignó {{deal.name}}.',
      },
      action: { label: 'Ver deal', urlTemplate: '/crm/deals/{{resource.id}}' },
    },
    {
      ...ruleBase,
      id: 'r-big',
      eventKey: 'crm.deal.created',
      name: 'Deals grandes al equipo comercial',
      priority: 50,
      conditions: {
        all: [
          { path: 'deal.amount', op: 'gte', value: 10000 },
          { path: 'deal.stage', op: 'in', value: ['negociación', 'propuesta'] },
        ],
      },
      recipients: [
        { type: 'permission', permissions: ['crm:deals.write'] },
        {
          type: 'target',
          target: { type: 'UNIT', selectors: [{ tenant: '{{tenantId}}', unit: '{{unitId}}' }] },
          permission: 'crm:deals.read',
        },
      ],
      channels: ['inbox', 'email'],
      templateOverrides: { email: 'deal-big' },
      content: { text: 'Nuevo deal de {{deal.amount}}: {{deal.name}}' },
      action: { label: 'Ver deal', urlTemplate: '/crm/deals/{{resource.id}}' },
      throttle: { windowSeconds: 3600, key: 'recipient+resource' },
    },
    {
      ...ruleBase,
      id: 'r-stage',
      eventKey: 'crm.deal.stage_changed',
      name: 'Seguidores del deal',
      conditions: { not: { path: 'closed', op: 'eq', value: true } },
      recipients: [
        { type: 'context', path: 'watcherIds' },
        { type: 'users', userIds: ['u-admin'] },
      ],
      excludeUserIds: ['u-bot'],
      content: { text: '{{deal.name}} pasó a {{deal.stage}}' },
    },
    {
      ...ruleBase,
      id: 'r-overdue',
      eventKey: 'crm.activity.overdue',
      name: 'Actividad vencida (apagada)',
      active: false,
      conditions: null,
      recipients: [{ type: 'context', path: 'assignee.id' }],
      content: { text: 'Venció {{activity.title}}' },
      action: { label: 'Ver actividades', urlTemplate: '/crm/activities?overdue=true' },
    },
  ];
}

export const KNOWN_USERS: KnownUser[] = [
  ['u-ana', 'ana'],
  ['u-luis', 'luis.gomez'],
  ['u-marta', 'marta.rios'],
  ['u-admin', 'admin'],
].map(([userId, username]) => ({
  userId: userId as string,
  username: username as string,
  tenantId: 't-1',
  groupId: null,
  unitId: 'u-ventas',
  lastSeenAt: '2026-12-09T10:00:00.000Z',
}));

export const KNOWN_PERMISSIONS = ['crm:deals.read', 'crm:deals.write', 'content:rules.read'];

export function makeEmissions(): EmissionDetail[] {
  const common = {
    source: 'crm-bff',
    actorId: 'u-owner',
    resourceType: 'deal',
    occurredAt: iso(6),
    receivedAt: iso(6),
    error: null,
    traceId: null,
    context: { deal: { name: 'Renovación ACME', amount: 12500, stage: 'negociación' } },
  } as const;
  return [
    {
      ...common,
      id: 'em-1',
      eventKey: 'crm.deal.created',
      resourceId: '1042',
      status: 'PROCESSED',
      rulesMatched: 1,
      recipients: 5,
      deliveries: {
        inbox: { sent: 5, skipped: 0, failed: 0 },
        email: { sent: 3, skipped: 2, failed: 0 },
      },
      traceId: 'trace-1',
      evaluation: [
        {
          ruleId: 'r-big',
          ruleName: 'Deals grandes al equipo comercial',
          matched: true,
          conditionTrace: {
            matched: true,
            kind: 'all',
            children: [
              {
                matched: true,
                kind: 'leaf',
                path: 'deal.amount',
                op: 'gte',
                expected: 10000,
                actual: 12500,
              },
              {
                matched: true,
                kind: 'leaf',
                path: 'deal.stage',
                op: 'in',
                expected: ['negociación'],
                actual: 'negociación',
              },
            ],
          },
          recipients: {
            count: 5,
            bySpec: [
              { type: 'permission', count: 3 },
              { type: 'target', count: 2 },
            ],
          },
          deliveries: {
            inbox: { sent: 5, skipped: 0, failed: 0 },
            email: { sent: 3, skipped: 2, failed: 0 },
          },
          skipReasons: { no_contact: 2 },
          warnings: [],
        },
      ],
    },
    {
      ...common,
      id: 'em-2',
      eventKey: 'crm.deal.created',
      resourceId: '1043',
      status: 'NO_RULES',
      rulesMatched: 0,
      recipients: 0,
      deliveries: {},
      context: { deal: { name: 'Pedido chico', amount: 300, stage: 'nuevo' } },
      evaluation: [
        {
          ruleId: 'r-big',
          ruleName: 'Deals grandes al equipo comercial',
          matched: false,
          conditionTrace: {
            matched: false,
            kind: 'all',
            children: [
              {
                matched: false,
                kind: 'leaf',
                path: 'deal.amount',
                op: 'gte',
                expected: 10000,
                actual: 300,
              },
            ],
          },
          recipients: { count: 0, bySpec: [] },
          deliveries: {},
          skipReasons: {},
          warnings: [],
        },
      ],
    },
    {
      ...common,
      id: 'em-3',
      eventKey: 'crm.deal.assigned',
      resourceId: '1044',
      status: 'PARTIAL',
      rulesMatched: 1,
      recipients: 1,
      deliveries: {
        inbox: { sent: 1, skipped: 0, failed: 0 },
        email: { sent: 0, skipped: 0, failed: 1 },
      },
      evaluation: [
        {
          ruleId: 'r-assigned',
          ruleName: 'Avisar al asignado',
          matched: true,
          conditionTrace: { kind: 'all', matched: true, children: [] },
          recipients: { count: 1, bySpec: [{ type: 'context', count: 1 }] },
          deliveries: {
            inbox: { sent: 1, skipped: 0, failed: 0 },
            email: { sent: 0, skipped: 0, failed: 1 },
          },
          skipReasons: {},
          warnings: ['missing:actor.display'],
          error: 'email: proveedor no disponible',
        },
      ],
    },
    {
      ...common,
      id: 'em-4',
      eventKey: 'crm.activity.overdue',
      resourceType: 'activity',
      resourceId: '77',
      status: 'FAILED',
      rulesMatched: 0,
      recipients: 0,
      deliveries: {},
      error: 'contexto inválido',
      evaluation: [],
    },
    {
      ...common,
      id: 'em-5',
      eventKey: 'crm.deal.stage_changed',
      resourceId: '1042',
      status: 'QUEUED',
      rulesMatched: 0,
      recipients: 0,
      deliveries: {},
      evaluation: [],
    },
  ];
}

export const rx = {
  rules: [] as NotificationRule[],
  emissions: [] as EmissionDetail[],
  /** Última prueba recibida por `POST /admin/rules/:id/test`. */
  tests: [] as { id: string; context: unknown }[],
  next: 1,
};

export function resetRx(): void {
  rx.rules = makeRules();
  rx.emissions = makeEmissions();
  rx.tests = [];
  rx.next = 1;
}
resetRx();
