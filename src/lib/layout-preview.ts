import { DEFAULT_LAYOUT_COLORS, safeColor } from './brand-colors';

export interface LayoutPreviewInput {
  name: string;
  headerHtml: string;
  footerHtml: string;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};
const escapeHtml = (value: string): string => value.replace(/[&<>"'`]/g, (c) => ESCAPES[c] ?? c);

/** Sólo `{{brandName}}` se resuelve localmente (como el BFF); otros placeholders se muestran tal cual. */
const withBrand = (html: string, name: string): string =>
  html.replace(/\{\{\s*brandName\s*\}\}/g, escapeHtml(name));

/**
 * HTML de ejemplo con el mismo marco que arma el BFF (`wrapWithLayout`). Se muestra siempre dentro de un
 * `<iframe sandbox="">` (ver `HtmlPreview`): jamás se inserta en el DOM del host.
 */
export function buildLayoutPreview(layout: LayoutPreviewInput, sampleBody: string): string {
  const bg = safeColor(layout.backgroundColor, DEFAULT_LAYOUT_COLORS.backgroundColor);
  const text = safeColor(layout.textColor, DEFAULT_LAYOUT_COLORS.textColor);
  const primary = safeColor(layout.primaryColor, DEFAULT_LAYOUT_COLORS.primaryColor);
  return [
    `<div style="margin:0;padding:24px;background:${bg};color:${text};font-family:Arial,Helvetica,sans-serif">`,
    '<div style="max-width:600px;margin:0 auto;background:#ffffff">',
    `<div style="padding:16px 24px;border-bottom:3px solid ${primary}">${withBrand(layout.headerHtml, layout.name)}</div>`,
    `<div style="padding:24px"><p>${escapeHtml(sampleBody)}</p></div>`,
    `<div style="padding:16px 24px;font-size:12px;color:#71717a">${withBrand(layout.footerHtml, layout.name)}</div>`,
    '</div></div>',
  ].join('');
}
