import { useMemo } from "react";
import { useIsMobile } from "@/hooks/useBreakpoint";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/pages/dashboard/components/ChartCard";
import { buildAxisTick, buildTooltipContentStyle, formatCompactCurrency, useChartPalette } from "@/theme/chartTokens";
import type { Compra } from "@/types/compra.types";

function monthKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatMesLabel(key: string): string {
  const [y, m] = key.split("-");
  if (!y || !m) {
    return key;
  }
  return `${m}/${y.slice(2)}`;
}

interface Props {
  compras: Compra[];
}

export function ComprasCharts({ compras }: Props) {
  const isMobile = useIsMobile();
  const palette = useChartPalette();
  const porCategoria = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of compras) {
      const label = item.categoriaNombreSnapshot?.trim() || item.categoriaId || "Sin categoría";
      map.set(label, (map.get(label) ?? 0) + item.monto);
    }
    return [...map.entries()]
      .map(([categoria, monto]) => ({ categoria, monto }))
      .sort((a, b) => b.monto - a.monto)
      .slice(0, 12);
  }, [compras]);

  const porMes = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of compras) {
      const key = monthKey(item.fecha instanceof Date ? item.fecha : new Date(item.fecha));
      map.set(key, (map.get(key) ?? 0) + item.monto);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mesKey, monto]) => ({ mes: formatMesLabel(mesKey), monto }));
  }, [compras]);

  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Gastos por categoría (total histórico)"
        table={{
          headers: ["Categoría", "Monto"],
          rows: porCategoria.map((item) => ({
            key: item.categoria,
            cells: [item.categoria, `$${item.monto.toFixed(2)}`],
          })),
        }}
      >
        {porCategoria.length === 0 ? (
          <p className="py-8 text-center text-sm text-content-secondary">Sin datos de compras</p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart
              data={porCategoria}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} horizontal={false} />
              <XAxis type="number" tick={buildAxisTick(palette)} tickFormatter={formatCompactCurrency} />
              <YAxis
                type="category"
                dataKey="categoria"
                width={isMobile ? 80 : 120}
                tick={buildAxisTick(palette)}
                interval={0}
              />
              <Tooltip
                contentStyle={buildTooltipContentStyle(palette)}
                formatter={(v) => [`$${Number(v ?? 0).toFixed(2)}`, "Monto"]}
              />
              <Bar dataKey="monto" fill={palette.primary} isAnimationActive={false} radius={[0, 4, 4, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
      <ChartCard
        title="Gastos por mes"
        table={{
          headers: ["Mes", "Monto"],
          rows: porMes.map((item) => ({
            key: item.mes,
            cells: [item.mes, `$${item.monto.toFixed(2)}`],
          })),
        }}
      >
        {porMes.length === 0 ? (
          <p className="py-8 text-center text-sm text-content-secondary">Sin datos de compras</p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={porMes} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
              <XAxis dataKey="mes" tick={buildAxisTick(palette)} axisLine={false} tickLine={false} />
              <YAxis
                tick={buildAxisTick(palette)}
                axisLine={false}
                tickLine={false}
                tickFormatter={formatCompactCurrency}
                width={isMobile ? 40 : 48}
              />
              <Tooltip
                contentStyle={buildTooltipContentStyle(palette)}
                formatter={(v) => [`$${Number(v ?? 0).toFixed(2)}`, "Monto"]}
              />
              <Bar dataKey="monto" fill={palette.secondary} isAnimationActive={false} radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
    </div>
  );
}
