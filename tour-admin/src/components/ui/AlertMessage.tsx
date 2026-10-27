import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from "lucide-react";

type AlertType = "success" | "error" | "info" | "warning";

interface AlertMessageProps {
  type: AlertType;
  message: string;
  title?: string;
  className?: string;
}

interface AlertAppearance {
  icon: LucideIcon;
  classes: string;
  role: "alert" | "status";
}

const appearanceByType: Record<AlertType, AlertAppearance> = {
  success: {
    icon: CheckCircle2,
    classes: "border-signal-success/30 bg-signal-success/10 text-signal-success",
    role: "status",
  },
  info: {
    icon: Info,
    classes: "border-signal-info/30 bg-signal-info/10 text-signal-info",
    role: "status",
  },
  warning: {
    icon: AlertTriangle,
    classes: "border-signal-warning-fill/50 bg-signal-warning-fill/15 text-signal-warning",
    role: "status",
  },
  error: {
    icon: XCircle,
    classes: "border-signal-danger/30 bg-signal-danger/10 text-signal-danger",
    role: "alert",
  },
};

export function AlertMessage({ type, message, title, className = "" }: AlertMessageProps) {
  const { icon: Icon, classes, role } = appearanceByType[type];

  return (
    <div className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm animate-fadeIn ${classes} ${className}`} role={role}>
      <Icon aria-hidden="true" className="mt-0.5 shrink-0" size={16} strokeWidth={2} />
      <div className="flex flex-col gap-0.5">
        {title ? <span className="font-semibold">{title}</span> : null}
        <span className={title ? "text-content" : "font-medium"}>{message}</span>
      </div>
    </div>
  );
}
