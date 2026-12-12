/* eslint-disable no-restricted-syntax -- valores por defecto de DATOS del layout (coinciden con el BFF), no tokens de la UI */
export const DEFAULT_LAYOUT_COLORS = {
  primaryColor: '#2563eb',
  backgroundColor: '#f4f4f5',
  textColor: '#18181b',
} as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

export function isHexColor(value: string): boolean {
  return HEX.test(value);
}

/** Igual que el BFF: un color inválido cae al valor por defecto. */
export function safeColor(value: string, fallback: string): string {
  return HEX.test(value) ? value : fallback;
}
