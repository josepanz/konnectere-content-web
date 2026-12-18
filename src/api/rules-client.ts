import type { HttpClient } from '@konnectere/contracts';
import type { Page } from './messaging-types';
import type {
  EmissionDetail,
  EmissionQuery,
  EmissionSummary,
  KnownUser,
  NotificationRule,
  RuleInput,
  RuleListQuery,
  RulePreview,
  RulePreviewRequest,
  RuleTestResult,
} from './rules-types';

function clean(query: object | undefined): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query ?? {}) as [string, unknown][]) {
    if ((typeof value === 'string' && value !== '') || typeof value === 'number') out[key] = value;
  }
  return out;
}

/** El servidor puede devolver un arreglo o `{ items }`: se aceptan ambas formas. */
function items<T>(response: T[] | { items: T[] }): T[] {
  return Array.isArray(response) ? response : response.items;
}

const enc = encodeURIComponent;
const rulePath = (id: string) => `/admin/rules/${enc(id)}`;
const ifMatch = (version: number | undefined) =>
  version === undefined ? undefined : { headers: { 'If-Match': `"${String(version)}"` } };

export interface RulesClient {
  rules: {
    list(query?: RuleListQuery): Promise<NotificationRule[]>;
    get(id: string): Promise<NotificationRule>;
    create(input: RuleInput): Promise<NotificationRule>;
    update(id: string, patch: Partial<RuleInput>, version?: number): Promise<NotificationRule>;
    remove(id: string): Promise<void>;
    duplicate(id: string): Promise<NotificationRule>;
    toggle(id: string, active: boolean): Promise<NotificationRule>;
    /** Evalúa un borrador (o una regla guardada) contra un contexto, sin enviar nada. */
    preview(request: RulePreviewRequest): Promise<RulePreview>;
    /** Envía la regla guardada SOLO al operador actual (inbox, marcado `[TEST]`). */
    test(id: string, context: Record<string, unknown>): Promise<RuleTestResult>;
  };
  emissions: {
    list(query?: EmissionQuery): Promise<Page<EmissionSummary>>;
    get(id: string): Promise<EmissionDetail>;
  };
  directory: {
    knownUsers(q: string): Promise<KnownUser[]>;
    knownPermissions(): Promise<string[]>;
  };
}

/** Cliente del motor de reglas: reglas, ledger de ejecuciones y directorio para los selectores. */
export function createRulesClient(http: HttpClient): RulesClient {
  return {
    rules: {
      list: async (query) =>
        items(
          await http.get<NotificationRule[] | { items: NotificationRule[] }>('/admin/rules', {
            query: clean(query),
          }),
        ),
      get: (id) => http.get(rulePath(id)),
      create: (input) => http.post('/admin/rules', input),
      update: (id, patch, version) => http.patch(rulePath(id), patch, ifMatch(version)),
      remove: async (id) => {
        await http.delete(rulePath(id));
      },
      duplicate: (id) => http.post(`${rulePath(id)}/duplicate`, {}),
      toggle: (id, active) => http.post(`${rulePath(id)}/toggle`, { active }),
      preview: (request) => http.post('/admin/rules/preview', request),
      test: (id, context) => http.post(`${rulePath(id)}/test`, { context }),
    },
    emissions: {
      list: (query) => http.get('/admin/emissions', { query: clean(query) }),
      get: (id) => http.get(`/admin/emissions/${enc(id)}`),
    },
    directory: {
      knownUsers: async (q) =>
        items(
          await http.get<KnownUser[] | { items: KnownUser[] }>('/admin/known-users', {
            query: { q },
          }),
        ),
      knownPermissions: async () =>
        items(await http.get<string[] | { items: string[] }>('/admin/permissions/known')),
    },
  };
}
