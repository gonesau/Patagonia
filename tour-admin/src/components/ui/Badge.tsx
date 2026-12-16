import type { ReactNode } from "react";

type BadgeTone = "success" | "warning" | "danger" | "info" | "neutral";

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
}

const toneClasses: Record<BadgeTone, string> = {
  success: "bg-signal-success/10 text-signal-success",
  warning: "bg-signal-warning-fill/20 text-signal-warning",
  danger: "bg-signal-danger/10 text-signal-danger",
  info: "bg-signal-info/10 text-signal-info",
  neutral: "bg-content-secondary/10 text-content-secondary",
};

export function Badge({ tone = "neutral", children }: BadgeProps) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${toneClasses[tone]}`}>
      {children}
    </span>
  );
}
