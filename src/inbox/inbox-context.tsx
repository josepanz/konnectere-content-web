import type { HttpClient } from '@konnectere/contracts';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createContentClient, type ContentClient } from '../api/client';
import { getContentClient } from '../api/default-client';
import { I18nProvider, useI18n } from '@konnectere/ui';

const InboxContext = createContext<ContentClient | null>(null);

export interface ContentInboxProviderProps {
  /** Cliente HTTP del módulo (p. ej. `ctx.http`). Si falta, se usa `baseUrl` o el cliente por defecto del módulo. */
  http?: HttpClient;
  /** Por defecto `/api/content/v1`. Se ignora si se pasa `http`. */
  baseUrl?: string;
  /** Idioma de los textos. Si falta, se usa el del `I18nProvider` activo (`es` sin provider). */
  locale?: string;
  children: ReactNode;
}

/**
 * Provee el cliente del inbox a `NotificationBell`, `LoginAnnouncements` y `NotificationPreferences`, de modo que el
 * shell pueda montarlos sin inicializar el módulo completo.
 */
export function ContentInboxProvider({
  http,
  baseUrl,
  locale,
  children,
}: ContentInboxProviderProps) {
  const client = useMemo(
    () =>
      http || baseUrl
        ? createContentClient({ ...(http ? { http } : {}), ...(baseUrl ? { baseUrl } : {}) })
        : null,
    [http, baseUrl],
  );
  const parent = useI18n();
  const tree = <InboxContext.Provider value={client}>{children}</InboxContext.Provider>;
  // Con `locale` explícito y distinto del activo se abre un ámbito propio, heredando overrides y respaldo.
  if (!locale || locale === parent.locale) return tree;
  return (
    <I18nProvider
      locale={locale}
      fallbackLocale={parent.fallbackLocale}
      overrides={parent.overrides}
      disablePersistence
    >
      {tree}
    </I18nProvider>
  );
}

/** Cliente del inbox: el del proveedor más cercano o el cliente por defecto del módulo. */
export function useInboxClient(): ContentClient {
  return useContext(InboxContext) ?? getContentClient();
}
