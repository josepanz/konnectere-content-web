# Pantallas y rutas

Las rutas se declaran en `src/module.tsx` (`contentModule.routes.private`) y son **relativas a `basePath`**
(`/content`). En el shell la URL completa es `/content/<ruta>`. Todas las rutas son privadas.

## Convenciones

- **Sesión:** `RequireAuth` (de `@konnectere/auth-web`) envuelve cada ruta. Sin sesión, la resuelve el auth-web.
- **Permiso por ruta:** `guarded(permiso, elemento)` (`src/components/section-guard.tsx`) agrega `RequirePermission`.
  Si falta el permiso se muestra `ErrorState` con el título "Acceso denegado" (`common.forbiddenTitle`).
- **Permiso por acción:** `usePermission` oculta o deshabilita acciones; el BFF vuelve a validar cada operación.
- **Estados comunes:** carga = `Spinner`, `Skeleton` o el estado `loading` de `DataTable`; vacío = `emptyTitle` /
  `emptyDescription` del catálogo; error = `common.loadError` ("No pudimos cargar los datos.") con botón "Reintentar".

## Mapa de rutas

| Ruta (módulo)   | Ruta (shell)             | Permiso requerido            | Elemento             |
| --------------- | ------------------------ | ---------------------------- | -------------------- |
| `''` (índice)   | `/content`               | sesión                       | `ContentHome`        |
| `templates`     | `/content/templates`     | `content:templates.read`     | `TemplatesPage`      |
| `templates/new` | `/content/templates/new` | `content:templates.write`    | `NewTemplatePage`    |
| `templates/:id` | `/content/templates/:id` | `content:templates.read`     | `TemplateEditorPage` |
| `layouts`       | `/content/layouts`       | `content:templates.read`     | `LayoutsPage`        |
| `messages`      | `/content/messages`      | `content:messages.read`      | `MessagesPage`       |
| `broadcast`     | `/content/broadcast`     | `content:notifications.send` | `BroadcastPage`      |

Los paths centralizados están en `src/lib/paths.ts` (`contentPaths`). Los permisos, en `src/lib/permissions.ts` (`PERM`).

## Navegación

Grupo "Contenido" (icono `mail`, orden 300). Cada hijo lleva su `permission` y el shell (o el host de desarrollo) lo
muestra sólo si la sesión la tiene:

| Ítem       | Ruta                 | Icono       | Permiso                      |
| ---------- | -------------------- | ----------- | ---------------------------- |
| Plantillas | `/content/templates` | `file-text` | `content:templates.read`     |
| Layouts    | `/content/layouts`   | `dashboard` | `content:templates.read`     |
| Mensajes   | `/content/messages`  | `search`    | `content:messages.read`      |
| Difusión   | `/content/broadcast` | `bell`      | `content:notifications.send` |

---

## `/content` (índice)

- **Ruta:** `''` del módulo (`ContentHome`, `src/pages/content-home.tsx`).
- **Permiso:** sólo sesión (`RequireAuth`). No aplica `guarded`.
- **Qué hace:** redirige (`replace`) a la primera sección permitida, en este orden: `templates` si hay
  `templates.read`, `messages` si hay `messages.read`, `broadcast` si hay `notifications.send`.
- **Endpoints:** ninguno.
- **Estados:**
  - Sin sesión: lo resuelve `RequireAuth`.
  - Sin ningún permiso del módulo: `ErrorState` "Acceso denegado" con "Tu usuario no tiene permisos sobre ningún apartado
    de contenido."
  - Un usuario sólo con `templates.read` aterriza en plantillas: layouts no tiene índice propio y comparte ese permiso.

## `/content/templates`: listado de plantillas

- **Permiso:** `content:templates.read`.
- **Muestra:** `DataTable` con una fila por **versión** de plantilla (columnas: clave como enlace al editor, canal,
  idioma, versión `vN`, activa/inactiva, última actualización). Filtros: canal (`FilterSelect`, se envía al servidor)
  e idioma (se calcula en cliente a partir de los datos cargados).
- **Acciones:**
  - Abrir una plantilla (enlace por clave a `/content/templates/:id`).
  - Búsqueda de texto en la tabla.
  - "Nueva plantilla" sólo con `content:templates.write`.
- **Endpoints:** `GET /admin/templates?channel=…` (el parámetro `channel` se omite si está vacío).
- **Estados:**
  - Carga: `loading` de `DataTable`.
  - Vacío: "No hay plantillas" / "Ninguna plantilla coincide con los filtros."
  - Error: "No pudimos cargar los datos." con reintento (`refetch`).
  - Sin permiso de escritura: la lista se ve, sin botón de alta.

## `/content/templates/new`: alta de plantilla

- **Permiso:** `content:templates.write` (la ruta se bloquea con "Acceso denegado" sin él).
- **Muestra:** `TemplateEditor` sin plantilla: identidad (clave, canal, idioma, activa) editable, contenido editable, y
  pestañas Variables y Vista previa. No hay pestaña Historial.
- **Acciones:** "Crear plantilla" (`POST /admin/templates`). Al crear, navega a `/content/templates/:id` (reemplazo).
- **Validación (cliente, `src/lib/template-schema.ts`):** clave `^[a-z0-9][a-z0-9-]{0,99}$`; idioma `xx` o `xx-YY`;
  asunto obligatorio en `email` y sin saltos de línea (máx. 998); cuerpo de texto obligatorio (máx. 50 000); HTML máx.
  200 000; placeholders `{{…}}` balanceados y con clave válida.
- **Endpoints:** `POST /admin/templates`; vista previa de borrador `POST /admin/templates/preview`.
- **Estados:** error de guardado en la raíz del formulario (`problem+json` del BFF, si no, "No pudimos completar la
  operación. Intentá de nuevo.").

## `/content/templates/:id`: editor de plantilla

- **Permiso:** `content:templates.read` para entrar; guardar, eliminar y nueva versión requieren `content:templates.write`.
- **Muestra:** `PageHeader` con "clave · vN", migas de pan y cuatro pestañas:
  1. **Contenido:** identidad y contenido. Clave, canal e idioma sólo se editan al crear (`disabled` al editar). Con
     `read` el contenido queda `readOnly` y aparece el aviso "Tenés acceso de solo lectura".
  2. **Variables:** variables detectadas en asunto, HTML y texto (`collectVariables`).
  3. **Vista previa:** renderiza el **borrador** del formulario (asunto, HTML, texto y datos de ejemplo) con el brand
     elegido. No persiste nada. El HTML va en un `iframe sandbox=""` con `srcdoc`.
  4. **Historial:** todas las versiones de la misma clave (`?key=`), sólo en plantillas existentes.
- **Acciones (con `write`):**
  - "Guardar cambios": `PUT /admin/templates/:id` con asunto, HTML, texto y activa. Ver el contrato en el README.
  - "Guardar como nueva versión": `POST /admin/templates` con la misma clave, canal e idioma.
  - "Eliminar": con `ConfirmDialog` destructivo, `DELETE /admin/templates/:id`; al confirmar vuelve al listado.
- **Endpoints:**
  - `GET /admin/templates/:id` (carga).
  - `GET /admin/templates?key=…` (historial).
  - `PUT /admin/templates/:id`, `POST /admin/templates`, `DELETE /admin/templates/:id`.
  - `POST /admin/templates/preview` (vista previa de borrador).
- **Estados:**
  - Carga: `Spinner` centrado.
  - Error de carga de `GET /admin/templates/:id`: 404 = `ErrorState` "La plantilla no existe." (sin reintento); 403 =
    "Acceso denegado" (sin reintento); cualquier otro error (5xx, red) = "No pudimos cargar los datos." con reintento.
  - Historial vacío (una sola versión): "EmptyState" de historial.
  - Sólo lectura: aviso informativo y sin botones de guardado ni eliminar.

## `/content/layouts`: layouts por marca

- **Permiso:** `content:templates.read`.
- **Muestra:** `DataTable` sin paginación con marca (enlace que abre el editor), nombre, tres muestras de color
  (primario, fondo, texto) y última actualización.
- **Acciones:**
  - Abrir el editor desde la marca (`Sheet`).
  - "Nuevo layout" y eliminar (con confirmación) sólo con `content:templates.write`.
- **Editor (`LayoutFormSheet`):** marca (selector con las marcas del tema, `useTheme().brands`; deshabilitado al
  editar), nombre (máx. 100), cabecera y pie HTML (máx. 20 000), y tres colores hexadecimales `#RRGGBB`. Muestra una
  vista previa del layout (`buildLayoutPreview`) en iframe sandbox.
- **Endpoints:** `GET /admin/layouts`; `POST /admin/layouts` (alta); `PUT /admin/layouts/:id` (edición, sin `brandId`);
  `DELETE /admin/layouts/:id`.
- **Estados:**
  - Carga: `loading` de `DataTable`.
  - Vacío: "No hay layouts" / "Creá un layout para una marca."
  - Error: "No pudimos cargar los datos." con reintento.
  - Sin escritura: el sheet abre en `readOnly` con "Tenés acceso de solo lectura.".

## `/content/messages`: ledger de mensajes

- **Permiso:** `content:messages.read`.
- **Muestra:** `DataTable` en modo servidor con cursor (`useCursorPager`, tamaño de página fijo). Columnas: fecha de
  recepción (abre el detalle), canal, estado, servicio origen, destinatario, plantilla y proveedor.
- **Filtros (formulario `role="search"`):** canal, estado, desde y hasta (`DatePicker`, rango de día completo en hora
  local), servicio origen (máx. 64) y referencia (máx. 128, coincidencia exacta con el usuario que originó el mensaje).
  Los campos de texto se "debouncean" antes de consultar. "Limpiar filtros" aparece si hay alguno activo. Todos los
  filtros se envían al servidor.
- **Detalle (`MessageDetailSheet`):**
  - Metadatos: id, canal, proveedor, origen, referencia de usuario, `requestId`, destinatario, plantilla, política de
    contenido, vencimiento del contenido y error.
  - Línea de estados "Creado / Actualizado" con estado y error.
  - Contenido auditado (sólo con `content:messages.read-content` y política `AUDIT`): destinatario, usuarios, asunto,
    HTML en `HtmlPreview` (iframe sandbox) y texto plano.
- **Endpoints:** `GET /admin/messages?channel&status&sourceService&reference&from&to&cursor&limit`;
  `GET /admin/messages/:id` (sólo al abrir el detalle).
- **Estados:**
  - Carga: `loading` de `DataTable`; el detalle usa `Skeleton`.
  - Vacío: "Sin mensajes" / "Ningún mensaje coincide con los filtros."
  - Error de listado: "No pudimos cargar los datos." con reintento. Error de detalle: "No pudimos cargar el detalle del
    mensaje." con reintento.
  - Detalle sin `read-content`: aviso "No tenés el permiso content:messages.read-content, por eso el contenido no se
    muestra."
  - Sin contenido guardado: "sin contenido"; contenido vencido (`content` ausente con `hasContent`): "expirado".

## `/content/broadcast`: difusión manual

- **Permiso:** `content:notifications.send`.
- **Muestra:** formulario de título (máx. 200, sin saltos de línea), cuerpo (máx. 5 000), severidad (`info`, `success`,
  `warning`, `error`), categoría (máx. 64), enlace (ruta que empiece con `/` sin `//`, o `http(s)://`; máx. 2 000) y
  destino.
- **Destino:**
  - Por permiso: `permission` con formato `modulo:recurso.accion` o `platform:admin`.
  - Por usuarios: lista separada por espacios, comas o saltos de línea; sin duplicados; entre 1 y 1 000 (`MAX_USERS`).
- **Flujo:** validar → confirmación (`ConfirmDialog` con título y destino) → `POST /admin/notifications/broadcast`.
  Nada se envía sin confirmar.
- **Resultado:** `ResultSummary` con estado, destinatarios (si el BFF lo informa), id, proveedor, "respuesta repetida"
  (`replayed`) y error. Enlaza al ledger y permite una nueva difusión.
- **Endpoints:** `POST /admin/notifications/broadcast`. Tras éxito se invalida la caché de `messages`.
- **Estados:**
  - Error del envío: alerta en la raíz del formulario, el formulario conserva los datos.
  - Envío en curso: botón con `loading`.
  - Sin permiso: "Acceso denegado".

## Mensajería avanzada (broadcasts, anuncios, eventos, preferencias)

Estas pantallas consumen los endpoints `admin/broadcasts`, `admin/announcements`, `admin/events`, `admin/images` y
`notifications/me/*` del BFF (ver `konnectere-content/docs/guide/endpoints.md`). La página legacy `/content/broadcast`
(difusión rápida) se conserva sin cambios.

| Ruta                           | Permiso                       | Qué muestra                                                                                         |
| ------------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `/content/broadcasts`          | `content:broadcasts.read`     | Lista con filtros (estado, activo, texto, eliminados), paginación por cursor y badges.              |
| `/content/broadcasts/new`      | `content:broadcasts.write`    | Alta: contenido, destino jerárquico, CSV, programación, imagen y vista previa.                      |
| `/content/broadcasts/:id`      | `content:broadcasts.read`     | Detalle: estado, métricas agregadas (entregadas/leídas), autoría; activar, desactivar, borrar.      |
| `/content/broadcasts/:id/edit` | `content:broadcasts.write`    | Edición con `If-Match`. Ya enviado: sólo `expireAt`.                                                |
| `/content/announcements`       | `content:announcements.read`  | Lista de anuncios al login (prioridad, tope diario, vigencia).                                      |
| `/content/announcements/new`   | `content:announcements.write` | Alta (prioridad 0-100, tope diario 1-5, destino, vigencia, imagen).                                 |
| `/content/announcements/:id`   | `content:announcements.read`  | Edición, activar/desactivar y borrado.                                                              |
| `/content/events`              | `content:events.read`         | Catálogo de eventos de sistema; con `content:events.write`, alta/edición en hoja lateral y borrado. |
| `/content/preferences`         | sólo sesión                   | Preferencias de canal del propio usuario (los eventos obligatorios vienen bloqueados).              |

### Formulario de broadcast y anuncio

- **Contenido:** título, cuerpo, severidad, categoría (broadcast), enlace, botón de acción (`actionLabel` + `actionUrl`,
  van juntos). Las URLs se validan en cliente (`lib/safe-url.ts`): ruta relativa `/ruta` o `https:`; nunca `javascript:`,
  `data:` ni `//host`. El BFF vuelve a validar contra `ACTION_URL_ALLOWED_HOSTS`.
- **Destino:** `ALL`, `TENANT`, `GROUP`, `UNIT` o `USER`, con filas de selectores editables (cada tipo exige su campo;
  tenant/grupo acotan). Más de 50 selectores (p. ej. de un CSV) se resumen en un contador. Permiso opcional: con destino y
  permiso llega la intersección. El botón **Calcular alcance** llama a `recipients/preview` (no envía nada).
- **CSV:** archivo con cabecera; el BFF valida y devuelve el reporte (válidas, duplicadas, inválidas con número de fila y
  motivo, hasta 200). El usuario decide **Usar N destinatarios válidos**. Más filas que el límite (5000 por defecto): el BFF
  responde 413 y se muestra el motivo.
- **Programación:** `publishAt` (vacío = se envía ahora) y `expireAt`, con `datetime-local`; el vencimiento debe ser
  posterior a la publicación.
- **Imagen:** PNG/JPEG/WebP/GIF hasta 2 MB (validado en cliente y en el BFF). Se pide `admin/images/upload-url`, se sube con
  `PUT` directo a la URL prefirmada y se envía el `imageKey`.
- **Vista previa:** tarjeta con título, cuerpo, severidad y botón tal como se verá en el inbox.
- **Errores:** `409` (el registro cambió) recarga la última versión y avisa; `428` pide recargar; `400/422` muestran el
  `detail` del BFF.

### Estados de un broadcast

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED: alta con publishAt futuro
  [*] --> SENDING: alta inmediata (reclamo atómico)
  SCHEDULED --> SENDING: scheduler (advisory lock)
  SENDING --> SENT: notificaciones creadas
  SENDING --> FAILED: resolver/DB falla
  SENDING --> SCHEDULED: SENDING colgado (reencolado)
  FAILED --> SCHEDULED: edición
  SENT --> SENT: desactivar/activar (oculta/muestra), expireAt
  SENT --> [*]: borrado lógico
```

### Alta de un broadcast con CSV, imagen y programación

```mermaid
sequenceDiagram
  actor Admin
  participant UI as content-web
  participant BFF as content BFF
  participant S3 as Storage (URL prefirmada)
  Admin->>UI: completa contenido y elige destino
  Admin->>UI: sube CSV
  UI->>BFF: POST recipients/csv?type=UNIT (text/csv + CSRF)
  BFF-->>UI: reporte (válidas / inválidas por fila)
  Admin->>UI: "Usar N destinatarios válidos"
  UI->>BFF: POST recipients/preview
  BFF-->>UI: alcance estimado
  Admin->>UI: elige imagen
  UI->>BFF: POST admin/images/upload-url (tipo, tamaño)
  BFF-->>UI: key + URL prefirmada + cabeceras
  UI->>S3: PUT archivo
  Admin->>UI: publishAt / expireAt y Crear
  UI->>BFF: POST admin/broadcasts (imageKey, target, fechas)
  BFF-->>UI: 201 (SCHEDULED o SENT); createdBy sale de la sesión
```

## Motor de reglas de notificación

Un servicio productor emite un evento con contexto y las **reglas** que se configuran aquí deciden a quién avisar, por
qué canales, con qué texto y a qué pantalla llevar, sin tocar código. Todo el contrato de API vive en
`src/api/rules-types.ts` y `src/api/rules-client.ts`.

| Ruta (módulo)   | Permiso               | Elemento             | Carga                     |
| --------------- | --------------------- | -------------------- | ------------------------- |
| `rules`         | `content:rules.read`  | `RulesPage`          | lazy (`React.lazy`)       |
| `rules/new`     | `content:rules.write` | `NewRulePage`        | lazy; acepta `?eventKey=` |
| `rules/:id`     | `content:rules.read`  | `EditRulePage`       | lazy; guardar exige write |
| `emissions`     | `content:rules.read`  | `EmissionsPage`      | lazy                      |
| `emissions/:id` | `content:rules.read`  | `EmissionDetailPage` | lazy                      |

Navegación: ítems "Reglas" y "Ejecuciones" (orden 8 y 9, permiso `content:rules.read`). Los cinco elementos van en
chunks aparte (`lazyRoute` en `src/components/route-loading.tsx`) para no engordar el bundle de las secciones clásicas.

### `/content/events` (ampliado)

Columnas nuevas: **Servicio** (`source`; "Interno" si es del sistema), **Contexto** (abre un panel con la tabla de
`contextSchema`: ruta, tipo, nombre y ejemplo) y **Reglas activas** (enlace a `/content/rules?eventKey=…`, sólo con
`content:rules.read`). Endpoint: `GET /admin/events` (ahora trae `source`, `contextSchema`, `resourceType`, `rules`).

### `/content/rules`: listado

- **Filtros:** evento, estado y servicio productor (se guardan en la URL: `?eventKey=&active=&source=`).
- **Acciones (con `rules.write`):** interruptor activar/desactivar (`POST /admin/rules/:id/toggle {active}`), duplicar
  (`POST …/duplicate`, la copia queda inactiva y se abre en el editor) y eliminar con confirmación.
- **Endpoint:** `GET /admin/rules`.

### `/content/rules/new` y `/content/rules/:id`: editor

Siete secciones en una sola página (cada una con su encabezado, navegables con teclado):

1. **Datos y evento:** nombre, evento, prioridad, activa, categoría y severidad opcionales. El evento define el
   `contextSchema` que alimenta el resto del editor.
2. **Condiciones:** constructor visual del árbol `all` / `any` / `not` con hojas `campo + operador + valor`. Los
   operadores se filtran por tipo del campo (`number` admite `gt…lte`; `id[]` sólo `contains`, `exists`, `changed`),
   las listas (`in`/`nin`) se escriben separadas por coma y el valor se convierte al tipo del campo. Máximo 5 niveles
   y 30 hojas. Sin schema el campo es texto libre.
3. **Destinatarios:** bloques combinables (unión, sin repetidos; máximo 20): **Personas** (buscador de
   `GET /admin/known-users?q=` con chips; acepta un id manual para usuarios aún desconocidos), **Permisos**
   (autocompletar con `GET /admin/permissions/known`, OR entre ellos), **Del evento** (selector de campos `id` / `id[]`
   del schema) y **Jerarquía** (`ALL|TENANT|GROUP|UNIT`, selectores que admiten variables como `{{tenantId}}` y permiso
   opcional). Más exclusiones: no avisar al actor y lista fija de personas excluidas.
4. **Canales y contenido:** canales del evento o selección propia; plantilla por canal (`templateOverrides`, con
   autocompletar de claves) y texto propio (asunto + texto) como respaldo. Prioridad: plantilla de la regla, plantilla
   del evento, texto propio.
5. **Acción:** etiqueta (máx. 40) + URL con variables. Validación en vivo: ruta relativa (`/…`, nunca `//`) o `https:`;
   llaves bien cerradas; variables conocidas (advertencia). El host lo vuelve a validar el servidor.
6. **Límite de repetición:** ventana en segundos (1 a 2 592 000) y clave `recipient` o `recipient+resource`.
7. **Vista previa y prueba:** el contexto de ejemplo es un JSON editable precargado con el `sample` de cada campo (o un
   valor por tipo). "Ejecutar vista previa" llama a `POST /admin/rules/preview` con el borrador y muestra si
   coincide, la traza de condiciones, destinatarios por bloque, el mensaje renderizado por canal y las advertencias
   (traducidas desde los códigos del motor, ver `src/lib/rule-warnings.ts`). Si cambia el borrador, avisa que la vista
   previa quedó desactualizada. "Enviarme prueba" (`POST /admin/rules/:id/test`) sólo existe para reglas guardadas y
   usa la versión guardada; llega a la bandeja del operador marcada `[TEST]`.

Variables: botón "Insertar variable" junto a cada campo de texto; escribe `{{ruta}}` en la posición del cursor. Ofrece
las del sistema (`event.key`, `resource.id`, `actor.display`) y las del contexto (los `id[]` se excluyen).

Guardado: alta `POST /admin/rules` (navega al editor de la regla creada), edición `PATCH /admin/rules/:id` con
`If-Match` = `version`. Errores 409/428 se muestran con el mensaje de concurrencia. Sin `content:rules.write` el editor
queda en sólo lectura.

### `/content/emissions`: ejecuciones

Ledger paginado por cursor (`GET /admin/emissions`) con filtros de evento, servicio, estado
(`QUEUED|PROCESSING|PROCESSED|PARTIAL|FAILED|NO_RULES`), recurso (`tipo:id`, o sólo el id) y rango de fechas. Cada fila
muestra reglas aplicadas, destinatarios y entregas por canal (enviadas / omitidas / fallidas).

### `/content/emissions/:id`: detalle

`GET /admin/emissions/:id`: ficha de la emisión, el error global si lo hay y una tarjeta por regla evaluada con
**por qué matcheó o no** (árbol de condiciones con el valor real recibido), destinatarios por bloque, entregas por
canal, motivos de omisión (`no_contact`, `throttled`…), advertencias y error. Enlace del recurso al ledger filtrado.
También muestra el contexto recibido (ya redactado por el servidor).

## Caché y refresco

Las consultas usan TanStack Query con claves `['knx', 'content', …]` (`src/api/hooks.ts`). Las mutaciones de plantillas y
layouts invalidan su grupo completo; la difusión invalida `messages`. El ledger usa `keepPreviousData` para no parpadear
al cambiar filtros.
