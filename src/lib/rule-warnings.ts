import type { TFunction } from '@konnectere/ui';
import { CHANNELS } from '../api/types';

const KNOWN = new Set([
  'missing',
  'invalid',
  'no_content',
  'action_url_dropped',
  'context_path_missing',
  'context_path_invalid',
  'context_path_truncated',
  'target_selector_dropped',
  'recipients_error',
  'template_error',
  'delivery_failed',
]);

/**
 * Advertencias del motor (`missing:deal.name`, `email:no_content`, ...) a texto legible.
 * Un código desconocido se muestra tal cual, para no ocultar información nueva del servidor.
 */
export function warningText(raw: string, t: TFunction): string {
  const [head = '', ...rest] = raw.split(':');
  const channel = rest.length > 0 && CHANNELS.some((c) => c === head) ? head : undefined;
  const code = channel ? rest.join(':') : raw;
  const [kind = '', ...detail] = code.split(':');
  const text = KNOWN.has(kind) ? t(`rules.warn.${kind}`, { detail: detail.join(':') }) : code;
  return channel ? `${t(`channels.${channel}`)}: ${text}` : text;
}
