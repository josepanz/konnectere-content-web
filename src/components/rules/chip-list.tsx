import { useContentT } from '../../i18n/use-content-t';

export interface ChipListProps {
  values: readonly string[];
  onRemove: (value: string) => void;
  /** Texto visible de cada chip (por defecto, el propio valor). */
  render?: (value: string) => string;
  label: string;
}

/** Lista de chips removibles; cada botón anuncia qué se quita. */
export function ChipList({ values, onRemove, render, label }: ChipListProps) {
  const t = useContentT();
  if (values.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={label}>
      {values.map((value) => {
        const text = render ? render(value) : value;
        return (
          <li
            key={value}
            className="flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs"
          >
            <span>{text}</span>
            <button
              type="button"
              className="rounded-full px-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              aria-label={t('rules.chip.remove', { value: text })}
              onClick={() => onRemove(value)}
            >
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}
