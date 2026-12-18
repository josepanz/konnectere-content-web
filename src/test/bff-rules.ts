import { http, HttpResponse } from 'msw';
import type {
  ConditionNode,
  ConditionTrace,
  NotificationRule,
  RecipientSpec,
  RuleInput,
  RulePreview,
} from '../api/rules-types';
import type { Channel } from '../api/types';
import { BASE, problem, record } from './bff';
import { mx } from './bff-mx-data';
import { KNOWN_PERMISSIONS, KNOWN_USERS, rx } from './bff-rules-data';

function lookup(context: Record<string, unknown>, path: string): unknown {
  return path
    .replace(/\[\]$/, '')
    .split('.')
    .reduce<unknown>(
      (cursor, key) =>
        typeof cursor === 'object' && cursor !== null
          ? (cursor as Record<string, unknown>)[key]
          : undefined,
      context,
    );
}

function evaluate(node: ConditionNode, context: Record<string, unknown>): ConditionTrace {
  if ('all' in node) {
    const children = node.all.map((child) => evaluate(child, context));
    return { matched: children.every((c) => c.matched), kind: 'all', children };
  }
  if ('any' in node) {
    const children = node.any.map((child) => evaluate(child, context));
    return { matched: children.some((c) => c.matched), kind: 'any', children };
  }
  if ('not' in node) {
    const child = evaluate(node.not, context);
    return { matched: !child.matched, kind: 'not', children: [child] };
  }
  const actual = lookup(context, node.path);
  const value = node.value;
  const compare: Record<string, () => boolean> = {
    eq: () => actual === value,
    neq: () => actual !== value,
    in: () => Array.isArray(value) && value.includes(actual),
    nin: () => Array.isArray(value) && !value.includes(actual),
    exists: () => actual !== undefined && actual !== null,
    gt: () => Number(actual) > Number(value),
    gte: () => Number(actual) >= Number(value),
    lt: () => Number(actual) < Number(value),
    lte: () => Number(actual) <= Number(value),
    contains: () =>
      Array.isArray(actual) ? actual.includes(value) : String(actual).includes(String(value)),
    changed: () => false,
  };
  return {
    matched: compare[node.op]?.() ?? false,
    kind: 'leaf',
    path: node.path,
    op: node.op,
    expected: value,
    actual,
  };
}

/** Sustituye `{{ruta}}`; una variable sin valor queda vacía y suma una advertencia. */
function renderText(
  template: string,
  context: Record<string, unknown>,
  warnings: string[],
  encode = false,
): string {
  return template.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_m, path: string) => {
    const value = lookup(context, path);
    if (value === undefined || value === null) {
      warnings.push(`missing:${path}`);
      return '';
    }
    const text = String(value);
    return encode ? encodeURIComponent(text) : text;
  });
}

function countFor(spec: RecipientSpec, context: Record<string, unknown>): number {
  switch (spec.type) {
    case 'users':
      return spec.userIds.length;
    case 'permission':
      return spec.permissions.length * 3;
    case 'context': {
      const value = lookup(context, spec.path);
      if (Array.isArray(value)) return value.length;
      return value === undefined ? 0 : 1;
    }
    case 'target':
      return spec.target.type === 'ALL' ? 40 : 4;
  }
}

function renderChannels(
  rule: RuleInput,
  channels: readonly Channel[],
  context: Record<string, unknown>,
  warnings: string[],
): RulePreview['rendered'] {
  const rendered: RulePreview['rendered'] = {};
  const text = rule.content?.text ?? '';
  const url = rule.action?.urlTemplate;
  for (const channel of channels) {
    rendered[channel] = text
      ? {
          source: 'inline',
          subject: renderText(rule.content?.subject ?? '', context, warnings),
          text: renderText(text, context, warnings),
          ...(url ? { actionUrl: renderText(url, context, warnings, true) } : {}),
        }
      : { source: 'none', subject: '', text: '' };
  }
  return rendered;
}

function buildPreview(rule: RuleInput, context: Record<string, unknown>): RulePreview {
  const warnings: string[] = [];
  const trace = rule.conditions
    ? evaluate(rule.conditions, context)
    : ({ kind: 'all', matched: true, children: [] } as ConditionTrace);
  const matched = trace.matched;
  const bySpec = rule.recipients.map((spec) => ({
    type: spec.type,
    count: countFor(spec, context),
  }));
  const channels =
    rule.channels ?? mx.events.find((e) => e.key === rule.eventKey)?.defaultChannels ?? [];
  const rendered = matched ? renderChannels(rule, channels, context, warnings) : {};
  return {
    matched,
    conditionTrace: trace,
    recipients: {
      count: matched ? bySpec.reduce((sum, s) => sum + s.count, 0) : 0,
      sample: matched ? KNOWN_USERS.slice(0, 2).map((u) => u.userId) : [],
      bySpec: matched ? bySpec : [],
    },
    rendered,
    warnings: [...new Set(warnings)],
  };
}

const withoutId = (body: unknown): RuleInput => body as RuleInput;

export const rulesHandlers = () => [
  http.get(`${BASE}/admin/rules`, async ({ request }) => {
    const call = await record(request);
    if (mx.failList) return problem(500, 'boom');
    const s = call.search;
    const items = rx.rules
      .filter((rule) => {
        const source = mx.events.find((e) => e.key === rule.eventKey)?.source;
        return (
          (!s.get('eventKey') || rule.eventKey === s.get('eventKey')) &&
          (!s.get('active') || String(rule.active) === s.get('active')) &&
          (!s.get('source') || source === s.get('source'))
        );
      })
      .map((rule) => ({
        ...rule,
        eventName: mx.events.find((e) => e.key === rule.eventKey)?.name ?? null,
        eventSource: mx.events.find((e) => e.key === rule.eventKey)?.source ?? null,
      }));
    return HttpResponse.json({ items });
  }),
  http.post(`${BASE}/admin/rules/preview`, async ({ request }) => {
    const call = await record(request);
    const body = call.body as {
      rule?: RuleInput;
      ruleId?: string;
      context: Record<string, unknown>;
    };
    const rule = body.rule ?? rx.rules.find((r) => r.id === body.ruleId);
    if (!rule) return problem(404, 'Not Found');
    return HttpResponse.json(buildPreview(rule, body.context));
  }),
  http.get(`${BASE}/admin/rules/:id`, async ({ request, params }) => {
    await record(request);
    const found = rx.rules.find((r) => r.id === params['id']);
    return found ? HttpResponse.json(found) : problem(404, 'Not Found');
  }),
  http.post(`${BASE}/admin/rules`, async ({ request }) => {
    const call = await record(request);
    const created: NotificationRule = {
      ...withoutId(call.body),
      id: `r-new-${String(rx.next++)}`,
      version: 1,
      createdAt: '2026-12-10T10:00:00.000Z',
      createdBy: 'ana',
      updatedAt: '2026-12-10T10:00:00.000Z',
      updatedBy: 'ana',
    };
    rx.rules.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  http.patch(`${BASE}/admin/rules/:id`, async ({ request, params }) => {
    const call = await record(request);
    const found = rx.rules.find((r) => r.id === params['id']);
    if (!found) return problem(404, 'Not Found');
    Object.assign(found, call.body, { version: (found.version ?? 0) + 1 });
    return HttpResponse.json(found);
  }),
  http.delete(`${BASE}/admin/rules/:id`, async ({ request, params }) => {
    await record(request);
    rx.rules = rx.rules.filter((r) => r.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${BASE}/admin/rules/:id/duplicate`, async ({ request, params }) => {
    await record(request);
    const found = rx.rules.find((r) => r.id === params['id']);
    if (!found) return problem(404, 'Not Found');
    const copy = {
      ...found,
      id: `r-copy-${String(rx.next++)}`,
      name: `${found.name} (copia)`,
      active: false,
    };
    rx.rules.push(copy);
    return HttpResponse.json(copy, { status: 201 });
  }),
  http.post(`${BASE}/admin/rules/:id/toggle`, async ({ request, params }) => {
    const call = await record(request);
    const found = rx.rules.find((r) => r.id === params['id']);
    if (!found) return problem(404, 'Not Found');
    found.active = (call.body as { active: boolean }).active;
    return HttpResponse.json(found);
  }),
  http.post(`${BASE}/admin/rules/:id/test`, async ({ request, params }) => {
    const call = await record(request);
    rx.tests.push({
      id: String(params['id']),
      context: (call.body as { context: unknown }).context,
    });
    return HttpResponse.json({
      messageId: 'm-test-1',
      status: 'ACCEPTED',
      rendered: { subject: '[TEST]', text: '', actionLabel: null, actionUrl: null },
      warnings: [],
    });
  }),
  http.get(`${BASE}/admin/emissions`, async ({ request }) => {
    const call = await record(request);
    const s = call.search;
    const rows = rx.emissions.filter(
      (e) =>
        (!s.get('eventKey') || e.eventKey === s.get('eventKey')) &&
        (!s.get('source') || e.source === s.get('source')) &&
        (!s.get('status') || e.status === s.get('status')) &&
        (!s.get('resourceType') || e.resourceType === s.get('resourceType')) &&
        (!s.get('resourceId') || e.resourceId === s.get('resourceId')),
    );
    const summaries = rows.map(({ context: _c, evaluation: _e, ...summary }) => summary);
    return HttpResponse.json({ items: summaries, nextCursor: null });
  }),
  http.get(`${BASE}/admin/emissions/:id`, async ({ request, params }) => {
    await record(request);
    const found = rx.emissions.find((e) => e.id === params['id']);
    return found ? HttpResponse.json(found) : problem(404, 'Not Found');
  }),
  http.get(`${BASE}/admin/known-users`, async ({ request }) => {
    const call = await record(request);
    const q = (call.search.get('q') ?? '').toLowerCase();
    return HttpResponse.json({
      items: KNOWN_USERS.filter((u) =>
        [u.userId, u.username].some((v) => v?.toLowerCase().includes(q)),
      ),
    });
  }),
  http.get(`${BASE}/admin/permissions/known`, async ({ request }) => {
    await record(request);
    return HttpResponse.json({ items: KNOWN_PERMISSIONS });
  }),
];
