import { cn } from '@konnectere/ui';

/**
 * Política de contenido del documento aislado: sin scripts, sin conexiones, sin formularios; sólo estilos en línea
 * e imágenes `data:`/https. Es defensa en profundidad: el aislamiento real lo da `sandbox=""` (ver abajo).
 */
const FRAME_CSP =
  "default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'";

const CSP_META = `<meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}">`;
const FULL_DOCUMENT = /^\s*(<!doctype[^>]*>\s*)?<html[\s>]/i;

/**
 * Documento del marco. Si el BFF ya devuelve un documento completo (los correos con layout lo son), se conserva y
 * se le antepone la CSP dentro de `<head>`; si es un fragmento, se envuelve en un documento mínimo.
 */
export function buildSrcDoc(html: string): string {
  if (FULL_DOCUMENT.test(html)) {
    if (/<head[\s>]/i.test(html)) return html.replace(/<head([^>]*)>/i, `<head$1>${CSP_META}`);
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${CSP_META}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${CSP_META}</head><body>${html}</body></html>`;
}

export interface HtmlPreviewProps {
  html: string;
  /** Título accesible del marco. */
  title: string;
  className?: string;
}

/**
 * Muestra HTML no confiable (plantillas, layouts, contenido auditado) en un `<iframe>`.
 *
 * - `sandbox=""` (vacío): ninguna capacidad concedida. En particular SIN `allow-scripts` y SIN `allow-same-origin`,
 *   así que el contenido corre en un origen opaco, no ejecuta JS, no puede leer cookies/sesión del host ni navegar
 *   el contexto superior.
 * - `srcdoc`: el HTML nunca se inserta en el DOM del host (nada de `dangerouslySetInnerHTML`).
 * - `referrerPolicy="no-referrer"` evita filtrar la URL del admin al cargar imágenes remotas.
 */
export function HtmlPreview({ html, title, className }: HtmlPreviewProps) {
  return (
    <iframe
      title={title}
      sandbox=""
      srcDoc={buildSrcDoc(html)}
      referrerPolicy="no-referrer"
      className={cn('h-96 w-full rounded-md border border-border bg-card', className)}
    />
  );
}
