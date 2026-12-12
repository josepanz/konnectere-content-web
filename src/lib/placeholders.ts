/** Clave válida de placeholder: igual que el render del BFF (`{{a.b}}`, letras, números, `_`, `-`, `.`). */
const KEY = /^[A-Za-z0-9_.-]+$/;

export interface PlaceholderIssue {
  kind: 'unclosed' | 'stray-close' | 'invalid-key' | 'empty';
  /** Fragmento del origen donde se detectó. */
  snippet: string;
}

export interface PlaceholderAnalysis {
  /** Claves únicas, en orden de aparición. */
  keys: string[];
  issues: PlaceholderIssue[];
}

/** Clasifica una clave: vacía o inválida es incidencia; una válida se agrega una sola vez. */
function registerKey(key: string, snippet: string, keys: string[], issues: PlaceholderIssue[]) {
  if (key === '') issues.push({ kind: 'empty', snippet });
  else if (!KEY.test(key)) issues.push({ kind: 'invalid-key', snippet });
  else if (!keys.includes(key)) keys.push(key);
}

/** Detecta `{{clave}}` y errores de sintaxis (sin cerrar, `}}` suelto, clave vacía o con caracteres inválidos). */
export function analyzePlaceholders(source: string | null | undefined): PlaceholderAnalysis {
  const text = source ?? '';
  const keys: string[] = [];
  const issues: PlaceholderIssue[] = [];
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf('{{', index);
    const close = text.indexOf('}}', index);
    if (open === -1) {
      if (close !== -1)
        issues.push({ kind: 'stray-close', snippet: text.slice(close, close + 20) });
      break;
    }
    if (close !== -1 && close < open) {
      issues.push({ kind: 'stray-close', snippet: text.slice(close, close + 20) });
      index = close + 2;
      continue;
    }
    const end = text.indexOf('}}', open + 2);
    const nextOpen = text.indexOf('{{', open + 2);
    if (end === -1 || (nextOpen !== -1 && nextOpen < end)) {
      issues.push({ kind: 'unclosed', snippet: text.slice(open, open + 20) });
      index = open + 2;
      continue;
    }
    registerKey(text.slice(open + 2, end).trim(), text.slice(open, end + 2), keys, issues);
    index = end + 2;
  }
  return { keys, issues };
}

export interface VariableUsage {
  key: string;
  /** Campos donde aparece (`subject`, `bodyHtml`, `bodyText`). */
  fields: string[];
}

/** Variables de toda la plantilla con los campos donde se usan. */
export function collectVariables(fields: Record<string, string | null | undefined>): {
  variables: VariableUsage[];
  issues: (PlaceholderIssue & { field: string })[];
} {
  const usage = new Map<string, string[]>();
  const issues: (PlaceholderIssue & { field: string })[] = [];
  for (const [field, value] of Object.entries(fields)) {
    const analysis = analyzePlaceholders(value);
    for (const key of analysis.keys) usage.set(key, [...(usage.get(key) ?? []), field]);
    for (const issue of analysis.issues) issues.push({ ...issue, field });
  }
  return { variables: [...usage.entries()].map(([key, list]) => ({ key, fields: list })), issues };
}

/** Datos de ejemplo `{ a: { b: '' } }` para las claves detectadas (soporta rutas `a.b`). */
export function sampleData(keys: readonly string[]): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const key of keys) {
    const parts = key.split('.');
    let node = root;
    parts.forEach((part, i) => {
      if (i === parts.length - 1) {
        if (typeof node[part] !== 'object') node[part] = '';
        return;
      }
      const existing = node[part];
      if (typeof existing === 'object' && existing !== null)
        node = existing as Record<string, unknown>;
      else {
        const next: Record<string, unknown> = {};
        node[part] = next;
        node = next;
      }
    });
  }
  return root;
}
