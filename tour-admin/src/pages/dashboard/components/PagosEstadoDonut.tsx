import { Link } from "react-router-dom";
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { DistributionItem } from "@/services/dashboardService";
import { buildLegendWrapperStyle, buildTooltipContentStyle, useChartPalette, type ChartPalette } from "@/theme/chartTokens";

interface Props {
  data: DistributionItem[];
}

function getEstadoPagoColor(palette: ChartPalette, estado: string): string {
  const colorByEstado: Record<string, string> = {
    Completo: palette.primary,
    Parcial: palette.caution,
    Pendiente: palette.negative,
  };
  return colorByEstado[estado] ?? palette.secondary;
}

export function PagosEstadoDonut({ data }: Props) {
  const palette = useChartPalette();
  if (data.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-content-secondary">
        Sin inscripciones en el período.{" "}
        <Link className="font-semibold text-accent underline-offset-2 hover:underline" to="/tours">
          Ver tours
        </Link>
      </p>
    );
  }
  const total = data.reduce((sum, item) => sum + item.valor, 0);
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
            <Cell key={entry.nombre} fill={getEstadoPagoColor(palette, entry.nombre)} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={buildTooltipContentStyle(palette)}
          formatter={(v, name) => {
            const count = Number(v ?? 0);
            return [`${count} (${Math.round((count / total) * 100)}%)`, name];
          }}
        />
        <Legend iconType="circle" iconSize={8} wrapperStyle={buildLegendWrapperStyle(palette)} />
      </PieChart>
    </ResponsiveContainer>
  );
}
