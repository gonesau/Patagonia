import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MonthlySeries } from "@/services/dashboardService";
import { buildAxisTick, buildTooltipContentStyle, useChartPalette } from "@/theme/chartTokens";

interface Props {
  data: MonthlySeries[] | null;
}

export function NuevosVagosChart({ data }: Props) {
  const palette = useChartPalette();
  if (data === null) {
    return (
      <p className="py-8 text-center text-sm text-content-secondary">
        Esta métrica requiere permisos de administrador.
      </p>
    );
  }
  if (data.every((d) => d.valor === 0)) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin nuevos vagos en el período</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
        <XAxis dataKey="mes" tick={buildAxisTick(palette)} axisLine={false} tickLine={false} />
        <YAxis tick={buildAxisTick(palette)} axisLine={false} tickLine={false} allowDecimals={false} width={40} />
        <Tooltip contentStyle={buildTooltipContentStyle(palette)} formatter={(v) => [Number(v ?? 0), "Nuevos vagos"]} />
        <Line
          type="monotone"
          dataKey="valor"
          stroke={palette.secondary}
          strokeWidth={2.5}
          dot={{ r: 4, fill: palette.secondary, strokeWidth: 0 }}
          activeDot={{ r: 6 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
