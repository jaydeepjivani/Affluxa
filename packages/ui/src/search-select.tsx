'use client';

import {
  Children,
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  isValidElement,
  type ChangeEvent,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cx } from './primitives';

export type SelectOption = {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
  selected: boolean;
};

function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement(node)) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return '';
}

/** Read `<option>` / `<optgroup>` children the same way a native select would. */
export function readSelectOptions(children: ReactNode): SelectOption[] {
  const options: SelectOption[] = [];
  function walk(node: ReactNode, group?: string) {
    Children.forEach(node, (child) => {
      if (!isValidElement(child)) return;
      if (child.type === Fragment) {
        walk((child.props as { children?: ReactNode }).children, group);
        return;
      }
      if (child.type === 'optgroup') {
        const props = child.props as { label?: string; children?: ReactNode };
        walk(props.children, props.label);
        return;
      }
      if (child.type === 'option') {
        const props = child.props as {
          value?: string | number;
          disabled?: boolean;
          selected?: boolean;
          children?: ReactNode;
        };
        const label = textOf(props.children).replace(/\s+/g, ' ').trim();
        const value = props.value != null ? String(props.value) : label;
        options.push({
          value,
          label: label || value,
          disabled: Boolean(props.disabled),
          group,
          selected: Boolean(props.selected),
        });
      }
    });
  }
  walk(children);
  return options;
}

function changeEvent(name: string | undefined, value: string): ChangeEvent<HTMLSelectElement> {
  const target = { value, name: name ?? '' };
  return { target, currentTarget: target } as ChangeEvent<HTMLSelectElement>;
}

/** Match the option label, its value, or the group heading (a rotator above its destinations). */
export function optionMatchesQuery(option: { label: string; value: string; group?: string }, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    option.label.toLowerCase().includes(needle) ||
    option.value.toLowerCase().includes(needle) ||
    (option.group?.toLowerCase().includes(needle) ?? false)
  );
}

function highlight(label: string, query: string): ReactNode {
  const needle = query.trim();
  if (!needle) return label;
  const index = label.toLowerCase().indexOf(needle.toLowerCase());
  if (index < 0) return label;
  return (
    <>
      {label.slice(0, index)}
      <mark className="afx-searchselect-mark">{label.slice(index, index + needle.length)}</mark>
      {label.slice(index + needle.length)}
    </>
  );
}

export function SearchSelect({
  name,
  id,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  className,
  style,
  children,
  placeholder = 'Select',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: {
  name?: string;
  id?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  placeholder?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling';
}) {
  const autoId = useId();
  const listId = `${id ?? autoId}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const options = useMemo(() => readSelectOptions(children), [children]);
  const isControlled = value !== undefined;
  const fallback =
    defaultValue != null
      ? String(defaultValue)
      : (options.find((option) => option.selected)?.value ?? '');
  const [uncontrolled, setUncontrolled] = useState(fallback);
  const current = isControlled ? String(value) : uncontrolled;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [invalidMessage, setInvalidMessage] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(
    null,
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => optionMatchesQuery(option, needle));
  }, [options, query]);

  const selected = options.find((option) => option.value === current);
  const selectedLabel = selected?.label ?? (current || placeholder);
  const isEmpty = !selected || selected.value === '';

  useEffect(() => {
    const form = rootRef.current?.closest('form');
    if (!form) return;
    function onReset() {
      setUncontrolled(fallback);
      setInvalidMessage(null);
      setOpen(false);
    }
    form.addEventListener('reset', onReset);
    return () => form.removeEventListener('reset', onReset);
  }, [fallback]);

  useEffect(() => {
    if (!open) return;
    function place() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 280 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(180, Math.min(320, openUp ? spaceAbove : spaceBelow));
      setCoords({
        top: openUp ? Math.max(8, rect.top - maxHeight - 8) : rect.bottom + 8,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 240) - 8)),
        width: Math.max(rect.width, 240),
        maxHeight,
      });
    }
    place();
    function onDoc(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  useEffect(() => {
    if (active > filtered.length - 1) setActive(0);
  }, [active, filtered.length]);

  function choose(next: string) {
    if (!isControlled) setUncontrolled(next);
    setInvalidMessage(null);
    setOpen(false);
    setQuery('');
    onChange?.(changeEvent(name, next));
    triggerRef.current?.focus();
  }

  function move(delta: number) {
    if (!filtered.length) return;
    setActive((index) => {
      let next = index;
      for (let step = 0; step < filtered.length; step += 1) {
        next = (next + delta + filtered.length) % filtered.length;
        if (!filtered[next]?.disabled) return next;
      }
      return index;
    });
  }

  function onTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(Math.max(0, filtered.length - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = filtered[active];
      if (option && !option.disabled) choose(option.value);
    }
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (!rootRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
  }

  let lastGroup: string | undefined;
  const describedBy = [ariaDescribedBy, invalidMessage ? `${listId}-error` : null].filter(Boolean).join(' ') || undefined;

  return (
    <div
      ref={rootRef}
      className={cx('afx-searchselect', open && 'is-open', className && 'has-custom')}
      style={style}
      data-afx-chrome=""
      onBlur={onBlur}
    >
      <button
        ref={triggerRef}
        type="button"
        id={id}
        className={cx('afx-searchselect-trigger', className, isEmpty && 'is-empty', invalidMessage && 'is-invalid')}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel ? `${ariaLabel}, ${selectedLabel}` : undefined}
        aria-labelledby={ariaLabel ? undefined : ariaLabelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalidMessage ? true : ariaInvalid || undefined}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={onTriggerKey}
      >
        <span className="afx-searchselect-value">{selectedLabel}</span>
        <span className="afx-searchselect-chevron" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M4 6.5 8 10.5 12 6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      <select
        ref={selectRef}
        className="afx-searchselect-native"
        name={name}
        value={current}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          if (!isControlled) setUncontrolled(event.target.value);
          onChange?.(event);
        }}
        onInvalid={(event) => {
          event.preventDefault();
          setInvalidMessage(event.currentTarget.validationMessage || 'Choose an option');
          setOpen(true);
          triggerRef.current?.focus();
        }}
      >
        {children}
      </select>
      {invalidMessage ? (
        <span id={`${listId}-error`} className="afx-searchselect-error" role="alert">
          {invalidMessage}
        </span>
      ) : null}
      {open && coords ? (
        <div
          className="afx-searchselect-panel"
          style={{ top: coords.top, left: coords.left, width: coords.width, maxHeight: coords.maxHeight }}
        >
          <div className="afx-searchselect-search">
            <span className="afx-searchselect-search-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                <circle cx="6.5" cy="6.5" r="4.25" stroke="currentColor" strokeWidth="1.5" />
                <path d="M10 10.5 13 13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
            <input
              ref={searchRef}
              className="afx-searchselect-query"
              type="search"
              value={query}
              placeholder="Search options"
              aria-label="Filter options"
              aria-controls={listId}
              aria-activedescendant={filtered[active] ? `${listId}-opt-${active}` : undefined}
              autoComplete="off"
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKey}
            />
          </div>
          <div id={listId} role="listbox" aria-label={ariaLabel} className="afx-searchselect-list">
            {filtered.length === 0 ? (
              <p className="afx-searchselect-empty">No matches for “{query.trim()}”</p>
            ) : (
              filtered.map((option, index) => {
                const showGroup = option.group && option.group !== lastGroup;
                if (option.group) lastGroup = option.group;
                const chosen = option.value === current;
                return (
                  <div key={`${option.group ?? ''}-${option.value}-${index}`}>
                    {showGroup ? <div className="afx-searchselect-group">{option.group}</div> : null}
                    <button
                      type="button"
                      id={`${listId}-opt-${index}`}
                      role="option"
                      aria-selected={chosen}
                      disabled={option.disabled}
                      className={cx(
                        'afx-searchselect-option',
                        chosen && 'is-selected',
                        index === active && 'is-active',
                      )}
                      onMouseEnter={() => setActive(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        if (!option.disabled) choose(option.value);
                      }}
                    >
                      <span>{highlight(option.label, query)}</span>
                      {chosen ? (
                        <span className="afx-searchselect-check" aria-hidden="true">
                          ✓
                        </span>
                      ) : null}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
