import { forwardRef, useId, type TextareaHTMLAttributes } from "react";
import { FormField } from "./FormField";
import { FIELD_CONTROL_CLASSES, buildFieldA11yIds, fieldBorderClass } from "./formFieldStyles";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  hint?: string;
  isRequired?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, isRequired = false, className = "", id, rows = 3, ...props }, ref) => {
    const generatedId = useId();
    const textareaId = id ?? generatedId;
    const { describedBy } = buildFieldA11yIds(textareaId, hint, error);

    return (
      <FormField error={error} fieldId={textareaId} hint={hint} isRequired={isRequired} label={label}>
        <textarea
          aria-describedby={describedBy}
          aria-invalid={Boolean(error)}
          aria-required={isRequired || undefined}
          className={`${FIELD_CONTROL_CLASSES} ${fieldBorderClass(Boolean(error))} ${className}`}
          id={textareaId}
          ref={ref}
          rows={rows}
          {...props}
        />
      </FormField>
    );
  },
);

Textarea.displayName = "Textarea";
