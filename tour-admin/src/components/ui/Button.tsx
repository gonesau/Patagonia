import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/cn";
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
  primary: "bg-brand text-on-accent hover:bg-sidebar hover:text-on-sidebar",
  secondary: "border border-separator bg-card text-content hover:bg-card-muted",
  tonal: "bg-brand/20 text-content hover:bg-brand/30",
  ghost: "bg-transparent text-content hover:bg-brand/15",
  danger: "bg-signal-danger text-on-sidebar hover:opacity-90",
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
  className,
  disabled,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      aria-busy={isLoading || undefined}
      className={cn(BASE_CLASSES, variantClasses[variant], sizeClasses[size], className)}
      disabled={disabled || isLoading}
      type={type}
      {...props}
    >
      {isLoading ? <Spinner size={16} /> : null}
      {isLoading && loadingLabel ? loadingLabel : children}
    </button>
  );
}
