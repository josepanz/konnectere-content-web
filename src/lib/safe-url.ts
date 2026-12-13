/**
 * Enlace de acción seguro en el cliente (defensa en profundidad; el BFF valida contra su lista de hosts):
 * ruta relativa al origen (`/ruta`, nunca `//host`) o URL `https:`. Rechaza `javascript:`, `data:`, barras invertidas,
 * espacios y caracteres de control.
 */
export function isSafeUrl(raw: string): boolean {
  if (raw.length === 0 || raw.length > 2000) return false;
  if ([...raw].some((c) => c.charCodeAt(0) <= 0x20 || c.charCodeAt(0) === 0x7f || c === '\\')) {
    return false;
  }
  if (raw.startsWith('/')) return !raw.startsWith('//');
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Devuelve la URL sólo si es segura; en otro caso `undefined` (para renderizar `href`). */
export const safeHref = (raw: string | null | undefined): string | undefined =>
  raw && isSafeUrl(raw) ? raw : undefined;

/** `src` de imagen aceptable: `blob:` (vista previa local), `https:` o ruta relativa; nunca `javascript:` ni `data:`. */
export function safeImageSrc(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  if (raw.startsWith('blob:') || raw.startsWith('https://')) return raw;
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : undefined;
}
