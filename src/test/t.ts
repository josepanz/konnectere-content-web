import type { TFunction } from '@konnectere/ui';
import { contentMessages } from '../i18n/messages';

/** Traductor sin React para tests de lógica pura (esquemas, helpers): catálogo `content` del idioma pedido. */
export function makeT(locale = 'es'): TFunction {
  const messages = contentMessages.messages[locale] ?? {};
  return (key, params) => {
    const count = params?.['count'];
    const plural =
      typeof count === 'number'
        ? messages[`${key}.${new Intl.PluralRules(locale).select(count)}`]
        : undefined;
    const template = plural ?? messages[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      params && name in params ? String(params[name]) : match,
    );
  };
}
