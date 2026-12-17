import { SessionProvider } from '@konnectere/auth-web';
import type { AuthClient, AuthSession } from '@konnectere/auth-web';
import { ThemeProvider } from '@konnectere/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

export const ALL_CONTENT_PERMISSIONS = [
  'content:templates.read',
  'content:templates.write',
  'content:messages.read',
  'content:messages.read-content',
  'content:notifications.send',
  'content:broadcasts.read',
  'content:broadcasts.write',
  'content:announcements.read',
  'content:announcements.write',
  'content:events.read',
  'content:events.write',
  'content:rules.read',
  'content:rules.write',
] as const;

export function makeSession(permissions: readonly string[]): AuthSession {
  return {
    userId: 'u-1',
    provider: 'local',
    authMethod: 'local',
    username: 'ana',
    email: 'ana@example.test',
    displayName: 'Ana Prueba',
    roles: ['content-admin'],
    permissions: [...permissions] as AuthSession['permissions'],
    expiresAt: Date.now() + 30 * 60_000,
  };
}

/** Cliente de auth simulado: sólo `session()` (lo único que usa el `SessionProvider` al montar). */
function fakeAuthClient(session: AuthSession | null): AuthClient {
  return {
    baseUrl: '/api/auth/v1',
    session: () => (session ? Promise.resolve(session) : Promise.reject(new Error('anonymous'))),
  } as unknown as AuthClient;
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

export interface RenderOptions {
  route?: string;
  /** Rutas a montar; por defecto una sola con `*`. */
  routes?: { path: string; element: ReactElement }[];
  /** Permisos de la sesión (por defecto todos los de `content:*`). */
  permissions?: readonly string[];
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

/** Monta providers reales (Theme, Query, Router, Session) y una sonda de ubicación. */
export function renderWithProviders(
  ui: ReactElement | null,
  options: RenderOptions = {},
): RenderResult & { queryClient: QueryClient } {
  const queryClient = makeQueryClient();
  const routes = options.routes ?? [{ path: '*', element: ui as ReactElement }];
  const client = fakeAuthClient(makeSession(options.permissions ?? ALL_CONTENT_PERMISSIONS));
  const result = render(
    <ThemeProvider disablePersistence>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[options.route ?? '/']}>
          <SessionProvider client={client} refetchInterval={false} refreshSkewMs={0}>
            <Routes>
              {routes.map((r) => (
                <Route key={r.path} path={r.path} element={r.element} />
              ))}
            </Routes>
            <LocationProbe />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return { ...result, queryClient };
}
