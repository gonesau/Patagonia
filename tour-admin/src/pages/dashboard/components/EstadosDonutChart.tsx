import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { DistributionItem } from "@/services/dashboardService";
import { buildLegendWrapperStyle, buildTooltipContentStyle, useChartPalette } from "@/theme/chartTokens";
import { getEstadoTourColorByNombre } from "@/theme/estadoTourStyles";

interface Props {
  data: DistributionItem[];
}

export function EstadosDonutChart({ data }: Props) {
  const palette = useChartPalette();
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin tours en el período</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie
          data={data}
          dataKey="valor"
          nameKey="nombre"
          cx="50%"
          cy="50%"
          innerRadius={52}
          outerRadius={76}
          paddingAngle={3}
          strokeWidth={0}
          isAnimationActive={false}
        >
          {data.map((entry) => (
            <Cell key={entry.nombre} fill={getEstadoTourColorByNombre(entry.nombre)} />
          ))}
        </Pie>
        <Tooltip contentStyle={buildTooltipContentStyle(palette)} formatter={(v, name) => [v, name]} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={buildLegendWrapperStyle(palette)} />
      </PieChart>
    </ResponsiveContainer>
  );
}
