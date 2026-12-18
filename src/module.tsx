import {
  defineModule,
  type KonnectereModule,
  type NavItem,
  type Permission,
} from '@konnectere/contracts';
import { setModuleHttp } from './api/default-client';
import { guarded } from './components/section-guard';
import { DEFAULT_LOCALE, contentText, setLocale } from './i18n/i18n';
import { CONTENT_BASE_PATH, contentPaths } from './lib/paths';
import { ALL_PERMISSIONS, PERM } from './lib/permissions';
import { AnnouncementsPage } from './pages/announcements-page';
import { AnnouncementDetailPage, NewAnnouncementPage } from './pages/announcement-form-page';
import { BroadcastDetailPage } from './pages/broadcast-detail-page';
import { EditBroadcastPage, NewBroadcastPage } from './pages/broadcast-form-page';
import { BroadcastPage } from './pages/broadcast-page';
import { BroadcastsPage } from './pages/broadcasts-page';
import { EventsPage } from './pages/events-page';
import { PreferencesPage } from './pages/preferences-page';
import { ContentHome } from './pages/content-home';
import { LayoutsPage } from './pages/layouts-page';
import { MessagesPage } from './pages/messages-page';
import { NewTemplatePage, TemplateEditorPage } from './pages/template-editor-page';
import { TemplatesPage } from './pages/templates-page';
import { RequireAuth } from '@konnectere/auth-web';
import { lazy } from 'react';
import { lazyRoute } from './components/route-loading';

// Pantallas del motor de reglas: un chunk aparte para no engordar el bundle de las secciones clásicas.
const RulesPage = lazy(() => import('./pages/rules-page').then((m) => ({ default: m.RulesPage })));
const NewRulePage = lazy(() =>
  import('./pages/rule-editor-page').then((m) => ({ default: m.NewRulePage })),
);
const EditRulePage = lazy(() =>
  import('./pages/rule-editor-page').then((m) => ({ default: m.EditRulePage })),
);
const EmissionsPage = lazy(() =>
  import('./pages/emissions-page').then((m) => ({ default: m.EmissionsPage })),
);
const EmissionDetailPage = lazy(() =>
  import('./pages/emission-detail-page').then((m) => ({ default: m.EmissionDetailPage })),
);

type NavSpec = readonly [
  id: string,
  key: string,
  path: string,
  icon: string,
  permission: Permission,
];

const NAV_ITEMS: readonly NavSpec[] = [
  ['content-templates', 'nav.templates', contentPaths.templates, 'file-text', PERM.templatesRead],
  ['content-layouts', 'nav.layouts', contentPaths.layouts, 'dashboard', PERM.templatesRead],
  ['content-messages', 'nav.messages', contentPaths.messages, 'search', PERM.messagesRead],
  ['content-broadcast', 'nav.broadcast', contentPaths.broadcast, 'bell', PERM.notificationsSend],
  ['content-broadcasts', 'nav.broadcasts', contentPaths.broadcasts, 'bell', PERM.broadcastsRead],
  [
    'content-announcements',
    'nav.announcements',
    contentPaths.announcements,
    'bell',
    PERM.announcementsRead,
  ],
  ['content-events', 'nav.events', contentPaths.events, 'dashboard', PERM.eventsRead],
  ['content-rules', 'nav.rules', contentPaths.rules, 'dashboard', PERM.rulesRead],
  ['content-emissions', 'nav.emissions', contentPaths.emissions, 'search', PERM.rulesRead],
];

/** Árbol de navegación con las etiquetas del catálogo `t` (los ids, rutas y permisos no cambian). */
function buildNavigation(locale: string): NavItem[] {
  return [
    {
      id: 'content',
      label: contentText(locale, 'nav.content'),
      path: contentPaths.templates,
      icon: 'mail',
      order: 300,
      children: NAV_ITEMS.map(([id, key, path, icon, permission], index) => ({
        id,
        label: contentText(locale, key),
        path,
        icon,
        order: index + 1,
        permission,
      })),
    },
  ];
}

/**
 * Manifest `KonnectereModule` del MFE de contenido (plantillas, layouts, mensajes y difusión).
 * Rutas relativas a `basePath` (`/content`): índice (redirige a la primera sección permitida), `templates`,
 * `templates/new`, `templates/:id`, `layouts`, `messages` y `broadcast`.
 * Requiere `SessionProvider` (de `@konnectere/auth-web`) y `QueryClientProvider` en el host.
 */
export const contentModule: KonnectereModule = defineModule({
  id: 'content',
  displayName: 'Contenido',
  version: __CONTENT_WEB_VERSION__,
  basePath: CONTENT_BASE_PATH,
  permissions: ALL_PERMISSIONS,
  navigation: buildNavigation(DEFAULT_LOCALE),
  routes: {
    private: [
      {
        index: true,
        element: (
          <RequireAuth>
            <ContentHome />
          </RequireAuth>
        ),
      },
      { path: 'templates', element: guarded(PERM.templatesRead, <TemplatesPage />) },
      { path: 'templates/new', element: guarded(PERM.templatesWrite, <NewTemplatePage />) },
      { path: 'templates/:id', element: guarded(PERM.templatesRead, <TemplateEditorPage />) },
      { path: 'layouts', element: guarded(PERM.templatesRead, <LayoutsPage />) },
      { path: 'messages', element: guarded(PERM.messagesRead, <MessagesPage />) },
      { path: 'broadcast', element: guarded(PERM.notificationsSend, <BroadcastPage />) },
      { path: 'broadcasts', element: guarded(PERM.broadcastsRead, <BroadcastsPage />) },
      { path: 'broadcasts/new', element: guarded(PERM.broadcastsWrite, <NewBroadcastPage />) },
      { path: 'broadcasts/:id', element: guarded(PERM.broadcastsRead, <BroadcastDetailPage />) },
      {
        path: 'broadcasts/:id/edit',
        element: guarded(PERM.broadcastsWrite, <EditBroadcastPage />),
      },
      { path: 'announcements', element: guarded(PERM.announcementsRead, <AnnouncementsPage />) },
      {
        path: 'announcements/new',
        element: guarded(PERM.announcementsWrite, <NewAnnouncementPage />),
      },
      {
        path: 'announcements/:id',
        element: guarded(PERM.announcementsRead, <AnnouncementDetailPage />),
      },
      { path: 'events', element: guarded(PERM.eventsRead, <EventsPage />) },
      { path: 'rules', element: guarded(PERM.rulesRead, lazyRoute(<RulesPage />)) },
      { path: 'rules/new', element: guarded(PERM.rulesWrite, lazyRoute(<NewRulePage />)) },
      { path: 'rules/:id', element: guarded(PERM.rulesRead, lazyRoute(<EditRulePage />)) },
      { path: 'emissions', element: guarded(PERM.rulesRead, lazyRoute(<EmissionsPage />)) },
      {
        path: 'emissions/:id',
        element: guarded(PERM.rulesRead, lazyRoute(<EmissionDetailPage />)),
      },
      {
        path: 'preferences',
        element: (
          <RequireAuth>
            <PreferencesPage />
          </RequireAuth>
        ),
      },
    ],
  },
  init(ctx) {
    setModuleHttp(ctx.http);
    setLocale(ctx.i18n?.locale);
    // El manifest se crea al importar (sin locale): al iniciar se re-etiqueta la navegación.
    contentModule.navigation.splice(
      0,
      contentModule.navigation.length,
      ...buildNavigation(ctx.i18n?.locale ?? DEFAULT_LOCALE),
    );
  },
});

export default contentModule;
