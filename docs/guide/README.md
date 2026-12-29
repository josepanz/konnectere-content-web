# Guía de konnectere-content-web

Documentación técnica del micro frontend de **contenido** del ecosistema Konnectere: plantillas de mensajes, layouts por
marca, ledger de mensajes, difusión manual, broadcasts segmentados y programables, anuncios al login, catálogo de eventos y motor de reglas de notificación (reglas, vista previa y ejecuciones). Toda la información sale del código de este repositorio (`src/`, configs de
Vite, `package.json` y tests).

| Documento                                | Qué cubre                                                                                           |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [pantallas.md](./pantallas.md)           | Cada ruta del módulo: permiso, qué muestra, acciones, endpoints del BFF consumidos y estados.       |
| [configuracion.md](./configuracion.md)   | Claves de runtime, variables de build y variables de entorno de desarrollo, con default y ejemplo.  |
| [i18n.md](./i18n.md)                     | Textos (namespace `content`), idioma, overrides, fechas, cómo agregar textos y migración desde 1.3. |
| [implementacion.md](./implementacion.md) | Cómo correrlo en dev, cómo se integra al shell (npm build-time y Module Federation) y diagramas.    |

Documentos relacionados del repositorio:

- [README.md](../../README.md): instalación, manifest, contrato con el BFF y scripts.
- [ARCHITECTURE.md](../../ARCHITECTURE.md), [CONTRIBUTING.md](../../CONTRIBUTING.md), [SECURITY.md](../../SECURITY.md).

## Resumen rápido

- **Módulo:** `contentModule` (`id: 'content'`, `basePath: '/content'`), default export de `src/module.tsx`.
- **BFF:** servicio `konnectere-content`, prefijo `/api/content/v1`, rutas `admin/*`.
- **Permisos:** `content:templates.read`, `content:templates.write`, `content:messages.read`,
  `content:messages.read-content`, `content:notifications.send`, `content:broadcasts.read|write`,
  `content:announcements.read|write`, `content:events.read|write`, `content:rules.read|write`. `platform:admin` satisface todos.
- **Idioma:** namespace `content` de `@konnectere/ui` (>= 1.1.0), `es` (por defecto) y `en`; ver [i18n.md](./i18n.md).

## Qué no hay en este repositorio

Para evitar confusiones con otros repos del ecosistema, estas piezas **no** existen aquí:

- No hay `window.__KNX_ENV__`, ni `public/config/env.js`, ni script de generación de configuración runtime. La
  configuración de runtime la resuelve el shell; este módulo sólo recibe `ctx` en `init(ctx)`.
- No hay modo de mocks en el servidor de desarrollo (`dev:mocks` y `VITE_MOCKS` no existen). Los mocks MSW se usan sólo
  en los tests (`src/test/bff.ts`).
- No hay tests end-to-end con Playwright. La suite es Vitest + Testing Library + MSW (ver [implementacion.md](./implementacion.md)).
- No hay `MF_ENABLED` ni `registerRemotes`: son responsabilidad del shell. Ver la guía del shell en
  [konnectere-shell, rama develop](https://github.com/konnectere/konnectere-shell/tree/develop/docs/guide).
