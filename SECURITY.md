# Política de seguridad

## Versiones soportadas

Se corrigen vulnerabilidades en la última versión estable (`master`) y en la rama `qa` vigente.

## Reportar una vulnerabilidad

No abras issues públicos con detalles de la vulnerabilidad. Usá **GitHub Security Advisories** del repositorio
(pestaña _Security_ > _Report a vulnerability_) o un issue privado dirigido al responsable.

Incluí: descripción, pasos de reproducción, impacto estimado y versión afectada.
Respondemos en un plazo objetivo de 5 días hábiles y coordinamos la divulgación una vez publicado el fix.

## Preview HTML aislado

Este MFE muestra HTML que **no es de confianza para el navegador del administrador**: cuerpos de plantillas y layouts
(escritos por usuarios con `content:templates.write`) y contenido auditado de mensajes (que incluye datos de terceros).
Para que ese HTML no pueda ejecutar código ni tocar la sesión del admin:

- Se renderiza **únicamente** en `<iframe sandbox="" srcdoc="...">` (componente `HtmlPreview`). El atributo `sandbox`
  va **vacío**: sin `allow-scripts` (no corre JS, ni handlers `on*` ni `javascript:`), sin `allow-same-origin` (origen
  opaco: no lee cookies `knx_sid`/`knx_csrf`, `localStorage` ni el DOM del host), sin `allow-forms`, `allow-popups` ni
  `allow-top-navigation` (no envía formularios, no abre ventanas y no puede navegar la página principal).
- El documento del marco incluye una CSP propia (`default-src 'none'; img-src data: https:; style-src 'unsafe-inline';
form-action 'none'; base-uri 'none'`) y `referrerPolicy="no-referrer"`: es defensa en profundidad, no sustituye al
  `sandbox`.
- **Nunca** se usa `dangerouslySetInnerHTML` ni se inserta HTML de plantillas/mensajes en el DOM del host. Los textos
  (asunto, cuerpo de texto, metadatos) se renderizan como nodos de texto de React.
- Los tests (`html-preview.test.tsx` y los de las pantallas) fijan el atributo `sandbox=""` y verifican que el HTML
  hostil (`<script>`, `onerror`, `javascript:`) no llegue al DOM del host.
- Limitación conocida: las imágenes `https:` del HTML se cargan (los clientes de correo también las cargan); eso permite
  que un autor de plantillas detecte la apertura del preview por la petición de imagen. `no-referrer` evita filtrar la
  URL del admin.

El render definitivo (escape de `{{clave}}` por contexto, prohibición de CR/LF en el asunto) es responsabilidad del BFF
(`konnectere-content`); este MFE sólo previsualiza su respuesta.

## Contenido auditado

El contenido descifrado de un mensaje AUDIT sólo se solicita y se muestra con `content:messages.read-content`. El BFF no
lo envía sin ese permiso; la UI además lo oculta y muestra un aviso explícito. Los destinatarios llegan enmascarados.

## Dependencias

CI ejecuta `pnpm audit --audit-level=high --prod=false` después de instalar y antes de compilar; un advisory de severidad
alta o crítica (también en devDependencies) falla el pipeline. Si un advisory no tuviera corrección disponible, se
documentaría aquí con su GHSA y se registraría en `auditConfig.ignoreGhsas` de `pnpm-workspace.yaml` con la
justificación. Si alguna dependencia arrastrara `effect < 3.22.1`, se agrega el override `effect: '>=3.22.1 <4'`.

Estado actual: `pnpm audit --audit-level=high --prod=false` sin vulnerabilidades conocidas, sin excepciones
(`ignoreGhsas` vacío) y sin `effect` en el árbol de dependencias.

## Buenas prácticas del proyecto

- Sin secretos en el repositorio; se cargan como secrets de CI o variables de entorno. El token de GitHub Packages se
  pasa por variable de entorno (`npm_config_//npm.pkg.github.com/:_authToken`), nunca se escribe en disco ni se imprime.
- Los tokens de sesión nunca llegan al navegador (patrón BFF + cookie httpOnly); las mutaciones llevan `X-CSRF-Token`.
