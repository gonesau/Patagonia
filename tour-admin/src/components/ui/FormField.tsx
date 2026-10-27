import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";
import { buildFieldA11yIds } from "./formFieldStyles";

interface FormFieldProps {
  fieldId: string;
  label: string;
  hint?: string;
  error?: string;
  isRequired?: boolean;
  children: ReactNode;
}

export function FormField({ fieldId, label, hint, error, isRequired = false, children }: FormFieldProps) {
  const { hintId, errorId } = buildFieldA11yIds(fieldId, hint, error);

  return (
    <div className="flex w-full flex-col gap-1 text-sm text-content">
      <label className="font-medium" htmlFor={fieldId}>
        {label}
        {isRequired ? (
          <span aria-hidden="true" className="ml-0.5 text-signal-danger">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <span className="text-xs text-content-secondary" id={hintId}>
          {hint}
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
