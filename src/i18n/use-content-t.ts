import { useCallback } from 'react';
import { useI18n, useT, type TFunction } from '@konnectere/ui';
import { contentMessages } from './messages';

/** Traductor del namespace `content` (referencia `contentMessages` para que el catálogo se registre siempre). */
export function useContentT(): TFunction {
  return useT(contentMessages.ns);
}

const DATE_TIME: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };

/** Fecha y hora según el idioma activo; `—` si falta o es inválida. Referencia estable mientras no cambie el idioma. */
export function useFormatDateTime(): (iso: string | Date | null | undefined) => string {
  const { formatDate } = useI18n();
  return useCallback((iso) => (iso ? formatDate(iso, DATE_TIME) || '—' : '—'), [formatDate]);
}
