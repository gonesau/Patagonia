import { Loader2 } from "lucide-react";

interface SpinnerProps {
  size?: number;
  label?: string;
  className?: string;
}

export function Spinner({ size = 20, label, className = "" }: SpinnerProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} role={label ? "status" : undefined}>
      <Loader2 aria-hidden="true" className="animate-spin" size={size} strokeWidth={2} />
      {label ? <span className="text-sm text-content-secondary">{label}</span> : null}
    </span>
  );
}
