import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MonthlyTourStatusSeries } from "@/services/dashboardService";
import { buildAxisTick, buildLegendWrapperStyle, buildTooltipContentStyle, useChartPalette } from "@/theme/chartTokens";
import { getEstadoTourColor } from "@/theme/estadoTourStyles";

interface Props {
  data: MonthlyTourStatusSeries[];
}

function getSeriesLabel(seriesKey: unknown): string {
  return seriesKey === "realizados" ? "Realizados" : "Cancelados";
}

export function ToursEstadoMesChart({ data }: Props) {
  const palette = useChartPalette();
  if (data.length === 0 || data.every((d) => d.realizados === 0 && d.cancelados === 0)) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin datos en el período</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
        <XAxis dataKey="mes" tick={buildAxisTick(palette)} axisLine={false} tickLine={false} />
        <YAxis tick={buildAxisTick(palette)} axisLine={false} tickLine={false} allowDecimals={false} width={40} />
        <Tooltip
          contentStyle={buildTooltipContentStyle(palette)}
          formatter={(v, name) => [Number(v ?? 0), getSeriesLabel(name)]}
        />
        <Legend iconType="square" iconSize={8} wrapperStyle={buildLegendWrapperStyle(palette)} formatter={getSeriesLabel} />
        <Bar
          dataKey="realizados"
          stackId="a"
          fill={getEstadoTourColor("realizado")}
          isAnimationActive={false}
          maxBarSize={36}
        />
        <Bar
          dataKey="cancelados"
          stackId="a"
          fill={getEstadoTourColor("cancelado")}
          isAnimationActive={false}
          radius={[4, 4, 0, 0]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
