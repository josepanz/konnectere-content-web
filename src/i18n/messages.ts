import { defineMessages } from '@konnectere/ui';
import { contentEn } from './catalog-en';
import { contentEs } from './catalog-es';

/** Textos de content-web (namespace `content`). Claves planas `seccion.clave`; `es` es el idioma base. */
export const contentMessages = defineMessages('content', { es: contentEs, en: contentEn });
