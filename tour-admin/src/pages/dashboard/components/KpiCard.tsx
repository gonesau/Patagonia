import type { ReactNode } from "react";

interface KpiCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  sub?: string;
}

export function KpiCard({ icon, label, value, sub }: KpiCardProps) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-separator bg-card px-4 py-3 shadow-soft sm:px-5 sm:py-4">
      <div className="flex items-center gap-2 text-xs font-medium text-content-secondary">
        <span className="text-content">{icon}</span>
        {label}
      </div>
      <p className="truncate font-mono text-2xl font-semibold text-content sm:text-3xl">{value}</p>
      {sub && <p className="text-xs text-content-secondary">{sub}</p>}
    </div>
  );
}
