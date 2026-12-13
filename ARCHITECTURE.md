# Arquitectura de konnectere-content-web

## Capas

```
src/
  api/         client.ts (cliente tipado de /api/content/v1 sobre HttpClient), default-client.ts (http de init),
               hooks.ts (TanStack Query: claves ['knx','content',...] e invalidaciones), types.ts
  components/  html-preview.tsx (iframe aislado), message-detail-sheet.tsx, layout-form-sheet.tsx, template-*-tab.tsx,
               badges.tsx, filter-select.tsx, section-guard.tsx
  pages/       templates, template-editor (nuevo/existente), layouts, messages (ledger), broadcast, content-home
  i18n/        namespace content (catalog-es/en, contentMessages), useContentT, contentText
  lib/         placeholders (análisis de {{clave}}), template-schema y broadcast-schema (zod), layout-preview,
               use-cursor-pager, permissions, paths, format (rangos de día), problem
  module.tsx   manifest KonnectereModule (defineModule)
dev/           host de desarrollo (no se publica)
scripts/       check-bundle-size.mjs, check-forbidden.mjs
```

## Decisiones

- **El BFF es el servicio de contenido**: no hay un BFF propio. El cliente habla `/api/content/v1/admin/*`; el contrato
  (DTOs de `konnectere-content`) es la fuente de verdad y los handlers de MSW de los tests lo replican.
- **Permisos en tres capas**: `navigation[].permission` (ítems visibles), `RequireAuth` + `RequirePermission` por ruta y
  `usePermission` dentro de las pantallas (acciones de escritura y contenido AUDIT). El BFF vuelve a validar todo.
- **HTML no confiable siempre aislado**: `HtmlPreview` es el único punto que muestra HTML de plantillas/layouts/contenido,
  y lo hace con `<iframe sandbox="" srcdoc>`. Un test fija el atributo `sandbox` vacío (sin `allow-scripts`) y que el HTML
  no llegue al DOM del host. El layout se previsualiza armando localmente el mismo marco que el BFF (`wrapWithLayout`).
- **Plantillas = versiones**: el editor distingue "guardar" (`PUT` en la versión) de "guardar como nueva versión"
  (`POST`); el historial lista las versiones de la misma clave, canal e idioma.
- **Validación de placeholders en el cliente** (`lib/placeholders.ts`): refleja la sintaxis del render del BFF
  (`{{a.b}}`) y bloquea el guardado ante `{{` sin cerrar, `}}` sueltos, claves vacías o con caracteres inválidos.
- **Paginación por cursor**: el BFF no devuelve totales; `useCursorPager` guarda la pila de cursores y habilita
  "siguiente" sólo si hay `nextCursor`. Cualquier cambio de filtro vuelve a la primera página.
- **Confirmación de difusión en dos pasos**: validar -> `ConfirmDialog` con el destino -> recién entonces `POST`.
- **Invalidaciones**: escrituras de plantillas invalidan `['knx','content','templates']` (lista, detalle e historial);
  layouts, `['knx','content','layouts']`; un broadcast invalida el ledger.
- **Build**: Vite library mode, ESM con `preserveModules`, dependencias externas, `.d.ts` con `tsc` 7. La versión del
  manifest se inyecta con `define`; el release reconstruye `dist` tras fijar la versión.
- **Module Federation opcional**: `vite.remote.config.ts` expone `./module` con singletons compartidos.
- **Presupuesto de bundle**: `scripts/check-bundle-size.mjs` + `bundle-budget.json`, corre en CI.
