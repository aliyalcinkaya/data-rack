
import { type KeyboardEvent, useRef, useState } from 'react';

import { Search, X } from 'lucide-react';

import {
  fieldBaseClassName,
  fieldFocusWithinClassName,
} from './control-styles';
import { cn } from './cn';

interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Accessible name for both the icon button and the input. */
  label: string;
  /** Width of the open input, in px. */
  width?: number;
  /** Runs before the built-in keys; `preventDefault()` skips them. */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  className?: string;
}

const CLOSED_WIDTH = 32;

/**
 * A search that is just an icon until clicked — for header toolbars where a
 * full-width box crowds the title. One element whose width animates open, so
 * the icon stays put and the field slides out from it. Opens focused, stays
 * open while it holds a query, collapses on blur when empty; Escape clears
 * and collapses. Its field edge matches the header's select triggers.
 */
export function ExpandableSearch({
  value,
  onChange,
  placeholder,
  label,
  width = 200,
  onKeyDown,
  className,
}: ExpandableSearchProps) {
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const open = expanded || value.length > 0;

  const expand = () => {
    setExpanded(true);
    inputRef.current?.focus();
  };

  return (
    <div
      className={cn(
        'bg-background relative h-8 shrink-0 overflow-hidden rounded-md transition-[width] duration-200 ease-out',
        // Closed, it is a plain icon button: the field's border shows once
        // it opens.
        open ? fieldBaseClassName : 'hover:bg-muted border border-transparent',
        fieldFocusWithinClassName,
        className,
      )}
      style={{ width: open ? width : CLOSED_WIDTH }}
    >
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-[8px] size-3.5 -translate-y-1/2" />

      <input
        ref={inputRef}
        // text, not search: a search input draws the browser's own clear
        // button beside ours.
        type="text"
        role="searchbox"
        aria-label={label}
        tabIndex={open ? 0 : -1}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          if (!value) setExpanded(false);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented) return;
          if (event.key === 'Escape') {
            onChange('');
            setExpanded(false);
            event.currentTarget.blur();
          }
        }}
        className={cn(
          'placeholder:text-muted-foreground size-full bg-transparent pr-7 pl-8 text-xs transition-opacity duration-200 outline-none',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      {open ? null : (
        // The closed state is a real button, so it is keyboard-reachable.
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={expand}
          className="absolute inset-0"
        />
      )}

      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          // Keep focus in the input so blur doesn't collapse it mid-clear.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
