import { forwardRef, useId, type ChangeEvent, type InputHTMLAttributes } from "react";
import { FormField } from "./FormField";
import { FIELD_CONTROL_CLASSES, buildFieldA11yIds, fieldBorderClass } from "./formFieldStyles";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  isRequired?: boolean;
  mask?: (value: string) => string;
}

function normalizeErrorMessage(error?: string): string | undefined {
  if (!error) {
    return undefined;
  }
  if (error.includes("Invalid input: expected string, received undefined")) {
    return "Este campo es requerido.";
  }
  return error;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, isRequired = false, className = "", id, mask, onChange, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const normalizedError = normalizeErrorMessage(error);
    const { describedBy } = buildFieldA11yIds(inputId, hint, normalizedError);

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
      if (mask) {
        event.target.value = mask(event.target.value);
      }
      onChange?.(event);
    };

    return (
      <FormField error={normalizedError} fieldId={inputId} hint={hint} isRequired={isRequired} label={label}>
        <input
          aria-describedby={describedBy}
          aria-invalid={Boolean(normalizedError)}
          aria-required={isRequired || undefined}
          className={`${FIELD_CONTROL_CLASSES} ${fieldBorderClass(Boolean(normalizedError))} ${className}`}
          id={inputId}
          onChange={handleChange}
          ref={ref}
          {...props}
        />
      </FormField>
    );
  },
);

Input.displayName = "Input";
