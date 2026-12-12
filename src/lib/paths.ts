/** Prefijo del módulo en el shell (coincide con `contentModule.basePath`). */
export const CONTENT_BASE_PATH = '/content';

export const contentPaths = {
  templates: `${CONTENT_BASE_PATH}/templates`,
  newTemplate: `${CONTENT_BASE_PATH}/templates/new`,
  template: (id: string) => `${CONTENT_BASE_PATH}/templates/${encodeURIComponent(id)}`,
  layouts: `${CONTENT_BASE_PATH}/layouts`,
  messages: `${CONTENT_BASE_PATH}/messages`,
  broadcast: `${CONTENT_BASE_PATH}/broadcast`,
} as const;
