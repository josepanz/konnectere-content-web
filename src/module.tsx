import { defineModule, type KonnectereModule, type NavItem } from '@konnectere/contracts';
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

/** Árbol de navegación con las etiquetas del catálogo `t` (los ids, rutas y permisos no cambian). */
function buildNavigation(locale: string): NavItem[] {
  const t = (key: string) => contentText(locale, key);
  return [
    {
      id: 'content',
      label: t('nav.content'),
      path: contentPaths.templates,
      icon: 'mail',
      order: 300,
      children: [
        {
          id: 'content-templates',
          label: t('nav.templates'),
          path: contentPaths.templates,
          icon: 'file-text',
          order: 1,
          permission: PERM.templatesRead,
        },
        {
          id: 'content-layouts',
          label: t('nav.layouts'),
          path: contentPaths.layouts,
          icon: 'dashboard',
          order: 2,
          permission: PERM.templatesRead,
        },
        {
          id: 'content-messages',
          label: t('nav.messages'),
          path: contentPaths.messages,
          icon: 'search',
          order: 3,
          permission: PERM.messagesRead,
        },
        {
          id: 'content-broadcast',
          label: t('nav.broadcast'),
          path: contentPaths.broadcast,
          icon: 'bell',
          order: 4,
          permission: PERM.notificationsSend,
        },
        {
          id: 'content-broadcasts',
          label: t('nav.broadcasts'),
          path: contentPaths.broadcasts,
          icon: 'bell',
          order: 5,
          permission: PERM.broadcastsRead,
        },
        {
          id: 'content-announcements',
          label: t('nav.announcements'),
          path: contentPaths.announcements,
          icon: 'bell',
          order: 6,
          permission: PERM.announcementsRead,
        },
        {
          id: 'content-events',
          label: t('nav.events'),
          path: contentPaths.events,
          icon: 'dashboard',
          order: 7,
          permission: PERM.eventsRead,
        },
      ],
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
