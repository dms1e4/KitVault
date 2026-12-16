import { useId, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder,
  max = 40,
  className,
  id,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  max?: number;
  className?: string;
  id?: string;
}) {
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const listId = useId();

  const filtered = useMemo(() => {
    const used = new Set(value.map((item) => item.toLowerCase()));
    const query = draft.trim().toLowerCase();
    return suggestions
      .filter((item) => !used.has(item.toLowerCase()))
      .filter((item) => !query || item.toLowerCase().includes(query))
      .slice(0, 8);
  }, [draft, suggestions, value]);

  const add = (raw: string) => {
    const next = raw.trim().replace(/,$/, '');
    if (!next) return;
    if (value.some((item) => item.toLowerCase() === next.toLowerCase())) {
      setDraft('');
      return;
    }
    if (value.length >= max) return;
    onChange([...value, next]);
    setDraft('');
  };

  return (
    <div className={cn('relative', className)}>
      <div
        className={cn(
          'flex min-h-[42px] w-full flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-1.5 transition',
          focused ? 'border-accent/60 ring-2 ring-accent/15' : '',
        )}
        onClick={() => document.getElementById(id ?? listId)?.focus()}
      >
        {value.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-2 py-1 text-[11px] font-medium text-accent"
          >
            {item}
            <button
              type="button"
              aria-label={`Rimuovi ${item}`}
              className="rounded p-0.5 hover:bg-accent/10"
              onClick={(event) => {
                event.stopPropagation();
                onChange(value.filter((entry) => entry !== item));
              }}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id={id ?? listId}
          value={draft}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',') {
              event.preventDefault();
              add(draft);
            } else if (event.key === 'Backspace' && !draft && value.length > 0) {
              onChange(value.slice(0, -1));
            }
          }}
          placeholder={value.length === 0 ? placeholder : undefined}
          className="min-w-[100px] flex-1 border-0 bg-transparent px-1.5 py-1 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          aria-autocomplete="list"
          aria-controls={`${listId}-suggestions`}
        />
      </div>
      {focused && filtered.length > 0 ? (
        <div
          id={`${listId}-suggestions`}
          className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-lift"
        >
          {filtered.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => add(item)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink hover:bg-surface"
            >
              <Plus className="h-3 w-3 text-muted" />
              {item}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function SuggestInput({
  value,
  onChange,
  suggestions,
  id,
  placeholder,
  className,
  onBlur,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  id: string;
  placeholder?: string;
  className?: string;
  onBlur?: () => void;
  disabled?: boolean;
}) {
  return (
    <>
      <input
        id={id}
        list={`${id}-options`}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        className={cn('input', className)}
        autoComplete="off"
      />
      <datalist id={`${id}-options`}>
        {suggestions.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
    </>
  );
}
