import { useId, useState, type ReactNode } from "react";
import { Table } from "@/components/ui/Table";
import { useInViewOnce } from "@/hooks/useInViewOnce";

export interface ChartTableRow {
  key: string;
  cells: ReactNode[];
}

export interface ChartTableData {
  headers: string[];
  rows: ChartTableRow[];
  emptyMessage?: string;
}

interface ChartCardProps {
  title: string;
  children: ReactNode;
  className?: string;
  table?: ChartTableData;
}

export function ChartCard({ title, children, className = "", table }: ChartCardProps) {
  const [showAsTable, setShowAsTable] = useState(false);
  const titleId = useId();
  const { ref, isInView } = useInViewOnce();
  const hasTable = Boolean(table && table.rows.length > 0);

  return (
    <section
      ref={ref}
      aria-labelledby={titleId}
      className={`rounded-xl border border-separator bg-card p-5 shadow-soft ${className}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h3 id={titleId} className="text-sm font-semibold uppercase tracking-wide text-content-secondary">
          {title}
        </h3>
        {hasTable ? (
          <button
            type="button"
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            onClick={() => setShowAsTable((current) => !current)}
          >
            {showAsTable ? "Ver gráfico" : "Ver como tabla"}
          </button>
        ) : null}
      </div>
      {showAsTable && table ? (
        <Table
          emptyMessage={table.emptyMessage ?? "Sin datos"}
          headers={table.headers}
          rows={table.rows}
        />
      ) : isInView ? (
        <div role="img" aria-label={`Gráfico: ${title}`}>
          {children}
        </div>
      ) : (
        <div aria-hidden="true" className="h-48 animate-pulse rounded-lg bg-separator/40" />
      )}
    </section>
  );
}
