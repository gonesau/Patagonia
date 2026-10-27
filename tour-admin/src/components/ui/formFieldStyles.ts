export interface FormFieldA11yIds {
  hintId?: string;
  errorId?: string;
  describedBy?: string;
}

export const FIELD_CONTROL_CLASSES =
  "w-full rounded-md border bg-card px-3 py-2 text-base text-content outline-none transition " +
  "placeholder:text-content-secondary/80 focus:ring-2 focus:ring-accent disabled:opacity-60 sm:text-sm";

export function fieldBorderClass(hasError: boolean): string {
  return hasError ? "border-signal-danger" : "border-separator";
}

export function buildFieldA11yIds(fieldId: string, hint?: string, error?: string): FormFieldA11yIds {
  const hintId = hint && !error ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return { hintId, errorId, describedBy };
}
