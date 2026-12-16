import type { PeriodFilter } from "@/services/dashboardService";

interface FilterBarProps {
  value: PeriodFilter;
  onChange: (v: PeriodFilter) => void;
}

const OPTIONS: { value: PeriodFilter; label: string }[] = [
  { value: "30d", label: "Últimos 30 días" },
  { value: "3m", label: "3 meses" },
  { value: "6m", label: "6 meses" },
  { value: "year", label: "Este año" },
];

export function FilterBar({ value, onChange }: FilterBarProps) {
  return (
    <div className="grid w-full grid-cols-2 gap-1 rounded-lg border border-separator bg-card p-1 sm:flex sm:w-fit sm:items-center">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`min-h-11 rounded-md px-3 py-1.5 text-xs font-medium transition-all lg:min-h-9 ${
            value === opt.value
              ? "bg-brand text-on-accent shadow-sm"
              : "text-content-secondary hover:bg-surface hover:text-content"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
