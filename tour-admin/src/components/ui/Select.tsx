import { forwardRef, useId, type SelectHTMLAttributes } from "react";
import { FormField } from "./FormField";
import { FIELD_CONTROL_CLASSES, buildFieldA11yIds, fieldBorderClass } from "./formFieldStyles";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: SelectOption[];
  placeholderOption?: string;
  error?: string;
  hint?: string;
  isRequired?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, options, placeholderOption, error, hint, isRequired = false, className = "", id, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const { describedBy } = buildFieldA11yIds(selectId, hint, error);

    return (
      <FormField error={error} fieldId={selectId} hint={hint} isRequired={isRequired} label={label}>
        <select
          aria-describedby={describedBy}
          aria-invalid={Boolean(error)}
          aria-required={isRequired || undefined}
          className={`${FIELD_CONTROL_CLASSES} ${fieldBorderClass(Boolean(error))} ${className}`}
          id={selectId}
          ref={ref}
          {...props}
        >
          {placeholderOption !== undefined ? <option value="">{placeholderOption}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </FormField>
    );
  },
);

Select.displayName = "Select";
