import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AlertCircle, Check, ChevronDown, X } from "lucide-react";
import { normalizeForSearch } from "@/utils/normalizeForSearch";

export interface MultiSelectOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface MultiSelectChipsProps {
  label: string;
  options: MultiSelectOption[];
  value: string[];
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  error?: string;
  isRequired?: boolean;
  onChange: (selectedIds: string[]) => void;
}

function filterOptions(options: MultiSelectOption[], searchTerm: string): MultiSelectOption[] {
  const normalized = normalizeForSearch(searchTerm);
  if (!normalized) {
    return options;
  }
  return options.filter((option) => {
    const label = normalizeForSearch(option.label);
    const sublabel = option.sublabel ? normalizeForSearch(option.sublabel) : "";
    return label.includes(normalized) || sublabel.includes(normalized);
  });
}

export function MultiSelectChips({
  label,
  options,
  value,
  placeholder = "Buscar y seleccionar...",
  emptyMessage = "Sin resultados.",
  disabled = false,
  error,
  isRequired = false,
  onChange,
}: MultiSelectChipsProps) {
  const fieldId = useId();
  const inputId = `${fieldId}-input`;
  const listboxId = `${fieldId}-listbox`;
  const errorId = `${fieldId}-error`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const selectedOptions = useMemo(() => {
    const map = new Map(options.map((option) => [option.id, option]));
    return value.map((id) => map.get(id)).filter((option): option is MultiSelectOption => Boolean(option));
  }, [options, value]);

  const filteredOptions = useMemo(() => filterOptions(options, searchTerm), [options, searchTerm]);
  const highlightedOption = isOpen ? filteredOptions[highlightedIndex] : undefined;

  const closeDropdown = () => {
    setIsOpen(false);
    setSearchTerm("");
    setHighlightedIndex(-1);
  };

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeDropdown();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const toggleOption = (optionId: string) => {
    if (value.includes(optionId)) {
      onChange(value.filter((id) => id !== optionId));
      return;
    }
    onChange([...value, optionId]);
  };

  const removeOption = (optionId: string) => {
    onChange(value.filter((id) => id !== optionId));
    inputRef.current?.focus();
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setIsOpen(true);
      setHighlightedIndex((current) => Math.min(current + 1, filteredOptions.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter" && isOpen) {
      event.preventDefault();
      if (highlightedOption) {
        toggleOption(highlightedOption.id);
      }
      return;
    }
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      closeDropdown();
      return;
    }
    if (event.key === "Backspace" && !searchTerm && selectedOptions.length > 0) {
      removeOption(selectedOptions[selectedOptions.length - 1].id);
    }
  };

  const openDropdown = () => {
    if (disabled) {
      return;
    }
    setIsOpen(true);
    inputRef.current?.focus();
  };

  return (
    <div className="flex w-full flex-col gap-1 text-sm text-content">
      <label className="font-medium" htmlFor={inputId}>
        {label}
        {isRequired ? (
          <span aria-hidden="true" className="ml-0.5 text-signal-danger">
            *
          </span>
        ) : null}
      </label>
      <div className="relative" ref={containerRef}>
        <div
          className={`flex min-h-11 w-full flex-wrap items-center gap-1 rounded-md border bg-card px-2 py-1 focus-within:ring-2 focus-within:ring-accent lg:min-h-10 ${
            error ? "border-signal-danger" : "border-separator"
          } ${disabled ? "cursor-not-allowed bg-card-muted" : "cursor-text"}`}
          onClick={openDropdown}
        >
          {selectedOptions.map((option) => (
            <span
              className="group inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-content"
              key={option.id}
            >
              {option.label}
              {disabled ? null : (
                <button
                  aria-label={`Quitar ${option.label}`}
                  className="relative rounded-full p-0.5 text-content/60 transition after:absolute after:-inset-2.5 after:content-[''] hover:bg-signal-danger/10 group-hover:text-signal-danger"
                  onClick={(event) => {
                    event.stopPropagation();
                    removeOption(option.id);
                  }}
                  type="button"
                >
                  <X aria-hidden="true" size={12} strokeWidth={2} />
                </button>
              )}
            </span>
          ))}
          <input
            aria-activedescendant={highlightedOption ? `${fieldId}-option-${highlightedOption.id}` : undefined}
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-describedby={error ? errorId : undefined}
            aria-expanded={isOpen}
            aria-invalid={Boolean(error)}
            aria-required={isRequired || undefined}
            className="min-w-24 flex-1 bg-transparent px-1 py-1 text-base outline-none placeholder:text-content-secondary/80 disabled:cursor-not-allowed sm:text-sm"
            disabled={disabled}
            id={inputId}
            onChange={(event) => {
              setSearchTerm(event.target.value);
              setIsOpen(true);
              setHighlightedIndex(0);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleInputKeyDown}
            placeholder={selectedOptions.length === 0 ? placeholder : ""}
            ref={inputRef}
            role="combobox"
            type="text"
            value={searchTerm}
          />
          <ChevronDown
            aria-hidden="true"
            className={`mr-1 text-content-secondary transition ${isOpen ? "rotate-180" : ""}`}
            size={16}
            strokeWidth={1.8}
          />
        </div>

        {isOpen ? (
          <ul
            aria-label={label}
            aria-multiselectable="true"
            className="absolute z-30 mt-1 max-h-60 w-full animate-fadeIn overflow-y-auto rounded-md border border-separator bg-card shadow-soft"
            id={listboxId}
            role="listbox"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2 text-sm text-content-secondary">{emptyMessage}</li>
            ) : (
              filteredOptions.map((option, index) => {
                const isSelected = value.includes(option.id);
                const isHighlighted = index === highlightedIndex;
                return (
                  <li
                    aria-selected={isSelected}
                    className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm text-content lg:min-h-9 ${
                      isHighlighted ? "bg-accent/10" : ""
                    } ${isSelected ? "font-semibold" : ""}`}
                    id={`${fieldId}-option-${option.id}`}
                    key={option.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleOption(option.id);
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    role="option"
                  >
                    <span className="flex flex-col">
                      <span>{option.label}</span>
                      {option.sublabel ? <span className="text-xs text-content-secondary">{option.sublabel}</span> : null}
                    </span>
                    {isSelected ? <Check aria-hidden="true" className="text-accent" size={16} strokeWidth={2} /> : null}
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
      </div>
      {error ? (
        <span className="flex items-start gap-1 text-xs font-medium text-signal-danger" id={errorId}>
          <AlertCircle aria-hidden="true" className="mt-px shrink-0" size={14} />
          {error}
        </span>
      ) : null}
    </div>
  );
}
