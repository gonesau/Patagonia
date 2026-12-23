import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AlertCircle, ChevronDown, Loader2, X } from "lucide-react";

export interface AutocompleteOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface AutocompleteProps {
  label: string;
  loadOptions: (query: string) => Promise<AutocompleteOption[]>;
  selected: AutocompleteOption | null;
  placeholder?: string;
  minQueryLength?: number;
  debounceMs?: number;
  disabled?: boolean;
  error?: string;
  isRequired?: boolean;
  emptyMessage?: string;
  onSelect: (option: AutocompleteOption | null) => void;
}

export function Autocomplete({
  label,
  loadOptions,
  selected,
  placeholder = "Escribí para buscar...",
  minQueryLength = 2,
  debounceMs = 250,
  disabled = false,
  error,
  isRequired = false,
  emptyMessage = "Sin coincidencias.",
  onSelect,
}: AutocompleteProps) {
  const fieldId = useId();
  const inputId = `${fieldId}-input`;
  const listboxId = `${fieldId}-listbox`;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestIdRef = useRef<number>(0);
  const [query, setQuery] = useState<string>("");
  const [options, setOptions] = useState<AutocompleteOption[]>([]);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const trimmedQuery = query.trim();
  const visibleOptions = !selected && trimmedQuery.length >= minQueryLength ? options : [];
  const isListVisible = !selected && isOpen && trimmedQuery.length >= minQueryLength;
  const highlightedOption = isListVisible ? visibleOptions[highlightedIndex] : undefined;
  const isQueryTooShort = !selected && trimmedQuery.length > 0 && trimmedQuery.length < minQueryLength;
  const describedBy = [isQueryTooShort ? hintId : undefined, error ? errorId : undefined].filter(Boolean).join(" ") || undefined;

  const runSearch = useCallback(
    async (term: string) => {
      const currentId = requestIdRef.current + 1;
      requestIdRef.current = currentId;
      setIsLoading(true);
      try {
        const results = await loadOptions(term);
        if (requestIdRef.current === currentId) {
          setOptions(results);
          setHighlightedIndex(results.length > 0 ? 0 : -1);
        }
      } finally {
        if (requestIdRef.current === currentId) {
          setIsLoading(false);
        }
      }
    },
    [loadOptions],
  );

  useEffect(() => {
    if (selected) {
      return;
    }
    const term = query.trim();
    if (term.length < minQueryLength) {
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(term);
    }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [query, minQueryLength, debounceMs, runSearch, selected]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const selectOption = (option: AutocompleteOption) => {
    onSelect(option);
    setQuery("");
    setIsOpen(false);
    setOptions([]);
  };

  const clearSelection = () => {
    onSelect(null);
    setQuery("");
    setOptions([]);
    setIsOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setIsOpen(true);
      setHighlightedIndex((current) => Math.min(current + 1, visibleOptions.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter" && isListVisible) {
      event.preventDefault();
      if (highlightedOption) {
        selectOption(highlightedOption);
      }
      return;
    }
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setIsOpen(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-1 text-sm text-content">
      <label className="font-medium" htmlFor={inputId} id={`${fieldId}-label`}>
        {label}
        {isRequired ? (
          <span aria-hidden="true" className="ml-0.5 text-signal-danger">
            *
          </span>
        ) : null}
      </label>
      <div className="relative" ref={containerRef}>
        {selected ? (
          <div className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-separator bg-card px-3 py-2 lg:min-h-10">
            <span className="flex flex-col" id={inputId}>
              <span className="font-medium text-content">{selected.label}</span>
              {selected.sublabel ? <span className="text-xs text-content-secondary">{selected.sublabel}</span> : null}
            </span>
            {disabled ? null : (
              <button
                aria-label={`Quitar selección: ${selected.label}`}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-content-secondary transition hover:bg-signal-danger/10 hover:text-signal-danger lg:h-8 lg:w-8"
                onClick={clearSelection}
                type="button"
              >
                <X aria-hidden="true" size={16} strokeWidth={2} />
              </button>
            )}
          </div>
        ) : (
          <div
            className={`flex min-h-11 items-center gap-2 rounded-md border bg-card px-3 py-2 focus-within:ring-2 focus-within:ring-accent lg:min-h-10 ${
              error ? "border-signal-danger" : "border-separator"
            } ${disabled ? "cursor-not-allowed bg-card-muted" : ""}`}
          >
            <input
              aria-activedescendant={highlightedOption ? `${fieldId}-option-${highlightedOption.id}` : undefined}
              aria-autocomplete="list"
              aria-busy={isLoading || undefined}
              aria-controls={listboxId}
              aria-describedby={describedBy}
              aria-expanded={isListVisible}
              aria-invalid={Boolean(error)}
              aria-required={isRequired || undefined}
              className="flex-1 bg-transparent text-base outline-none placeholder:text-content-secondary/80 disabled:cursor-not-allowed sm:text-sm"
              disabled={disabled}
              id={inputId}
              onChange={(event) => {
                setQuery(event.target.value);
                setIsOpen(true);
              }}
              onFocus={() => setIsOpen(true)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              ref={inputRef}
              role="combobox"
              type="text"
              value={query}
            />
            {isLoading ? (
              <Loader2 aria-hidden="true" className="animate-spin text-content-secondary" size={16} strokeWidth={1.8} />
            ) : (
              <ChevronDown
                aria-hidden="true"
                className={`text-content-secondary transition ${isOpen ? "rotate-180" : ""}`}
                size={16}
                strokeWidth={1.8}
              />
            )}
          </div>
        )}

        {isListVisible ? (
          <ul
            aria-label={label}
            className="absolute z-30 mt-1 max-h-60 w-full animate-fadeIn overflow-y-auto rounded-md border border-separator bg-card shadow-soft"
            id={listboxId}
            role="listbox"
          >
            {visibleOptions.length === 0 && !isLoading ? (
              <li className="px-3 py-2 text-sm text-content-secondary">{emptyMessage}</li>
            ) : (
              visibleOptions.map((option, index) => {
                const isHighlighted = index === highlightedIndex;
                return (
                  <li
                    aria-selected={isHighlighted}
                    className={`flex min-h-11 cursor-pointer flex-col justify-center gap-0.5 px-3 py-2 text-sm text-content lg:min-h-9 ${
                      isHighlighted ? "bg-accent/10" : ""
                    }`}
                    id={`${fieldId}-option-${option.id}`}
                    key={option.id}
                    onClick={() => selectOption(option)}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    role="option"
                  >
                    <span>{option.label}</span>
                    {option.sublabel ? <span className="text-xs text-content-secondary">{option.sublabel}</span> : null}
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
      </div>
      {isQueryTooShort ? (
        <span className="text-xs text-content-secondary" id={hintId}>
          Escribí al menos {minQueryLength} caracteres para buscar.
        </span>
      ) : null}
      {error ? (
        <span className="flex items-start gap-1 text-xs font-medium text-signal-danger" id={errorId}>
          <AlertCircle aria-hidden="true" className="mt-px shrink-0" size={14} />
          {error}
        </span>
      ) : null}
    </div>
  );
}
