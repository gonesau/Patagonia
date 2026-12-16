import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsMobile } from "@/hooks/useBreakpoint";
import type { MonthlyDoubleSeries } from "@/services/dashboardService";
import {
  buildAxisTick,
  buildLegendWrapperStyle,
  buildTooltipContentStyle,
  formatCompactCurrency,
  useChartPalette,
} from "@/theme/chartTokens";

interface Props {
  data: MonthlyDoubleSeries[];
}

function getSeriesLabel(seriesKey: unknown): string {
  return seriesKey === "ingresos" ? "Ingresos" : "Gastos";
}

export function IngresosGastosChart({ data }: Props) {
  const isMobile = useIsMobile();
  const palette = useChartPalette();
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin datos en el período</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
        <XAxis dataKey="mes" tick={buildAxisTick(palette)} axisLine={false} tickLine={false} />
        <YAxis
          tick={buildAxisTick(palette)}
          axisLine={false}
          tickLine={false}
          tickFormatter={formatCompactCurrency}
          width={isMobile ? 40 : 52}
        />
        <Tooltip
          contentStyle={buildTooltipContentStyle(palette)}
          formatter={(v, name) => [`$${Number(v ?? 0).toFixed(2)}`, getSeriesLabel(name)]}
        />
        <Legend iconType="square" iconSize={8} wrapperStyle={buildLegendWrapperStyle(palette)} formatter={getSeriesLabel} />
        <Bar dataKey="ingresos" fill={palette.primary} isAnimationActive={false} radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar dataKey="gastos" fill={palette.negative} isAnimationActive={false} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}
