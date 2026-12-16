import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { DistributionItem } from "@/services/dashboardService";
import {
  buildLegendWrapperStyle,
  buildTooltipContentStyle,
  getCategoricalColor,
  useChartPalette,
} from "@/theme/chartTokens";

interface Props {
  data: DistributionItem[];
}

export function MetodoPagoDonut({ data }: Props) {
  const palette = useChartPalette();
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin pagos en el período</p>;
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
          {data.map((entry, index) => (
            <Cell key={entry.nombre} fill={getCategoricalColor(palette, index)} />
          ))}
        </Pie>
        <Tooltip contentStyle={buildTooltipContentStyle(palette)} formatter={(v, name) => [Number(v ?? 0), name]} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={buildLegendWrapperStyle(palette)} />
      </PieChart>
    </ResponsiveContainer>
  );
}
