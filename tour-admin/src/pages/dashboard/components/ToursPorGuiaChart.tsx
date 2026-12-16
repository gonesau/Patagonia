import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsMobile } from "@/hooks/useBreakpoint";
import type { GuiaCargaItem } from "@/services/dashboardService";
import { buildAxisTick, buildLegendWrapperStyle, buildTooltipContentStyle, useChartPalette } from "@/theme/chartTokens";

interface Props {
  data: GuiaCargaItem[] | null;
}

export function ToursPorGuiaChart({ data }: Props) {
  const isMobile = useIsMobile();
  const palette = useChartPalette();
  if (data === null) {
    return (
      <p className="py-8 text-center text-sm text-content-secondary">
        Esta métrica requiere permisos de administrador.
      </p>
    );
  }
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin tours asignados en el período</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 36)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} horizontal={false} />
        <XAxis type="number" tick={buildAxisTick(palette)} axisLine={false} tickLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="nombre"
          tick={buildAxisTick(palette)}
          axisLine={false}
          tickLine={false}
          width={isMobile ? 72 : 110}
        />
        <Tooltip contentStyle={buildTooltipContentStyle(palette)} formatter={(v) => [Number(v ?? 0), "Tours"]} />
        <Legend
          iconType="square"
          iconSize={8}
          wrapperStyle={buildLegendWrapperStyle(palette)}
          formatter={() => "Tours asignados"}
        />
        <Bar
          dataKey="tours"
          name="Tours asignados"
          fill={palette.primary}
          isAnimationActive={false}
          radius={[0, 4, 4, 0]}
          maxBarSize={20}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
