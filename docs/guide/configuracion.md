# Configuración

Este módulo **no** tiene configuración runtime propia: no existe `window.__KNX_ENV__` ni `public/config/env.js` en este
repositorio, y tampoco hay un script de generación equivalente. Lo que el módulo necesita en runtime llega por `init(ctx)`
desde el host (shell o host de desarrollo). Lo que sí se configura es el build (variables de Vite) y el servidor de
desarrollo (variables de entorno leídas por `vite.dev.config.ts`).

## 1. Runtime: `init(ctx)`

`contentModule.init` (en `src/module.tsx`) recibe el `ModuleContext` del host y usa sólo dos campos:

| Campo             | Uso                                                                                                                                   | Si falta                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `ctx.http`        | Cliente HTTP para todas las llamadas (`setModuleHttp` en `src/api/default-client.ts`).                                                | El cliente usa `DEFAULT_CONTENT_BASE_URL` (`/api/content/v1`). |
| `ctx.i18n.locale` | Locale de la navegación del manifest (`setLocale` en `src/i18n/i18n.ts`). Los textos de las pantallas salen del `I18nProvider` de ui. | Se usa `es` (`DEFAULT_LOCALE`).                                |

Si el host no llama `init`, el módulo funciona igual con el default de `ctx.http`. Esto aplica a `getContentClient()`
y al locale. Ejemplo mínimo de llamada desde un host:

```ts
await contentModule.init?.({
  http: createFetchHttpClient({ moduleId: 'content' }), // @konnectere/contracts
  i18n: { locale: 'es' },
  env: {},
  events,
  session,
});
```

Los campos `env`, `events` y `session` del contexto no los usa este módulo.

Constantes de código (no son variables de entorno):

| Constante                  | Valor             | Archivo                       |
| -------------------------- | ----------------- | ----------------------------- |
| `CONTENT_BASE_PATH`        | `/content`        | `src/lib/paths.ts`            |
| `DEFAULT_CONTENT_BASE_URL` | `/api/content/v1` | `src/api/client.ts`           |
| `DEFAULT_LOCALE`           | `es`              | `src/i18n/i18n.ts`            |
| `MAX_USERS` (difusión)     | `1000`            | `src/lib/broadcast-schema.ts` |
| `PAGE_SIZE` (ledger)       | `25`              | `src/lib/use-cursor-pager.ts` |

## 2. Build: variables de Vite

| Nombre                    | Dónde se define                                        | Valor                                     | Uso                                            |
| ------------------------- | ------------------------------------------------------ | ----------------------------------------- | ---------------------------------------------- |
| `__CONTENT_WEB_VERSION__` | `define` en `vite.config.ts` y `vite.remote.config.ts` | `version` de `package.json` (serializada) | Campo `version` del manifest (`defineModule`). |
| `__CONTENT_WEB_VERSION__` | `define` en `vite.dev.config.ts`                       | `"0.0.0-dev"` (fijo)                      | Versión en desarrollo.                         |

Ejemplo de uso en código:

```ts
export const contentModule = defineModule({
  id: 'content',
  version: __CONTENT_WEB_VERSION__, // declarada en src/env.d.ts
  // ...
});
```

No hay variables `VITE_*` en el código de este repositorio. El build de librería marca como `external` todas las
dependencias y peers de `package.json` (y los built-ins de Node), así que el paquete no empaqueta React, el router ni el
contrato.

Modos de build:

| Comando             | Config                  | Salida                                                                           |
| ------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| `pnpm build`        | `vite.config.ts`        | `dist/` (ESM, `preserveModules`, sourcemaps) + `.d.ts` con `tsconfig.build.json` |
| `pnpm build:remote` | `vite.remote.config.ts` | `dist-remote/` con `remoteEntry.js` (Module Federation)                          |

## 3. Desarrollo: variables de entorno del servidor Vite

Leídas por `vite.dev.config.ts` con `process.env` (sólo afectan a `pnpm dev`, no al bundle).

| Variable          | Default                 | Ejemplo                                 | Efecto                                                 |
| ----------------- | ----------------------- | --------------------------------------- | ------------------------------------------------------ |
| `CONTENT_BFF_URL` | `http://localhost:3004` | `CONTENT_BFF_URL=http://localhost:3104` | Destino del proxy `/api/content` (konnectere-content). |
| `AUTH_BFF_URL`    | `http://localhost:3001` | `AUTH_BFF_URL=http://localhost:3101`    | Destino del proxy `/api/auth` (konnectere-auth-bff).   |

El puerto preferido del servidor de desarrollo es `5173` (`server.port`). La config no activa `strictPort`, así que si
está ocupado Vite usa el siguiente libre; para forzarlo, `pnpm dev --port 5174`. `changeOrigin` es `false` y `xfwd` está activo en ambos proxies.

Ejemplo (PowerShell o Git Bash):

```bash
CONTENT_BFF_URL=http://localhost:3104 AUTH_BFF_URL=http://localhost:3101 pnpm dev
```

## 4. Variables que NO existen en este repositorio

- `VITE_MOCKS` y el script `dev:mocks` del shell: aquí no existen.
- `MF_ENABLED`, `registerRemotes` y la URL del remote: los maneja el shell, no este módulo.
- `E2E_REAL` y `playwright`: no hay suite e2e en este repositorio.

## 5. Variables de instalación (no runtime)

El paquete es privado (GitHub Packages). El token de lectura va por variable de entorno al instalar, nunca en un archivo:

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install
```

El `.npmrc` del repositorio sólo fija el registro del scope: `@konnectere:registry=https://npm.pkg.github.com`.

## 6. Permisos de mensajería avanzada

El manifest declara, además de los permisos existentes, `content:broadcasts.read|write`, `content:announcements.read|write` y
`content:events.read|write` (`src/lib/permissions.ts`). `platform:admin` satisface todos. La ruta `/content/preferences` sólo
exige sesión. El módulo no agrega variables de runtime ni de build: toda la configuración de mensajería (límite del CSV,
hosts permitidos de `actionUrl`, storage de imágenes, tope diario máximo) vive en el BFF; ver
`konnectere-content/docs/guide/configuracion.md`.

Presupuesto de bundle: `bundle-budget.json` subió el tope de `lib (dist js)` a 82 KB gzip (antes 42.5 KB) por las pantallas y
componentes nuevos; el remote sigue dentro de su presupuesto.

## 7. Permisos del motor de reglas

`content:rules.read` (ver reglas, ejecuciones, directorio y vista previa) y `content:rules.write` (crear, editar,
eliminar, duplicar, activar y enviar pruebas). Están en `PERM` y en `permissions` del manifest; la navegación
"Reglas" y "Ejecuciones" exige `rules.read` y `rules/new` exige `rules.write`. `platform:admin` los satisface.

No hay configuración nueva en este repositorio: los topes (`RULE_RECIPIENT_SPECS_MAX`, `EVENT_CONTEXT_MAX_BYTES`,
`RULES_MAX_PER_EVENT`, `EVENT_EMISSION_RETENTION_DAYS`…) son variables del servicio `konnectere-content` y el editor
sólo aplica los topes fijos del contrato (20 bloques, 5 niveles de condiciones, 32 KB de contexto de ejemplo).
