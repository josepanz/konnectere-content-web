import { en } from './messages-en';
import { es } from './messages-es';

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : { [K in keyof T]: Widen<T[K]> };

export type Messages = Widen<typeof es>;

export { en, es };

export const catalogs: Record<string, Messages> = { es, en };
