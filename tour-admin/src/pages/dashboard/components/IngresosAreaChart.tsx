import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsMobile } from "@/hooks/useBreakpoint";
import type { MonthlySeries } from "@/services/dashboardService";
import { buildAxisTick, buildTooltipContentStyle, formatCompactCurrency, useChartPalette } from "@/theme/chartTokens";

interface Props {
  data: MonthlySeries[];
}

export function IngresosAreaChart({ data }: Props) {
  const isMobile = useIsMobile();
  const palette = useChartPalette();
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin datos en el período</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="gradIngresos" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={palette.primary} stopOpacity={0.25} />
            <stop offset="95%" stopColor={palette.primary} stopOpacity={0} />
          </linearGradient>
        </defs>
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
          formatter={(v) => [`$${Number(v ?? 0).toFixed(2)}`, "Ingresos"]}
        />
        <Area
          type="monotone"
          dataKey="valor"
          stroke={palette.primary}
          strokeWidth={2}
          fill="url(#gradIngresos)"
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
