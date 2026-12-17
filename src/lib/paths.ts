/** Prefijo del módulo en el shell (coincide con `contentModule.basePath`). */
export const CONTENT_BASE_PATH = '/content';

export const contentPaths = {
  templates: `${CONTENT_BASE_PATH}/templates`,
  newTemplate: `${CONTENT_BASE_PATH}/templates/new`,
  template: (id: string) => `${CONTENT_BASE_PATH}/templates/${encodeURIComponent(id)}`,
  layouts: `${CONTENT_BASE_PATH}/layouts`,
  messages: `${CONTENT_BASE_PATH}/messages`,
  broadcast: `${CONTENT_BASE_PATH}/broadcast`,
  broadcasts: `${CONTENT_BASE_PATH}/broadcasts`,
  newBroadcast: `${CONTENT_BASE_PATH}/broadcasts/new`,
  broadcastDetail: (id: string) => `${CONTENT_BASE_PATH}/broadcasts/${encodeURIComponent(id)}`,
  broadcastEdit: (id: string) => `${CONTENT_BASE_PATH}/broadcasts/${encodeURIComponent(id)}/edit`,
  announcements: `${CONTENT_BASE_PATH}/announcements`,
  newAnnouncement: `${CONTENT_BASE_PATH}/announcements/new`,
  announcementDetail: (id: string) =>
    `${CONTENT_BASE_PATH}/announcements/${encodeURIComponent(id)}`,
  events: `${CONTENT_BASE_PATH}/events`,
  rules: `${CONTENT_BASE_PATH}/rules`,
  /** Reglas de un evento (filtro de la lista). */
  rulesOfEvent: (eventKey: string) =>
    `${CONTENT_BASE_PATH}/rules?eventKey=${encodeURIComponent(eventKey)}`,
  newRule: `${CONTENT_BASE_PATH}/rules/new`,
  rule: (id: string) => `${CONTENT_BASE_PATH}/rules/${encodeURIComponent(id)}`,
  emissions: `${CONTENT_BASE_PATH}/emissions`,
  emission: (id: string) => `${CONTENT_BASE_PATH}/emissions/${encodeURIComponent(id)}`,
  /** Ejecuciones filtradas por recurso (`tipo:id`). */
  emissionsOfResource: (resource: string) =>
    `${CONTENT_BASE_PATH}/emissions?resource=${encodeURIComponent(resource)}`,
  preferences: `${CONTENT_BASE_PATH}/preferences`,
} as const;
