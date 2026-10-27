import type { ButtonHTMLAttributes } from "react";
import { Spinner } from "./Spinner";

type ButtonVariant = "primary" | "secondary" | "tonal" | "ghost" | "danger";
type ButtonSize = "default" | "sm" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingLabel?: string;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "border border-separator bg-card text-content hover:bg-card-muted",
  tonal: "bg-accent/10 text-accent hover:bg-accent/20",
  ghost: "bg-transparent text-content hover:bg-accent/10",
  danger: "bg-signal-danger text-white hover:opacity-90",
};

const sizeClasses: Record<ButtonSize, string> = {
  default: "min-h-11 px-4 py-2 text-sm lg:min-h-10",
  sm: "min-h-11 px-3 py-1.5 text-xs lg:min-h-9",
  icon: "h-11 w-11 p-0 lg:h-9 lg:w-9",
};

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 " +
  "focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60";

export function Button({
  variant = "primary",
  size = "default",
  isLoading = false,
  loadingLabel,
  className = "",
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      aria-busy={isLoading || undefined}
      className={`${BASE_CLASSES} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? <Spinner size={16} /> : null}
      {isLoading && loadingLabel ? loadingLabel : children}
    </button>
  );
}
