# Implementación

Guía paso a paso para correr, probar, construir e integrar `@konnectere/content-web`. Las rutas y comandos salen de
`package.json`, `vite*.config.ts` y `src/`.

## 1. Prerrequisitos

| Herramienta | Versión                          | Fuente                                 |
| ----------- | -------------------------------- | -------------------------------------- |
| Node.js     | `>=24`                           | `engines` y `.nvmrc` (`24`)            |
| pnpm        | `12.29.0`                        | `packageManager` (usar sólo pnpm)      |
| GitHub CLI  | autenticado (`gh auth status`)   | token de lectura de GitHub Packages    |
| Docker      | opcional, para levantar los BFFs | ver el README de `konnectere-platform` |

Sólo pnpm: no hay `package-lock` de npm ni de yarn en el repositorio.

## 2. Instalar dependencias

El paquete `@konnectere/konnectere-*` es privado. Para instalar, el token entra por variable de entorno, nunca por archivo:

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install
```

`pnpm install` dispara `prepare` (`husky`), que instala los hooks de commit (`lint-staged`, verificación de términos
prohibidos y `commitlint`). Por eso el `node_modules` es necesario para hacer commits.

## 3. Correr en desarrollo

### 3.1 Standalone con BFFs reales

`pnpm dev` levanta `dev/index.html` en `http://localhost:5173`. Ese host mínimo monta `authModule` y `contentModule`
con `SessionProvider` y `ThemeProvider`, y proxea:

- `/api/content` hacia `CONTENT_BFF_URL` (por defecto `http://localhost:3004`).
- `/api/auth` hacia `AUTH_BFF_URL` (por defecto `http://localhost:3001`).

Pasos:

1. Levantar la infraestructura y los servicios que corresponda desde `konnectere-platform` (Postgres, Redis, Keycloak),
   con la base del servicio de contenido.
2. Levantar `konnectere-auth-bff` (puerto 3001) y `konnectere-content` (puerto 3004). Cada repositorio documenta su
   `.env.template`.
3. Desde este repositorio:

   ```bash
   pnpm dev
   ```

4. Abrir `http://localhost:5173`, ingresar con un usuario que tenga `content:*` (o `platform:admin`) y entrar a
   `/content`.

Sin BFF levantado, las pantallas muestran sus estados de error ("No pudimos cargar los datos.") y no hay datos de
ejemplo.

### 3.2 Mocks

**No hay modo de mocks en desarrollo.** `dev:mocks` y `VITE_MOCKS` no existen aquí. Los mocks MSW viven en
`src/test/bff.ts` (handlers y fábricas `makeTemplate`, `makeLayout`, etc.) y se activan sólo en los tests con
`setupBffServer()` (`src/test/setup-msw.ts`). Si se necesita un modo de mocks para demos, hay que agregarlo; no está
hecho.

## 4. Pruebas y verificación

| Comando           | Qué hace                                                                     |
| ----------------- | ---------------------------------------------------------------------------- |
| `pnpm test`       | Vitest + jsdom + MSW, con cobertura v8. Umbral: 80% de líneas.               |
| `pnpm test:watch` | Vitest en modo observación.                                                  |
| `pnpm lint`       | ESLint (`eslint.config.js`).                                                 |
| `pnpm typecheck`  | `tsc --noEmit`.                                                              |
| `pnpm verify`     | lint, typecheck, test, build, build:remote, check:size y `verify:forbidden`. |

Archivos de test: `src/module.test.tsx`, `src/pages/*.test.tsx` (broadcast, layouts, mensajes, editor de plantillas,
plantillas), `src/components/html-preview.test.tsx` y `src/lib/lib.test.ts`. No hay tests end-to-end en este repositorio.

> Las pruebas de mensajería avanzada viven junto a cada pantalla (`*.test.tsx`), en `src/inbox/inbox.test.tsx` (campana con un
> `EventSource` falso, backoff y polling, popups y preferencias), `src/api/messaging-client.test.ts` y en
> `src/e2e/content-flows.e2e.test.tsx`, que monta las rutas reales del manifest con providers reales y un BFF simulado (MSW)
> y recorre los flujos completos (broadcast programado con CSV e imagen, anuncio, evento). El BFF simulado de mensajería está
> en `src/test/bff-mx.ts` y sus datos en `src/test/bff-mx-data.ts`.

## 5. Construir

```bash
pnpm build          # dist/ (ESM, preserveModules) + .d.ts
pnpm build:remote   # dist-remote/remoteEntry.js (Module Federation)
pnpm check:size     # presupuesto gzip (bundle-budget.json)
```

`check:size` falla si `dist/`, `dist-remote/` o `remoteEntry` superan el presupuesto de `bundle-budget.json` (gzip):
42,5 KB para el JS de `dist/`, 354,7 KB para el JS del remote y 8,6 KB para `remoteEntry`.

## 6. Integrarlo en el shell

Hay dos formas. Pueden convivir, pero el shell debe elegir una por módulo.

### 6.1 Build-time (npm)

Es la forma por defecto. El shell declara el paquete con alias pnpm y lo importa en el build:

```json
{
  "dependencies": {
    "@konnectere/content-web": "npm:@konnectere/konnectere-content-web@^1.0.0"
  }
}
```

```ts
import { contentModule } from '@konnectere/content-web';
```

Requisitos del host:

- Peers instalados: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@tanstack/react-table`,
  `react-hook-form`, `@konnectere/ui`, `@konnectere/contracts`, `@konnectere/auth-web`.
- Providers: `SessionProvider` (auth-web), `QueryClientProvider`, `ThemeProvider` e `I18nProvider` (ui >= 1.1.0; sin él los textos salen en `es`).
- Montar `contentModule.routes.private` bajo `contentModule.basePath` (`/content`).
- Llamar `contentModule.init(ctx)` para pasar `ctx.http` e `ctx.i18n.locale`.
- CSS: el host debe `@source` el `dist` del módulo para que Tailwind genere sus clases (ver README, sección CSS).

### 6.2 Module Federation en runtime (opcional, ADR 0002)

Este repositorio aporta el lado remoto. El remote expone `./module` (default export = `KonnectereModule`):

```bash
pnpm build:remote   # dist-remote/remoteEntry.js
```

| Dato del remote       | Valor                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Nombre del container  | `konnectere_content`                                                                                                             |
| Archivo de entrada    | `remoteEntry.js`                                                                                                                 |
| Módulo expuesto       | `./module` → `./src/module.tsx`                                                                                                  |
| Compartidos singleton | `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@konnectere/ui`, `@konnectere/contracts`, `@konnectere/auth-web` |
| Plugin                | `@module-federation/vite` 1.26                                                                                                   |

La activación (`MF_ENABLED`) y el registro del remote (`registerRemotes`) son **del shell**. Este repositorio no contiene
esos nombres. Ver la guía del shell:
[konnectere-shell, rama develop](https://github.com/konnectere/konnectere-shell/tree/develop/docs/guide).

El fallback ante un remote que no carga no está definido en este repositorio: lo decide el shell. El diagrama de la
sección 7.2 muestra el flujo esperado con fallback al módulo build-time.

## 7. Diagramas

### 7.1 Arranque del módulo y carga de la configuración

Este repositorio no lee configuración runtime. El arranque es el del host que lo monta, que es el que llama `init`.

```mermaid
sequenceDiagram
  participant Host as Host (shell o dev/main.tsx)
  participant Auth as authModule / SessionProvider
  participant Mod as contentModule
  participant Def as default-client
  participant BFF as /api/content/v1
  Host->>Auth: createSessionReader + init(auth)
  Host->>Mod: init({ http, i18n, env, events, session })
  Mod->>Def: setModuleHttp(ctx.http)
  Mod->>Mod: setLocale(ctx.i18n.locale) y navegación en ese idioma
  Host->>Host: createBrowserRouter / montar routes.private bajo /content
  Host->>BFF: primera consulta (GET /admin/templates, etc.)
  BFF-->>Host: 200 o problem+json
```

Sin `init`, `getContentClient()` usa `createContentClient()` con la base `/api/content/v1`, y el locale de la navegación queda en `es`.

### 7.2 Resolución de módulos: build-time frente a remote

```mermaid
flowchart TD
  S[Shell arranca] --> Q{Remote de Module Federation habilitado?}
  Q -- no --> B[import contentModule de @konnectere/content-web]
  Q -- sí --> R[Cargar remoteEntry.js de konnectere_content]
  R --> OK{Carga y expone ./module?}
  OK -- sí --> M[Usar el default export del remote]
  OK -- no --> F[Fallback: módulo build-time]
  B --> REG[Registrar basePath /content y navegación]
  M --> REG
  F --> REG
```

La decisión (`MF_ENABLED`, URL del remote, fallback) es del shell. Este repositorio sólo garantiza que ambos caminos
exporten el mismo `contentModule`.

### 7.3 Navegación y guard de permisos

```mermaid
flowchart TD
  U[Usuario abre /content/ruta] --> RA{RequireAuth: hay sesión?}
  RA -- no --> LOGIN[Flujo de login de auth-web]
  RA -- sí --> RP{RequirePermission de la ruta}
  RP -- no --> DENY[ErrorState: Acceso denegado]
  RP -- sí --> PAGE[Página de la sección]
  PAGE --> ACT{usePermission por acción}
  ACT -- write --> EDIT[Crear, guardar, eliminar, difundir]
  ACT -- read --> VIEW[Solo lectura: sin botones de escritura]
  PAGE --> BFF[BFF valida cada operación de nuevo]
  IDX[/content índice/] --> ORDER{templates.read, messages.read, notifications.send}
  ORDER --> REDIRECT[Redirige a la primera sección permitida]
```

Las rutas se protegen en dos niveles: el guard de la ruta (sección) y `usePermission` (acción). El BFF es la autoridad
final: un permiso que falta en el BFF produce `problem+json` que la UI muestra como error.

## 7b. Inbox del usuario final: componentes para el shell

El MFE exporta componentes pensados para que **el shell** los monte (no forman parte de las rutas del módulo). El shell los usa
en lugar de un panel propio: campana en la barra superior, popups al login y una ruta de preferencias en el perfil/menú. Ofrecen
acción (`actionLabel`/`actionUrl`), imagen firmada, popups con tope diario y preferencias por canal.

| Export                                  | Qué hace                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `ContentInboxProvider`                  | Provee el cliente (`http` del `ModuleContext`, `baseUrl` y `locale` opcionales; ver i18n.md).        |
| `NotificationBell`                      | Campana con contador, lista, marcar leída/todas, eliminar; SSE con reconexión y polling de respaldo. |
| `LoginAnnouncements`                    | Popup modal secuencial por prioridad; registra cada visualización (`POST .../shown`).                |
| `NotificationPreferences`               | Preferencias de canal por evento; los obligatorios bloqueados.                                       |
| `useInbox`, `isSafeUrl`, tipos públicos | Hook de estado del inbox y saneamiento de URLs.                                                      |

```tsx
import {
  ContentInboxProvider,
  LoginAnnouncements,
  NotificationBell,
} from '@konnectere/content-web';

function Header({ http, locale, navigate }: Props) {
  return (
    <ContentInboxProvider http={http} locale={locale}>
      <NotificationBell onNavigate={navigate} />
      <LoginAnnouncements onNavigate={navigate} />
    </ContentInboxProvider>
  );
}
```

- **Puentes del host:** `NotificationBell`/`useInbox` aceptan `onUnreadChange(count)` (carga inicial, SSE y acciones) y
  `onReceived(notification)` (llegada por SSE), para que el shell emita sus eventos de bus o muestre un aviso sin abrir una
  segunda conexión. Si el contador baja y la lista muestra más no leídas (broadcast desactivado o borrado), se recarga sola.
- **SSE:** `EventSource(.../notifications/me/stream, { withCredentials: true })`. Eventos: `notification.created`,
  `notification.read`, `unread-count`. Ante un error reconecta con backoff exponencial (1 s, 2 s, 4 s... máx. 30 s); tras
  `maxRetries` (3) intentos seguidos sin datos cae a polling cada `pollMs` (30 s). Para tests se inyecta `createStream`.
- **Saneamiento:** `actionUrl` y `link` sólo se renderizan si pasan `isSafeUrl`; la imagen llega como `imageUrl` firmada de
  corta duración (la clave del objeto nunca sale del BFF).
- **Logout y push:** antes de cerrar sesión, el shell debería llamar a `POST /push/subscriptions/unsubscribe`
  (`scope: 'session' | 'device' | 'all'`), disponible en `client.inbox.unsubscribePush`.

```mermaid
sequenceDiagram
  participant Bell as NotificationBell
  participant BFF as content BFF
  Bell->>BFF: GET notifications/me + unread-count
  Bell->>BFF: GET notifications/me/stream (SSE)
  BFF-->>Bell: unread-count
  BFF-->>Bell: notification.created (con imageUrl y acción)
  Note over Bell,BFF: error de red
  Bell->>Bell: backoff 1s, 2s, 4s
  Bell->>BFF: reconecta
  Note over Bell,BFF: agota reintentos
  Bell->>BFF: polling cada 30 s
```

```mermaid
flowchart TD
  A[Login] --> B[LoginAnnouncements: GET announcements/pending]
  B --> C{hay pendientes?}
  C -- no --> Z[nada]
  C -- sí --> D[muestra el de mayor prioridad]
  D --> E[POST announcements/:id/shown]
  E --> F{más anuncios?}
  F -- sí --> G[Siguiente] --> D
  F -- no --> H[onDone]
  E -. tope diario .-> I[el BFF ya no lo lista hoy]
```

## 7c. Motor de reglas: cómo está armado

| Pieza                                       | Archivo                                                                                                                                                                                        |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipos del contrato (a mano)                 | `src/api/rules-types.ts`                                                                                                                                                                       |
| Cliente (`rules`, `emissions`, `directory`) | `src/api/rules-client.ts` (se mezcla en `ContentClient`)                                                                                                                                       |
| Hooks de TanStack Query                     | `src/api/rules-hooks.ts`                                                                                                                                                                       |
| Lógica pura y testeada                      | `src/lib/rule-conditions.ts`, `rule-recipients.ts`, `rule-variables.ts`, `rule-draft.ts`, `rule-warnings.ts`                                                                                   |
| Componentes del editor                      | `src/components/rules/*` (constructor de condiciones, bloques de destinatarios, campo con variables, acción, canales, vista previa, traza)                                                     |
| Pantallas                                   | `src/pages/rules-page.tsx`, `rule-editor-page.tsx`, `emissions-page.tsx`, `emission-detail-page.tsx`                                                                                           |
| Textos                                      | `src/i18n/catalog-rules-{es,en}.ts` (mezclados en `contentEs` / `contentEn`; el test de paridad los cubre)                                                                                     |
| MSW                                         | `src/test/bff-rules.ts` y `bff-rules-data.ts` (eventos `crm.*` con `contextSchema`, 4 reglas, 5 ejecuciones con estados mixtos; el handler evalúa condiciones y renderiza variables de verdad) |

Decisiones:

- **Borrador en estado local.** El editor guarda un `RuleDraft` (igual a `RuleInput`) en `useState`; `toRuleInput`
  normaliza (recorta, descarta vacíos, limpia selectores) y `validateRule` separa errores (bloquean) de advertencias.
- **Sin evaluación en el cliente.** La vista previa siempre la calcula el servidor; el cliente sólo valida forma.
- **Rutas lazy.** Las cinco pantallas se cargan con `React.lazy` y `lazyRoute` (Suspense + `role="status"`).
- **Accesibilidad.** Cada bloque, grupo de condiciones y fila tiene nombre accesible (`aria-label` numerado), los errores
  usan `role="alert"`, los resultados de búsqueda y la vista previa `aria-live="polite"`, y todo se opera con teclado.

Presupuesto de bundle (`bundle-budget.json`): la lib se mide en dos entradas, "lib (sin reglas lazy)" (eager: incluye catálogos i18n, cliente y las columnas del catálogo de eventos) y "lib reglas (chunks lazy)" (pantallas, editor y lógica de reglas). Así el editor no infla lo que se carga siempre.

Cómo agregar un operador de condición: sumarlo a `CONDITION_OPS` y a `OPS_BY_TYPE` (`rule-conditions.ts`), y las claves
`rules.cond.op.<op>` en ambos catálogos. Cómo agregar un tipo de bloque de destinatarios: ampliar `RecipientSpec`,
`newSpec`, `specIssues` y `BlockBody`.

Tests: lógica pura (`src/lib/rule-*.test.ts`), componentes (`src/components/rules/*.test.tsx`), pantallas y el flujo
completo en `src/e2e/rules-flow.e2e.test.tsx` (crear regla, vista previa, guardar, prueba) contra MSW.

## 8. Canales de release

Se publica en GitHub Packages con semantic-release (`.github/workflows/release.yml`):

| Rama      | Canal   | Dist-tag |
| --------- | ------- | -------- |
| `develop` | beta    | `beta`   |
| `qa`      | next    | `next`   |
| `master`  | estable | `latest` |

La versión actual de `package.json` en `develop` es la que se publica como prerelease `beta`.

## 9. Checklist antes de un PR

1. `pnpm verify` en verde (incluye términos prohibidos y presupuesto de bundle).
2. Textos nuevos en `src/i18n/catalog-es.ts` **y** `catalog-en.ts` (un test exige las mismas claves y placeholders, y que toda clave usada exista). Ver [i18n.md](./i18n.md).
3. Permisos nuevos en `src/lib/permissions.ts` y en `ALL_PERMISSIONS`.
4. Documentación de pantallas y configuración actualizada en esta guía.
