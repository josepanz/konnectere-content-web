# konnectere-content-web

[![CI](https://github.com/konnectere/konnectere-content-web/actions/workflows/ci.yml/badge.svg)](https://github.com/konnectere/konnectere-content-web/actions/workflows/ci.yml)
[![Release](https://github.com/konnectere/konnectere-content-web/actions/workflows/release.yml/badge.svg)](https://github.com/konnectere/konnectere-content-web/actions/workflows/release.yml)
![node](https://img.shields.io/badge/node-%3E%3D24-339933)
![license](https://img.shields.io/badge/license-MIT-blue)

> **English (short):** admin micro frontend of the Konnectere platform for the communications service
> (`konnectere-content`): message templates (editor, variables, sandboxed preview, version history), per-brand email
> layouts, the delivery ledger and manual broadcasts. Private package published to GitHub Packages as
> `@konnectere/konnectere-content-web`, consumed through the pnpm alias `@konnectere/content-web`.

MFE de administración del servicio de **comunicaciones** de Konnectere. Su BFF es el propio servicio de contenido
([`konnectere-content`](https://github.com/konnectere/konnectere-content), `/api/content/v1`, puerto 3004): sesión por cookie
httpOnly `<prefijo>_sid` y `X-CSRF-Token` en las mutaciones, tomado de `__Host-<prefijo>_csrf` (prefijo `COOKIE_PREFIX` del
shell; lo resuelven `createFetchHttpClient` y, en los `fetch` directos como el CSV, `readCsrfToken()` del contrato). Decisión de diseño:
[ADR 0010](https://github.com/konnectere/konnectere-platform/blob/master/docs/adr/0010-servicio-de-contenido-y-notificaciones.md).

## Documentación técnica

- [Guía del módulo](./docs/guide/README.md): índice de la documentación.
- [Pantallas y rutas](./docs/guide/pantallas.md): cada ruta con su permiso, acciones, endpoints del BFF y estados.
- [Configuración](./docs/guide/configuracion.md): `init(ctx)`, variables de build y variables de desarrollo.
- [Implementación](./docs/guide/implementacion.md): desarrollo, pruebas, build, integración al shell (npm y Module Federation) y canales.

## Instalación

Paquete **privado** (GitHub Packages, ver [ADR 0006](https://github.com/konnectere/konnectere-platform/blob/master/docs/adr/0006-scope-npm-alias.md)).
`.npmrc` del consumidor (sólo el registro del scope; **el token nunca va en el repo ni en disco**):

```ini
@konnectere:registry=https://npm.pkg.github.com
```

Token `read:packages` por variable de entorno al instalar (el nombre lleva `//`, por eso se usa `env`):

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install
```

```json
{
  "dependencies": {
    "@konnectere/content-web": "npm:@konnectere/konnectere-content-web@^1.0.0",
    "@konnectere/auth-web": "npm:@konnectere/konnectere-auth-web@^1.1.0",
    "@konnectere/contracts": "npm:@konnectere/konnectere-contracts@^1.3.1",
    "@konnectere/ui": "npm:@konnectere/konnectere-ui@^1.1.0",
    "@tanstack/react-query": "^5.0.0",
    "@tanstack/react-table": "^9.3.0",
    "react": "^19.2.0",
    "react-dom": "^19.2.0",
    "react-hook-form": "^7.60.0",
    "react-router": "^8.5.0"
  }
}
```

Peers: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@tanstack/react-table`, `react-hook-form`,
`@konnectere/ui`, `@konnectere/contracts` y `@konnectere/auth-web` (para `RequireAuth`, `RequirePermission`, `usePermission`).
Dependencias propias: `zod`, `@hookform/resolvers`.

### CSS

```css
@import 'tailwindcss';
@import '@konnectere/ui/theme.css';
@source '../node_modules/@konnectere/ui/dist';
@source '../node_modules/@konnectere/content-web/dist';
```

## Uso en el shell

```ts
import { contentModule } from '@konnectere/content-web'; // también default export
```

El shell importa el manifest en build-time (o el remote de Module Federation, ver abajo) y monta
`contentModule.routes.private` bajo `contentModule.basePath`. Requiere `SessionProvider` (de `@konnectere/auth-web`),
`QueryClientProvider` y `ThemeProvider` en el host. `init(ctx)` guarda `ctx.http` y `ctx.i18n.locale`.

## Manifest, rutas y permisos

`id: 'content'`, `basePath: '/content'`, rutas **relativas** a `basePath`, todas privadas (`RequireAuth` +
`RequirePermission` por ruta; el BFF vuelve a validar cada permiso).

| Ruta (en el shell)                                 | Permiso requerido                       | Qué hace                                                                                                                                                                                             |
| -------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/content`                                         | sesión                                  | Redirige a la primera sección que el usuario puede ver.                                                                                                                                              |
| `/content/templates`                               | `content:templates.read`                | Lista todas las versiones; filtro por canal (servidor) y por idioma.                                                                                                                                 |
| `/content/templates/new`                           | `content:templates.write`               | Alta de plantilla.                                                                                                                                                                                   |
| `/content/templates/:id`                           | `content:templates.read`                | Editor con pestañas Contenido, Variables, Vista previa (del borrador) e Historial. Guardar = `PUT`; "Guardar como nueva versión" = `POST`; eliminar con confirmación (esto último sólo con `write`). |
| `/content/layouts`                                 | `content:templates.read`                | Layouts por marca (cabecera/pie HTML y colores) con vista previa; crear/editar/eliminar sólo con `content:templates.write`.                                                                          |
| `/content/messages`                                | `content:messages.read`                 | Ledger con `DataTable` en modo servidor (cursor) y filtros: canal, estado, rango de fechas, servicio origen y referencia (servidor). Detalle en `Sheet`.                                             |
| `/content/broadcast`                               | `content:notifications.send`            | Formulario de difusión (título, cuerpo, severidad, categoría, enlace, destino por permiso o lista de usuarios), confirmación previa y resumen del resultado.                                         |
| `/content/broadcasts` (+ `new`, `:id`, `:id/edit`) | `content:broadcasts.read` / `.write`    | Broadcasts segmentados (ALL/TENANT/GROUP/UNIT/USER), CSV, programación, imagen, activar/desactivar y borrado lógico.                                                                                 |
| `/content/announcements` (+ `new`, `:id`)          | `content:announcements.read` / `.write` | Anuncios al login con prioridad y tope diario.                                                                                                                                                       |
| `/content/events`                                  | `content:events.read` / `.write`        | Catálogo de eventos de sistema.                                                                                                                                                                      |
| `/content/preferences`                             | sesión                                  | Preferencias de canal del usuario.                                                                                                                                                                   |

Navegación: grupo "Contenido" (`mail`) con Plantillas (`file-text`), Layouts (`dashboard`), Mensajes (`search`) y
Difusión (`bell`); cada ítem lleva su `permission`. Las acciones de escritura (crear, guardar, eliminar) no se renderizan
sin `content:templates.write`; el contenido descifrado de un mensaje AUDIT sólo se muestra con
`content:messages.read-content` (si falta, un aviso lo dice explícitamente). `platform:admin` satisface todo.

### Detalles de contrato con el BFF

- Las plantillas son **versiones**: `GET /admin/templates` devuelve todas; el historial usa `?key=`. `PUT` edita
  `subject`, `bodyHtml`, `bodyText` y `active` de esa versión; clave, canal e idioma son inmutables.
- La vista previa del editor usa `POST /admin/templates/preview` (requiere content-bff >= 1.1.0): renderiza el **borrador**
  del formulario (asunto, HTML, texto y datos de ejemplo) sin persistir nada, también en plantillas nuevas. Los valores de
  `templateData` deben ser string/number/boolean (el BFF responde 422 si falta una clave). El HTML se sigue mostrando en
  un iframe `sandbox=""` con `srcdoc`. `POST /admin/templates/:key/preview` (versión activa guardada) queda en el cliente
  como `templates.preview`.
- El ledger filtra por referencia en el servidor (`reference`, coincidencia exacta con el usuario que originó el mensaje);
  también viajan `channel`, `status`, `sourceService`, `from`, `to`, `cursor` y `limit`.
- El detalle del mensaje no trae historial de estados del BFF: el sheet arma una línea de tiempo mínima de dos pasos
  con "Recibido" (`createdAt`) y "Último estado" (`status`, `updatedAt`, `error`).
- El broadcast responde un `BroadcastResult`: el mensaje `inbox` del ledger más `recipients` (usuarios resueltos); el
  resumen muestra estado, destinatarios, id y proveedor, y enlaza al ledger. Con un BFF anterior a 1.1.0 la fila de
  destinatarios no se muestra.

## Seguridad del HTML

Todo HTML de plantillas, layouts y contenido auditado se muestra en un `<iframe sandbox="" srcdoc>` (sin `allow-scripts`
ni `allow-same-origin`) con una CSP restrictiva; **nunca** con `dangerouslySetInnerHTML`. Ver [SECURITY.md](./SECURITY.md).

## i18n

Todos los textos y aria-labels pasan por el namespace `content` (`es` por defecto, `en`) de `@konnectere/ui` (>= 1.1.0): claves planas `seccion.clave` en `src/i18n/catalog-es.ts` y `catalog-en.ts`, registradas con `defineMessages` (`contentMessages`). El idioma lo resuelve el `I18nProvider` de ui que monta el shell (sin provider, `es`); la navegación del manifest usa `ctx.i18n.locale`. Fechas con `useI18n`. Un test exige paridad de claves y placeholders. Detalle en [docs/guide/i18n.md](./docs/guide/i18n.md).

## Desarrollo standalone

```bash
# 1) infraestructura: docker compose del platform (Postgres, Redis, Keycloak) con la base `konnectere_content`
# 2) konnectere-auth-bff en :3001 y konnectere-content en :3004 (ver el README y .env.template de cada uno)
pnpm dev   # http://localhost:5173
```

Proxy: `/api/content` -> `CONTENT_BFF_URL` (por defecto `http://localhost:3004`) y `/api/auth` -> `AUTH_BFF_URL`
(`http://localhost:3001`). La app `dev/` monta el módulo en un layout mínimo con `SessionProvider`. Ingresá con un usuario
con permisos `content:*` (o `platform:admin`).

## Module Federation (opcional, ADR 0002)

```bash
pnpm build:remote   # dist-remote/remoteEntry.js; expone ./module (default export = KonnectereModule)
```

Remote `konnectere_content`; compartidos singleton: `react`, `react-dom`, `react-router`, `@tanstack/react-query`,
`@konnectere/ui`, `@konnectere/contracts`, `@konnectere/auth-web`. `@module-federation/vite` 1.26 sobre Vite 8.

## Scripts

| Script                             | Qué hace                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `pnpm build`                       | Vite (ESM, `preserveModules`) + `.d.ts` (tsc)                                |
| `pnpm build:remote`                | Remote de Module Federation                                                  |
| `pnpm check:size`                  | Presupuesto gzip por entry, CSS y `remoteEntry` (`bundle-budget.json`)       |
| `pnpm lint` / `typecheck` / `test` | ESLint, `tsc --noEmit`, Vitest + MSW + cobertura v8 (umbral 80% de líneas)   |
| `pnpm dev`                         | App standalone                                                               |
| `pnpm verify`                      | lint, typecheck, test, build, build:remote, check:size y términos prohibidos |

## CI y releases

`CI` (concurrency con `cancel-in-progress`, caché de pnpm): instalación congelada, **`pnpm audit --audit-level=high --prod=false`**
(falla antes del build), lint, typecheck, test con cobertura, build, build remote, presupuesto de bundle y términos
prohibidos. `Release` (semantic-release) publica en GitHub Packages: `master` = estable (`latest`), `qa` = prerelease
`next`, `develop` = prerelease `beta`. Ver [ARCHITECTURE.md](./ARCHITECTURE.md) y [CONTRIBUTING.md](./CONTRIBUTING.md).

## Licencia

MIT © 2026 José Panza.
